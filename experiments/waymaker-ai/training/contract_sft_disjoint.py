"""Mission 013-B: a template-disjoint re-split of the contract SFT set.

    python3 training/contract_sft_disjoint.py build | check

The v18 set splits by suite (fictional world). Consecutive missions reuse question shapes, so a validation or training
question can be a sibling of a test question although no world is shared (validation~test: 42 pairs above 0.5; 61 above
0.4). This module re-splits the same examples so that no question family is in two splits.

Rule, applied to the v18 examples (nothing is written, edited or re-authored):
  1. Link two examples when the word 3-gram Jaccard similarity of their questions is above LINK (0.4), then take the
     connected components. An example is in a family with everything it links to, directly or through others.
  2. The test split stays exactly as it was (Mission 012). Every v18 training or validation example in a family that
     contains a test example is dropped.
  3. The remaining families go whole to train or to validation, by a hash of the family's smallest example id, so the
     assignment does not depend on order. About one family in six goes to validation.
After the split the guard (`distillation.leakage`, 0.5) and a stricter check at LINK are run across the three splits;
a split pair above LINK is a build error, not a warning.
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
from waymaker_ai.distillation import leakage

OUT_DIR = HERE.parent / "datasets" / "sft" / "contract_v18_disjoint"
LINK = 0.4
VALIDATION_SHARE = 6          # one family in six, by hash
CONTRACT_VERSION = contract_sft.CONTRACT_VERSION
SPLITS = ("train", "validation", "test")


def _families(records: list) -> list:
    grams = [leakage.word_ngrams(contract_sft._question(r)) for r in records]
    parent = list(range(len(records)))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for i in range(len(records)):
        for j in range(i + 1, len(records)):
            union = len(grams[i] | grams[j])
            if union and len(grams[i] & grams[j]) / union > LINK:
                parent[find(i)] = find(j)
    families = collections.defaultdict(list)
    for i in range(len(records)):
        families[find(i)].append(i)
    return list(families.values())


def build() -> tuple:
    source = {s: contract_sft.load(s, contract_sft.OUT_DIR) for s in SPLITS}
    # The records are not edited: each keeps its v18 `split`, `group` and hash. The file it is written to is its split here.
    records = [r for s in SPLITS for r in source[s]]
    origin = {r["id"]: r["split"] for r in records}
    kept = {s: [] for s in SPLITS}
    dropped = collections.Counter()
    families = _families(records)
    for family in families:
        members = [records[i] for i in family]
        if any(origin[m["id"]] == "test" for m in members):
            for m in members:
                if origin[m["id"]] == "test":
                    kept["test"].append(m)
                else:
                    dropped[origin[m["id"]]] += 1
            continue
        key = min(m["id"] for m in members)
        side = "validation" if int(hashlib.sha256(key.encode()).hexdigest(), 16) % VALIDATION_SHARE == 0 else "train"
        kept[side] += members
    for s in SPLITS:
        kept[s] = sorted(kept[s], key=lambda r: r["id"])
    # Every pair across splits must be at or below LINK; the guard's own threshold is checked as well.
    crossing = []
    for a, b in (("train", "validation"), ("train", "test"), ("validation", "test")):
        right = [(r["id"], leakage.word_ngrams(contract_sft._question(r))) for r in kept[b]]
        for r in kept[a]:
            ga = leakage.word_ngrams(contract_sft._question(r))
            for rid, gb in right:
                union = len(ga | gb)
                if union and len(ga & gb) / union > LINK:
                    crossing.append(f"{a} {r['id']} ~ {b} {rid}")
    if crossing:
        raise ValueError(f"Question families cross splits: {crossing[:5]}")
    evaluation = contract_sft._eval_items()
    train_items = [leakage.TextItem(r["id"], "train", contract_sft._question(r)) for r in kept["train"] + kept["validation"]]
    hits = leakage.find_overlaps(train_items, evaluation)
    if hits:
        raise ValueError(f"Overlap with DEV-20 v2 or held-out 40 v3: {[h.describe() for h in hits[:5]]}")
    sizes = collections.Counter(len(f) for f in families)
    report = {
        "schema_version": "waymaker-artemis-contract-sft-report/1.1",
        "contract_version": CONTRACT_VERSION,
        "derived_from": "datasets/sft/contract_v18 (same examples, re-split; nothing re-authored)",
        "rule": {"link_ngram": leakage.DEFAULT_NGRAM, "link_threshold": LINK, "validation_share": f"1 family in {VALIDATION_SHARE}",
                 "test": "unchanged Mission 012 split"},
        "splits": {s: {"examples": len(kept[s]), "cases": len({r["id"].split("#")[0] for r in kept[s]}),
                       "sha256": hashlib.sha256(contract_sft._jsonl(kept[s]).encode("utf-8")).hexdigest(),
                       "by_status": dict(collections.Counter(r["completion"]["status"] for r in kept[s])),
                       "by_reply_language": dict(collections.Counter(r["meta"]["reply_language"] for r in kept[s]))}
                   for s in SPLITS},
        "dropped_for_family_link_to_test": dict(dropped),
        "families": {"total": len(families), "size_histogram": dict(sorted(sizes.items()))},
        "cross_split_pairs_above_link": 0,
        "overlap_with_dev20_v2_or_heldout40_v3": 0,
        "provenance": {"authoring": "ai_authored_synthetic", "legal_content": "fictional", "human_reviewed": False,
                       "legal_review": "not_applicable_fictional", "contains_personal_data": False},
        "blind": False, "official_gold_accuracy": None, "independent_legal_review": "not_verified",
        "training_authorised": False,
        "note": ("Development material, still not blind: all seven source suites were read during development. "
                 "Disjoint means no question family is in two splits, not that the test split is independent of the "
                 "authors' habits."),
    }
    return kept, report


def card(report: dict) -> str:
    s = report["splits"]
    rows = "\n".join(f"| {k} | {v['examples']} | {v['cases']} | {v['by_status']} | {v['by_reply_language']} |" for k, v in s.items())
    return f"""# Dataset card: Artemis response-contract SFT set, template-disjoint split (contract v18)

Generated by `training/contract_sft_disjoint.py` from `datasets/sft/contract_v18`; do not edit by hand.

The v18 set splits by suite, and consecutive suites reuse question shapes, so siblings sat on both sides of a split.
This version keeps the same examples and the same Mission 012 test split, and re-splits the rest so that no question
family is in two splits. A family links two examples whose question word 3-gram Jaccard similarity is above
{report['rule']['link_threshold']}, transitively.

| Split | Examples | Cases | Status | Reply language |
|---|---|---|---|---|
{rows}

- Dropped because their family contains a test example: {report['dropped_for_family_link_to_test']}.
- Families: {report['families']['total']}. Pairs across splits above the link threshold: 0 (a build error otherwise).
- Overlap with DEV-20 v2 or held-out 40 v3 questions above the guard's 0.5: 0.
- Provenance and limits are those of v18: written by AI, no human review, fictional content, no legal review applies,
  not blind. A score on the test split is a regression check, not legal accuracy and not independent generalisation.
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
                          "dropped": report["dropped_for_family_link_to_test"], "families": report["families"]["total"]},
                         ensure_ascii=False, indent=1))
        return 0
    different = check(Path(args.out_dir))
    print(json.dumps({"different_from_fresh_build": different}))
    return 1 if different else 0


if __name__ == "__main__":
    sys.exit(main())
