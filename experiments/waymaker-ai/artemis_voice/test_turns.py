"""Local transport tests. AGI is scripted, no connection to a PBX."""
import io
import json
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from urllib.request import Request, urlopen

import agi
import phone_bench as bench
from test_voice import audio, speech, record
from voice import Pilot, MESSAGES, handler, wav_bytes, release_text


class ASR:
    text = "D-2 extension"
    probability = 0

    def transcribe(self, *_args, **_kwargs):
        return [SimpleNamespace(text=self.text, no_speech_prob=self.probability)], None


class TestTurns(unittest.TestCase):
    def setUp(self):
        self.asr = ASR()
        self.received = []
        def guard(text, *_args):
            self.received.append(text)
            return record()
        self.p = Pilot(self.asr, guard, lambda _: None, [], {}, speech)

    def test_confirmation_binding_and_veto(self):
        _, headers = self.p.process("en", audio())
        proof = headers["X-Confirm"]
        self.assertNotIn("D-2", proof)
        for lang, blob in [("vi", audio()), ("en", wav_bytes(b"\0"*8000))]:
            self.assertEqual(self.p.process(lang, blob, proof)[0][1], MESSAGES[lang]["repeat"])
        with patch("voice.time.monotonic", return_value=int(proof.split(".")[0])+90):
            self.assertEqual(self.p.process("en", audio(), proof)[0][1], MESSAGES["en"]["repeat"])
        self.asr.text = "D-4 extension"
        self.p.process("en", audio(), proof)
        self.assertFalse(self.received)
        self.asr.text = "D-2 extension"
        self.assertEqual(self.p.process("en", audio(), proof)[0][1], "Verified sample.")
        self.assertEqual(self.received, [self.asr.text])
        self.assertNotIn(self.asr.text, json.dumps(self.p.health()))

    def test_omitted_identifier_and_control(self):
        self.asr.text = "extend my visa"
        self.p.guard = lambda *_: record(released=dict(status="answered", citations=["doc1"], answer="D-2 test"))
        self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["withhold"])
        self.assertEqual(self.p.health()["counters"]["identifier_veto"], 1)
        for text in ("D-2 D-4", "D two appeal", "디 투", "D2", "trục xuất"):
            self.asr.text = text
            self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["withhold"])
        self.asr.probability = .9
        self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["repeat"])
        self.assertEqual(release_text(record(released_provenance="system_clarification"), "en"), MESSAGES["en"]["withhold"])

    def test_detected_language_must_agree(self):
        self.p.detect = True
        for lang, probability in [("vi", .99), ("en", .45), ("ru", .99)]:
            def recognize(*args, **kwargs):
                self.assertIsNone(kwargs["language"])
                return [], SimpleNamespace(language=lang, language_probability=probability)
            self.asr.transcribe = recognize
            self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["repeat"])
        self.assertEqual(self.p.health()["counters"]["language_uncertain"], 3)
        self.assertFalse(self.received)

    def test_cache_and_busy(self):
        self.p.busy.acquire()
        try:
            self.assertEqual(self.p.turn("en", audio())[1], MESSAGES["en"]["withhold"])
            self.assertEqual(self.p.health()["counters"]["busy"], 1)
        finally:
            self.p.busy.release()
        self.assertEqual(set(self.p.cache), {("en", "withhold")})

    def test_playback_and_readback(self):
        with patch("agi.command", side_effect=["57", "57", "35"]) as call:
            self.assertEqual(agi.playback(Path("prompt.wav")), "35")
            self.assertEqual(call.call_count, 3)
        with patch("agi.command", side_effect=["0", "49"]) as call:
            self.assertEqual(agi.confirm(Path("prompt.wav")), "49")
            self.assertEqual(call.call_args.args[0], "WAIT FOR DIGIT 6000")

    def test_local_http_and_scripted_agi(self):
        self.p.speech = lambda *_: audio()
        token = "z"*32
        with ThreadingHTTPServer(("127.0.0.1", 0), handler(self.p, token)) as server, tempfile.TemporaryDirectory() as tmp:
            worker = threading.Thread(target=server.serve_forever, daemon=True)
            worker.start()
            base = "http://127.0.0.1:" + str(server.server_port)
            make_dir = tempfile.TemporaryDirectory
            def scripted(cmd):
                if cmd.startswith("GET DATA"):
                    return "2"
                if cmd.startswith("RECORD FILE"):
                    Path(cmd.split()[2]+".wav").write_bytes(audio())
                    return "35"
                if '"*12"' in cmd:
                    return "49"
                if '"*#9"' in cmd:
                    return "42"
                return "0"
            try:
                with (patch.object(agi, "SERVER", base), patch("agi.command", side_effect=scripted),
                      patch("agi.signal.signal"), patch("sys.stdin", io.StringIO("agi_extension: 7000\n\n")),
                      patch.dict("os.environ", ARTEMIS_VOICE_TOKEN=token),
                      patch("agi.tempfile.TemporaryDirectory", side_effect=lambda **kw: make_dir(dir=tmp))):
                    agi.run()
                self.assertFalse(list(Path(tmp).iterdir()))
                self.assertEqual(self.received, ["D-2 extension"])
                with urlopen(Request(base+"/health", headers={"Authorization": "Bearer "+token}), timeout=3) as resp:
                    health = json.load(resp)
                self.assertEqual(health["counters"]["released"], 1)
                self.assertNotIn("D-2", str(health))
            finally:
                server.shutdown()
                worker.join()

    def test_cer_and_identifier(self):
        self.assertEqual(bench.distance("abc", "ax"), 2)
        self.assertTrue(bench.exact_code("D-2 비자", "D-2"))
        for phrase in ("D-2-1", "D-20", "D two", "D-2 D-4", "D2"):
            self.assertFalse(bench.exact_code(phrase, "D-2"))
