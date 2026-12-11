"""Mission 013-B: the template-disjoint re-split of the contract SFT set."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "training")]
import contract_sft  # noqa: E402
import contract_sft_disjoint as d  # noqa: E402
from waymaker_ai.distillation import leakage  # noqa: E402


def test_files_are_the_fresh_build():
    assert d.check() == []


def test_records_are_unchanged_v18_records_and_test_split_is_the_same():
    v18 = {s: {r["id"]: r for r in contract_sft.load(s)} for s in ("train", "validation", "test")}
    everything = {i: r for s in v18.values() for i, r in s.items()}
    for split in ("train", "validation", "test"):
        for r in d.load(split):
            assert r == everything[r["id"]]
    assert {r["id"] for r in d.load("test")} == set(v18["test"])


def test_no_question_family_in_two_splits():
    splits = {s: d.load(s) for s in ("train", "validation", "test")}
    ids = [r["id"] for s in splits.values() for r in s]
    assert len(ids) == len(set(ids))
    for a, b in (("train", "validation"), ("train", "test"), ("validation", "test")):
        grams = [leakage.word_ngrams(contract_sft._question(r)) for r in splits[b]]
        for r in splits[a]:
            ga = leakage.word_ngrams(contract_sft._question(r))
            for gb in grams:
                assert len(ga & gb) / len(ga | gb) <= d.LINK


def test_nothing_from_the_evaluation_sets_is_in_training_or_validation():
    items = [leakage.TextItem(r["id"], s, contract_sft._question(r)) for s in ("train", "validation") for r in d.load(s)]
    assert leakage.find_overlaps(items, contract_sft._eval_items()) == []


def test_report_states_limits():
    import json
    report = json.loads((d.OUT_DIR / "report.json").read_text(encoding="utf-8"))
    assert report["blind"] is False and report["official_gold_accuracy"] is None
    assert report["training_authorised"] is False and report["cross_split_pairs_above_link"] == 0
