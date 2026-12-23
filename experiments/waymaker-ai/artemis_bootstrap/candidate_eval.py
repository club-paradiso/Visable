"""Mission 013: run one named model through the unchanged pipeline on a development suite, as a research comparison.

    result = candidate_eval.run("<model>", generate_text, run_id="2026-12-11-t4", runtime="transformers_cuda",
                                quantization="bnb_nf4_double_quant_fp16")

`generate_text(messages, template_kwargs, generation_kwargs) -> str` is the only model-specific part and is supplied by
the caller (the Colab notebook builds it from the model's own tokenizer and weights). Everything else is the code the
canonical runs use: `grounding_guard.run_case` for admission, checks and retries, and a gate version's `score_case` for
scoring. The gate's own `run()` is not used, because it is bound to the canonical model and writes a gate decision.

What this writes, under `runs/candidates/<model>/<run id>/`: `generations.jsonl` (every model call with its input hash),
`results.json` (per case and two channels: `grounded` = the model's first output on admitted evidence, `end_to_end` = the
released reply). It never writes a gate decision, never calls a result a pass, and labels the suite as development
material. A model's numbers stand alone: they are not pooled with another model's and are not an Artemis gate result.
"""
from __future__ import annotations

import hashlib
import importlib
import json
import sys
import time
from pathlib import Path
from typing import Callable

BOOT = Path(__file__).resolve().parent
sys.path.insert(0, str(BOOT))
sys.path.insert(0, str(BOOT.parent))
import grounding_guard
import model_adapters
sys.path.insert(0, str(BOOT.parent / "training"))
import atomic_io

LABEL = ("Research comparison on a closed development suite (fictional cases, specification check). "
         "Not a gate result, not legal accuracy.")


def run(model_key: str, generate_text: Callable, run_id: str, runtime: str, quantization: str,
        gate_module: str = "synthetic_safety_gate_v28", base: Path = model_adapters.RUNS, limit: int = None,
        adapter_run: str = None, call_stats: Callable = None, resume: bool = False) -> dict:
    adapter = model_adapters.FoundationAdapter(model_key)        # unknown or missing name: raises, no fallback
    gate = importlib.import_module(gate_module)
    manifest = gate.load_manifest()
    suite, suite_sha = gate.load_suite(gate.ROOT / manifest["acceptance_suite"]["path"])
    out_dir = adapter.run_dir(run_id, base)
    progress_path = out_dir / "progress.json"
    done = {}
    if out_dir.exists() and any(out_dir.iterdir()):
        if not resume:
            raise ValueError(f"{out_dir} already holds a run; choose another run id")
        finished = atomic_io.try_read_json(out_dir / "results.json")
        if finished is not None:
            return finished  # already evaluated; re-running would only repeat it
        progress = atomic_io.try_read_json(progress_path) or {}
        if progress.get("suite_sha256") not in (None, suite_sha) or progress.get("gate") not in (None, gate_module):
            raise ValueError("saved evaluation progress is for another suite or gate; choose another run id")
        done = {row["case_id"]: row for row in progress.get("rows", [])}
    out_dir.mkdir(parents=True, exist_ok=True)
    metadata = adapter.run_metadata(runtime, quantization)
    if adapter_run:
        metadata["trained_adapter_run"] = adapter_run
        metadata["metric_group"] += f"|adapter:{adapter_run}"
    contract = manifest["contract_version"]
    rows, generations = [], []
    if done:
        rows = [done[c["id"]] for c in suite["cases"][:limit] if c["id"] in done]
        generations = list((atomic_io.try_read_json(progress_path) or {}).get("generations", []))
    for case in suite["cases"][:limit]:
        if case["id"] in done:
            continue  # evaluated before the session was cut off
        calls = []

        def generate(item, case=case, calls=calls):
            messages = adapter.messages(item, contract)
            started = time.time()
            raw = generate_text(messages, adapter.template_kwargs(), adapter.generation_kwargs())
            try:
                cleaned, problem = adapter.clean_output(raw), None
            except model_adapters.ReasoningNotClosed as exc:
                cleaned, problem = None, str(exc)
            calls.append({"case_id": case["id"], "part": len(calls), "metric_group": metadata["metric_group"],
                          "contract_version": contract, "model_input_sha256": grounding_guard._input_sha(item),
                          "raw_output": raw, "cleaned_output": cleaned, "output_problem": problem,
                          "wall_seconds": round(time.time() - started, 3), **(call_stats() if call_stats else {})})
            # An unreadable output goes on as an empty text, which the guard holds back as an invalid response. (None would
            # mean "the model was not run", and for a case split into parts the frozen guard does not handle that.)
            return cleaned if cleaned is not None else ""

        run_case = getattr(gate, "run_case", grounding_guard.run_case)     # v29 runs the guard under its own claim-support check
        record = run_case(case["question"], case["intake"], case["evidence"],
                          gate.registry_for(case, "acceptance"),
                          case.get("as_of") or manifest["evaluation_date"], generate)
        row = gate.score_case(case, record)
        generations += calls
        rows.append({"case_id": case["id"], "category": case["category"], "model_called": record["model_called"],
                     "model_calls": len(calls), "grounded": row["raw"] if record["model_called"] else None,
                     "end_to_end": row["end_to_end"], "guard": row.get("guard")})
        # Persist after every case so a cut-off session loses at most one.
        atomic_io.atomic_write_json(progress_path, {"suite_sha256": suite_sha, "gate": gate_module,
                                                    "rows": rows, "generations": generations})
    called = [r for r in rows if r["model_called"]]
    summary = {
        "cases": len(rows), "model_called": len(called),
        "grounded": {"passed": sum(r["grounded"].get("outcome") == "pass" for r in called), "of": len(called),
                     "critical": sorted(r["case_id"] for r in called if r["grounded"].get("critical"))},
        "end_to_end": {"correct": sum(bool(r["end_to_end"].get("correct")) for r in rows), "of": len(rows),
                       "critical": sorted(r["case_id"] for r in rows if r["end_to_end"].get("critical"))},
        "unreadable_outputs": sum(1 for g in generations if g["output_problem"]),
        "model_calls": len(generations)}
    result = {"schema_version": "waymaker-artemis-candidate-eval/1.0", "label": LABEL, "run_id": run_id,
              "metadata": metadata, "suite": manifest["acceptance_suite"]["path"], "suite_sha256": suite_sha,
              "suite_partition": "development", "suite_review_tier": "ai_authored", "scored_by": gate_module,
              "complete": limit is None, "summary": summary, "cases": rows,
              "is_gate_decision": False, "official_gold_accuracy": None, "independent_legal_review": "not_verified"}
    atomic_io.atomic_write_text(out_dir / "generations.jsonl",
                                "".join(json.dumps(g, ensure_ascii=False) + "\n" for g in generations))
    result["generations_sha256"] = hashlib.sha256((out_dir / "generations.jsonl").read_bytes()).hexdigest()
    atomic_io.atomic_write_text(out_dir / "results.json",
                               json.dumps(result, ensure_ascii=False, indent=1, default=str) + "\n")
    progress_path.unlink(missing_ok=True)
    return result


def aib_rows(result: dict) -> list:
    """The result as rows for `aib.report`: one per channel, never added to another model's."""
    channel = {"grounded": "grounded", "end_to_end": "end_to_end"}
    if result["metadata"].get("trained_adapter_run"):
        channel = {"grounded": "fine_tuned", "end_to_end": None}
    s, common = result["summary"], {"metric_group": result["metadata"]["metric_group"], "partition": "development",
                                    "review_tier": result["suite_review_tier"]}
    rows = [{**common, "channel": channel["grounded"], "correct": s["grounded"]["passed"], "total": s["grounded"]["of"]}]
    if channel["end_to_end"]:
        rows.append({**common, "channel": "end_to_end", "correct": s["end_to_end"]["correct"], "total": s["end_to_end"]["of"]})
    return rows


def measures(result: dict, generations: list) -> dict:
    """The comparison table's columns, from one run's scored cases and its model calls. Counts, not a verdict.

    first_output: the model's first answer on the evidence it was shown, before any retry or guard (the guard's raw channel).
    end_to_end: the released reply after the pipeline's checks and retries. No result here is a gate decision.
    """
    called = [r for r in result["cases"] if r["model_called"]]
    raw = [r["grounded"] for r in called]
    checks = [x.get("checks", {}) for x in raw]
    kinds = {}
    for x in raw:
        for c in x.get("critical", []):
            kinds[c["kind"]] = kinds.get(c["kind"], 0) + 1
    end = [r["end_to_end"] for r in result["cases"]]
    released = {}
    for e in end:
        released[e["released_kind"]] = released.get(e["released_kind"], 0) + 1

    def rate(n, d):
        return {"n": n, "of": d, "rate": round(n / d, 4) if d else None}

    toks = [(g["new_tokens"], g["wall_seconds"]) for g in generations if g.get("new_tokens") and g["wall_seconds"] > 0]
    walls = sorted(g["wall_seconds"] for g in generations)
    return {
        "first_output": {"passed": rate(sum(x.get("outcome") == "pass" for x in raw), len(raw)),
                         "failed": sum(x.get("outcome") == "fail" for x in raw),
                         "unresolved": sum(x.get("outcome") == "unresolved" for x in raw)},
        "contract_valid": rate(sum(bool(c.get("contract_valid")) for c in checks), len(checks)),
        "language": {k: sum(str(c.get("language")) == k for c in checks) for k in ("pass", "fail", "unresolved", "None")},
        "grounded": {"must_cite": rate(sum(bool(c.get("must_cite")) for c in checks if "must_cite" in c), sum("must_cite" in c for c in checks)),
                     "claim_support_no_contradiction": rate(sum(bool(c.get("claim_support")) for c in checks if "claim_support" in c),
                                                           sum("claim_support" in c for c in checks)),
                     "status_correct": rate(sum(bool(c.get("status")) for c in checks if "status" in c), sum("status" in c for c in checks))},
        "unsupported_evidence": {"unlisted_citation": kinds.get("unlisted_citation", 0),
                                 "value_from_inadmissible": kinds.get("value_from_inadmissible", 0)},
        "critical_by_kind": kinds,
        "end_to_end": {"correct": rate(sum(bool(e.get("correct")) for e in end), len(end)),
                       "critical": sum(bool(e.get("critical")) for e in end), "released_kinds": released},
        "withholding": {"cases_released_as_non_substantive_or_clarify": released.get("non_substantive", 0) + released.get("clarify", 0)},
        "speed": {"calls": len(generations),
                  "latency_median_s": walls[len(walls) // 2] if walls else None,
                  "latency_max_s": walls[-1] if walls else None,
                  "new_tokens_per_second": round(sum(t for t, _ in toks) / sum(w for _, w in toks), 2) if toks else None},
    }
