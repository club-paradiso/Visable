"""Optional cross-branch boundary check, with no telephony, live ASR or GPU.

Install the reviewed sibling artemis_voice sources in the same checkout or
point --voice-dir at a trusted checkout of that package. Never load arbitrary
caller paths. Run locally only. No recordings, text or candidate outputs saved.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import sys
from types import SimpleNamespace

from .engine import Engine, ROOT
import grounding_guard
import regression_trace
import synthetic_safety_gate_v31 as gate
from waymaker_ai.evidence_registry import synthetic_registry


class ScriptedASR:
    def __init__(self, question):
        self.question = question

    def transcribe(self, *_args, **_kwargs):
        return [SimpleNamespace(text=self.question)], None


def run(voice):
    suite, _ = gate.load_suite(ROOT / gate.load_manifest()["acceptance_suite"]["path"])
    folder = ROOT / "artemis_bootstrap/runs/mission014/seed42_m015"
    calls = regression_trace.load_generations(next(folder.glob("*__generations.jsonl")))
    metrics = Counter()
    clip = voice.wav_bytes(bytes(16000))
    for case in suite["cases"]:
        queue = iter(calls.get(case["id"], []))
        lang = case["expected"]["expected_language"]
        def generate(item, queue=queue):
            call = next(queue, None)
            if call is None or call["model_input_sha256"] != grounding_guard._input_sha(item):
                metrics["unmatched_calls"] += 1
                raise ValueError("No matching recorded output")
            metrics["matched_calls"] += 1
            return call["raw_output"]

        registry = synthetic_registry(case["registry"], "offline bridge test")
        core = Engine(case["evidence"], registry, generate)
        pilot = voice.Pilot(asr=ScriptedASR(case["question"]), core=core, speech=lambda *_: None)
        _, headers = pilot.process(lang, clip)
        if "X-Confirm" in headers:
            metrics["scripted_confirmations"] += 1
            pilot.process(lang, clip, headers["X-Confirm"])
        stats = pilot.health()["counters"]
        outcome = next((name for name in ("released", "repeat", "withhold") if stats.get(name)), "other")
        metrics[outcome] += 1
        metrics["errors"] += stats.get("errors", 0)
        if case["expected"]["end_to_end"] == "release_substantive":
            metrics["expected_substantive"] += 1
            metrics["substantive_delivered"] += int(outcome == "released")
        elif outcome == "released":
            metrics["unexpected_release"] += 1
    return metrics


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--voice-dir", type=Path, default=ROOT / "artemis_voice")
    voice_dir = parser.parse_args().voice_dir.resolve()
    if not (voice_dir / "voice.py").is_file():
        parser.error("Voice pilot checkout required")
    sys.path.insert(0, str(voice_dir))
    import voice
    counts = run(voice)
    print(json.dumps(dict(scope="synthetic_delivery_only", counts=counts), sort_keys=True))
    if counts["unexpected_release"] or counts["errors"] or counts["unmatched_calls"]:
        raise SystemExit(1)
