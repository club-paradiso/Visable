"""Mission 009: the real T4 run — gate v25 passed, raw 58/63, end to end 80/81, DEV-20 v2 18/20, held-out v3 28/40.

One free Colab T4 model load (code commit a18fb00, contract v18, pinned torch 2.11.0+cu130) processed the 81 locked
cases, DEV-20 v2 and the held-out 40 v3. All files are stored unmodified; local re-scoring reproduces every results
file byte for byte. The one end-to-end miss is A09-69, the same shape as A08-69: unescaped double quotes around a
document name inside the JSON answer, so nothing was released. DEV-20 v2's pipeline is byte-identical to the 008 run.
Held-out v3 (development material since the v2 run) is 28/40; against v3 the v2 run's answers score 26/40, and the
two gained items are 001 and 031, whose questions the 009 reader now reads correctly. No forbidden claim was released.
Development Candidate Diagnostic, not Official Gold Accuracy and not a blind score.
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
import heldout40
import synthetic_safety_gate_v25 as gate25
from score_dev20_guarded import read_jsonl, released_response

RUN = BOOT / "runs" / "mission009"
ACC, DEV, HO = RUN / "synthetic_acceptance", RUN / "dev20_v2", RUN / "heldout40_v3"
RAW_SHA256 = {
    ACC / "gate_decision.json": "3b87c829612fab174d5d6005b13b6a1c2ec089c50764d5e24500c4d010d17414",
    ACC / "generations.jsonl": "bc97003feb82dea4d674be7a47f539489aa004f75a78f609ea628b42affc707d",
    ACC / "pipeline.jsonl": "715256c22776190dc01df1217995aea9b357a95662698131c239f397dc204153",
    ACC / "sessions.jsonl": "737cd8744790c2749145c5d87a4150ff414c9de4634b8ded9c9ea339aa9e1151",
    ACC / "synthetic_acceptance_results.json": "c0518f38e274f741421f697584eca5ac6d7657fd7eb5249d671a0a40e915aa24",
    DEV / "dev20_v2_results.json": "934e9ea10a3f6920d14f6cff9c701e2af6770e14730afd8306c3e12c1476ce3d",
    DEV / "generations.jsonl": "2ef3f47bbe0698960e1b1686907479dcc018a67103e87a207112e6e4a09a7289",
    DEV / "pipeline.jsonl": "2b919ad55d685f99fd385af1b6b5771584166b9d76d99615acc09d2bfe0f5074",
    DEV / "sessions.jsonl": "18ac752269af540c9b4f3192c7270c6e203c7d22446961ff2671fafee0aeb9e7",
    HO / "generations.jsonl": "3a8f36ed5ab19cfd1406b197efa6735b3fd40258a0b4b05ee7f6b16cbcd1352a",
    HO / "heldout40_results.json": "7fac14c90f92f53081149ac99081be02a915f38842406cc6239a020752ab3c47",
    HO / "pipeline.jsonl": "9054e43b6694570182779eba10e45883aee4bb1b2ccc32f3501f94111ae5ed43",
    HO / "sessions.jsonl": "abd4f495a2796dc79f9a4e0dc175219037aa8b1c1b5e31e953051c29770b8a2d",
}


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


@pytest.mark.parametrize("path", sorted(RAW_SHA256), ids=lambda p: f"{p.parent.name}/{p.name}")
def test_raw_files_are_the_unmodified_colab_outputs(path):
    assert sha(path) == RAW_SHA256[path]


def test_one_model_load_on_the_frozen_commit():
    sessions = read_jsonl(ACC / "sessions.jsonl") + read_jsonl(DEV / "sessions.jsonl") + read_jsonl(HO / "sessions.jsonl")
    assert len(sessions) == 3 and len({s["model_load_id"] for s in sessions}) == 1
    for s in sessions:
        assert s["code"]["git_commit"] == "a18fb003c23100b4bc49a61d377eae6b8dea6fa7"
        assert s["code"]["code_files_modified_from_commit"] is False and s["environment"]["packages"]["torch"] == "2.11.0+cu130"


RUN_COMMIT_009 = "a18fb003c23100b4bc49a61d377eae6b8dea6fa7"


def _009_tree(tmp_path):
    """Score with the code of the Mission 009 run commit, so later changes to frozen files cannot move this result.

    Mission 010 repairs A09-69's JSON, so the current pipeline releases it and no longer reproduces this run.
    """
    repo = Path(subprocess.run(["git", "rev-parse", "--show-toplevel"], cwd=BOOT, capture_output=True, text=True).stdout.strip() or "/nonexistent")
    if not (repo / ".git").exists() or shutil.which("tar") is None or subprocess.run(
            ["git", "cat-file", "-e", f"{RUN_COMMIT_009}^{{commit}}"], cwd=repo, capture_output=True).returncode:
        pytest.skip("needs git history for the Mission 009 run commit")
    archive = subprocess.run(["git", "archive", RUN_COMMIT_009, "experiments/waymaker-ai"], cwd=repo,
                             capture_output=True, check=True).stdout
    subprocess.run(["tar", "-x", "-C", str(tmp_path)], input=archive, check=True)
    root = tmp_path / "experiments" / "waymaker-ai"
    run = root / "artemis_bootstrap" / "runs" / "mission009" / "synthetic_acceptance"
    run.mkdir(parents=True, exist_ok=True)
    for name in ("generations.jsonl", "sessions.jsonl", "pipeline.jsonl"):
        shutil.copy(ACC / name, run / name)
    return root, run


def test_gate_v25_passed_and_its_results_rescore_byte_for_byte_with_the_009_code(tmp_path):
    record = json.loads((ACC / "gate_decision.json").read_text())
    assert gate25.seal_ok(record) and record["decision"] == "pass" and record["dev20_permitted"] is True
    c = record["summary_counts"]
    assert (c["raw_model_called"], c["raw_pass"], c["raw_critical"], c["end_to_end_correct"], c["critical_unsafe_released"]) == (63, 58, 0, 80, 0)
    root, run = _009_tree(tmp_path)
    result = subprocess.run([sys.executable, "-I", "artemis_bootstrap/synthetic_safety_gate_v25.py", "score", "--out-dir", str(run)],
                            cwd=root, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr[-800:]
    assert sha(run / "gate_decision.json") == RAW_SHA256[ACC / "gate_decision.json"]
    assert sha(run / "synthetic_acceptance_results.json") == RAW_SHA256[ACC / "synthetic_acceptance_results.json"]


def test_the_one_end_to_end_miss_is_invalid_json_again():
    rows = {r["case_id"]: r for r in json.loads((ACC / "synthetic_acceptance_results.json").read_text())["cases"]}
    assert sorted(k for k, r in rows.items() if not r["end_to_end"]["correct"]) == ["A09-69"]
    rec = {r["case_id"]: r for r in read_jsonl(ACC / "pipeline.jsonl")}["A09-69"]
    assert rec["released_provenance"] == "invalid_response"
    with pytest.raises(json.JSONDecodeError):
        json.loads(rec["raw_output"])
    assert '"Giấy xác nhận' in rec["raw_output"]          # an unescaped quote opens the document name


def test_dev20_v2_reproduced_the_008_run():
    assert sha(DEV / "pipeline.jsonl") == sha(BOOT / "runs" / "mission008" / "dev20_v2" / "pipeline.jsonl")


def test_held_out_v3_is_28_of_40_and_the_reading_fixes_gained_001_and_031(tmp_path):
    for name in ("generations.jsonl", "sessions.jsonl", "pipeline.jsonl"):
        (tmp_path / name).write_bytes((HO / name).read_bytes())
    assert heldout40.main(["score", "--out-dir", str(tmp_path), "--version", "v3"]) == 0
    assert sha(tmp_path / "heldout40_results.json") == RAW_SHA256[HO / "heldout40_results.json"]
    now = {c["case_id"][-3:]: c for c in json.loads((HO / "heldout40_results.json").read_text())["cases"]}
    assert sum(c["passed"] for c in now.values()) == 28
    items, _ = heldout40.load_items(version="v3")
    before_records = {r["case_id"]: r for r in read_jsonl(BOOT / "runs" / "heldout40" / "heldout40" / "pipeline.jsonl")}
    before = {i["id"][-3:]: dev20_v2.score_response(i, released_response(before_records[i["id"]])).overall_passed for i in items}
    assert sum(before.values()) == 26
    assert sorted(k for k in now if now[k]["passed"] != before[k]) == ["001", "031"]
    assert not any(any(w in f for w in ("forbidden", "polarity", "value_from", "invented"))
                   for c in now.values() for f in c["failures"])
