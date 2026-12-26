"""Loopback Waymaker trial. Synthetic cases only, no text, logs or remote provider."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
import runpy
from threading import Lock
from time import perf_counter
from urllib.parse import urlsplit

from . import manual_probe, verified_reader as reader

ROOT = reader.ROOT
# Load the pure policy without importing services.__init__ (law network clients).
route = runpy.run_path(str(ROOT / "backend/services/model_policy.py"))["resolve_question_answer_mode"]
# Research candidate only. Does not select or register a production Athena.
ATHENA_REPO = "google/gemma-4-12B-it-qat-q4_0-gguf"
ATHENA_REVISION = "29d097773436b69ff9feafd636ab4cf873786537"
ATHENA_SIZE = 6975879296
ATHENA_SHA256 = "93567e57a8fe10b23569b9d9ec38cd005deedf71e29477c421a4b83f418a538b"


def plan(payload):
    if (type(payload) is not dict or set(payload) != {"topic", "number"}
            or payload["topic"] not in reader.TOPICS or type(payload["number"]) is not int
            or not 1 <= payload["number"] <= 6):
        raise ValueError("Invalid synthetic case")
    question = manual_probe.QUESTIONS[payload["topic"]][0].format(c=f'Y-9-{payload["number"]}')
    return route("auto", question=question)


class Trial:
    def __init__(self, artemis, athena):
        self.artemis, self.athena = artemis, athena
        self.lock = Lock()
        self.active = self.generate = None
        self.expired = False

    def answer(self, payload):
        decision = plan(payload)
        role = {"fast": "artemis", "basic": "athena"}[decision["effective_mode"]]
        if self.expired or not self.lock.acquire(blocking=False):
            raise RuntimeError("Worker unavailable")
        try:
            start = perf_counter()
            if self.active != role:
                self.active = self.generate = None
                if role == "artemis":
                    self.generate = reader.load_cpu(self.artemis)
                else:
                    self.generate = reader._load_pinned(self.athena, ATHENA_SIZE, ATHENA_SHA256, structured=True)
                self.active = role
            reply, stats = reader.exercise(self.generate, **payload)
            # A timed-out native thread may still own the session.
            self.expired = reply["reason"] == "timeout"
            stats["total_ms"] = round((perf_counter() - start) * 1000)
            return dict(route=decision, agent=role if stats["calls"] else None,
                        stats=stats, reply=reply)
        finally:
            self.lock.release()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def respond(self, status, data=b"", mime="application/json"):
        self.send_response(status)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; script-src 'self' 'unsafe-inline'; "
                         "style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
                         "frame-ancestors 'none'; form-action 'none'; base-uri 'none'; worker-src 'none'")
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        path = urlsplit(self.path).path
        if self.headers.get("Host") != self.server.host:
            return self.respond(403)
        if path in ("/", "/ai.html"):
            page = (ROOT / "ai.html").read_bytes().replace(b'<html ', b'<html data-waymaker-trial ', 1)
            return self.respond(200, page, "text/html; charset=utf-8")
        target = (ROOT / path.lstrip("/")).resolve()
        if (not target.is_relative_to(ROOT / "assets") or not target.is_file()
                or target.suffix not in {".js", ".css", ".svg", ".png", ".webp", ".woff2"}):
            return self.respond(404)
        self.respond(200, target.read_bytes(), mimetypes.guess_type(target)[0] or "application/octet-stream")

    def do_POST(self):
        if (self.path != "/trial" or self.headers.get("Host") != self.server.host
                or self.headers.get("Origin") != "http://" + self.server.host
                or self.headers.get("Content-Type") != "application/json"):
            return self.respond(403)
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 64:
                return self.respond(400)
            data = json.loads(self.rfile.read(length))
            plan(data)
        except (ValueError, TypeError):
            return self.respond(400)
        try:
            result = self.server.trial.answer(data)
        except Exception:
            return self.respond(503)
        self.respond(200, json.dumps(result).encode())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artemis", type=Path, required=True)
    parser.add_argument("--athena", type=Path, required=True)
    parser.add_argument("--port", type=int, default=8766)
    args = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", args.port), Handler) as server:
        server.host = f"127.0.0.1:{server.server_port}"
        server.trial = Trial(args.artemis, args.athena)
        print(f"http://{server.host}/ai.html", flush=True)
        server.serve_forever()


if __name__ == "__main__":
    main()
