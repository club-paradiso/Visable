"""Mission 014: the training set without look-alikes of the evaluation questions."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "training"))
sys.path.insert(0, str(ROOT))
import contract_sft
import contract_sft_disjoint
import contract_sft_m014 as M
from waymaker_ai.distillation import leakage

REPORT = json.loads((M.OUT_DIR / "report.json").read_text(encoding="utf-8"))


def test_the_files_on_disk_are_what_a_fresh_build_produces():
    assert M.check() == []


def test_only_dropped_nothing_is_edited_and_the_test_split_is_unchanged():
    for split in ("train", "validation"):
        source = {r["id"]: r for r in contract_sft_disjoint.load(split)}
        kept = M.load(split)
        assert all(r == source[r["id"]] for r in kept)
        dropped = {d["id"] for d in REPORT["dropped_detail"][split]}
        assert {r["id"] for r in kept} | dropped == set(source) and not {r["id"] for r in kept} & dropped
    assert M.load("test") == contract_sft_disjoint.load("test")
    earlier = json.loads((contract_sft_disjoint.OUT_DIR / "report.json").read_text(encoding="utf-8"))
    assert REPORT["splits"]["test"]["sha256"] == earlier["splits"]["test"]["sha256"]


def test_no_remaining_training_question_resembles_an_evaluation_question_above_the_residual_link():
    evaluation = M._evaluation_questions()
    assert len(evaluation) >= 81
    for split in ("train", "validation"):
        for record in M.load(split):
            grams = leakage.word_ngrams(contract_sft._question(record))
            assert max(M._jaccard(grams, g) for _, g in evaluation) <= M.RESIDUAL_LINK, record["id"]


def test_asset_roles_say_that_nothing_is_independent_and_training_is_not_authorised():
    roles = REPORT["asset_roles"]
    assert roles["independent_evaluation"]["available"] is False
    assert all(not roles[k]["may_judge_generalisation"] for k in roles if k != "independent_evaluation")
    assert REPORT["training_authorised"] is False and REPORT["blind"] is False
    assert set(roles["acceptance_suite_mission012_81_cases"]["cases_read_in_mission_014"]) == {"A12-40", "A12-55", "A12-61"}
