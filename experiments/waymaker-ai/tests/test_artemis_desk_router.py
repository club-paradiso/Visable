"""M026 desk_router coverage. The benchmark itself needs sklearn; the
provenance gate must fail closed without it."""
from importlib.util import find_spec
import math
import unittest
from unittest import mock

from artemis_research import desk_router


class DeskRouterTests(unittest.TestCase):
    def test_invalid_provenance_fails_closed(self):
        with mock.patch.object(desk_router.data, "check", return_value=["train.jsonl"]):
            with self.assertRaisesRegex(ValueError, "invalid provenance"):
                desk_router.benchmark()

    @unittest.skipUnless(find_spec("sklearn"), "optional sklearn dependency unavailable")
    def test_benchmark_report_shape_and_recorded_counts(self):
        report = desk_router.benchmark()
        self.assertEqual(report["run"], "cpu-desk-intent-v1-42")
        self.assertFalse(report["independent"])
        self.assertFalse(report["generator"])
        self.assertEqual({split: row["n"] for split, row in report["splits"].items()},
                         {"train": 180, "validation": 30, "test": 30})
        for row in report["splits"].values():
            # Recorded M026 result: every fictional desk question classified.
            self.assertEqual(row["correct"], row["n"])
            self.assertEqual(sum(row["by_language"].values()), row["correct"])
            self.assertEqual(set(row["by_language"]), {"ko", "en", "vi"})
            self.assertTrue(math.isfinite(row["log_loss"]) and row["log_loss"] >= 0)
