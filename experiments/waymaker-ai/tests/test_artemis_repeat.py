from pathlib import Path
from tempfile import TemporaryDirectory
import json
import unittest

from artemis_research import repeat


class RepeatTests(unittest.TestCase):
    def test_same_recipe_is_still_not_a_run(self):
        report = repeat.preflight()
        self.assertEqual(report["splits"], {"train": 418, "validation": 41})
        self.assertFalse(report["training_executed"])
        self.assertFalse(report["adoption_evidence"])
        self.assertEqual(report["steps"], 20)

    def test_missing_repeat_does_not_borrow_seed13(self):
        report = repeat.compare()
        self.assertEqual(report["seed42_pair"], "incomplete")
        self.assertNotIn("m016_seed42", report["metrics"])
        self.assertIsNone(report["metrics"]["m015_seed42"]["raw_followed"])
        self.assertEqual(report["metrics"]["m016"]["raw_followed"], 0)

    def test_relabelled_history_does_not_count(self):
        with TemporaryDirectory() as directory:
            path = Path(directory)
            src = repeat.LEFT
            body = repeat.read(src / "summary.json")
            for field in ("preflight", "train_record", "adapter_reload"):
                body[field]["run_id"] = repeat.RUN
            body["train_record"]["dataset_name"] = "contract_v18_m016"
            (path / "summary.json").write_text(json.dumps(body))
            (path / "fake__results.json").write_text('{"scored_by":"synthetic_safety_gate_v31"}')
            with self.assertRaisesRegex(ValueError, "duplicate historical adapter"):
                repeat.validate_export(path)
            body["train_record"]["seed"] = 13
            (path / "summary.json").write_text(json.dumps(body))
            with self.assertRaisesRegex(ValueError, "registered"):
                repeat.validate_export(path)
