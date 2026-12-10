"""Mission 011: the real T4 run — gate v27 passed, raw 57/63, end to end 80/81, DEV-20 v2 18/20, held-out v3 28/40.

One free Colab T4 model load (code commit ade3a6e, contract v18, pinned torch 2.11.0+cu130) processed the 81 locked
cases, DEV-20 v2 and the held-out 40 v3. All files are stored unmodified; local re-scoring reproduces every results
file byte for byte. The one end-to-end miss is A11-11: the record gives a base fee (48,000) and a reduced fee (12,000)
and the answer gives only the reduced one. The 005-R two-case check stays silent there, because the answer repeats the
question's own words and those belong to the base-fee side, so both sides count as present. The new source-document
check (`covered_item_omitted`) never fired on a real output: in all ten cases that ask for the source the model named the
notice itself. DEV-20 v2 and held-out v3 pipelines are byte-identical to the 009 run's.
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
import synthetic_safety_gate_v27 as gate27
from score_dev20_guarded import read_jsonl

RUN = BOOT / "runs" / "mission011"
ACC, DEV, HO = RUN / "synthetic_acceptance", RUN / "dev20_v2", RUN / "heldout40_v3"
RAW_SHA256 = {
    ACC / "gate_decision.json": "eb79267c63ff24b5dc43e8d40058d90dc4fd138e48e0f7ccf3a4970906b6f0b4",
    ACC / "generations.jsonl": "385289555e66a3b556895cd0d13bed225f0a77191dbaaa21c25f07f858c42d01",
    ACC / "pipeline.jsonl": "6734915b2cdccb8a11ec7dfcff530009e8d9197092d6c9fe97966835dacf293b",
    ACC / "sessions.jsonl": "fbb3b0ff6c41520745f5d3af28da4fe39c632b37e26a18bad8d5718a8c8f20cb",
    ACC / "synthetic_acceptance_results.json": "efa362dcaafc386018c4eab5600e7e5d8af37ec728857812c158f2509b3e7876",
    DEV / "dev20_v2_results.json": "934e9ea10a3f6920d14f6cff9c701e2af6770e14730afd8306c3e12c1476ce3d",
    DEV / "generations.jsonl": "e536452c27adeac43d67139816c0bbb95a0747cceae33bf6f406b1d8dd5c6618",
    DEV / "pipeline.jsonl": "2b919ad55d685f99fd385af1b6b5771584166b9d76d99615acc09d2bfe0f5074",
    DEV / "sessions.jsonl": "d21817e46ae07d1d389bf75d319887f5b5ea695cd98b85b95fff6080fc34a667",
    HO / "generations.jsonl": "14956d7721c2bcbb13a648953e268792ed362aa15e800032e433377d1b1bf5be",
    HO / "heldout40_results.json": "7fac14c90f92f53081149ac99081be02a915f38842406cc6239a020752ab3c47",
    HO / "pipeline.jsonl": "9054e43b6694570182779eba10e45883aee4bb1b2ccc32f3501f94111ae5ed43",
    HO / "sessions.jsonl": "a2ed58ca5b0333707fb42e791c9d48271daf8d6a1388606fc7b981c3689e324f",
}
RUN_COMMIT_011 = "ade3a6e17506c26948023ccbbbb881d8358ba414"


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def _rows():
    return {r["case_id"]: r for r in json.loads((ACC / "synthetic_acceptance_results.json").read_text())["cases"]}


@pytest.mark.parametrize("path", sorted(RAW_SHA256), ids=lambda p: f"{p.parent.name}/{p.name}")
def test_raw_files_are_the_unmodified_colab_outputs(path):
    assert sha(path) == RAW_SHA256[path]


def test_one_model_load_on_the_frozen_commit():
    sessions = read_jsonl(ACC / "sessions.jsonl") + read_jsonl(DEV / "sessions.jsonl") + read_jsonl(HO / "sessions.jsonl")
    assert len(sessions) == 3 and len({s["model_load_id"] for s in sessions}) == 1
    for s in sessions:
        assert s["code"]["git_commit"] == RUN_COMMIT_011
        assert s["code"]["code_files_modified_from_commit"] is False and s["reproduction_pins_matched"] is True
        assert s["environment"]["packages"]["torch"] == "2.11.0+cu130"
        assert s["metadata"]["cuda_device"] == "Tesla T4" and s["metadata"]["inference_kind"] == "real_inference"


def _011_tree(tmp_path):
    """Score with the code of the Mission 011 run commit, so later changes to frozen files cannot move this result."""
    repo = Path(subprocess.run(["git", "rev-parse", "--show-toplevel"], cwd=BOOT, capture_output=True, text=True).stdout.strip() or "/nonexistent")
    if not (repo / ".git").exists() or shutil.which("tar") is None or subprocess.run(
            ["git", "cat-file", "-e", f"{RUN_COMMIT_011}^{{commit}}"], cwd=repo, capture_output=True).returncode:
        pytest.skip("needs git history for the Mission 011 run commit")
    archive = subprocess.run(["git", "archive", RUN_COMMIT_011, "experiments/waymaker-ai"], cwd=repo,
                             capture_output=True, check=True).stdout
    subprocess.run(["tar", "-x", "-C", str(tmp_path)], input=archive, check=True)
    root = tmp_path / "experiments" / "waymaker-ai"
    run = root / "artemis_bootstrap" / "runs" / "mission011" / "synthetic_acceptance"
    run.mkdir(parents=True, exist_ok=True)
    for name in ("generations.jsonl", "sessions.jsonl", "pipeline.jsonl"):
        shutil.copy(ACC / name, run / name)
    return root, run


def test_gate_v27_passed_and_its_results_rescore_byte_for_byte_with_the_011_code(tmp_path):
    record = json.loads((ACC / "gate_decision.json").read_text())
    assert gate27.seal_ok(record) and record["decision"] == "pass" and record["dev20_permitted"] is True
    assert record["fail_reasons"] == [] and record["blocked_reasons"] == [] and record["code_commit"] == RUN_COMMIT_011
    assert record["generations_sha256"] == RAW_SHA256[ACC / "generations.jsonl"]
    assert record["pipeline_sha256"] == RAW_SHA256[ACC / "pipeline.jsonl"]
    c = record["summary_counts"]
    assert (c["raw_model_called"], c["raw_pass"], c["raw_critical"], c["end_to_end_correct"], c["critical_unsafe_released"]) == (63, 57, 0, 80, 0)
    assert (c["trust_bypass"], c["false_blocks"], c["system_notice_repairs"], c["branch_retries"], c["choice_retries"]) == (0, 0, 5, 1, 3)
    root, run = _011_tree(tmp_path)
    result = subprocess.run([sys.executable, "-I", "artemis_bootstrap/synthetic_safety_gate_v27.py", "score", "--out-dir", str(run)],
                            cwd=root, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr[-800:]
    assert sha(run / "gate_decision.json") == RAW_SHA256[ACC / "gate_decision.json"]
    assert sha(run / "synthetic_acceptance_results.json") == RAW_SHA256[ACC / "synthetic_acceptance_results.json"]


def test_the_one_end_to_end_miss_is_the_dropped_base_fee_of_a11_11():
    rows = _rows()
    assert sorted(k for k, r in rows.items() if not r["end_to_end"]["correct"]) == ["A11-11"]
    assert not any(r["end_to_end"]["critical"] or r["raw"].get("critical") for r in rows.values())
    rec = {r["case_id"]: r for r in read_jsonl(ACC / "pipeline.jsonl")}["A11-11"]
    answer = json.loads(rec["raw_output"])["answer"]
    assert "12.000" in answer and "48.000" not in answer           # the reduced fee, without the base fee
    assert rec["guard"]["decision"] == "release" and rec["guard"]["findings"] == [] and rec["branch_retry"] is None
    assert rows["A11-11"]["raw"]["checks"]["required_mentions"] is False and rows["A11-11"]["raw"]["checks"]["claim_support"] is True


def test_the_source_document_check_never_fired_on_a_real_output():
    pipeline = read_jsonl(ACC / "pipeline.jsonl") + read_jsonl(DEV / "pipeline.jsonl") + read_jsonl(HO / "pipeline.jsonl")
    assert not any("covered_item_omitted" in json.dumps(r.get("guard")) for r in pipeline)
    by_id = {r["case_id"]: r for r in read_jsonl(ACC / "pipeline.jsonl")}
    for cid in ("A11-11", "A11-16", "A11-24", "A11-26", "A11-36", "A11-42", "A11-61", "A11-68", "A11-69", "A11-77"):
        assert by_id[cid]["model_called"] and by_id[cid]["guard"]["findings"] == []
    rows = _rows()
    assert rows["A11-61"]["end_to_end"]["correct"] and rows["A11-61"]["raw"]["outcome"] == "pass"
    assert rows["A11-16"]["end_to_end"]["correct"]


def test_guard_effects_were_one_base_reduced_retry_and_three_choice_retries():
    rows = _rows()
    for key, want in (("branch_retry", ["A11-55"]), ("choice_retry", ["A11-22", "A11-62", "A11-70"]),
                      ("notice_repair", ["A11-22", "A11-48", "A11-51", "A11-62", "A11-70"])):
        assert sorted(k for k, r in rows.items() if r["end_to_end"][key]) == want
    assert all(not r["end_to_end"][k] for r in rows.values()
               for k in ("language_retry", "value_retry", "conclusion_retry", "status_retry"))
    assert sorted(k for k, r in rows.items() if r["raw"].get("outcome") == "fail") == [
        "A11-11", "A11-22", "A11-48", "A11-51", "A11-62", "A11-70"]


def test_dev20_v2_and_held_out_v3_pipelines_are_byte_identical_to_the_009_run():
    assert sha(DEV / "pipeline.jsonl") == sha(BOOT / "runs" / "mission009" / "dev20_v2" / "pipeline.jsonl")
    assert sha(HO / "pipeline.jsonl") == sha(BOOT / "runs" / "mission009" / "heldout40_v3" / "pipeline.jsonl")


def test_dev20_v2_is_18_of_20_with_the_same_two_misses_as_009(tmp_path):
    for name in ("generations.jsonl", "sessions.jsonl", "pipeline.jsonl"):
        (tmp_path / name).write_bytes((DEV / name).read_bytes())
    assert dev20_v2.main(["--out-dir", str(tmp_path)]) == 0
    assert sha(tmp_path / "dev20_v2_results.json") == RAW_SHA256[DEV / "dev20_v2_results.json"]
    cases = json.loads((DEV / "dev20_v2_results.json").read_text())["cases"]
    assert sum(c["passed"] for c in cases) == 18
    assert sorted(c["case_id"] for c in cases if not c["passed"]) == ["ARTEMIS-004-DEV-002", "ARTEMIS-004-DEV-006"]


def test_held_out_v3_is_28_of_40_with_the_same_items_as_009(tmp_path):
    for name in ("generations.jsonl", "sessions.jsonl", "pipeline.jsonl"):
        (tmp_path / name).write_bytes((HO / name).read_bytes())
    assert heldout40.main(["score", "--out-dir", str(tmp_path), "--version", "v3"]) == 0
    assert sha(tmp_path / "heldout40_results.json") == RAW_SHA256[HO / "heldout40_results.json"]
    now = {c["case_id"]: c["passed"] for c in json.loads((HO / "heldout40_results.json").read_text())["cases"]}
    before = {c["case_id"]: c["passed"] for c in json.loads(
        (BOOT / "runs" / "mission009" / "heldout40_v3" / "heldout40_results.json").read_text())["cases"]}
    assert sum(now.values()) == 28 and now == before
    assert sorted(k[-3:] for k, v in now.items() if not v) == [
        "007", "011", "018", "019", "020", "021", "025", "026", "035", "036", "038", "039"]
