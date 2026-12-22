"""M019. Question-only screen on the independent author's machine. No answer keys or uploads."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re
import unicodedata

from artemis_bootstrap.independent_benchmark_intake import compute_sha256
from artemis_bootstrap.evaluation_isolation import isolation_verification_policy
from waymaker_ai.distillation.leakage import word_ngrams, jaccard
from .preservation import ROOT, BOOT, read, SPLITS

LIMIT = 0.30  # M014 residual look-alike rule
COUNT = 100  # BLIND-EVALUATION-PROTOCOL section 3
PRIVATE = re.compile(r"@|https?://|\d(?:[.() +\-]*\d){6,}|[A-Z]\d{3}[A-Z]\d{4}", re.I)


def corpus():
    groups = {}
    for split in SPLITS:
        path = ROOT / "datasets/sft/contract_v18_m016" / (split + ".jsonl")
        groups[split] = [json.loads(line)["model_item"]["question"]
                         for line in path.read_text(encoding="utf-8").splitlines()]
    for name in ("mission014_acceptance", "mission015_fresh_dev"):
        groups[name] = [row["question"] for row in read(BOOT / "validation" / (name + ".json"))["cases"]]
    for name in ("artemis_eval_dev_20_v2", "artemis_eval_heldout_40_v3"):
        groups[name] = [row["question"] for row in read(BOOT / "benchmarks" / (name + ".json"))["items"]]
    return groups


def grams(text):
    if not isinstance(text, str):
        raise ValueError("missing question")
    normalized = unicodedata.normalize("NFKC", text).casefold()
    if any(unicodedata.category(c) in ("Cc", "Cf") for c in normalized):
        raise ValueError("control characters in question")
    return word_ngrams(normalized)


def projection(rows):
    # Narrow protocol profile. Do not accept arbitrary metadata or nested free text.
    if not isinstance(rows, list) or not 1 <= len(rows) <= COUNT:
        raise ValueError("invalid batch size")
    seen = set()
    for row in rows:
        if not isinstance(row, dict) or set(row) != {
            "submission_id", "target_visa_category", "question", "user_context"
        }:
            raise ValueError("only the blind projection is accepted")
        identifier, context, q = row["submission_id"], row["user_context"], row["question"]
        if (not isinstance(identifier, str) or not re.fullmatch("[A-Z0-9_-]{1,64}", identifier)
                or identifier in seen or not isinstance(row["target_visa_category"], str)
                or not re.fullmatch("[A-Z]-[0-9]{1,2}(-[A-Z0-9]{1,3})?", row["target_visa_category"])):
            raise ValueError("invalid ID or category")
        seen.add(identifier)
        if (not isinstance(context, dict) or set(context) != {"language"}
                or context["language"] not in ("en", "ko", "vi")):
            raise ValueError("invalid context")
        if (not isinstance(q, str) or not 10 <= len(q.strip()) <= 500
                or PRIVATE.search(unicodedata.normalize("NFKC", q)) or not grams(q)):
            raise ValueError("invalid or sensitive question")
    return rows


def screen(rows, references):
    projection(rows)
    docs = {k: [grams(q) for q in group] for k, group in references.items()}
    if not docs or any(not group or not all(group) for group in docs.values()):
        raise ValueError("unknown reference coverage")
    questions = [grams(row["question"]) for row in rows]
    flags = Counter()
    blocked = set()
    for i, q in enumerate(questions):
        for name, group in docs.items():
            if any(jaccard(q, other) > LIMIT for other in group):
                flags[name] += 1
                blocked.add(i)
        for j in range(i):
            if jaccard(q, questions[j]) > LIMIT:
                flags["within_batch_pairs"] += 1
                blocked.update((i, j))
    return dict(scope="question_3grams_only", batch_sha256=compute_sha256(rows),
                reference_sha256=compute_sha256(references), threshold=LIMIT,
                coverage={k: len(v) for k, v in docs.items()}, items=len(rows),
                languages=dict(Counter(r["user_context"]["language"] for r in rows)),
                flagged=len(blocked), overlaps=dict(flags),
                ready_for_external_review=(len(rows) == COUNT and not blocked),
                independent=False, official_accuracy=None, **isolation_verification_policy())


def unique_object(pairs):
    if len(dict(pairs)) != len(pairs):
        raise ValueError("duplicate keys")
    return dict(pairs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("projection", type=Path)
    args = parser.parse_args()
    try:
        path = args.projection.resolve(strict=True)
        if not path.is_file() or path.stat().st_size > 1_000_000 or path.is_relative_to(ROOT.parents[1]):
            raise ValueError("use a separate private directory")
        rows = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_object)
        report = screen(rows, corpus())
    except (ValueError, OSError, KeyError, RecursionError):
        parser.error("invalid private projection or reference corpus, no content logged")
    print(json.dumps(report, indent=2))
    return 0 if report["ready_for_external_review"] else 2


if __name__ == "__main__":
    raise SystemExit(main())
