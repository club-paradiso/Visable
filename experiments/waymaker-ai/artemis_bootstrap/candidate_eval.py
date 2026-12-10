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

LABEL = ("Research comparison on a closed development suite (fictional cases, specification check). "
         "Not a gate result, not legal accuracy.")


def run(model_key: str, generate_text: Callable, run_id: str, runtime: str, quantization: str,
        gate_module: str = "synthetic_safety_gate_v28", base: Path = model_adapters.RUNS, limit: int = None,
        adapter_run: str = None) -> dict:
    adapter = model_adapters.FoundationAdapter(model_key)        # unknown or missing name: raises, no fallback
    gate = importlib.import_module(gate_module)
    manifest = gate.load_manifest()
    suite, suite_sha = gate.load_suite(gate.ROOT / manifest["acceptance_suite"]["path"])
    out_dir = adapter.run_dir(run_id, base)
    if out_dir.exists() and any(out_dir.iterdir()):
        raise ValueError(f"{out_dir} already holds a run; choose another run id")
    out_dir.mkdir(parents=True)
    metadata = adapter.run_metadata(runtime, quantization)
    if adapter_run:
        metadata["trained_adapter_run"] = adapter_run
        metadata["metric_group"] += f"|adapter:{adapter_run}"
    contract = manifest["contract_version"]
    rows, generations = [], []
    for case in suite["cases"][:limit]:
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
                          "wall_seconds": round(time.time() - started, 3)})
            # An unreadable output goes on as an empty text, which the guard holds back as an invalid response. (None would
            # mean "the model was not run", and for a case split into parts the frozen guard does not handle that.)
            return cleaned if cleaned is not None else ""

        record = grounding_guard.run_case(case["question"], case["intake"], case["evidence"],
                                          gate.registry_for(case, "acceptance"),
                                          case.get("as_of") or manifest["evaluation_date"], generate)
        row = gate.score_case(case, record)
        generations += calls
        rows.append({"case_id": case["id"], "category": case["category"], "model_called": record["model_called"],
                     "model_calls": len(calls), "grounded": row["raw"] if record["model_called"] else None,
                     "end_to_end": row["end_to_end"], "guard": row.get("guard")})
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
    (out_dir / "generations.jsonl").write_text(
        "".join(json.dumps(g, ensure_ascii=False) + "\n" for g in generations), encoding="utf-8")
    result["generations_sha256"] = hashlib.sha256((out_dir / "generations.jsonl").read_bytes()).hexdigest()
    (out_dir / "results.json").write_text(json.dumps(result, ensure_ascii=False, indent=1, default=str) + "\n", encoding="utf-8")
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
