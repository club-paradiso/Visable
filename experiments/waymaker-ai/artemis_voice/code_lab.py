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


def partition(lang, settings, training, seen):
    phrases = PHRASES[lang] + (() if training else NOVEL[lang])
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
                processed = phone(clip, codec, snr, (10000 if training else 20000) + 4*i + j)
                xs.append(features(processed))
                ys.append(CODES[label] if label < len(CODES) else REJECT)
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


def evaluate(lang):
    seen = set()
    x, y = partition(lang, TRAIN, True, seen)
    samples, labels = partition(lang, TEST, False, seen)
    model = make_pipeline(StandardScaler(), LogisticRegression(C=0.1, max_iter=500, random_state=42))
    model.fit(x, y)
    out = model.predict_proba(samples)
    guesses = [model.classes_[p.argmax()] if p.max() >= MIN_PROBABILITY else REJECT for p in out]
    return dict(train=len(y), test=len(labels), **score(labels, guesses))


if __name__ == "__main__":
    print(json.dumps(dict(scope="isolated_synthetic_same_engine", independent=False, live=False,
                          cutoff=MIN_PROBABILITY, languages={lang: evaluate(lang) for lang in PHRASES}),
                     sort_keys=True, indent=2))
