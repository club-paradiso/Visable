"""Isolated localhost interface, never registered on Visable's production API."""
import argparse
import hmac
import json
import os
import re
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .engine import Engine, reviewed


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()


def handler(engine, token, limit=30):
    if not re.fullmatch("[a-zA-Z0-9]{32,128}", token):
        raise ValueError("A random ARTEMIS_CORE_TOKEN is required")
    requests, lock = deque(), threading.Lock()

    class Request(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(6)

        def log_message(self, *_):
            pass

        def send_error(self, code, *_args, **_kwargs):
            self.reply(code, {"error": code})

        def reply(self, code, data, stream=False):
            self.send_response(code)
            self.send_header("Content-Type", ("text/event-stream" if stream else "application/json") + "; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            if not stream:
                self.wfile.write(encode(data))
                return
            # Buffer the entire response before any event. No partial model output.
            for kind, content in (("metadata", {k: v for k, v in data.items() if k != "answer"}),
                                  ("answer", data["answer"]), ("done", True)):
                self.wfile.write(b"event: " + kind.encode() + b"\ndata: " + encode(content) + b"\n\n")
                self.wfile.flush()

        def authorized(self):
            auth = self.headers.get("Authorization", "")
            return auth.isascii() and hmac.compare_digest(auth, "Bearer " + token)

        def do_GET(self):
            if not self.authorized():
                return self.send_error(401)
            if self.path != "/health":
                return self.send_error(404)
            self.reply(200, {"ready": bool(engine.generate), "busy": engine.busy.locked(),
                             "athena": "unavailable", "independent_service": True})

        def do_POST(self):
            if not self.authorized():
                return self.send_error(401)
            if self.path != "/v1/ask":
                return self.send_error(404)
            with lock:
                now = time.monotonic()
                while requests and requests[0] <= now - 60:
                    requests.popleft()
                allowed = len(requests) < limit
                if allowed:
                    requests.append(now)
            if not allowed:
                return self.send_error(429)
            try:
                size = int(self.headers.get("Content-Length", "0"))
                if (self.headers.get_content_type() != "application/json" or not 0 < size <= 4096
                        or self.headers.get("Transfer-Encoding") or len(self.headers.get_all("Content-Length")) != 1):
                    return self.send_error(400)
                blob = self.rfile.read(size)
                if len(blob) != size:
                    return self.send_error(400)
                data = json.loads(blob)
                if (not isinstance(data, dict) or set(data) - {"question", "language", "continuation"}
                        or not isinstance(data.get("continuation", ""), str)):
                    return self.send_error(400)
                result = engine.ask(data["question"], data["language"], data.get("continuation"))
            except (KeyError, ValueError, TypeError, RecursionError):
                return self.send_error(400)
            except Exception:
                return self.send_error(503)
            self.reply(503 if result["route"] == "busy" else 200, result,
                       self.headers.get("Accept") == "text/event-stream")
    return Request


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=8770)
    parser.add_argument("--reviewed-pilot", nargs=2, type=Path, metavar=("EVIDENCE", "REGISTRY"))
    args = parser.parse_args()
    engine = reviewed(*args.reviewed_pilot) if args.reviewed_pilot else Engine()
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler(engine, os.getenv("ARTEMIS_CORE_TOKEN", ""))) as http:
        http.serve_forever()


if __name__ == "__main__":
    main()
