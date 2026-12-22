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
