"""M026 CPU smoke: classify the task of a fictional desk question. No answer generation."""
import json
import time

from .pilot import clean_pilot as data


def benchmark():
    # Provenance first: a bad corpus fails closed even where the optional
    # sklearn dependency is not installed.
    if data.check():
        raise ValueError("invalid provenance")
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics import log_loss
    from sklearn.pipeline import make_pipeline
    model = make_pipeline(TfidfVectorizer(analyzer="char", ngram_range=(2, 5), sublinear_tf=True),
                          LogisticRegression(random_state=42, max_iter=500))
    report = dict(run="cpu-desk-intent-v1-42", independent=False, generator=False, splits={})
    for split in data.SPLITS:
        rows = data.load(split)
        questions = [r["model_item"]["question"] for r in rows]
        y = [r["task_type"] for r in rows]
        if split == "train":
            model.fit(questions, y)
        start = time.perf_counter()
        probs = model.predict_proba(questions)
        elapsed = time.perf_counter() - start
        guesses = model.classes_[probs.argmax(axis=1)]
        report["splits"][split] = dict(n=len(y), correct=int(sum(guesses == y)),
            log_loss=round(log_loss(y, probs, labels=model.classes_), 6),
            batch_ms=round(1000 * elapsed, 3),
            by_language={lang: int(sum(g == target for g, target, r in zip(guesses, y, rows, strict=True)
                                       if r["language"] == lang)) for lang in data.TOPICS})
    return report


if __name__ == "__main__":
    print(json.dumps(benchmark(), indent=2))
