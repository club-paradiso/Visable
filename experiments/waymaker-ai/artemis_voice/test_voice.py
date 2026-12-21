"""Dependency-free checks of the pilot's safety and audio boundaries."""
import io
import json
from pathlib import Path
import tempfile
from types import SimpleNamespace
import unittest
import wave
from voice import LANGS, MESSAGES, Pilot, load_evidence, private_number, release_text, validate_wav, wav_bytes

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
        self.assertEqual(p.turn("en", audio()), ("en", "Verified sample."))
        self.assertEqual(received, ["D-2 visa"])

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
