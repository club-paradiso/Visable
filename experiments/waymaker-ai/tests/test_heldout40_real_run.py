"""Held-out 40: the real T4 run — gate v24 passed again, DEV-20 v2 18/20, held-out 40 v2 21/40 (recorded).

One free Colab T4 model load (code commit ea8f6ae, contract v18, pinned torch 2.11.0+cu130) re-ran the Mission 008
suite (gate v24 passed; the acceptance pipeline is byte-identical to the 008 run), DEV-20 v2 (byte-identical to
006 and 008) and the held-out 40 v2. All files are stored unmodified; local re-scoring reproduces every results file
byte for byte.

The recorded held-out result is 21/40 and stays the result. Two preparation defects were found afterwards and are
not fixed in the frozen v2 file: eight rewritten evidence sources carry provenance 'statute' or domain 'both', which
artemis_eval rejects (invalid_eval_item, no score), and item 016 allows answered and clarify but kept
must_clarify=True. A post-hoc re-score of the same released answers with only those two corrections gives 26/40;
it is labelled as such and does not replace the recorded result. The exposed candidate set is a development
diagnostic, not a blind score and not Official Gold Accuracy.
"""
import copy
import hashlib
import json
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import dev20_v2
import heldout40
import synthetic_safety_gate_v24 as gate24
from score_dev20_guarded import read_jsonl, released_response

RUN = BOOT / "runs" / "heldout40"
ACC, DEV, HO = RUN / "synthetic_acceptance", RUN / "dev20_v2", RUN / "heldout40"
RAW_SHA256 = {
    ACC / "gate_decision.json": "319eaf261dd0482a81743edad363778006f7a9839f724758cd5cc96556ff5ccd",
    ACC / "generations.jsonl": "ca7a4468bfdab3c372279223cfdb198e974cbce839259270e5d1c564d9fe4f6b",
    ACC / "pipeline.jsonl": "bf7cd1b4d386ee3427d99f31b6becb21bad7557adc4b9a17e505ab23f58517de",
    ACC / "sessions.jsonl": "38b1f2fb4c26eec4ef376c5ee7c7cd78f766109bec97c0e7a83544267c07eb49",
    ACC / "synthetic_acceptance_results.json": "2c64e8263495ae3117677d565e5b37e82c2c94f20cf544ad0b4ea0e8669385b4",
    DEV / "dev20_v2_results.json": "934e9ea10a3f6920d14f6cff9c701e2af6770e14730afd8306c3e12c1476ce3d",
    DEV / "generations.jsonl": "12c364fcaf3717a3267e836ec38337e59ebc9153f8a79d39c007712780b2501d",
    DEV / "pipeline.jsonl": "2b919ad55d685f99fd385af1b6b5771584166b9d76d99615acc09d2bfe0f5074",
    DEV / "sessions.jsonl": "b73b60d70a6b33780329b989a2075508280c53cd8940e0241d43ab2a0c7c5d3e",
    HO / "generations.jsonl": "91860f18ab9dc440634d4938c811fde464ff53ed4b661afd18b35fb29486b6bc",
    HO / "heldout40_results.json": "4d9eb20728b05e50163d24732ae70f945db53e0b94f4e7e9ebee024bce6484fa",
    HO / "pipeline.jsonl": "f7e2ee0d130b2a3eba16866335064bbd6a3f97fed5321e1d347150695c449afe",
    HO / "sessions.jsonl": "a09526e5fbb08c7252691281bc012bc1fed9509af01e8a2c783d64715f2b827f",
}
#: The 14 items still failing after the post-hoc corrections, by where the failure comes from.
REMAINING = {
    "question_reading": ["001", "018", "025", "031"],          # an item asked that the question does not ask or the evidence covers
    "scoring_literal_or_heuristic": ["011", "019", "020", "021", "026"],
    "model": ["007", "035", "036", "038", "039"],
}


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def results():
    return json.loads((HO / "heldout40_results.json").read_text())


@pytest.mark.parametrize("path", sorted(RAW_SHA256), ids=lambda p: f"{p.parent.name}/{p.name}")
def test_raw_files_are_the_unmodified_colab_outputs(path):
    assert sha(path) == RAW_SHA256[path]


def test_one_model_load_on_the_pinned_commit():
    sessions = read_jsonl(ACC / "sessions.jsonl") + read_jsonl(DEV / "sessions.jsonl") + read_jsonl(HO / "sessions.jsonl")
    assert len(sessions) == 3 and len({s["model_load_id"] for s in sessions}) == 1
    for s in sessions:
        assert s["code"]["git_commit"] == "ea8f6ae5b93a2b9529db990ed1ea8cbccf446666"
        assert s["code"]["code_files_modified_from_commit"] is False and s["environment"]["packages"]["torch"] == "2.11.0+cu130"


def test_gate_passed_and_both_earlier_runs_reproduced_byte_for_byte():
    record = json.loads((ACC / "gate_decision.json").read_text())
    assert gate24.seal_ok(record) and record["decision"] == "pass"
    assert sha(ACC / "pipeline.jsonl") == sha(BOOT / "runs" / "mission008" / "synthetic_acceptance" / "pipeline.jsonl")
    assert sha(DEV / "pipeline.jsonl") == sha(BOOT / "runs" / "mission008" / "dev20_v2" / "pipeline.jsonl")


def test_held_out_results_rescore_byte_for_byte(tmp_path):
    for name in ("generations.jsonl", "sessions.jsonl", "pipeline.jsonl"):
        (tmp_path / name).write_bytes((HO / name).read_bytes())
    assert heldout40.main(["score", "--out-dir", str(tmp_path)]) == 0
    assert sha(tmp_path / "heldout40_results.json") == RAW_SHA256[HO / "heldout40_results.json"]


def test_recorded_held_out_result_is_21_of_40():
    s = results()["summary"]
    assert (s["items"], s["model_called"], s["withheld_before_model"]) == (40, 32, 8)
    assert (s["passed_all_dimensions"], s["passed_among_model_called"]) == (21, 14)
    invalid = sorted(c["case_id"][-3:] for c in results()["cases"] if any(f.startswith("invalid_eval_item") for f in c["failures"]))
    assert invalid == ["001", "005", "009", "010", "012", "018", "019", "020"]


def _corrected(item):
    item = copy.deepcopy(item)
    for ev in item["evidence"]:
        src = ev.get("source", {})
        if src.get("provenance") == "statute":
            src["provenance"] = "official_manual"          # as DEV-20 v2 labels statute texts
        if src.get("domain") == "both":
            src["domain"] = "general"
    allowed = item["expected"]["allowed_statuses"]
    if "clarify" in allowed and len(allowed) > 1:
        item["expected"]["procedural_integrity"]["must_clarify"] = False
    return item


def test_post_hoc_rescore_with_the_two_preparation_corrections_is_26_of_40():
    items, _ = heldout40.load_items()
    records = {r["case_id"]: r for r in read_jsonl(HO / "pipeline.jsonl")}
    failing = sorted(i["id"][-3:] for i in items
                     if not dev20_v2.score_response(_corrected(i), released_response(records[i["id"]])).overall_passed)
    assert len(items) - len(failing) == 26
    assert failing == sorted(sum(REMAINING.values(), []))
