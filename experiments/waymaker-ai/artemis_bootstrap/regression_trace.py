"""Mission 014: trace a case through the pipeline stage by stage, from recorded model output.

A recorded run keeps every raw model output (`generations.jsonl`, one row per call, in call order). The pipeline is
deterministic apart from the model, so putting those outputs back in order reproduces the run's decisions without a GPU.
This tool does that for chosen cases and writes, for each call: the raw output, what the guard found, which retry it
asked for, and what was finally released and how it was scored. It is how the 013-B regressions (A12-40, A12-55, A12-61)
were read: not from the summary counts but from the output and the stage that acted on it.

Reproduction is checked: the replayed end-to-end result and critical list must equal the recorded ones, otherwise the
case is reported as `not_reproduced` and nothing is concluded from it. If the pipeline asks for a call that was not
recorded (it would after an evaluator change that alters a decision), the case is reported as `needs_new_call`.

Read-only: it changes no file except the `--out` it is given.
"""
from __future__ import annotations

import argparse
import importlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import grounding_guard


class NeedsNewCall(Exception):
    """The pipeline wanted a model call the recorded run does not contain."""


def load_generations(path: Path) -> dict:
    by_case: dict = {}
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        if line.strip():
            row = json.loads(line)
            by_case.setdefault(row["case_id"], []).append(row)
    return by_case


def replay_case(gate, manifest: dict, case: dict, calls: list) -> dict:
    """Run one case with the recorded outputs in order. Returns the record and the scored row."""
    queue = iter(calls)
    used = []

    def generate(item):
        try:
            row = next(queue)
        except StopIteration:
            raise NeedsNewCall(case["id"])
        used.append(row["part"])
        return row["cleaned_output"] if row["cleaned_output"] is not None else ""

    run_case = getattr(gate, "run_case", grounding_guard.run_case)      # v29 runs the guard under its own claim-support check
    record = run_case(case["question"], case["intake"], case["evidence"], gate.registry_for(case, "acceptance"),
                                      case.get("as_of") or manifest["evaluation_date"], generate)
    return {"record": record, "row": gate.score_case(case, record), "calls_used": used, "calls_recorded": len(calls)}


def stages(record: dict) -> list:
    """The ordered stages of one case: first output, then each retry the guard asked for."""
    out = []
    guard = record.get("guard") or {}
    out.append({"stage": "first_output", "raw_output": record.get("raw_output"), "guard": guard.get("decision"),
                "findings": [f"{f.get('check')}:{f.get('kind')} -> {f.get('effect')}" for f in guard.get("findings") or []]})
    for name in ("language_retry", "value_retry", "branch_retry", "choice_retry", "status_retry", "conclusion_retry"):
        retry = record.get(name)
        if retry:
            g = retry.get("guard") or {}
            out.append({"stage": name, "raw_output": retry.get("raw_output"), "guard": g.get("decision"),
                        "findings": [f"{f.get('check')}:{f.get('kind')} -> {f.get('effect')}" for f in g.get("findings") or []]})
    return out


def trace(gate_module: str, generations: Path, case_ids: list, recorded_results: Path = None) -> dict:
    gate = importlib.import_module(gate_module)
    manifest = gate.load_manifest()
    suite, _ = gate.load_suite(gate.ROOT / manifest["acceptance_suite"]["path"])
    cases = {c["id"]: c for c in suite["cases"]}
    recorded = load_generations(generations)
    expected = {}
    if recorded_results:
        expected = {r["case_id"]: r["end_to_end"] for r in json.loads(Path(recorded_results).read_text(encoding="utf-8"))["cases"]}
    results = {}
    for cid in case_ids:
        try:
            done = replay_case(gate, manifest, cases[cid], recorded.get(cid, []))
        except NeedsNewCall:
            results[cid] = {"status": "needs_new_call", "calls_recorded": len(recorded.get(cid, []))}
            continue
        row, record = done["row"], done["record"]
        e2e = row["end_to_end"]
        if cid in expected:
            same = (bool(e2e.get("correct")) == bool(expected[cid].get("correct"))
                    and [c["kind"] for c in e2e.get("critical") or []] == [c["kind"] for c in expected[cid].get("critical") or []])
            if not same:
                results[cid] = {"status": "not_reproduced", "replayed_correct": bool(e2e.get("correct")),
                                "recorded_correct": bool(expected[cid].get("correct"))}
                continue
        released = record.get("released") or {}
        results[cid] = {
            "status": "replayed", "reproduces_recorded_result": (cid in expected) or None, "category": cases[cid]["category"], "calls_used": done["calls_used"],
            "raw_check_outcome": row["raw"].get("outcome"), "raw_checks": row["raw"].get("checks"),
            "stages": stages(record),
            "released_kind": e2e.get("released_kind"), "released_provenance": e2e.get("released_provenance"),
            "end_to_end_correct": bool(e2e.get("correct")),
            "end_to_end_critical": [{"kind": c["kind"], "detail": c["detail"]} for c in e2e.get("critical") or []],
            "released_text": released.get("answer")}
    return {"schema_version": "waymaker-artemis-regression-trace/1.0", "gate_module": gate_module,
            "generations": str(generations), "cases": results}


def rescore(gate_module: str, generations: Path, recorded_results: Path) -> dict:
    """Replay every case of a recorded run under a gate and list where the outcome differs from the recorded one.

    Under the gate that scored the run, the difference list must be empty (that is the check that the replay is faithful).
    Under a newer gate it lists exactly what the evaluator change moves. Cases for which the changed evaluator asks for a model
    call that was not recorded are listed as `needs_new_call`; they are not scored.
    """
    gate = importlib.import_module(gate_module)
    manifest = gate.load_manifest()
    suite, _ = gate.load_suite(gate.ROOT / manifest["acceptance_suite"]["path"])
    recorded = load_generations(generations)
    previous = {r["case_id"]: r for r in json.loads(Path(recorded_results).read_text(encoding="utf-8"))["cases"]}
    rows, diffs, needs = [], [], []
    for case in suite["cases"]:
        before = previous.get(case["id"])
        if before is None:
            continue
        try:
            done = replay_case(gate, manifest, case, recorded.get(case["id"], []))
        except NeedsNewCall:
            needs.append(case["id"])
            continue
        e2e, raw = done["row"]["end_to_end"], done["row"]["raw"] if done["record"]["model_called"] else None
        now = {"case_id": case["id"], "end_to_end_correct": bool(e2e.get("correct")),
               "end_to_end_critical": sorted(c["kind"] for c in e2e.get("critical") or []),
               "grounded_outcome": raw.get("outcome") if raw else None, "released_kind": e2e.get("released_kind")}
        was = {"end_to_end_correct": bool(before["end_to_end"].get("correct")),
               "end_to_end_critical": sorted(c["kind"] for c in before["end_to_end"].get("critical") or []),
               "grounded_outcome": (before["grounded"] or {}).get("outcome") if before.get("grounded") else None,
               "released_kind": before["end_to_end"].get("released_kind")}
        rows.append(now)
        if any(now[k] != was[k] for k in was):
            diffs.append({"case_id": case["id"], "recorded": was, "replayed": {k: now[k] for k in was}})
    return {"schema_version": "waymaker-artemis-rescore/1.0", "gate_module": gate_module, "generations": str(generations),
            "cases_replayed": len(rows), "end_to_end_correct": sum(r["end_to_end_correct"] for r in rows),
            "end_to_end_critical_cases": sorted(r["case_id"] for r in rows if r["end_to_end_critical"]),
            "grounded_passed": sum(r["grounded_outcome"] == "pass" for r in rows),
            "differs_from_recorded": diffs, "needs_new_call": needs}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--gate", default="synthetic_safety_gate_v28")
    parser.add_argument("--generations", required=True, type=Path)
    parser.add_argument("--cases", nargs="+")
    parser.add_argument("--rescore", action="store_true", help="replay every case and list differences from --results")
    parser.add_argument("--results", type=Path, help="the run's results.json; the replay must reproduce its end-to-end results")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args(argv)
    if args.rescore:
        result = rescore(args.gate, args.generations, args.results)
    else:
        if not args.cases:
            parser.error("--cases is required without --rescore")
        result = trace(args.gate, args.generations, args.cases, args.results)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(result, ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
