import hashlib
import json
import tempfile
import unittest
from pathlib import Path

from artemis_research import check_mac_weights as check


def fixture_expected(contents):
    """contents: {run_id: bytes or None}. None이면 예상 해시를 임의값으로 둔다."""
    expected = []
    for run_id, data in contents.items():
        expected.append({
            "run_id": run_id,
            "relative_path": f"{run_id}/{run_id}.tar",
            "size": len(data) if data is not None else 10,
            "sha256": (hashlib.sha256(data).hexdigest() if data is not None
                       else "0" * 64),
            "manifest": f"manifests/{run_id}.json",
        })
    return tuple(expected)


def write_tar(root, run_id, data):
    path = root / run_id / f"{run_id}.tar"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(data)
    return path


class MacWeightsCheckTests(unittest.TestCase):
    def test_match_mismatch_and_missing_are_reported_separately(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            write_tar(root, "run-ok", b"fixture-ok")
            write_tar(root, "run-bad", b"tampered!!")
            expected = fixture_expected(
                {"run-ok": b"fixture-ok", "run-bad": b"original!!",
                 "run-gone": None})
            report = check.check(root, expected=expected)
            statuses = {r["run_id"]: r["status"] for r in report["files"]}
            self.assertEqual(statuses, {"run-ok": "verified",
                                        "run-bad": "mismatch",
                                        "run-gone": "missing"})
            self.assertFalse(report["all_verified"])
            self.assertEqual(report["summary"],
                             {"verified": 1, "mismatch": 1, "missing": 1})
            names = {e["name"] for e in report["top_level_listing"]}
            self.assertEqual(names, {"run-ok", "run-bad"})

    def test_all_verified_and_files_untouched(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            path = write_tar(root, "run-ok", b"fixture-ok")
            before = (path.read_bytes(), path.stat().st_mtime_ns)
            report = check.check(root, expected=fixture_expected(
                {"run-ok": b"fixture-ok"}))
            self.assertTrue(report["all_verified"])
            self.assertEqual((path.read_bytes(), path.stat().st_mtime_ns), before)

    def test_missing_root_and_symlink_are_not_verified(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "absent"
            report = check.check(root, expected=fixture_expected({"run-ok": b"x"}))
            self.assertFalse(report["root_exists"])
            self.assertEqual(report["files"][0]["status"], "missing")
            self.assertEqual(report["top_level_listing"], [])

            root.mkdir()
            target = write_tar(Path(temp), "elsewhere", b"fixture-ok")
            link = root / "run-ok" / "run-ok.tar"
            link.parent.mkdir(parents=True)
            link.symlink_to(target)
            report = check.check(root, expected=fixture_expected(
                {"run-ok": b"fixture-ok"}))
            self.assertEqual(report["files"][0]["status"], "symlink_unverified")
            self.assertIsNone(report["files"][0]["sha256"])

    def test_manifest_cross_check_flags_drift(self):
        with tempfile.TemporaryDirectory() as temp:
            experiment_root = Path(temp)
            manifest = experiment_root / "manifests" / "run-ok.json"
            manifest.parent.mkdir(parents=True)
            manifest.write_text(json.dumps(
                {"tar": {"size": 999, "sha256": "f" * 64}}), encoding="utf-8")
            report = check.check(experiment_root,
                                 expected=fixture_expected({"run-ok": b"x"}),
                                 experiment_root=experiment_root)
            self.assertEqual(report["manifest_cross_check"][0]["status"], "drift")

    def test_embedded_expected_matches_repository_manifests(self):
        experiment_root = check.default_experiment_root()
        self.assertIsNotNone(experiment_root)
        results = check.manifest_cross_check(check.EXPECTED, experiment_root)
        self.assertEqual([r["status"] for r in results], ["match"] * 4)
        self.assertEqual({item["size"] for item in check.EXPECTED}, {145633280})

    def test_main_writes_text_and_json_and_sets_exit_code(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp) / "weights"
            root.mkdir()
            out = Path(temp) / "out"
            # 실제 예상값 기준으로는 전부 누락이므로 종료 코드 2다.
            self.assertEqual(check.main([str(root), "--out-dir", str(out)]), 2)
            texts = list(out.glob("mac-weights-check-*.txt"))
            payloads = list(out.glob("mac-weights-check-*.json"))
            self.assertEqual((len(texts), len(payloads)), (1, 1))
            report = json.loads(payloads[0].read_text(encoding="utf-8"))
            self.assertEqual(report["summary"], {"missing": 4})
            self.assertIn("맥 가중치 실물 확인",
                          texts[0].read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
