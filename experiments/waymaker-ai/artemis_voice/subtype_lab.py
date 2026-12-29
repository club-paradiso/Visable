"""Expanded inventory. Previously rejected phrases are now targets, so no paired accuracy claim."""
import json

import code_lab as lab
from suffix_lab import suffix_veto

CODES = lab.CODES + ("D-2-1", "D-2-2", "F-4-2", "E-7-1")
ADDITIONAL = {
    "ko": ("디 투 일", "디 투 이", "에프 포 이", "이 세븐 일"),
    "en": ("D two one", "D two two", "F four two", "E seven one"),
    "vi": ("D hai một", "D hai hai", "F bốn hai", "E bảy một"),
}
UNSEEN = {
    "ko": ("디 투 사", "디 투 팔", "에프 포 일", "에프 포 삼", "이 세븐 삼", "이 세븐 사"),
    "en": ("D two four", "D two eight", "F four one", "F four three", "E seven three", "E seven four"),
    "vi": ("D hai bốn", "D hai tám", "F bốn một", "F bốn ba", "E bảy ba", "E bảy bốn"),
}


def phrases(lang):
    return lab.PHRASES[lang][:6] + ADDITIONAL[lang] + lab.PHRASES[lang][7:]


def run(lang):
    words, seen = phrases(lang), set()
    x, y = lab.render_set(lang, lab.TRAIN, words, seen, 41000, CODES)
    model = lab.make_pipeline(lab.StandardScaler(), lab.LogisticRegression(C=.1, max_iter=500, random_state=42))
    model.fit(x, y)
    bounds = lab.limits(x, y, CODES)
    def evaluate(test):
        samples, labels = test
        probs = model.predict_proba(samples)
        guesses = [model.classes_[p.argmax()] if p.max() >= lab.MIN_PROBABILITY else lab.REJECT for p in probs]
        guarded = lab.constrain(x, y, bounds, samples, guesses)
        out = suffix_veto(x, y, samples, guarded, CODES)
        return dict(counts=lab.score(labels, out),
                    substitutions=dict(lab.Counter(f"{a}->{b}" for a, b in zip(labels, out, strict=True)
                                                   if b != lab.REJECT and a != b)))
    return dict(train=len(y), ordinary=evaluate(lab.render_set(lang, lab.TEST, words, seen, 42000, CODES)),
                novel=evaluate(lab.render_set(lang, lab.TEST, UNSEEN[lang], seen, 43000, ())))


if __name__ == "__main__":
    print(json.dumps(dict(experiment="synthetic_ten_codes_v1", independent=False, live=False,
                          languages={lang: run(lang) for lang in ADDITIONAL}), indent=2))
