import http.client
import json
import re
import secrets
import subprocess
import sys
import threading
from pathlib import Path
import unittest
from contextlib import contextmanager
from unittest.mock import patch

import bridge


@contextmanager
def serve(handler):
    with bridge.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        worker = threading.Thread(target=server.serve_forever, args=(0.02,), daemon=True)
        worker.start()
        try:
            yield server.server_port
        finally:
            server.shutdown()
            worker.join()


class TestBridge(unittest.TestCase):
    def setUp(self):
        self.key = secrets.token_hex(24)
        self.core = secrets.token_hex(24)
        self.voice = secrets.token_hex(24)
        self.port = self.enterContext(serve(bridge.handler(self.key, self.core, self.voice)))
        self.example = dict(status="answered", answer="D-2", language="en", citations=["doc1"],
                            disclosure="Test only", as_of="2026-12-21", route="artemis", debug="hidden")

    def send(self, data, path="/ask", key=None, **extra):
        conn = http.client.HTTPConnection("127.0.0.1", self.port)
        audio = isinstance(data, bytes)
        headers = {"Authorization": "Bearer " + (key or self.key),
                   "Content-Type": "audio/wav" if audio else "application/json", **extra}
        try:
            conn.request("POST", path, data if audio else bridge.encode(data), headers)
            r = conn.getresponse()
            self.assertEqual(r.getheader("Cache-Control"), "no-store")
            return r.status, r.read()
        finally:
            conn.close()

    def test_auth_and_separation(self):
        for key in (self.core, self.voice, "wrong"):
            self.assertEqual(self.send({}, key=key)[0], 401)
        self.assertEqual(self.send({}, **{"Sec-Fetch-Site": "cross-site"})[0], 401)
        with self.assertRaises(ValueError):
            bridge.handler(self.key, self.key)

    @patch("bridge.forward")
    def test_no_arbitrary_input(self, upstream):
        for data in ([], None, {}, {"id": "help", "lang": "vi"}, {"id": "extension", "lang": "fr"},
                     {"id": "change", "lang": "ko", "question": "private"}, {"id": "private", "lang": "ko"}):
            self.assertEqual(self.send(data)[0], 400)
        for path in ("/turn/ko", "/turn/en", "/turn/vi", "/turn/ja", "/../../", "/health"):
            self.assertEqual(self.send(b"invalid", path)[0], 400)
        upstream.assert_not_called()

    @patch("bridge.forward")
    def test_only_registered_question_reaches_core(self, upstream):
        upstream.return_value = bridge.encode(self.example), ""
        status, blob = self.send({"lang": "en", "id": "extension"})
        self.assertEqual(status, 200)
        self.assertEqual(json.loads(blob)["answer"], "D-2")
        self.assertNotIn(b"hidden", blob)
        upstream.assert_called_once_with(8770, self.core, "/v1/ask",
            bridge.encode(dict(question=bridge.PROFILE["en"]["extension"], language="en")), "application/json")

    def test_strict_release_and_notice(self):
        for bad in (dict(route="offline"), dict(status="clarify"), dict(language="vi"), dict(answer="F-4"),
                    dict(citations=[]), dict(citations=[""]), dict(disclosure=""), dict(as_of=None)):
            result = bridge.release({**self.example, **bad}, "en", "D-2")
            self.assertEqual(result, dict(status="hold", answer=bridge.PROFILE["en"]["hold"]))
        response = {**self.example, "answer":"D-2. Full notice.", "status":"partial"}
        self.assertEqual(bridge.release(response, "en", "D-2")["answer"], response["answer"])

    @patch("bridge.forward", side_effect=TimeoutError)
    def test_outage(self, _):
        self.assertEqual(self.send({"lang":"ko", "id":"complex"}), (503, b""))

    def test_immutable_static_allowlist(self):
        for path in [*bridge.ASSETS, "/bridge.py", "/ask", "/profile.json?key=invalid"]:
            conn = http.client.HTTPConnection("127.0.0.1", self.port)
            conn.request("GET", path)
            r = conn.getresponse()
            self.assertEqual(r.status, 200 if path in bridge.ASSETS else 404)
            blob = r.read()
            for key in (self.key, self.core, self.voice):
                self.assertNotIn(key.encode(), blob)
            conn.close()

    def test_oversized_rejection_is_readable_repeatedly(self):
        # Regression: replying 413 without reading the body and closing the
        # socket reset the connection on macOS, intermittently destroying
        # the response before the client could read it.
        oversized = b"\0" * 300000
        for _ in range(20):
            self.assertEqual(self.send(oversized, "/turn/en"), (413, b""))
        # The gateway still serves the next request on a fresh connection.
        self.assertEqual(self.send({}, key="wrong")[0], 401)

    @patch("bridge.forward")
    def test_voice_proof_and_bounded_wav(self, upstream):
        import io
        import wave
        f = io.BytesIO()
        with wave.open(f, "wb") as w:
            w.setparams((1,2,8000,0,"NONE","NONE"))
            w.writeframes(b"\0"*16000)
        blob = f.getvalue()
        proof = "123." + "a"*64
        upstream.return_value = blob, ""
        for invalid in (blob[:-2], blob+b"\0\0", blob[:44], blob*16):
            self.assertGreaterEqual(self.send(invalid,"/turn/en")[0], 400)
        self.assertEqual(self.send(blob, "/turn/en", **{"X-Confirm":"bad"})[0], 400)
        self.assertEqual(self.send(blob, "/turn/en", **{"X-Confirm":proof}), (200, blob))
        upstream.assert_called_once_with(8765, self.voice, "/turn/en", blob, "audio/wav", proof)


if __name__ == "__main__":
    unittest.main()


class TestLabCheck(unittest.TestCase):
    """lab.py --check assembles the demo without printing any key."""

    def run_check(self, *args):
        here = Path(__file__).resolve().parent
        done = subprocess.run([sys.executable, "lab.py", "--check", *args], cwd=here,
                              capture_output=True, text=True, timeout=60)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn("lab check ok, gateway status 200", done.stdout)
        self.assertNotIn("Temporary Edge key", done.stdout)
        self.assertIsNone(re.search(r"[0-9a-f]{48}", done.stdout))
        return done

    def test_lab_check_without_core(self):
        self.run_check()

    def test_lab_check_with_core_root(self):
        self.run_check("--core-root", "..")
