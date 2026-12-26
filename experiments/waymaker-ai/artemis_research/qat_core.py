"""Public Q4_0 CPU model on six fictional extension requests, optionally over local SIP.

No Artemis adapter or user input. Use a trusted offline llama-completion binary.
Only the system prefix is cached. Expected output is used for grading only.
"""
import argparse
from functools import partial
import json
from pathlib import Path
import re
import subprocess
import sys
from tempfile import TemporaryDirectory
import time
from unittest.mock import patch

from artemis_service import engine, keypad_fixture
from artemis_bootstrap import gemma4_runtime
from . import gguf_probe

VOICE = Path(__file__).resolve().parents[1] / "artemis_voice"
PRICES = {"ko": "23,000원", "en": "23,000 won", "vi": "23.000 won"}
PREFIX = "<|turn>system\n" + gemma4_runtime.SYSTEM_PROMPTS["v18"].strip() + "<turn|>\n<|turn>user\n"


def predict(binary, model, cache, prompt, *, prefill=False):
    if prefill and prompt != PREFIX:
        raise ValueError("Only cache the static system prefix")
    start = time.perf_counter()
    proc = subprocess.run([
        binary, "--offline", "-m", model, "--no-conversation", "--no-display-prompt",
        "--temp", "0", "--seed", "42", "-t", "3", "-ngl", "0", "-c", "4096", "--perf",
        "--prompt-cache", cache, *([] if prefill else ["--prompt-cache-ro"]),
        "-n", "1" if prefill else "256", "--no-warmup", "-p", prompt,
    ], input="", text=True, capture_output=True, check=True, timeout=140 if prefill else 44)
    raw = proc.stdout.rstrip().removesuffix(" [end of text]").strip()
    stats = dict(ms=round(1000 * (time.perf_counter() - start)), chars=len(raw))
    for k, v, n in re.findall(r"(prompt eval|eval) time\s*=\s*([0-9.]+) ms /\s*(\d+)", proc.stderr):
        stats[k.replace(" ", "_")] = dict(ms=float(v), tokens_or_runs=int(n))
    return raw, stats


def fixture(infer, *amounts, **kwargs):
    core, _, expected = keypad_fixture.service_for(*amounts, **kwargs)
    calls = []

    def generate(item):
        stats = {}
        calls.append(stats)
        messages = gemma4_runtime.build_messages(item, "v18")
        if messages[0]["content"] != gemma4_runtime.SYSTEM_PROMPTS["v18"]:
            raise ValueError("unexpected system")
        # Gemma 4 IT, no thinking. llama-completion inserts BOS.
        prompt = PREFIX + messages[1]["content"].strip() + "<turn|>\n<|turn>model\n"
        try:
            raw, times = infer(prompt)
        except Exception as exc:
            stats["error"] = type(exc).__name__
            raise
        stats.update(times)
        try:
            parsed = json.loads(raw)
        except json.JSONDecodeError:
            stats["strict_json"] = False
        else:
            stats.update(strict_json=True, matches_fixture=parsed == expected)
        return raw

    core.generate = generate
    return core, calls, expected


def text_cases(infer):
    for lang, price in PRICES.items():
        for topic in ("fee", "documents"):
            core, calls, expected = fixture(infer, price, lang=lang, documents=topic == "documents")
            start = time.perf_counter()
            out = core.ask_extension("X-8-3", topic, lang)
            yield dict(lang=lang, topic=topic, route=out["route"], status=out["status"],
                       exact=out["answer"] == expected["answer"], cited=out["citations"] == expected["citations"],
                       wall_ms=round(1000 * (time.perf_counter() - start)), calls=calls)


def local_sip(infer, folder):
    from artemis_service import sip_replay
    sys.path.insert(0, str(VOICE))
    import sip_loopback as sip
    known = json.loads((VOICE / "phone_asr_results.json").read_text())["runs"]
    digest = gguf_probe.weights_store.sha256_file(folder / "model.bin")
    name = next((r["model"] for r in known.values() if r["model_sha256"] == digest), None)
    if not name:
        raise ValueError("unrecognized speech model")
    asr = sip.voice.local_recognizer(folder)
    observed = []

    def factory(*args, **kwargs):
        session = fixture(infer, *args, **kwargs)
        observed.append(session[1])
        return session

    exercise = partial(sip_replay.call, cases=None, calls=None, sip=sip,
                       topic="fee", asr=asr, fixture_factory=factory)
    with TemporaryDirectory(dir="/dev/shm") as tmp, patch.object(sip, "call", exercise):
        results = sip.run(Path(tmp))
    pairs = {(r["lang"], r["codec"]) for r in results}
    if (len(results) != 6 or pairs != {(lang, c) for lang in PRICES for c in ("PCMA", "PCMU")}
            or len(observed) != 6 or any(len(calls) != 1 for calls in observed)):
        raise ValueError("incomplete SIP or generation coverage")
    return dict(asr=name, live_generation=True, scope="synthetic_loopback_qat_whisper",
                calls=observed, results=results)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("binary", type=Path)
    p.add_argument("model", type=Path)
    p.add_argument("--sip-asr", type=Path, help="Use local Whisper and explicit DTMF instead of text")
    args = p.parse_args()
    if (args.model.stat().st_size != gguf_probe.SIZE
            or gguf_probe.weights_store.sha256_file(args.model) != gguf_probe.DIGEST):
        raise ValueError("expected pinned public QAT")
    if engine.grounding_guard.CONTRACT_VERSION != "v18":
        raise ValueError("unexpected contract")
    with TemporaryDirectory() as root:
        cache = Path(root) / "system"
        infer = partial(predict, args.binary, args.model, cache)
        _, cold = infer(PREFIX, prefill=True)
        if not cache.is_file():
            raise ValueError("prefix cache unavailable")
        print(json.dumps(dict(scope="fictional_core_v18", synthetic=True, adapter=None, model=gguf_probe.MODEL,
                              revision=gguf_probe.REVISION, system_prefill=cold)), flush=True)
        if args.sip_asr:
            print(json.dumps(local_sip(infer, args.sip_asr)), flush=True)
        else:
            for row in text_cases(infer):
                print(json.dumps(row), flush=True)


if __name__ == "__main__":
    main()
