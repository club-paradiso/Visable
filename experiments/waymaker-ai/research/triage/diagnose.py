"""Optional CPU probe. Does not write models or feed scores back into training."""
import csv
from itertools import combinations
import json
from pathlib import Path
import re
import sys
import unicodedata

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(ROOT))
from waymaker_ai.evidence_admissibility import question_context, requested_items


def norm(q):
    return " ".join(unicodedata.normalize("NFKC", q).casefold().split())


def concept(q):
    # Coarse semantic proxy across languages. Same intent is not proof of a leak.
    ctx = question_context(q, None, None, "2026-12-21")
    items = tuple(sorted(requested_items(q)))
    if not items or not ctx["procedure"]:
        return None
    return ctx["procedure"], items, ctx["question_type"], ctx["location"], bool(ctx["status_code"])


def scan(groups):
    from sklearn.feature_extraction.text import TfidfVectorizer
    index = {}
    texts = []
    for name, rows in groups.items():
        start = len(texts)
        texts.extend(norm(q) for q in rows.values())
        index[name] = slice(start, len(texts))
    masked = [re.sub(r"[a-z]-\d+(?:-\d+)?|\d+", "#", q) for q in texts]
    matrix = TfidfVectorizer(analyzer="char", ngram_range=(3, 5)).fit_transform(masked)
    concepts = [concept(q) for q in texts]
    out = {}
    for a, b in combinations(groups, 2):
        x, y = index[a], index[b]
        similarity = (matrix[x] @ matrix[y].T).toarray()
        high = [(int(i), int(j)) for i, j in zip(*(similarity >= .80).nonzero())]
        matches = [(i, j) for i, cx in enumerate(concepts[x]) if cx for j, cy in enumerate(concepts[y]) if cx == cy]
        out[a + "/" + b] = {
            "exact_unique": len(set(texts[x]) & set(texts[y])),
            "masked_cosine_ge_0.80_pairs": int((similarity >= .80).sum()),
            "coarse_intent_pairs": len(matches),
            "exact_rows_left": sum(q in set(texts[y]) for q in texts[x]),
            "masked_flags": [[list(groups[a])[i], list(groups[b])[j]] for i, j in high],
            "max_cosine": round(float(similarity.max()), 4),
            "top_pairs_for_review": [[list(groups[a])[i], list(groups[b])[j], round(float(similarity[i,j]), 4)]
                                     for i, j in sorted(matches, key=lambda ij: -similarity[ij])[:3]]}
    return out


def main():
    import sklearn
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import SGDClassifier
    from sklearn.pipeline import make_pipeline
    with (HERE / "examples.tsv").open(encoding="utf-8") as f:
        examples = [(i, row["split"], lang, row[lang], row["label"])
                    for i, row in enumerate(csv.DictReader(f, delimiter="\t"), 1) for lang in ("ko", "en", "vi")]
    groups = {}
    for split in ("train", "validation", "test"):
        file = ROOT / "datasets/sft/contract_v18_m016" / (split + ".jsonl")
        rows = [json.loads(line) for line in file.read_text().splitlines()]
        groups[split] = {r["id"]: r["model_item"]["question"] for r in rows}
    for name in ("mission014_acceptance", "mission015_fresh_dev"):
        suite = json.loads((ROOT / "artemis_bootstrap/validation" / (name + ".json")).read_text())
        groups[name] = {r["id"]: r["question"] for r in suite["cases"]}
    for split in ("train", "dev"):
        groups["probe_" + split] = {f"{i}-{lang}": q for i, s, lang, q, _ in examples if s == split}
    results = {"sklearn": sklearn.__version__, "development_only": True, "adopt": False,
               "counts": {k: len(v) for k, v in groups.items()}, "overlap": scan(groups), "triage": {}}
    if any(row["exact_unique"] for key, row in results["overlap"].items() if "probe_" in key):
        raise ValueError("Probe overlaps the reference bank")
    flagged = {left.split("#")[0] for pair, row in results["overlap"].items()
               if pair.startswith("train/") for left, _ in row["masked_flags"]}
    results["quarantine_proposal_only"] = sorted(k for k in groups["train"] if k.split("#")[0] in flagged)
    train = [(q, y) for _, s, _, q, y in examples if s == "train"]
    for seed in (13, 42, 97):
        model = make_pipeline(TfidfVectorizer(analyzer="char", ngram_range=(2, 5)),
                              SGDClassifier(loss="log_loss", random_state=seed, max_iter=25, tol=None))
        model.fit(*zip(*train))
        score = {}
        for language in ("ko", "en", "vi"):
            dev = [(q, y) for _, s, lang, q, y in examples if s == "dev" and lang == language]
            pred = model.predict([q for q, _ in dev])
            score[language] = {"correct": sum(int(y == p) for (_, y), p in zip(dev, pred)), "of": len(dev),
                               "missed_review": sum(int(y == "review" and p != y) for (_, y), p in zip(dev, pred))}
        results["triage"][seed] = score
    print(json.dumps(results, indent=2, sort_keys=True))


if __name__ == "__main__":
    main()
