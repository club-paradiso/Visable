"""Synthetic-only bench diagnostics: categories and gate counts, no audio I/O."""
import unittest
from types import SimpleNamespace

import phone_bench as bench
from voice import wav_bytes


class TranscriptCategoryTests(unittest.TestCase):
    def test_categories(self):
        cases = [
            ("I want to extend my D-2 visa", "D-2", "exact_code"),
            ("I want to extend my F-4 visa", "D-2", "wrong_code"),
            ("D-2 or F-4", None, "multiple_codes"),
            ("I want to extend my D two visa", "D-2", "spoken_number_only"),
            ("디 투 비자를 연장하고 싶습니다", "D-2", "spoken_number_only"),
            ("How much is the extension fee", None, "no_code"),
            ("D-2", None, "wrong_code"),  # a code where none was spoken is not exact
            ("", "D-2", "empty"),
            (None, "D-2", "empty"),
        ]
        for text, expected, category in cases:
            self.assertEqual(bench.classify_transcript(text, expected), category, text)

    def test_matrix_shape_and_controls(self):
        for lang, rows in bench.MATRIX.items():
            self.assertEqual(len(rows), 6, lang)
            topics = [topic for _, _, topic in rows]
            self.assertEqual(topics.count("no_code"), 2, lang)
            self.assertEqual(topics.count("multiple_codes"), 1, lang)
            for _, expected, topic in rows:
                if topic in ("no_code", "multiple_codes"):
                    self.assertIsNone(expected, lang)
                else:
                    self.assertIn(expected, ("D-2", "F-4", "E-7"), lang)


class GateStatsTests(unittest.TestCase):
    def test_gate_delta_counts_only_known_counters(self):
        before = {"confirmations": 1, "requests": 3}
        after = {"confirmations": 2, "requests": 4, "withhold": 1, "processing_ms": 9}
        self.assertEqual(bench.gate_delta(before, after),
                         {"confirmations": 1, "withhold": 1})

    def test_audit_turn_aggregates_gate_without_releasing(self):
        from collections import Counter
        row = Counter()
        parts = [SimpleNamespace(text="I want to extend my D-2 visa",
                                 avg_logprob=0.0, no_speech_prob=0.0)]
        bench.audit_turn(parts, SimpleNamespace(), wav_bytes(b"\0" * 1600), "en", row)
        self.assertEqual(row["samples"], 1)
        self.assertEqual(row["confirmation"], 1)
        self.assertEqual(row["gate_confirmations"], 1)
        self.assertEqual(row["released"], 0)
        self.assertEqual(row["passed_to_guard"], 0)
        self.assertFalse(any("D-2" in str(key) for key in row))


if __name__ == "__main__":
    unittest.main()
