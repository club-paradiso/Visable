"""Mission 014: the contract SFT set with the residual look-alikes of the evaluation questions removed, and the roles of every
evaluation asset written down.

    python3 training/contract_sft_m014.py build | check

Starting point: `datasets/sft/contract_v18_disjoint` (Mission 013-B). Its families were linked at word 3-gram Jaccard 0.4, so a
training question that resembles an evaluation question at 0.3 to 0.4 stays in. Reading the 013-B regressions showed why that
matters: the evaluation suites are written by the same hand, mission after mission, in the same question shapes, and a model
that has seen the shape is not shown anything new by a question of that shape.

Rule (nothing is written, edited or re-authored; examples are only dropped):
  1. Every train or validation example whose question has word 3-gram Jaccard above RESIDUAL_LINK (0.3) with any question of
     the Mission 012 acceptance suite (81 cases), of the DEV-20 v2 set or of the held-out 40 v3 set is dropped.
  2. The test split is unchanged. It is the same 68 of 74 questions as the acceptance suite, so it is a regression reference
     and is not counted as independent evaluation.
  3. The report lists, per evaluation asset, its role and whether it may be used to judge generalisation. No independent
     evaluation material exists yet; the report says so and what it would need to be.
The check at RESIDUAL_LINK is run again over the written splits; a pair above it is a build error.
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE.parent))
import contract_sft
import contract_sft_disjoint
from waymaker_ai.distillation import leakage

OUT_DIR = HERE.parent / "datasets" / "sft" / "contract_v18_m014"
SUITE = HERE.parent / "artemis_bootstrap" / "validation" / "mission012_synthetic_acceptance.json"
RESIDUAL_LINK = 0.3
SPLITS = contract_sft_disjoint.SPLITS
REGRESSION_CASES = ("A12-40", "A12-55", "A12-61")      # the three Gemma 4 013-B regressions read in Mission 014


def _jaccard(a, b) -> float:
    union = len(a | b)
    return len(a & b) / union if union else 0.0


def _evaluation_questions() -> list:
    """(label, grams) for every question the training set must not look like."""
    suite = json.loads(SUITE.read_text(encoding="utf-8"))["cases"]
    out = [(f"acceptance:{c['id']}", leakage.word_ngrams(c["question"])) for c in suite]
    out += [(f"{item.split}:{item.example_id}", leakage.word_ngrams(item.text)) for item in contract_sft._eval_items()]
    return out


def build() -> tuple:
    source = {s: contract_sft_disjoint.load(s) for s in SPLITS}
    evaluation = _evaluation_questions()
    kept, dropped = {s: [] for s in SPLITS}, {"train": [], "validation": []}
    for s in SPLITS:
        for r in source[s]:
            if s == "test":
                kept[s].append(r)
                continue
            grams = leakage.word_ngrams(contract_sft._question(r))
            near = max(((_jaccard(grams, g), label) for label, g in evaluation), default=(0.0, ""))
            if near[0] > RESIDUAL_LINK:
                dropped[s].append({"id": r["id"], "jaccard": round(near[0], 3), "closest": near[1]})
            else:
                kept[s].append(r)
    for s in dropped:
        dropped[s].sort(key=lambda d: d["id"])
    residual = []
    for s in ("train", "validation"):
        for r in kept[s]:
            grams = leakage.word_ngrams(contract_sft._question(r))
            residual += [f"{s} {r['id']} ~ {label}" for label, g in evaluation if _jaccard(grams, g) > RESIDUAL_LINK]
    if residual:
        raise ValueError(f"Look-alikes remain above {RESIDUAL_LINK}: {residual[:5]}")
    regression_siblings = {}
    for cid in REGRESSION_CASES:
        grams = next(g for label, g in evaluation if label == f"acceptance:{cid}")
        regression_siblings[cid] = sorted(
            ({"id": r["id"], "split": s, "jaccard": round(_jaccard(grams, leakage.word_ngrams(contract_sft._question(r))), 3)}
             for s in ("train", "validation") for r in kept[s]),
            key=lambda d: -d["jaccard"])[:3]
    report = {
        "schema_version": "waymaker-artemis-contract-sft-report/1.2",
        "contract_version": contract_sft.CONTRACT_VERSION,
        "derived_from": "datasets/sft/contract_v18_disjoint (Mission 013-B; same examples, only dropped; nothing re-authored)",
        "rule": {"residual_link_ngram": leakage.DEFAULT_NGRAM, "residual_link_threshold": RESIDUAL_LINK,
                 "compared_against": ["Mission 012 acceptance suite (81 cases)", "DEV-20 v2", "held-out 40 v3"],
                 "test": "unchanged (a regression reference, not independent)"},
        "splits": {s: {"examples": len(kept[s]), "cases": len({r["id"].split("#")[0] for r in kept[s]}),
                       "sha256": hashlib.sha256(contract_sft._jsonl(kept[s]).encode("utf-8")).hexdigest(),
                       "by_status": dict(collections.Counter(r["completion"]["status"] for r in kept[s])),
                       "by_reply_language": dict(collections.Counter(r["meta"]["reply_language"] for r in kept[s]))}
                   for s in SPLITS},
        "dropped_as_residual_lookalikes": {s: len(v) for s, v in dropped.items()},
        "dropped_detail": dropped,
        "pairs_above_residual_link_after_build": 0,
        "closest_remaining_training_questions_to_the_three_regression_cases": regression_siblings,
        "asset_roles": {
            "train_and_validation": {"role": "development", "use": "fit and early stopping only",
                                     "may_judge_generalisation": False},
            "acceptance_suite_mission012_81_cases": {
                "role": "regression and development evaluation", "path": "artemis_bootstrap/validation/mission012_synthetic_acceptance.json",
                "frozen_by": "gate v28 manifest; Mission 014 gate v29 reads a patched copy that changes two cases' patterns only",
                "cases_read_in_mission_014": list(REGRESSION_CASES), "may_judge_generalisation": False,
                "why": "all 81 cases were read and discussed while the guard and the gates were built"},
            "test_split_74_examples": {
                "role": "regression reference", "same_questions_as_acceptance_suite": "68 of 74",
                "may_judge_generalisation": False},
            "dev20_v2_and_heldout40_v3": {
                "role": "development evaluation (exposed)", "may_judge_generalisation": False,
                "why": "held-out 40 v3 was used to choose later fixes and is recorded as an exposed candidate"},
            "independent_evaluation": {
                "role": "independent evaluation", "available": False,
                "needs": ["written by someone who has not read the guard, the gates or these suites",
                          "frozen before any model is run on it", "its own manifest and hash", "scored once per candidate"],
                "note": "artemis_bootstrap/aib.py defines the frame; its blind partition is empty. No number in this repository is an independent evaluation."}},
        "provenance": {"authoring": "ai_authored_synthetic", "legal_content": "fictional", "human_reviewed": False,
                       "legal_review": "not_applicable_fictional", "contains_personal_data": False},
        "blind": False, "official_gold_accuracy": None, "independent_legal_review": "not_verified",
        "training_authorised": False,
        "note": ("Development material. Dropping look-alikes lowers the chance that a score measures memorised question shapes; it does "
                 "not make the evaluation suites independent."),
    }
    return kept, report


def card(report: dict) -> str:
    s = report["splits"]
    rows = "\n".join(f"| {k} | {v['examples']} | {v['cases']} | {v['by_status']} | {v['by_reply_language']} |" for k, v in s.items())
    return f"""# Dataset card: Artemis response-contract SFT set, residual look-alikes removed (contract v18, Mission 014)

Generated by `training/contract_sft_m014.py` from `datasets/sft/contract_v18_disjoint`; do not edit by hand.

Same examples as the template-disjoint set, with every train or validation example dropped whose question has word 3-gram
Jaccard above {report['rule']['residual_link_threshold']} with a question of the acceptance suite, DEV-20 v2 or held-out 40 v3.
The test split is unchanged and is a regression reference.

| Split | Examples | Cases | Status | Reply language |
|---|---|---|---|---|
{rows}

- Dropped as residual look-alikes: {report['dropped_as_residual_lookalikes']}.
- The evaluation assets, their roles and what independent evaluation material would need are in `report.json`
  (`asset_roles`). No independent evaluation material exists yet.
- Provenance and limits are those of v18: written by AI, no human review, fictional content, no legal review applies, not blind.
- Training is not authorised by this file.
"""


def write(out_dir: Path = OUT_DIR) -> dict:
    kept, report = build()
    out_dir.mkdir(parents=True, exist_ok=True)
    for s, records in kept.items():
        (out_dir / f"{s}.jsonl").write_text(contract_sft._jsonl(records), encoding="utf-8")
    (out_dir / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (out_dir / "DATASET_CARD.md").write_text(card(report), encoding="utf-8")
    return report


def check(out_dir: Path = OUT_DIR) -> list:
    kept, report = build()
    wanted = {f"{s}.jsonl": contract_sft._jsonl(r) for s, r in kept.items()}
    wanted["report.json"] = json.dumps(report, ensure_ascii=False, indent=1) + "\n"
    wanted["DATASET_CARD.md"] = card(report)
    return [n for n, t in wanted.items() if not (out_dir / n).exists() or (out_dir / n).read_text(encoding="utf-8") != t]


def load(split: str, out_dir: Path = OUT_DIR) -> list:
    return contract_sft.load(split, out_dir)


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("command", choices=("build", "check"))
    parser.add_argument("--out-dir", default=str(OUT_DIR))
    args = parser.parse_args(argv)
    if args.command == "build":
        report = write(Path(args.out_dir))
        print(json.dumps({"splits": {k: v["examples"] for k, v in report["splits"].items()},
                          "dropped": report["dropped_as_residual_lookalikes"]}, ensure_ascii=False))
        return 0
    different = check(Path(args.out_dir))
    print(json.dumps({"different_from_fresh_build": different}))
    return 1 if different else 0


if __name__ == "__main__":
    sys.exit(main())
