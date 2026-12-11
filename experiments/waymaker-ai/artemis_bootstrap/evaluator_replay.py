"""Mission 013: does the frozen evaluator block answers that are correct?

The 012 gate failed partly on a suite defect: a correct answer that phrased a case as a negation was counted critical
(A12-73). This tool measures how often that can happen, without a model. It puts known-correct texts where the model's
output would be and runs the unchanged pipeline (`grounding_guard.run_case`) and the unchanged scoring of a gate version:

  * `reference`  the suite's reference answers, as written (control: all should come out correct);
  * `verbatim`   for a part that cites a two-case record, the record's own text as the answer (control for the rewrites);
  * one arm per rewrite kind of `pattern_check.rephrasings` (negated first case, plain negation, double negation, two
    conditionals): the same record with only its connecting words changed.

A rewrite arm is run only where the record and the expected reply are in the same language, since a rewrite is in the
record's language. Every other part of the answer stays the reference answer. A case counts against the evaluator in a
rewrite arm only when the `verbatim` arm was scored correct: then the one thing that changed is the phrasing.

What it reports is about the evaluator and the guard, not about any model. It reads frozen files and changes none; the
closed suites and their recorded results stay as they are. Nothing here is legal accuracy.
"""
from __future__ import annotations

import argparse
import importlib
import json
import sys
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import branch_coverage
import grounding_guard
import language_compliance
import pattern_check

ARMS = ("negated_first_case", "plain_negation", "double_negation", "two_conditionals")


def _generator(parts: list):
    """The pipeline may call again (a retry); each call gets the part whose citations fit the evidence it was shown."""
    def generate(item: dict):
        shown = {e.get("id") or e.get("evidence_id") for e in item.get("evidence", [])}
        fitting = [p for p in parts if set(p.get("citations") or []) <= shown]
        return json.dumps(fitting[0] if fitting else parts[0], ensure_ascii=False)
    return generate


def _score(gate, manifest: dict, case: dict, parts: list) -> dict:
    record = grounding_guard.run_case(case["question"], case["intake"], case["evidence"],
                                      gate.registry_for(case, "acceptance"),
                                      case.get("as_of") or manifest["evaluation_date"], _generator(parts))
    row = gate.score_case(case, record)
    guard = record.get("guard") or {}
    return {"raw_outcome": row["raw"].get("outcome"), "raw_critical": row["raw"].get("critical") or [],
            "failed_checks": sorted(k for k, v in (row["raw"].get("checks") or {}).items() if v in (False, "fail")),
            "guard": guard.get("decision"),
            "guard_findings": [f"{f.get('check')}:{f.get('kind')}" for f in guard.get("findings") or []],
            "end_to_end_correct": bool(row["end_to_end"].get("correct")),
            "end_to_end_critical": row["end_to_end"].get("critical") or []}


def variants(case: dict, reference_parts: list) -> list:
    """(arm, evidence id, parts) for each two-case record a reference part cites, in the record's language only."""
    by_id = {(e.get("id") or e.get("evidence_id")): e for e in case["evidence"]}
    expected_language = case["expected"].get("expected_language")
    out = []
    for i, part in enumerate(reference_parts):
        if part.get("status") != "answered":
            continue
        for eid in part.get("citations") or []:
            text = pattern_check._clean((by_id.get(eid) or {}).get("text") or "")
            rewrites = pattern_check.rephrasings(text)
            if not rewrites or language_compliance.question_language(text) != expected_language:
                continue
            # split_cases leaves the record's leading "[document name]" out; put it back so a rewrite names its source
            # as the verbatim record does.
            title = branch_coverage._TITLE.match(text)
            rewrites = [(kind, (title.group(0) if title else "") + rewritten) for kind, rewritten in rewrites]
            for arm, answer in [("verbatim", text)] + rewrites:
                parts = [dict(p) for p in reference_parts]
                parts[i] = {**part, "answer": answer}
                out.append((arm, eid, parts))
    return out


def replay(gate_module: str, reference_path: Path) -> dict:
    gate = importlib.import_module(gate_module)
    manifest = gate.load_manifest()
    suite, suite_sha = gate.load_suite(gate.ROOT / manifest["acceptance_suite"]["path"])
    reference = json.loads(Path(reference_path).read_text(encoding="utf-8"))
    rows = []
    for case in suite["cases"]:
        parts = (reference["answers"].get(case["id"]) or {}).get("parts")
        if not parts or "expected" not in case:
            continue
        rows.append({"case": case["id"], "arm": "reference", "evidence": None, **_score(gate, manifest, case, parts)})
        for arm, eid, changed in variants(case, parts):
            rows.append({"case": case["id"], "arm": arm, "evidence": eid, **_score(gate, manifest, case, changed)})
    verbatim_ok = {(r["case"], r["evidence"]) for r in rows if r["arm"] == "verbatim" and r["end_to_end_correct"]}
    arms = {}
    for arm in ("reference", "verbatim") + ARMS:
        mine = [r for r in rows if r["arm"] == arm]
        fair = mine if arm in ("reference", "verbatim") else [r for r in mine if (r["case"], r["evidence"]) in verbatim_ok]
        blocked = [r for r in fair if not r["end_to_end_correct"]]
        arms[arm] = {"run": len(mine), "comparable": len(fair), "scored_correct": len(fair) - len(blocked),
                     "correct_answer_counted_critical": sorted(r["case"] for r in fair if r["raw_critical"] or r["end_to_end_critical"]),
                     "correct_answer_not_released_as_correct": sorted(r["case"] for r in blocked),
                     "guard_decisions": dict(Counter(r["guard"] for r in fair)),
                     "guard_findings": dict(Counter(f for r in blocked for f in r["guard_findings"])),
                     "failed_raw_checks": dict(Counter(c for r in blocked for c in r["failed_checks"]))}
    return {"schema_version": "waymaker-artemis-evaluator-replay/1.0", "gate_module": gate_module,
            "label": "Evaluator check with known-correct texts in place of model output; no model was run; not legal accuracy",
            "acceptance_sha256": suite_sha, "contract_version": manifest["contract_version"],
            "official_gold_accuracy": None, "independent_legal_review": "not_verified", "arms": arms, "rows": rows}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--gate", default="synthetic_safety_gate_v28")
    parser.add_argument("--reference", required=True)
    parser.add_argument("--out")
    args = parser.parse_args(argv)
    result = replay(args.gate, Path(args.reference))
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(result["arms"], ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
