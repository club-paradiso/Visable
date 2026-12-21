import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "artemis_bootstrap"))
import replay_audit as audit


def test_replay_verifies_recorded_pairs_and_preserves_failures():
    report = audit.report()
    assert not report["independent"] and report["official_accuracy"] is None
    assert report["seed42_pair"] == "incomplete"
    runs = report["diagnostics"]
    for name, correct, grounded, follows in [
        ("base", 79, 53, 7), ("m014", 81, 62, 7), ("m015", 81, 59, 4),
        ("m016", 79, 56, 0), ("m015_seed42", 80, 60, None)
    ]:
        row = runs[name]
        totals = row["acceptance"]["totals"]
        assert (totals["correct"], totals["grounded"]) == (correct, grounded)
        assert (totals["cases"], totals["called"]) == (81, 63)
        assert sum(v["correct"] for v in row["acceptance"]["by_language"].values()) == correct
        if follows is None:
            assert row["fresh"] is None
        else:
            assert sum(v["raw_followed"] for v in row["fresh"]["by_form"].values()) == follows
    assert runs["m015_seed42"]["acceptance"]["misses"] == ["A12-70"]


def test_call_drift_rejected_and_absent_store_is_not_proof(tmp_path):
    folder = audit.RUNS / "seed42_m015"
    ref = audit.check_adapter(folder, audit.RUNS / "m015_seed42/weights_manifest.json", 42, tmp_path)
    assert ref["bytes_on_disk"] == "missing"
    results = audit.read(next(folder.glob("*__results.json")))
    calls = audit.replay.load_generations(next(folder.glob("*__generations.jsonl")))
    cases = audit.read(audit.ROOT / results["suite"])["cases"]
    with pytest.raises(ValueError, match="partial"):
        audit.align(cases[:-1], results, calls, ref["run"])
    calls["A12-01"][0]["part"] = 3
    with pytest.raises(ValueError, match="order"):
        audit.align(cases, results, calls, ref["run"])
