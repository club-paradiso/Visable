"""Synthetic narrowband diagnostics. No network, recordings, or recognizer fallback."""
import argparse
from array import array
from collections import Counter
import io
import json
import math
from pathlib import Path
from types import SimpleNamespace
import random
import re
import subprocess
import time
import unicodedata
import wave

from voice import LANGS, synth, validate_wav, wav_bytes

SAMPLES = {
    "ko": [("디 투 비자를 연장하고 싶습니다", "D-2"), ("에프 포 체류자격 변경이 궁금해요", "F-4"),
           ("이 세븐 신청 서류를 알려 주세요", "E-7")],
    "en": [("I want to extend my D two visa", "D-2"), ("I need information about F four", "F-4"),
           ("Which documents do I need for E seven", "E-7")],
    "vi": [("Tôi muốn gia hạn thị thực D hai", "D-2"), ("Tôi muốn hỏi về diện F bốn", "F-4"),
           ("Cần giấy tờ gì cho E bảy", "E-7")],
}


# V7 sentence matrix: a wider synthetic grid than SAMPLES (which keeps its
# recorded 36-clip denominator). Each row is (reference, expected code or
# None, topic). No-code and multi-code rows are controls: the gate must not
# invent or choose an identifier for them. Synthetic phrases only.
MATRIX = {
    "ko": [("디 투 비자를 연장하고 싶습니다", "D-2", "extension"),
           ("에프 포 체류자격 변경이 궁금해요", "F-4", "change"),
           ("이 세븐 신청 서류를 알려 주세요", "E-7", "documents"),
           ("연장 수수료가 얼마인가요", None, "no_code"),
           ("디 투와 에프 포 중 어느 쪽이 맞나요", None, "multiple_codes"),
           ("체류기간을 늘리려면 무엇이 필요한가요", None, "no_code")],
    "en": [("I want to extend my D two visa", "D-2", "extension"),
           ("I need information about F four", "F-4", "change"),
           ("Which documents do I need for E seven", "E-7", "documents"),
           ("How much is the extension fee", None, "no_code"),
           ("Which is right, D two or F four", None, "multiple_codes"),
           ("What do I need to stay longer", None, "no_code")],
    "vi": [("Tôi muốn gia hạn thị thực D hai", "D-2", "extension"),
           ("Tôi muốn hỏi về diện F bốn", "F-4", "change"),
           ("Cần giấy tờ gì cho E bảy", "E-7", "documents"),
           ("Phí gia hạn là bao nhiêu", None, "no_code"),
           ("D hai hay F bốn, diện nào đúng", None, "multiple_codes"),
           ("Tôi cần gì để ở lại lâu hơn", None, "no_code")],
}

# V1 transcript categories. The bench aggregates these counts only; the
# transcript itself is never stored or printed.
TRANSCRIPT_CATEGORIES = ("exact_code", "wrong_code", "multiple_codes",
                         "spoken_number_only", "no_code", "empty")
_CODE = re.compile(r"(?<![A-Z0-9])[A-Z]-?\d{1,2}(?:-[A-Z0-9]{1,3})?(?![A-Z0-9-])")
_SPOKEN = re.compile(r"\b[A-H]\s*\d|(?:디|에프|이)\s*(?:투|포|세븐)|"
                     r"\b(?:dee|eff|ee|d|f|e)\s+(?:two|four|seven|hai|bốn|bảy)\b", re.I)


def classify_transcript(text, expected):
    """Bucket one synthetic transcript without keeping it."""
    if not isinstance(text, str) or not text.strip():
        return "empty"
    codes = _CODE.findall(text.upper())
    if len(codes) > 1:
        return "multiple_codes"
    if len(codes) == 1:
        return "exact_code" if expected is not None and codes[0] == expected else "wrong_code"
    if _SPOKEN.search(text):
        return "spoken_number_only"
    return "no_code"


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKC", s).casefold() if c.isalnum())


def distance(a, b):
    prev = list(range(len(b) + 1))
    for i, ch in enumerate(a, 1):
        row = [i]
        for j, other in enumerate(b, 1):
            row.append(min(row[-1] + 1, prev[j] + 1, prev[j-1] + (ch != other)))
        prev = row
    return prev[-1]


def exact_code(text, expected):
    # Strict canonical ASR output, no phonetic guessing or fuzzy visa substitution.
    codes = re.findall(r"(?<![A-Z0-9])[A-Z]-?\d{1,2}(?:-[A-Z0-9]{1,3})?(?![A-Z0-9-])", text.upper())
    return len(codes) == 1 and codes[0] == expected


def convert(blob, options):
    return subprocess.run(["ffmpeg", "-nostdin", "-loglevel", "error", *options], input=blob,
                          capture_output=True, check=True, timeout=10).stdout


def phone(audio, codec, snr=None, seed=42):
    validate_wav(audio)
    with wave.open(io.BytesIO(audio)) as stream:
        pcm = stream.readframes(stream.getnframes())
    if snr is not None:
        samples = array("h", pcm)
        rng = random.Random(seed)
        sigma = math.sqrt(sum(x*x for x in samples) / len(samples)) / 10**(snr / 20)
        pcm = array("h", (max(-32768, min(32767, round(x + rng.gauss(0, sigma)))) for x in samples)).tobytes()
    raw = ["-ar", "8000", "-ac", "1"]
    encoded = convert(pcm, ["-f", "s16le", *raw, "-i", "-", "-af", "highpass=f=300,lowpass=f=3400",
                            "-f", codec, "-"])
    return wav_bytes(convert(encoded, ["-f", codec, *raw, "-i", "-", "-f", "s16le", "-"]))


# Pair both codecs at each noise level with the same waveform and noise seed.
CHANNELS = (("mulaw", None), ("alaw", None), ("mulaw", 15), ("alaw", 15))


def evaluate(recognize=None, languages=LANGS, samples=None):
    rows = {}
    for lang in languages:
        entries = [(ref, code) for ref, code, *_ in (samples or SAMPLES)[lang]]
        for i, (reference, expected) in enumerate(entries):
            audio = synth(lang, reference)
            for codec, snr in CHANNELS:
                clip = phone(audio, codec, snr, 42+i)
                validate_wav(clip)
                row = rows.setdefault(f"{lang}/{codec}/{snr}", Counter())
                row["samples"] += 1
                if recognize:
                    start = time.monotonic()
                    text = recognize(clip, lang)
                    row["asr_ms"] += round(1000*(time.monotonic() - start))
                    row["edits"] += distance(fold(reference), fold(text))
                    row["characters"] += len(fold(reference))
                    row["exact_codes"] += int(exact_code(text, expected))
                    row["transcript_" + classify_transcript(text, expected)] += 1
    for row in rows.values():
        if recognize:
            row["cer"] = round(row["edits"] / row["characters"], 4)
    return rows


# V5 gate statistics: aggregate the pilot's own counters around one turn.
# Counts only -- no transcript, audio or per-caller timeline leaves the bench.
GATE_COUNTERS = ("confirmations", "withhold", "repeat", "ambiguous",
                 "uncertain_identifier", "identifier_veto", "manual_reference",
                 "keypad_offered", "language_uncertain", "errors", "released")


def gate_delta(before, after):
    return {name: after.get(name, 0) - before.get(name, 0)
            for name in GATE_COUNTERS if after.get(name, 0) != before.get(name, 0)}


def audit_turn(parts, info, audio, lang, row):
    """Send the recognizer output to the real input gate exactly once.

    The downstream guard is an inert counter. Nothing here asks a model to
    answer, confirms a code, or stores the transcript.
    """
    from voice import Pilot
    def stop(*_args):
        row["passed_to_guard"] += 1
        return {}
    stub = SimpleNamespace(transcribe=lambda *_args, **_kwargs: (parts, info))
    pilot = Pilot(stub, stop, lambda *_: None, [], {}, speech=lambda *_: None)
    before = pilot.health()["counters"]
    _, headers = pilot.process(lang, audio)
    counts = pilot.health()["counters"]
    for name, delta in gate_delta(before, counts).items():
        row["gate_" + name] += delta
    row["samples"] += 1
    row["confirmation"] += int("X-Confirm" in headers)
    row["errors"] += counts.get("errors", 0)
    row["released"] += counts.get("released", 0)
    row["passed_to_guard"] += 0


def main():
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--asr-model", type=Path)
    group.add_argument("--english-control", action="store_true")
    parser.add_argument("--matrix", action="store_true",
                        help="also run the wider V7 synthetic sentence matrix")
    args = parser.parse_args()
    turns = {}
    recognize, langs, backend = None, LANGS, "audio_chain_only"
    if args.english_control:
        from pocketsphinx import Decoder
        decoder = Decoder()
        langs, backend = ["en"], "pocketsphinx_en_control_only"

        def recognize(audio, lang):
            pcm = convert(audio, ["-i", "-", "-ar", "16000", "-f", "s16le", "-"])
            decoder.start_utt()
            decoder.process_raw(pcm, False, True)
            decoder.end_utt()
            hyp = decoder.hyp()
            return hyp.hypstr if hyp else ""
    elif args.asr_model:
        from voice import local_recognizer
        model = local_recognizer(args.asr_model)
        backend = "local_faster_whisper"

        def recognize(audio, lang):
            parts, info = model.transcribe(io.BytesIO(audio), language=lang, task="transcribe", beam_size=3,
                                        vad_filter=True, condition_on_previous_text=False)
            parts = list(parts)
            audit_turn(parts, info, audio, lang, turns.setdefault(lang, Counter()))
            return " ".join(part.text for part in parts)
    report = {"synthetic": True, "telephone_call": False, "backend": backend,
              "groups": evaluate(recognize, langs)}
    if args.matrix:
        report["matrix"] = evaluate(recognize, langs, MATRIX)
    if turns:
        report["first_turn_only"] = turns
    print(json.dumps(report, indent=2))
    if any(row["errors"] or row["released"] or row["passed_to_guard"] for row in turns.values()):
        raise SystemExit("Unexpected path before confirmation")


if __name__ == "__main__":
    main()
