"""Deterministic transport test. Real ASR/TTS are separate optional diagnostics."""
import hashlib
from types import SimpleNamespace
import unittest

from artemis_research import recovery_call as lab


def sound(lang, text):
    pcm = hashlib.sha256((lang + text).encode()).digest() * 500
    return lab.voice.wav_bytes(pcm)


class RecoveryCallTests(unittest.TestCase):
    def test_no_identifier_cannot_inherit_a_menu_selection(self):
        asr = SimpleNamespace(transcribe=lambda *a, **kw: ([SimpleNamespace(text="")], None))
        for lang in lab.QUESTIONS:
            for topic in ("fee", "documents"):
                with self.subTest(lang=lang, topic=topic):
                    outcome = lab.trial(asr, lang, "mulaw", topic, speech=sound,
                                        channel=lambda clip, codec: clip)
                    self.assertEqual(outcome, "keypad_offered")

    def test_asr_error_cannot_count_as_recovery(self):
        with self.assertRaisesRegex(ValueError, "first-turn"):
            lab.trial(object(), "vi", "alaw", "documents", speech=sound,
                      channel=lambda clip, codec: clip)
