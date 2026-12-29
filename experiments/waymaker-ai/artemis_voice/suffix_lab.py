"""Additional open-set check. No audio persistence or production routing."""
import json
import numpy as np

import code_lab as lab


def suffix_veto(x, labels, samples, guesses, codes=lab.CODES):
    """A plausible prefix must not erase an unexpected suffix.

    Compare the last third of the normalized utterance against training
    suffixes of that class. Estimate radii across different source recordings
    (codec and noise variants of one recording are not independent).
    """
    train = x[:, -64:]
    distances = lab.cdist(train, train, metric="cosine")
    origins = np.arange(len(train)) // len(lab.CHANNELS)
    distances[origins[:, None] == origins[None, :]] = np.inf
    indices = {code: np.asarray(labels) == code for code in codes}
    # Cap each radius at the nearest impostor suffix, as code_lab.limits
    # does for the full utterance. Without a cap a diverse class gets a
    # radius wider than the gap to another class, so a suffix identical
    # to an impostor still passes the veto.
    radii, caps = {}, {}
    for code, m in indices.items():
        if not m.any():
            continue
        genuine = distances[m][:, m].min(axis=1)
        genuine = genuine[np.isfinite(genuine)]
        if not len(genuine):
            # No cross-recording genuine pair to calibrate from (a single
            # source, or only masked distances): fail closed, as the NaN
            # radius in code_lab.limits does, instead of accepting all.
            continue
        caps[code] = distances[~m][:, m].min() if (~m).any() else np.inf
        radii[code] = min(np.quantile(genuine, .95), caps[code])
    incoming = lab.cdist(samples[:, -64:], train, metric="cosine")
    return [code if code in radii and row[indices[code]].min() <= radii[code]
            and row[indices[code]].min() < caps[code] else lab.REJECT
            for row, code in zip(incoming, guesses, strict=True)]


def run(lang):
    seen = set()
    x, y = lab.partition(lang, lab.TRAIN, True, seen)
    model = lab.make_pipeline(lab.StandardScaler(), lab.LogisticRegression(C=.1, max_iter=500, random_state=42))
    model.fit(x, y)
    bounds = lab.limits(x, y)
    def compare(data):
        samples, labels = data
        initial = [model.classes_[p.argmax()] if p.max() >= lab.MIN_PROBABILITY else lab.REJECT
                   for p in model.predict_proba(samples)]
        old = lab.constrain(x, y, bounds, samples, initial)
        new = suffix_veto(x, y, samples, old)
        return dict(previous=lab.score(labels, old), suffix=lab.score(labels, new))
    return dict(original=compare(lab.partition(lang, lab.TEST, False, seen)),
                near_misses=compare(lab.partition(lang, ((160, 53),), False, seen, stress=True)))


if __name__ == "__main__":
    print(json.dumps(dict(experiment="synthetic_suffix_v1", independent=False, live=False,
                          languages={lang: run(lang) for lang in lab.PHRASES}), indent=2))
