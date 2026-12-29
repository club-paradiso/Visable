import tempfile
from pathlib import Path
import unittest

from artemis_research import preservation as p


class RecoveryTests(unittest.TestCase):
    def test_physical_custody_requires_bytes(self):
        with tempfile.TemporaryDirectory() as temp:
            base = Path(temp)
            folder = base / "gemma4_e4b" / "smoke-fixture"
            folder.mkdir(parents=True)
            (folder / "MODEL_CARD.md").write_text("fixture")
            manifest = p.weights_store.pack(folder, folder)
            tar = folder / manifest["tar"]["name"]
            self.assertEqual(p.archive_state(None, manifest), "not_checked")
            self.assertEqual(p.archive_state(base, manifest), "verified")
            original = tar.read_bytes()
            tar.write_bytes(b"x" + original[1:])
            self.assertEqual(p.archive_state(base, manifest), "mismatch")
            self.assertEqual(tar.read_bytes(), b"x" + original[1:])
            tar.unlink()
            self.assertEqual(p.archive_state(base, manifest), "missing")
            tar.symlink_to(base / "elsewhere")
            self.assertEqual(p.archive_state(base, manifest), "invalid_path")
            manifest["tar"]["name"] = "../other.tar"
            self.assertEqual(p.archive_state(base, manifest), "invalid_path")

    def test_frozen_inputs_and_effective_splits(self):
        report = p.audit()
        self.assertFalse(report["grants_training_or_deployment"])
        self.assertEqual(report["direct_claude_sdk_imports"], [])
        self.assertEqual(len(report["adapters"]), 4)
        self.assertEqual({r["bytes_on_disk"] for r in report["adapters"].values()}, {"not_checked"})
        targets = report["targets"]
        self.assertTrue(targets["reuse_review_required"])
        self.assertEqual(targets["m016_origins"]["train"], {
            "agent_reference_provider_unknown": 304, "m015_injection": 60, "m016_injection": 54})
        self.assertEqual(targets["cleared_for_new_training"], 0)
