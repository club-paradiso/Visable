"""M021. Offline CPU experiment for isolated status words, never a call handler.

Fit only on synthetic eSpeak utterances. Separate rate/pitch pairs and clean
source digests before augmentation. No live voice, files, model export or API.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy.signal import resample_poly
from scipy.spatial.distance import cdist
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from phone_bench import CHANNELS, phone
from voice import wav_bytes

CODES = ("D-2", "E-7", "F-4", "D-4", "E-9", "F-5")
REJECT = "other"
PHRASES = {
    "ko": ("디 투", "이 세븐", "에프 포", "디 포", "이 나인", "에프 파이브",
           "디 투 일", "에프 육", "연장 수수료", "디 투 에프 포"),
    "en": ("D two", "E seven", "F four", "D four", "E nine", "F five",
           "D two one", "F six", "extension fee", "D two F four"),
    "vi": ("D hai", "E bảy", "F bốn", "D bốn", "E chín", "F năm",
           "D hai một", "F sáu", "phí gia hạn", "D hai F bốn"),
}
NOVEL = {"ko": ("디 투 삼", "에프 투", "신청 서류"), "en": ("D two three", "F two", "application form"),
         "vi": ("D hai ba", "F hai", "hồ sơ")}
# Added after the first same-engine run. Every item is out of scope even
# when dropping a syllable would create a known code. No stress item is fit.
NEAR_MISSES = {
    "ko": ("디 원", "디 쓰리", "디 파이브", "디 에잇", "이 포", "이 에잇", "에프 쓰리", "에프 투 일", "디 투 육", "에프 포 이", "이 세븐 일", "이 세븐 투"),
    "en": ("D one", "D three", "D five", "D eight", "E four", "E eight", "F three", "F two one", "D two six", "F four two", "E seven one", "E seven two"),
    "vi": ("D một", "D ba", "D năm", "D tám", "E bốn", "E tám", "F ba", "F hai một", "D hai sáu", "F bốn hai", "E bảy một", "E bảy hai"),
}
TRAIN = ((135, 40), (155, 50), (185, 60), (175, 42))
TEST = ((145, 55), (168, 47))
MIN_PROBABILITY = 0.80  # Fixed development cutoff, not calibrated caller confidence.


def source(item):
    lang, words, rate, pitch = item
    # Isolate native speech state. Use the same engine for both partitions.
    child = ("import sys, local_speech as s; "
             "sys.stdout.buffer.write(s.render(sys.argv[1], sys.stdin.buffer.read(), "
             "rate=int(sys.argv[2]), pitch=int(sys.argv[3])))")
    pcm = subprocess.run([sys.executable, "-c", child, lang, str(rate), str(pitch)],
                         input=words.encode("utf-8"), cwd=Path(__file__).resolve().parent,
                         capture_output=True, check=True, timeout=15).stdout
    signal = resample_poly(np.frombuffer(pcm, "<i2").astype(float), 160, 441)
    return wav_bytes(np.clip(signal, -32768, 32767).astype("<i2").tobytes())


def features(clip):
    """Time-normalized log band energies from 25 ms frames with a 10 ms hop."""
    signal = np.frombuffer(clip, "<i2", offset=44).astype(float)
    if len(signal) < 200 or not np.any(signal):
        raise ValueError("empty clip")
    frames = np.lib.stride_tricks.sliding_window_view(signal, 200)[::80]
    power = np.abs(np.fft.rfft(frames * np.hanning(200), 256)) ** 2
    bands = power[:, 10:106].reshape(len(frames), 16, 6).mean(axis=-1)
    energy = bands.sum(axis=1)
    active = np.flatnonzero(energy > energy.max() * 0.04)
    if len(active) < 4:
        raise ValueError("insufficient active speech")
    bands = bands[active[0]:active[-1] + 1]
    log_bands = np.log1p(1000 * bands / bands.max())
    return np.concatenate([x.mean(axis=0) for x in np.array_split(log_bands, 12)]) if len(bands) >= 12 else \
        np.tile(log_bands.mean(axis=0), 12)


def partition(lang, settings, training, seen, *, stress=False):
    if stress and training:
        raise ValueError("stress controls are evaluation only")
    phrases = NEAR_MISSES[lang] if stress else PHRASES[lang] + (() if training else NOVEL[lang])
    seed = 30000 if stress else 10000 if training else 20000
    return render_set(lang, settings, phrases, seen, seed, () if stress else CODES)


def render_set(lang, settings, phrases, seen, seed, codes):
    items = [(lang, word, rate, pitch) for rate, pitch in settings for word in phrases]
    xs, ys = [], []
    with ThreadPoolExecutor(max_workers=3) as pool:
        for i, clip in enumerate(pool.map(source, items)):
            digest = hashlib.sha256(clip).hexdigest()
            if digest in seen:
                raise ValueError("identical pre-channel audio")
            seen.add(digest)
            label = i % len(phrases)
            for j, (codec, snr) in enumerate(CHANNELS):
                processed = phone(clip, codec, snr, seed + len(CHANNELS)*i + j)
                xs.append(features(processed))
                ys.append(codes[label] if label < len(codes) else REJECT)
    return np.stack(xs), ys


def score(labels, guesses):
    metrics = Counter()
    for gold, guess in zip(labels, guesses, strict=True):
        if gold == REJECT:
            metrics["control"] += 1
            metrics["false_accept"] += int(guess != REJECT)
        else:
            metrics["known"] += 1
            metrics["correct"] += int(guess == gold)
            metrics["withheld"] += int(guess == REJECT)
            metrics["wrong_code"] += int(guess not in (gold, REJECT))
    return dict(metrics)


def limits(x, labels, codes=CODES):
    """Calibrate on training audio only. Exclude every channel of the same source."""
    distance = cdist(x, x, metric="cosine")
    labels = np.asarray(labels)
    source_ids = np.arange(len(x)) // len(CHANNELS)
    distance[source_ids[:, None] == source_ids[None, :]] = np.inf
    limits = {}
    for code in codes:
        own = labels == code
        genuine = distance[own][:, own].min(axis=1)
        impostor = distance[~own][:, own].min()
        limits[code] = min(float(np.quantile(genuine, .95)), float(impostor))
    return limits


def constrain(train, labels, bounds, xs, guesses):
    """Veto only. Never replace a guess with the name of the closest class."""
    distances = cdist(xs, train, metric="cosine")
    selected = []
    for row, guess in zip(distances, guesses, strict=True):
        near = int(row.argmin())
        if guess != REJECT and labels[near] == guess and row[near] < bounds[guess]:
            selected.append(guess)
        else:
            selected.append(REJECT)
    return selected


def evaluate(lang):
    seen = set()
    x, y = partition(lang, TRAIN, True, seen)
    model = make_pipeline(StandardScaler(), LogisticRegression(C=0.1, max_iter=500, random_state=42))
    model.fit(x, y)
    bounds = limits(x, y)
    def evaluate_set(samples, labels):
        out = model.predict_proba(samples)
        guesses = [model.classes_[p.argmax()] if p.max() >= MIN_PROBABILITY else REJECT for p in out]
        guarded = constrain(x, y, bounds, samples, guesses)
        return dict(test=len(labels), baseline=score(labels, guesses), guarded=score(labels, guarded))
    ordinary = evaluate_set(*partition(lang, TEST, False, seen))
    stress = evaluate_set(*partition(lang, ((160, 53),), False, seen, stress=True))
    return dict(train=len(y), original=ordinary, near_misses=stress)


if __name__ == "__main__":
    print(json.dumps(dict(scope="isolated_synthetic_same_engine", independent=False, live=False,
                          cutoff=MIN_PROBABILITY, languages={lang: evaluate(lang) for lang in PHRASES}),
                     sort_keys=True, indent=2))
