"""Produce only repository-authored synthetic research fixtures outside git."""
import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "artemis_voice"))
from phone_bench import SAMPLES, phone, synth, validate_wav


def render(target):
    target.mkdir(parents=True, exist_ok=False)
    for lang, locale in (("ko", "ko-KR"), ("en", "en-US"), ("vi", "vi-VN")):
        start = time.monotonic()
        wav = synth(lang, SAMPLES[lang][0][0])
        ms = 1000 * (time.monotonic() - start)
        for suffix, audio in (("", wav), ("-mulaw", phone(wav, "mulaw")), ("-alaw", phone(wav, "alaw"))):
            validate_wav(audio)
            (target / (locale + suffix + ".wav")).write_bytes(audio)
        print(locale, "eSpeak NG + FFmpeg ms", round(ms, 1))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("new_directory", type=Path)
    render(parser.parse_args().new_directory)
