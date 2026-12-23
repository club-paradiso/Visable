import unittest
from artemis_research import readiness as r


class ReadinessTests(unittest.TestCase):
    def test_matching_totals_do_not_hide_regressions(self):
        result = r.transitions({"a": False, "b": True}, {"b": False, "a": True})
        self.assertEqual(result, dict(n=2, gained=["a"], lost=["b"], net=0))

    def test_swapping_called_cases_is_not_a_valid_pair(self):
        with self.assertRaisesRegex(ValueError, "unpaired"):
            r.pair({"a": (True, True), "b": (True, None)}, {"a": (True, None), "b": (True, True)})

    def test_frozen_comparison_stays_development_only(self):
        result = r.assess()
        self.assertFalse(result["training_executed"])
        self.assertFalse(result["adoption_evidence"])
        self.assertIsNone(result["official_accuracy"])
        self.assertIsNone(result["paired_m015_to_m016"]["seed42"])
        self.assertIn("seed42_pair_missing", result["findings"])
        self.assertIn("target_reuse_unresolved", result["findings"])
        self.assertIn("grounding_decline", result["findings"])
        self.assertEqual(result["paired_m015_to_m016"]["seed13"]["grounded"]["net"], -3)

    def test_recorded_runtime_judges_external_repeat_not_local_machine(self):
        import json, tempfile
        from pathlib import Path
        from artemis_research import repeat
        expected = {"python": "3.13.18", "torch": "2.11.0+cu130"}
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp)
            (folder / "summary.json").write_text(json.dumps({
                "versions": {"torch": "2.11.0+cu130"},
                "train_record": {"gpu": "Tesla T4", "versions": {"python": "3.13.18"}}}))
            self.assertEqual(repeat.recorded_runtime_issues(folder, expected), [])
            body = json.loads((folder / "summary.json").read_text())
            body["train_record"]["gpu"] = "A100"
            (folder / "summary.json").write_text(json.dumps(body))
            self.assertEqual(repeat.recorded_runtime_issues(folder, expected), ["Tesla T4"])
