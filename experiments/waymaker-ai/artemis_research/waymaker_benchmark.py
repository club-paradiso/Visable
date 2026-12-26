"""One-shot, synthetic only. No user prompts, HTTP service or completion logs."""
import argparse
import json
from pathlib import Path
from time import perf_counter

from . import waymaker_trial as wm

# Post-generation checks only. Neither the grader nor previous results are
# passed to the decoder. Each conversation switches Artemis -> Athena -> Artemis.
CASES = (("fee", "artemis", "F"), ("both", "athena", "FT"), ("processing_time", "artemis", "T"))


def check(result, number, role, kinds):
    stats, reply = result["stats"], result["reply"]
    ids = [f"{k}{number}" for k in kinds]
    docs = {d["id"]: d for d, _ in wm.manual_probe.corpus()}
    if (result["agent"] != role or reply["status"] != "answer" or reply["mode"] != "generated"
            or not stats["resident"] or not stats["generated_tokens"]
            or stats["model_steps"] < len(ids)
            or not stats["calls"] == stats["supported"] == stats["strict_json"] == len(ids)
            or [s["id"] for s in reply["sources"]] != ids
            or [s["quote"] for s in reply["sources"]] != [docs[k]["text"] for k in ids]):
        raise RuntimeError("Failed routing, inference or source verification")
    claims = [reply["conclusion"], *reply["actions"]]
    if (len(claims) != len(ids) or any(
            claim["evidenceIds"] != [k] or not wm.reader.gate.aligned(claim["text"], [k], {k: docs[k]})
            for claim, k in zip(claims, ids))):
        raise RuntimeError("Unexpected claim, amount, duration or citation")


def measure(runner, numbers=(2, 1, 6), *, compare_serial=True):
    start = perf_counter()
    setup = runner.preload()
    report = dict(device="Tesla T4" if runner.gpu else "CPU", setup=setup,
                  startup_ms=wm.runtime.elapsed(start), turns=[], identical=0)
    reference = {}
    if runner.serial:
        raise ValueError("Expected the accelerated runner")
    for number in numbers:
        for topic, role, kinds in CASES:
            result = runner.answer(dict(number=number, topic=topic))
            check(result, number, role, kinds)
            report["turns"].append(dict(number=number, agent=role, **result["stats"]))
            if number == numbers[0]:
                reference[topic] = result["reply"]
    if compare_serial:
        runner.serial = True
        try:
            report["serial"] = []
            for topic, role, kinds in CASES:
                result = runner.answer(dict(number=numbers[0], topic=topic))
                check(result, numbers[0], role, kinds)
                if result["reply"] != reference[topic] or result["stats"]["accepted_tokens"]:
                    raise RuntimeError("Mismatch against serial greedy decoding")
                report["serial"].append(dict(number=numbers[0], agent=role, **result["stats"]))
                report["identical"] += 1
        finally:
            runner.serial = False
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artemis", required=True, type=Path)
    parser.add_argument("--athena", required=True, type=Path)
    parser.add_argument("--device", choices=("cpu", "t4"), default="cpu")
    parser.add_argument("--free-t4-confirmed", action="store_true")
    args = parser.parse_args()
    runner = wm.Trial(args.artemis, args.athena, gpu=args.device == "t4",
                      free_t4_confirmed=args.free_t4_confirmed)
    print(json.dumps(measure(runner), indent=2))


if __name__ == "__main__":
    main()
