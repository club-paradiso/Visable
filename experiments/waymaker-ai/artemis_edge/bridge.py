"""Isolated research gateway. Use a dedicated origin and a private TLS reverse proxy."""
import hmac
import http.client
import json
import os
import re
import socket
import struct
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

WEB = Path(__file__).parent / "web"
PROFILE = json.loads((WEB / "profile.json").read_text(encoding="utf8"))
ASSETS = {"/": "text/html", "/app.mjs": "text/javascript", "/sw.js": "text/javascript", "/pcm.js": "text/javascript",
          "/local.mjs": "text/javascript", "/profile.json": "application/json",
          "/style.css": "text/css", "/manifest.webmanifest": "application/manifest+json"}
SCENARIOS = ("extension", "change", "documents", "complex")
PROOF = re.compile(r"[0-9]{1,16}\.[a-f0-9]{64}")
CODE = re.compile(r"(?<![A-Z0-9])[A-Z]-?\d{1,2}(?:-[A-Z0-9]{1,3})?(?![A-Z0-9-])")


def encode(data):
    return json.dumps(data, ensure_ascii=False).encode()


def release(data, lang, question):
    """Only forward the full released answer and its citations, never debug fields."""
    hold = {"status": "hold", "answer": PROFILE[lang]["hold"]}
    if not isinstance(data, dict):
        return hold
    answer, cites = data.get("answer"), data.get("citations")
    if (data.get("route") != "artemis" or data.get("language") != lang
            or data.get("status") not in ("answered", "partial")
            or not isinstance(answer, str) or not answer.strip() or len(answer) > 900
            or not set(CODE.findall(answer.upper())) <= set(CODE.findall(question.upper()))
            or not isinstance(cites, list) or not cites
            or not all(isinstance(c, str) and re.fullmatch(r"[a-zA-Z0-9_.-]{1,80}", c) for c in cites)
            or not isinstance(data.get("disclosure"), str) or not data["disclosure"].strip()
            or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(data.get("as_of")))):
        return hold
    return {k: data[k] for k in ("status", "answer", "citations", "disclosure", "as_of")}


def check_pcm(blob):
    if not 44 < len(blob) <= 240044 or len(blob) % 2:
        raise ValueError
    if struct.unpack("<4sI8sIHHIIHH4sI", blob[:44]) != (
            b"RIFF", len(blob)-8, b"WAVEfmt ", 16, 1, 1, 8000, 16000, 2, 16, b"data", len(blob)-44):
        raise ValueError


def forward(port, token, path, body, mime, proof=""):
    if not re.fullmatch("[a-zA-Z0-9]{32,128}", token):
        raise OSError
    headers = {"Authorization": "Bearer " + token, "Content-Type": mime}
    if proof:
        headers["X-Confirm"] = proof
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=55)
    try:
        conn.request("POST", path, body, headers)
        response = conn.getresponse()
        if response.status != 200 or response.headers.get_content_type() != mime:
            raise OSError
        cap = 16384 if mime == "application/json" else 2_000_000
        result = response.read(cap + 1)
        confirm = response.getheader("X-Confirm", "")
        if len(result) > cap or (confirm and not PROOF.fullmatch(confirm)):
            raise OSError
        return result, confirm
    finally:
        conn.close()


def handler(edge_key, core_key="", voice_key="", core_port=8770, voice_port=8765):
    if (not re.fullmatch("[a-zA-Z0-9]{32,128}", edge_key)
            or edge_key in (core_key, voice_key) or core_key and core_key == voice_key):
        raise ValueError("Use distinct random credentials")
    slots = threading.BoundedSemaphore(2)

    class Gateway(BaseHTTPRequestHandler):
        def setup(self):
            super().setup()
            self.connection.settimeout(8)

        def handle(self):
            try:
                super().handle()
            except (ConnectionError, TimeoutError):
                # The phone can leave during a response. Do not log peer addresses.
                pass

        def log_message(self, *_):
            pass

        def send_error(self, code, *args, **kwargs):
            self.reply(code)

        def _drain_unread_body(self, deadline_seconds=2.0):
            """Consume a bounded amount of an unread request body.

            Closing a socket with unread received data makes the peer see a
            reset that can destroy the rejection already sent (observed as an
            intermittent macOS CI error on the 413 path), and a FIN sent
            while the peer is still sending can surface as a broken pipe on
            the client before it reads the response. So drain first, reply,
            then half-close and drain any remainder. Total drain across both
            phases is capped; a peer sending past the cap or past the
            deadline still gets its rejection, just without the guarantee.
            """
            if getattr(self, "_body_consumed", False):
                return
            headers = getattr(self, "headers", None)
            if not headers or ("Content-Length" not in headers
                               and "Transfer-Encoding" not in headers):
                return
            if not hasattr(self, "_unread_remaining"):
                lengths = headers.get_all("Content-Length", [])
                remaining = None
                if len(lengths) == 1:
                    try:
                        remaining = max(0, int(lengths[0]))
                    except ValueError:
                        remaining = None
                self._unread_remaining = remaining
                self._drain_budget = 1_000_000
            if self._unread_remaining == 0 or self._drain_budget <= 0:
                return
            budget = self._drain_budget
            if self._unread_remaining is not None:
                budget = min(budget, self._unread_remaining)
            deadline = time.monotonic() + deadline_seconds
            try:
                while budget > 0:
                    wait = deadline - time.monotonic()
                    if wait <= 0:
                        break
                    self.connection.settimeout(min(0.5, wait))
                    chunk = self.rfile.read1(min(65536, budget))
                    if not chunk:
                        self._unread_remaining = 0
                        break
                    budget -= len(chunk)
                    self._drain_budget -= len(chunk)
                    if self._unread_remaining is not None:
                        self._unread_remaining -= len(chunk)
            except (OSError, TimeoutError):
                pass
            if self._unread_remaining == 0:
                self._body_consumed = True

        def _close_after_reply(self):
            if getattr(self, "_body_consumed", False):
                return
            headers = getattr(self, "headers", None)
            if not headers or ("Content-Length" not in headers
                               and "Transfer-Encoding" not in headers):
                return
            self.close_connection = True
            try:
                self.wfile.flush()
                self.connection.shutdown(socket.SHUT_WR)
            except OSError:
                return
            self._drain_unread_body(deadline_seconds=0.5)

        def reply(self, code, body=b"", mime="text/plain", proof=""):
            self._drain_unread_body()
            self.send_response(code)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Referrer-Policy", "no-referrer")
            self.send_header("Permissions-Policy", "camera=(), geolocation=(), microphone=(self)")
            self.send_header("Content-Security-Policy", "default-src 'self'; media-src 'self' blob:; "
                             "object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
            if proof:
                self.send_header("X-Confirm", proof)
            self.end_headers()
            self.wfile.write(body)
            self._close_after_reply()

        def do_GET(self):
            if self.path not in ASSETS:
                return self.reply(404)
            file = WEB / (self.path[1:] or "index.html")
            self.reply(200, file.read_bytes(), ASSETS[self.path])

        def do_POST(self):
            auth = self.headers.get("Authorization", "")
            if (not auth.isascii() or not hmac.compare_digest(auth, "Bearer " + edge_key)
                    or self.headers.get("Sec-Fetch-Site", "same-origin") != "same-origin"):
                return self.reply(401)
            if not slots.acquire(False):
                return self.reply(429)
            try:
                return self.dispatch()
            except (ValueError, TypeError, RecursionError):
                return self.reply(400)
            except (OSError, http.client.HTTPException):
                return self.reply(503)
            finally:
                slots.release()

        def dispatch(self):
            lengths = self.headers.get_all("Content-Length", [])
            if len(lengths) != 1 or "Transfer-Encoding" in self.headers:
                return self.reply(400)
            size = int(lengths[0])
            if not 0 < size <= 240044:
                return self.reply(413)
            mime = self.headers.get("Content-Type")
            blob = self.rfile.read(size)
            self._body_consumed = True
            if len(blob) != size:
                return self.reply(400)
            if self.path == "/ask" and mime == "application/json" and size <= 100:
                data = json.loads(blob)
                if (not isinstance(data, dict) or set(data) != {"lang", "id"}
                        or data["lang"] not in PROFILE or data["id"] not in SCENARIOS):
                    return self.reply(400)
                lang = data["lang"]
                question = PROFILE[lang][data["id"]]
                raw, _ = forward(core_port, core_key, "/v1/ask",
                                 encode(dict(question=question, language=lang)), mime)
                return self.reply(200, encode(release(json.loads(raw), lang, question)), mime)
            if re.fullmatch("/turn/(ko|en|vi)", self.path) and mime == "audio/wav":
                check_pcm(blob)
                proof = self.headers.get("X-Confirm", "")
                if proof and not PROOF.fullmatch(proof):
                    return self.reply(400)
                audio, confirm = forward(voice_port, voice_key, self.path, blob, mime, proof)
                return self.reply(200, audio, mime, confirm)
            self.reply(400)

    return Gateway


if __name__ == "__main__":
    gateway = handler(*(os.getenv("ARTEMIS_" + name + "_TOKEN", "") for name in ("EDGE", "CORE", "VOICE")))
    with ThreadingHTTPServer(("127.0.0.1", 8780), gateway) as server:
        server.serve_forever()
