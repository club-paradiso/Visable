"""Dependency-free checks of the pilot's safety and audio boundaries."""
import io
from http.server import ThreadingHTTPServer
import threading
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from unittest.mock import patch
import agi
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
import wave
from voice import LANGS, MESSAGES, Pilot, load_evidence, private_number, release_text, validate_wav, wav_bytes, handler

def audio():
    return wav_bytes(b"\0" * 16000)

def speech(lang, text):
    return (lang, text)

def record(**overrides):
    data = {
        "reply_language": {"language": "en"}, "released_provenance": "model_generated",
        "guard": {"decision": "release"}, "admissible_ids": ["doc1"],
        "released": {"status": "answered", "answer": "Verified sample.", "citations": ["doc1"]},
        "raw_output": "must never be spoken"
    }
    data.update(overrides)
    return data

class VoiceTests(unittest.TestCase):
    def test_audio(self):
        validate_wav(audio())
        for blob in (b"not audio", b"\0" * 512001, wav_bytes(b"\0" * 320002)):
            with self.assertRaises((ValueError, wave.Error, EOFError)):
                validate_wav(blob)

    def test_demo_is_not_advice(self):
        p = Pilot(speech=speech)
        for lang in LANGS:
            self.assertEqual(p.turn(lang, audio()), (lang, MESSAGES[lang]["demo"]))

    def test_release_only(self):
        self.assertEqual(release_text(record(), "en"), "Verified sample.")
        for rec in (record(guard={"decision": "withhold"}),
                    record(reply_language={"language": "ko"}),
                    record(released_provenance="post_generation_blocked"),
                    record(released={"status": "answered", "answer": "bad", "citations": ["fake"]}),
                    record(released={"status": "partial", "answer": "bad", "citations": ["doc1"]})):
            self.assertEqual(release_text(rec, "en"), MESSAGES["en"]["withhold"])

    def test_partial_notice_is_kept(self):
        r = record(released={"status": "partial", "answer": "Sample.", "citations": ["doc1"],
                             "system_notice": "Missing part."}, released_provenance="model_generated_with_system_notice")
        self.assertEqual(release_text(r, "en"), "Sample. Missing part.")

    def test_no_truncation(self):
        r = record(released={"status": "answered", "answer": "x" * 901, "citations": ["doc1"]})
        self.assertEqual(release_text(r, "en"), MESSAGES["en"]["withhold"])

    def test_pii_silence_and_guard(self):
        received = []
        def guard(text, intake, evidence, registry, today, generate):
            received.append(text)
            return record()
        class ASR:
            text = " "
            def transcribe(self, *_args, **_kwargs):
                return [SimpleNamespace(text=self.text)], None
        asr = ASR()
        p = Pilot(asr, guard, lambda _: None, [], {}, speech)
        self.assertTrue(private_number("123456-1234567"))
        self.assertFalse(private_number("D-2 visa"))
        for query in ("", "123456789"):
            asr.text = query
            self.assertEqual(p.turn("en", audio()), ("en", MESSAGES["en"]["repeat"]))
        self.assertEqual(received, [])
        asr.text = "D-2 visa"
        prompt, headers = p.process("en", audio())
        self.assertIn("D dash 2", prompt[1])
        self.assertEqual(received, [])
        proof = headers["X-Confirm"]
        self.assertEqual(p.process("en", audio(), proof)[0], ("en", "Verified sample."))
        self.assertEqual(received, ["D-2 visa"])

    def test_loopback_http_auth_and_turn(self):
        token = "a" * 32
        p = Pilot(speech=lambda _lang, _text: audio())
        server = ThreadingHTTPServer(("127.0.0.1", 0), handler(p, token))
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        url = "http://127.0.0.1:" + str(server.server_port)
        def request(path, body=None, authorized=True):
            headers = {"Authorization": "Bearer " + token} if authorized else {}
            if body is not None:
                headers["Content-Type"] = "audio/wav"
            return urlopen(Request(url + path, data=body, headers=headers), timeout=3)
        try:
            with self.assertRaises(HTTPError) as error:
                request("/menu", authorized=False)
            self.assertEqual(error.exception.code, 401)
            for lang in LANGS:
                with request("/turn/" + lang, audio()) as response:
                    self.assertEqual(response.headers.get_content_type(), "audio/wav")
                    self.assertEqual(response.read(), audio())
            with self.assertRaises(HTTPError) as error:
                request("/turn/en", b"bad audio")
            self.assertEqual(error.exception.code, 400)
            with self.assertRaises(HTTPError) as error:
                request("/turn/unknown", audio())
            self.assertEqual(error.exception.code, 404)
        finally:
            server.shutdown()
            server.server_close()
            thread.join(timeout=3)

    def test_agi_command_and_hangup(self):
        with patch("sys.stdin", io.StringIO("200 result=42\n")), patch("sys.stdout", io.StringIO()) as out:
            self.assertEqual(agi.command('STREAM FILE prompt "*"'), "42")
            self.assertEqual(out.getvalue(), 'STREAM FILE prompt "*"\n')
        for result in ("200 result=-1\n", "", "510 Invalid or unknown command\n"):
            with patch("sys.stdin", io.StringIO(result)), patch("sys.stdout", io.StringIO()):
                with self.assertRaises(agi.Hangup):
                    agi.command("RECORD FILE test wav # 15000")

    def test_bundle_rejects_review_fields_and_duplicate_ids(self):
        with tempfile.TemporaryDirectory() as root:
            p = Path(root) / "bundle.json"
            doc = {"id": "e", "title": "t", "text": "body"}
            p.write_text(json.dumps({"evidence": [doc]}))
            self.assertEqual(load_evidence(p), [doc])
            for items in ([doc, doc], [{**doc, "expected": "answer"}]):
                p.write_text(json.dumps({"evidence": items}))
                with self.assertRaises(ValueError):
                    load_evidence(p)

if __name__ == "__main__":
    unittest.main()
