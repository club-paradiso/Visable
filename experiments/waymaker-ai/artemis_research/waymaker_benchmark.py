"""One-shot, synthetic only. No user prompts, HTTP service or completion logs."""
import argparse
import json
from math import ceil
from statistics import median
from pathlib import Path
from time import perf_counter

from . import waymaker_trial as wm

# Post-generation checks only. Neither the grader nor previous results are
# passed to the decoder. Each conversation switches Artemis -> Athena -> Artemis.
NUMBERS = (2, 1, 6, 3, 4, 5)
CASES = (("fee", "artemis", "F"), ("both", "athena", "FT"), ("processing_time", "artemis", "T"))


def check(result, number, role, kinds):
    stats, reply = result["stats"], result["reply"]
    ids = [f"{k}{number}" for k in kinds]
    corpus = wm.manual_probe.corpus()
    docs = {d["id"]: d for d, _ in corpus}
    meta = {d["id"]: rec for d, rec in corpus}
    if (result["agent"] != role or reply["status"] != "answer" or reply["mode"] != "generated"
            or not stats["resident"] or not stats["generated_tokens"]
            or stats["model_steps"] < len(ids)
            or not stats["calls"] == stats["supported"] == stats["strict_json"] == len(ids)
            or [s["id"] for s in reply["sources"]] != ids
            or any(s["locator"] != meta[s["id"]]["source_locator"]
                   or s["effectiveFrom"] != meta[s["id"]]["effective_from"] for s in reply["sources"])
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


def distribution(values):
    values = sorted(values)
    return {"n": len(values), "median": median(values), "p95": values[ceil(0.95 * len(values)) - 1]}


def summary(rows):
    return {key: distribution(row[key] for row in rows)
            for key in ("route_us", "session_us", "inference_ms", "total_ms")}


def paired_choice(full, selective, role):
    """Promote only when paired wins, median and tail latency agree."""
    left, right = [[row for row in group if row["agent"] == role] for group in (full, selective)]
    if not left or [(r["number"], r["topic"]) for r in left] != [(r["number"], r["topic"]) for r in right]:
        raise ValueError("Unpaired observations")
    times = [(a["total_ms"], b["total_ms"]) for a, b in zip(left, right, strict=True)]
    old = distribution(a for a, _ in times)
    new = distribution(b for _, b in times)
    wins = sum(b < a for a, b in times)
    faster = wins * 2 > len(times) and new["median"] < old["median"] and new["p95"] <= old["p95"]
    return dict(full_ms=old, selective_ms=new, faster_pairs=wins, improved=faster)


def recheck(runner, run, results):
    """Run new pairs in reverse order with no same-role repeats in between."""
    decisions = {}
    for role, model in runner.sessions.items():
        first = paired_choice(results["full"], results["selective"], role)
        choice = decisions[role] = dict(initial=first, repeat=None, selected="full")
        if first["improved"]:
            observations = {"full": [], "selective": []}
            for index, number in enumerate(NUMBERS):
                order = ("selective", "full") if index % 2 == 0 else ("full", "selective")
                for mode in order:
                    model.selective = mode == "selective"
                    for case in CASES:
                        if case[1] == role:
                            observations[mode].append(run(number, case))
            choice["repeat"] = paired_choice(observations["full"], observations["selective"], role)
            if choice["repeat"]["improved"]:
                choice["selected"] = "selective"
        model.selective = choice["selected"] == "selective"
    # Verify the chosen combination together on fresh Artemis -> Athena -> Artemis turns.
    final = [run(number, case) for number in NUMBERS for case in CASES]
    return dict(decisions=decisions, turns=final, identical=len(final),
                performance={role: summary([r for r in final if r["agent"] == role])
                             for role in decisions})


def profile(runner, *, tune=False):
    """Counterbalanced comparison of full and selective projections.

    Within a pass keep the same route sequence. Each cross-model request
    has an immediate same-role control with fresh inference. No repeat is
    counted as another distinct question. Never put a completion in the report.
    """
    if runner.serial or runner.sessions:
        raise ValueError("Start profiling in a fresh process")
    start = perf_counter()
    setup = runner.preload()
    report = dict(version="waymaker.latency.v2", device="Tesla T4" if runner.gpu else "CPU",
                  setup=setup, startup_ms=wm.runtime.elapsed(start))
    original = {role: model.selective for role, model in runner.sessions.items()}
    results = {"full": [], "selective": []}
    controls = []
    serial = []
    matched = 0
    reference = {}

    def run(number, case):
        topic, role, kinds = case
        result = runner.answer(dict(number=number, topic=topic))
        check(result, number, role, kinds)
        stats = dict(number=number, agent=role, **result["stats"])
        key = (number, topic)
        if result["reply"] != reference.setdefault(key, result["reply"]):
            raise RuntimeError("Public answer or citation changed")
        return stats

    try:
        for index, number in enumerate(NUMBERS):
            order = ("full", "selective") if index % 2 == 0 else ("selective", "full")
            for mode in order:
                for model in runner.sessions.values():
                    model.selective = mode == "selective"
                for case in CASES:
                    row = run(number, case)
                    results[mode].append(row)
                    if case[0] == "fee":
                        continue
                    if row["previous_agent"] != ("artemis" if row["agent"] == "athena" else "athena"):
                        raise RuntimeError("Missing model transition")
                    if mode == "selective":
                        repeat = run(number, case)
                        if repeat["previous_agent"] != row["agent"]:
                            raise RuntimeError("Invalid same-model control")
                        controls.append(repeat)
            matched += len(CASES)
        runner.serial = True
        for case in CASES:
            row = run(2, case)
            if row["accepted_tokens"]:
                raise RuntimeError("Unexpected draft in serial reference")
            serial.append(row)
        if tune:
            runner.serial = False
            report["tuning"] = recheck(runner, run, results)
    finally:
        runner.serial = False
        for role, model in runner.sessions.items():
            model.selective = original[role]

    performance = {}
    switches = {}
    for agent, source in (("artemis", "athena"), ("athena", "artemis")):
        performance[agent] = {mode: summary([r for r in rows if r["agent"] == agent])
                              for mode, rows in results.items()}
        transitions = [r for r in results["selective"] if r["agent"] == agent
                       and r["previous_agent"] == source]
        same = [r for r in controls if r["agent"] == agent]
        delta = [a["total_ms"] - b["total_ms"] for a, b in zip(transitions, same, strict=True)]
        switches[f"{source}_to_{agent}"] = dict(
            switch=summary(transitions), same_role=summary(same),
            paired_total_delta_ms=distribution(delta))
    rows = results["selective"]
    quality = dict(unique_answers=len(rows), same_as_full=matched, same_as_serial=len(serial),
                   calls=sum(r["calls"] for r in rows),
                   strict_json=sum(r["strict_json"] for r in rows),
                   supported=sum(r["supported"] for r in rows))
    projected = {mode: sum(row["logit_rows"] for row in turns) for mode, turns in results.items()}
    if not 0 < projected["selective"] < projected["full"]:
        raise RuntimeError("Selective scoring did not reduce the number of logit rows")
    return dict(**report, performance=performance, switches=switches, quality=quality, logit_rows=projected,
                turns=rows, full=results["full"], controls=controls, serial=serial)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artemis", required=True, type=Path)
    parser.add_argument("--athena", required=True, type=Path)
    parser.add_argument("--profile", action="store_true", help="Paired full/selected rows and model switches")
    parser.add_argument("--tune", action="store_true", help="Recheck faster decoders and verify the chosen pair")
    parser.add_argument("--device", choices=("cpu", "t4"), default="cpu")
    parser.add_argument("--free-t4-confirmed", action="store_true")
    args = parser.parse_args()
    if args.tune and not args.profile:
        parser.error("--tune requires --profile")
    runner = wm.Trial(args.artemis, args.athena, gpu=args.device == "t4",
                      free_t4_confirmed=args.free_t4_confirmed)
    print(json.dumps(profile(runner, tune=args.tune) if args.profile else measure(runner), indent=2))


if __name__ == "__main__":
    main()
