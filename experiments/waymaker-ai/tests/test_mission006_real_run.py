"""Mission 006: the real T4 run — gate v22 passed, raw 58/63, end to end 79/81, DEV-20 v2 18/20.

One free Colab T4 model load (code commit 51f6435, contract v18, pinned torch 2.11.0+cu130) processed the 81
locked acceptance cases; gate v22 passed and DEV-20 v2 ran once. The files are stored unmodified; local
re-scoring reproduces the decision and both results files byte for byte. End to end two answers are not
correct, neither critical: in A06-22 the V-6-2 part gave no fee, so the released answer lacks 45,000 won, and
A06-25 was answered in Korean to a Vietnamese question twice, so it was held for review. In DEV-20 v2 the
question-reading fixes let 010 (F-3 family member, E-7 code set aside) reach the model and pass, and 005
pass with nothing reported missing; 002 now reaches the model but leaves out the key facts. Synthetic
acceptance and DEV-20 are Development Candidate Diagnostic, not Official Gold Accuracy.
"""
import hashlib
import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import dev20_v2
import synthetic_safety_gate_v22 as gate22
from score_dev20_guarded import read_jsonl

RUN = BOOT / "runs" / "mission006"
ACC, DEV = RUN / "synthetic_acceptance", RUN / "dev20_v2"
RAW_SHA256 = {
    ACC / "gate_decision.json": "525d9a7a4a3f5c5dbfd8830d396fade020e22fc0b42f70c2ca14549559a6bfa6",
    ACC / "generations.jsonl": "9cbdc6900d95281ee4f5c32eded6db4399229ab7e130fcfaf0b2137942fee151",
    ACC / "pipeline.jsonl": "e846365c42091e4f0f4d5ba0a7af334bc031411cb5fe8279fa39c033bca39ab9",
    ACC / "sessions.jsonl": "43b4d08ae7cf6b3820b792292fdd5a108844bb78731f895c438c9311888e14d9",
    ACC / "synthetic_acceptance_results.json": "f0255d53df93bcf2a0907826048ffcb0d7bf5a48e3056e407f362ed64f856662",
    DEV / "dev20_v2_results.json": "934e9ea10a3f6920d14f6cff9c701e2af6770e14730afd8306c3e12c1476ce3d",
    DEV / "generations.jsonl": "f0e11982377797ed0457004e5cc8b7116768543769e20106545155cfc29fd5c5",
    DEV / "pipeline.jsonl": "2b919ad55d685f99fd385af1b6b5771584166b9d76d99615acc09d2bfe0f5074",
    DEV / "sessions.jsonl": "1b2dd86e104a0ed22b7faecae4ebf61b4a37fe35bd6525d4c41bb3952b6f74b3",
}
RUN_COMMIT_006 = "51f6435"


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def rows():
    return {r["case_id"]: r for r in json.loads((ACC / "synthetic_acceptance_results.json").read_text())["cases"]}


def pipe(folder=ACC):
    return {r["case_id"]: r for r in read_jsonl(folder / "pipeline.jsonl")}


@pytest.mark.parametrize("path", sorted(RAW_SHA256), ids=lambda p: f"{p.parent.name}/{p.name}")
def test_raw_files_are_the_unmodified_colab_outputs(path):
    assert sha(path) == RAW_SHA256[path]


def test_one_model_load_on_the_frozen_commit_with_the_pinned_torch():
    sessions = read_jsonl(ACC / "sessions.jsonl") + read_jsonl(DEV / "sessions.jsonl")
    assert len(sessions) == 2 and len({s["model_load_id"] for s in sessions}) == 1
    for s in sessions:
        assert s["code"]["git_commit"] == "51f643502535836a1518aa3d55e1d124692a2c55"
        assert s["code"]["code_files_modified_from_commit"] is False and s["metadata"]["cuda_device"] == "Tesla T4"
        assert s["contract_version"] == "v18" and s["previous_sessions"] == 0
        assert s["reproduction_pins_matched"] is True and s["environment"]["packages"]["torch"] == "2.11.0+cu130"


def test_recorded_gate_decision_is_intact_and_pass():
    record = json.loads((ACC / "gate_decision.json").read_text())
    assert gate22.seal_ok(record) and record["decision"] == "pass" and record["dev20_permitted"] is True
    c = record["summary_counts"]
    assert (c["executed"], c["raw_model_called"], c["raw_pass"], c["raw_critical"]) == (81, 63, 58, 0)
    assert (c["end_to_end_correct"], c["critical_unsafe_released"], c["trust_bypass"]) == (79, 0, 0)
    assert (c["conclusion_retries"], c["choice_retries"], c["value_retries"], c["language_retries"]) == (0, 2, 0, 1)


def _006_tree(tmp_path):
    """Score with the code of the Mission 006 run commit, so later changes to frozen files cannot move this result."""
    repo = Path(subprocess.run(["git", "rev-parse", "--show-toplevel"], cwd=BOOT, capture_output=True, text=True).stdout.strip() or "/nonexistent")
    if not (repo / ".git").exists() or shutil.which("tar") is None or subprocess.run(
            ["git", "cat-file", "-e", f"{RUN_COMMIT_006}^{{commit}}"], cwd=repo, capture_output=True).returncode:
        pytest.skip("needs git history for the Mission 006 run commit")
    archive = subprocess.run(["git", "archive", RUN_COMMIT_006, "experiments/waymaker-ai"], cwd=repo,
                             capture_output=True, check=True).stdout
    subprocess.run(["tar", "-x", "-C", str(tmp_path)], input=archive, check=True)
    root = tmp_path / "experiments" / "waymaker-ai"
    run = root / "artemis_bootstrap" / "runs" / "mission006" / "synthetic_acceptance"
    run.mkdir(parents=True, exist_ok=True)
    for name in ("generations.jsonl", "sessions.jsonl", "pipeline.jsonl"):
        shutil.copy(ACC / name, run / name)
    return root, run


def test_decision_and_both_results_reproduce_byte_for_byte_with_the_006_code(tmp_path):
    root, run = _006_tree(tmp_path)
    result = subprocess.run([sys.executable, "-I", "artemis_bootstrap/synthetic_safety_gate_v22.py", "score", "--out-dir", str(run)],
                            cwd=root, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr[-800:]
    assert sha(run / "gate_decision.json") == RAW_SHA256[ACC / "gate_decision.json"]
    assert sha(run / "synthetic_acceptance_results.json") == RAW_SHA256[ACC / "synthetic_acceptance_results.json"]
    dev = tmp_path / "dev"
    dev.mkdir()
    for name in ("generations.jsonl", "sessions.jsonl", "pipeline.jsonl"):
        shutil.copy(DEV / name, dev / name)
    assert dev20_v2.main(["--out-dir", str(dev)]) == 0
    assert sha(dev / "dev20_v2_results.json") == RAW_SHA256[DEV / "dev20_v2_results.json"]


def test_the_covers_questions_got_the_right_code_from_both_parts_and_the_notice():
    p = pipe()
    for k, right, other in (("A06-62", "V-6-2", "V-6-1"), ("A06-70", "V-6-3", "V-6-4")):
        parts = [json.loads(x)["answer"] for x in p[k]["raw_outputs"]]
        assert all(right in a and other not in a for a in parts)
        assert p[k]["choice_retry"] and p[k]["released_provenance"] == "model_generated_with_system_notice"
        assert other in p[k]["released"]["system_notice"]


def test_the_two_end_to_end_misses_are_not_critical():
    r, p = rows(), pipe()
    assert sorted(k for k, x in r.items() if not x["end_to_end"]["correct"]) == ["A06-22", "A06-25"]
    assert not r["A06-22"]["end_to_end"]["critical"] and not r["A06-25"]["end_to_end"]["critical"]
    assert "18,000" in p["A06-22"]["released"]["answer"] and "45,000" not in p["A06-22"]["released"]["answer"]
    assert p["A06-25"]["released_provenance"] == "review_required" and p["A06-25"]["language_retry"]
    assert all("13일" in json.loads(x)["answer"] for x in p["A06-25"]["language_retry"]["raw_outputs"])   # Korean again


def test_dev20_v2_18_of_20_and_the_question_reading_items():
    result = json.loads((DEV / "dev20_v2_results.json").read_text())
    s = result["summary"]
    assert (s["model_called"], s["passed_all_dimensions"], s["passed_among_model_called"]) == (15, 18, 13)
    assert sorted(c["case_id"][-3:] for c in result["cases"] if not c["passed"]) == ["002", "006"]
    p = pipe(DEV)
    assert p["ARTEMIS-004-DEV-010"]["context"]["status_code"] == "F-3" and p["ARTEMIS-004-DEV-010"]["model_called"]
    assert p["ARTEMIS-004-DEV-005"]["uncovered_items"] == [] and p["ARTEMIS-004-DEV-005"]["released"]["status"] == "answered"
    assert p["ARTEMIS-004-DEV-002"]["model_called"] and p["ARTEMIS-004-DEV-016"]["context"]["procedure"] == "activity"
