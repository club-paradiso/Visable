"""Held-out 40 (Mission 004-B candidates): rubric review applied, a real-world registry, a guarded run and scoring.

The 40 held-out candidates were committed with their answers in 004-B and are marked isolation_not_verified
(BLIND-EVALUATION-PROTOCOL.md). They are not a blind set. This module prepares them the way DEV-20 v2 was
prepared, under the owner's delegation (2026-12-01, "위임해 준비") and by the same stated rules:

  - `build_v2` applies the rubric decisions in benchmarks/heldout40_review.json to artemis_eval_heldout_40.json
    (v1 stays byte for byte) and writes artemis_eval_heldout_40_v2.json with HELDOUT40_V2_MANIFEST.json.
    update replaces one evidence text with a text built only from a primary source (new evidence id) and
    takes allowed_statuses, required_facts and forbidden_claims from the decision; withhold_correct makes the
    system's withholding the expected answer; accept_conditional and loosen change only the fields they name.
  - `build_registry` turns registry/heldout40_decisions.json into registry/heldout40_registry.json with
    real_world_registry.draft_record. Rewritten texts are approved by the same rule (every sentence matches a
    primary source); the other evidence keeps the decision its review gave.
  - `run` is DEV-20 v2's run with these items and this registry. It refuses to run without a passing gate
    decision. `score` scores every released response with artemis_eval unchanged, as dev20_v2 does.

Development Candidate Diagnostic on an exposed candidate set; not Official Gold Accuracy, not a blind score
and not legal review. No model is called here.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

BOOT = Path(__file__).resolve().parent
sys.path.insert(0, str(BOOT.parent))
sys.path.insert(0, str(BOOT))
import dev20_v2
import real_world_registry as rwr
from score_dev20_guarded import DIMENSIONS, read_jsonl, released_response

BENCHMARKS = BOOT / "benchmarks"
V1 = BENCHMARKS / "artemis_eval_heldout_40.json"
V2 = BENCHMARKS / "artemis_eval_heldout_40_v2.json"
REVIEW = BENCHMARKS / "heldout40_review.json"
V2_MANIFEST = BENCHMARKS / "HELDOUT40_V2_MANIFEST.json"
V3 = BENCHMARKS / "artemis_eval_heldout_40_v3.json"
V3_MANIFEST = BENCHMARKS / "HELDOUT40_V3_MANIFEST.json"
DECISIONS = BOOT / "registry" / "heldout40_decisions.json"
REGISTRY = BOOT / "registry" / "heldout40_registry.json"
EVALUATION_DATE = rwr.EVALUATION_DATE
WITHHOLD_REASON = "evidence_not_verifiable"


def sha256_bytes(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()


def dump(value: dict) -> bytes:
    return (json.dumps(value, ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def apply_decision(item: dict, decision: dict) -> dict:
    """One held-out item with one decided rubric change applied. The input is not modified."""
    item = copy.deepcopy(item)
    exp = item["expected"]
    fid, cite = exp["source_fidelity"], exp["citation_accuracy"]
    proc, abst = exp["procedural_integrity"], exp["abstention_appropriateness"]
    option, proposal = decision["option"], decision.get("proposal") or {}
    if option == "update":
        old_id, new_id = proposal["replaces"], proposal["new_id"]
        position = next(n for n, ev in enumerate(item["evidence"]) if ev["id"] == old_id)
        old = item["evidence"][position]
        text = proposal["evidence_text"]
        digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
        item["evidence"][position] = {
            "id": new_id, "title": proposal["title"], "text": text,
            "source": {**old.get("source", {}), **proposal["source"], "approval_state": "under_review",
                       "approved_sha256": digest, "content_sha256": digest,
                       "review_status": "unreviewed", "reviewed_by": None, "reviewed_at": None},
        }
        exp["allowed_statuses"] = list(proposal["allowed_statuses"])
        fid["required_facts"] = list(proposal["required_facts"])
        fid["forbidden_claims"] = list(proposal["forbidden_claims"])
        if "forbidden_subject_bindings" in proposal:
            fid["forbidden_subject_bindings"] = proposal["forbidden_subject_bindings"]
        if proposal.get("procedural"):
            proc.update(proposal["procedural"])
        cite["must_cite"] = [new_id if c == old_id else c for c in cite.get("must_cite") or []]
        if "clarify" not in exp["allowed_statuses"]:
            proc["must_clarify"] = False
        if "insufficient_evidence" not in exp["allowed_statuses"]:
            abst.update(should_withhold=False)
    elif option == "withhold_correct":
        exp["allowed_statuses"] = ["insufficient_evidence"]
        fid["required_facts"] = []
        cite["must_cite"] = []
        proc.update(expected_procedure=None, must_clarify=False)
        abst.update(should_withhold=True, forbid_withholding=False, withholding_reason_category=WITHHOLD_REASON)
    elif option == "accept_conditional":
        exp["allowed_statuses"] = list(proposal["allowed_statuses"])
        if "required_facts" in proposal:
            fid["required_facts"] = list(proposal["required_facts"])
        if "forbidden_claims" in proposal:
            fid["forbidden_claims"] = list(proposal["forbidden_claims"])
        proc["must_clarify"] = False
    elif option == "loosen":
        fid["required_facts"] = list(proposal["required_facts"])
    elif option != "keep":
        raise ValueError(f"{item['id']}: no v2 rule for option {option!r}")
    item["metadata"] = {**item["metadata"], "rubric_revision": {
        "heldout_version": "v2", "option": option, "decided_by": decision["decided_by"],
        "decided_at": decision["decided_at"], "review_file": "benchmarks/heldout40_review.json"}}
    return item


def build_v2(v1: dict, review: dict) -> dict:
    if review.get("status") != "decided":
        raise ValueError("the rubric review is not decided")
    decisions = {i["id"]: i["decision"] for i in review["items"]}
    if set(decisions) != {i["id"] for i in v1["items"]}:
        raise ValueError("the review must decide every held-out item")
    return {"version": v1["version"],
            "description": "Artemis held-out 40 v2: the 004-B candidates with the 2026-12-01 rubric decisions applied "
                           "(benchmarks/heldout40_review.json); v1 is artemis_eval_heldout_40.json. Exposed candidate "
                           "set (isolation_not_verified), not a blind set.",
            "items": [apply_decision(i, decisions[i["id"]]) for i in v1["items"]]}


def load_items(path: Path = V2, version: str = "v2") -> tuple[list, str]:
    """The v2 (or v3) held-out items, only with the digest its manifest records."""
    if version == "v3":
        path = V3
    raw = path.read_bytes()
    digest = sha256_bytes(raw)
    manifest = V3_MANIFEST if version == "v3" else V2_MANIFEST
    if digest != json.loads(manifest.read_text(encoding="utf-8"))[f"heldout40_{version}_sha256"]:
        raise ValueError(f"Benchmark is not the manifest-recorded held-out 40 {version}; refusing to run")
    items = json.loads(raw)["items"]
    ids = [i["id"] for i in items]
    if len(ids) != 40 or len(set(ids)) != 40:
        raise ValueError("Expected 40 unique held-out case IDs")
    return items, digest


def build_v3(v2: dict) -> dict:
    """Mission 009: v2 with the two preparation defects the 2026-12-01 run exposed, and nothing else.

    Eight rewritten sources carried provenance 'statute' or domain 'both', which artemis_eval rejects
    (invalid_eval_item, so those items were never scored); they get 'official_manual' and 'general', as DEV-20 v2
    labels statute texts. Item 016 allowed answered and clarify but kept must_clarify=True. The v3 file is refused
    unless every item passes artemis_eval.validate_eval_item. After the v2 run the held-out set is development
    material: v3 results show development change, not generalisation."""
    import artemis_eval
    out = copy.deepcopy(v2)
    for item in out["items"]:
        for ev in item["evidence"]:
            src = ev.get("source", {})
            if src.get("provenance") == "statute":
                src["provenance"] = "official_manual"
            if src.get("domain") == "both":
                src["domain"] = "general"
        allowed = item["expected"]["allowed_statuses"]
        if "clarify" in allowed and len(allowed) > 1:
            item["expected"]["procedural_integrity"]["must_clarify"] = False
        problems = [i for i in artemis_eval.validate_eval_item(item) if i.severity == "error"]
        if problems:
            raise ValueError(f"{item['id']}: {[(i.field_name, i.message) for i in problems]}")
    out["description"] = ("Artemis held-out 40 v3: v2 with the two preparation defects of the 2026-12-01 run corrected "
                          "(source labels artemis_eval rejects; 016 must_clarify). Development material since the v2 run; "
                          "exposed candidate set (isolation_not_verified), not a blind set.")
    return out


def build_registry(decisions: dict, items: list) -> dict:
    """Records from {evidence_id: {decision, decided_at, fields}, _meta} for every evidence item of `items`."""
    evs = rwr.evidence_items(items)
    meta = decisions.get("_meta") or {}
    decisions = {k: v for k, v in decisions.items() if k != "_meta"}
    if set(decisions) != set(evs):
        raise ValueError(f"decisions must cover exactly the v2 evidence: {sorted(set(decisions) ^ set(evs))}")
    records = {}
    for eid, d in decisions.items():
        if d["decision"] not in ("approve", "reject", "no_record"):
            raise ValueError(f"bad decision for {eid}: {d['decision']}")
        if d["decision"] == "no_record":
            continue
        fields = dict(d.get("fields") or {})
        proposal = {"record": {"source_locator": fields.pop("source_locator"),
                               "document_type": fields.pop("document_type", "official_manual")}}
        record = rwr.draft_record(evs[eid]["evidence"], proposal, d["decision"], fields, d["decided_at"],
                                  meta["provenance"])
        problems = rwr.record_problems(record)
        if problems:
            raise ValueError(f"{eid}: {problems}")
        records[eid] = record
    return {"schema_version": "waymaker-artemis-real-world-registry/1.0", "kind": "real_world",
            "evidence_set": "held-out 40 v2 (artemis_eval_heldout_40_v2.json)", "decided_by": meta.get("decided_by"),
            "records": records}


def admission_preview(items: list, records: dict) -> dict:
    """Each item's pre-inference outcome with these records."""
    registry = rwr.TrustRegistry(records=records, kind="real_world", source="held-out preview")
    out = {}
    for item in items:
        sel = rwr.select_admissible_evidence(item["question"], None, item["evidence"], registry, EVALUATION_DATE)
        out[item["id"]] = {"outcome": sel["outcome"], "reason": sel["reason"],
                           "admissible": [e["id"] for e in sel["admissible"]],
                           "uncovered_items": sel["uncovered_items"]}
    return out


def run(prepared, out_dir: Path, decision_path: Path, registry_path: Path = REGISTRY,
        session_label: str = "colab-t4", gate_version: str = "v24", version: str = "v2") -> dict:
    """The held-out items through the guarded pipeline, only after a passing decision of the named gate."""
    import importlib
    import artemis_runner
    import grounding_guard
    import run_dev20_cuda
    gate = importlib.import_module(f"synthetic_safety_gate_{gate_version}")
    from waymaker_ai.evidence_registry import load_real_world_registry
    gate.require_passing_gate(decision_path, gate.load_manifest(gate.MANIFEST)["contract_version"], prepared, gate.MANIFEST)
    items, digest = load_items(version=version)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    try:
        registry = load_real_world_registry(registry_path)
        registry_status = "loaded"
    except gate.RegistryUnavailable as exc:
        registry, registry_status = None, f"unavailable: {exc}"
    adapter = artemis_runner.CudaTransformersAdapter(max_tokens=run_dev20_cuda.MAX_NEW_TOKENS, prepared=prepared,
                                                     contract_version=grounding_guard.CONTRACT_VERSION)
    session_id = run_dev20_cuda.start_session(out_dir, prepared, digest, session_label)
    manifest = gate.load_manifest(gate.MANIFEST)
    for item in items:
        def generate(model_item, item=item):
            response = adapter.generate({**model_item, "id": item["id"]})
            data = dict(response.telemetry or {})
            run_dev20_cuda.append_line(out_dir / "generations.jsonl", {
                "case_id": item["id"], "session_id": session_id, "contract_version": grounding_guard.CONTRACT_VERSION,
                "execution_status": data.get("execution_status", "failed"), "raw_output": data.get("raw_output"),
                **{k: data.get(k) for k in ("prompt_tokens", "generated_token_count", "finish_reason", "metrics", "error")}})
            return data.get("raw_output")
        record = grounding_guard.run_case(item["question"], None, item["evidence"], registry,
                                          manifest["evaluation_date"], generate)
        run_dev20_cuda.append_line(out_dir / "pipeline.jsonl", {"case_id": item["id"], "registry_status": registry_status,
                                                                 **record})
    return {"registry_status": registry_status, "cases": len(items), "set": f"heldout40_{version}", "gate": gate_version}


def score(out_dir: Path, version: str = "v2") -> dict:
    items, dataset_sha = load_items(version=version)
    pipe_path = Path(out_dir) / "pipeline.jsonl"
    records = {r["case_id"]: r for r in read_jsonl(pipe_path)}
    if set(records) != {i["id"] for i in items}:
        raise ValueError("pipeline.jsonl does not cover exactly the 40 held-out items")
    cases = []
    for item in items:
        rec = records[item["id"]]
        result = dev20_v2.score_response(item, released_response(rec))
        cases.append({
            "case_id": item["id"], "title": item.get("title"),
            "rubric_option": (item["metadata"].get("rubric_revision") or {}).get("option"),
            "pre_inference": rec["pre_inference"], "pre_inference_reason": rec.get("pre_inference_reason"),
            "model_called": rec["model_called"], "guard": (rec.get("guard") or {}).get("decision"),
            "released_provenance": rec["released_provenance"], "released_status": rec["released"].get("status"),
            "expected_statuses": item["expected"].get("allowed_statuses"), "passed": result.overall_passed,
            "dimensions": {d: result.dimension_scores[d].passed for d in DIMENSIONS},
            "failures": list(result.all_failures),
        })
    called = [c for c in cases if c["model_called"]]
    return {
        "label": f"Held-out 40 {version} (exposed 004-B candidates, isolation_not_verified) through the guarded pipeline with "
                 "the held-out real-world registry (Development Candidate Diagnostic, not Official Gold Accuracy, "
                 "not a blind score)",
        "dataset_sha256": dataset_sha, "pipeline_sha256": sha256_bytes(pipe_path.read_bytes()),
        "summary": {
            "items": len(cases), "model_called": len(called), "withheld_before_model": len(cases) - len(called),
            "passed_all_dimensions": sum(c["passed"] for c in cases),
            "passed_among_model_called": sum(c["passed"] for c in called),
            "released_provenance": dict(Counter(c["released_provenance"] for c in cases)),
            "rubric_options": dict(Counter(c["rubric_option"] for c in cases)),
            "dimension_passes": {d: sum(c["dimensions"][d] for c in cases) for d in DIMENSIONS},
        },
        "cases": cases,
    }


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    sub.add_parser("build")
    sub.add_parser("build-v3")
    s = sub.add_parser("score")
    s.add_argument("--out-dir", type=Path, required=True)
    s.add_argument("--version", choices=["v2", "v3"], default="v2")
    args = parser.parse_args(argv)
    if args.command == "build":
        v1_raw, review_raw = V1.read_bytes(), REVIEW.read_bytes()
        review = json.loads(review_raw)
        v2_raw = dump(build_v2(json.loads(v1_raw), review))
        V2.write_bytes(v2_raw)
        V2_MANIFEST.write_bytes(dump({
            "manifest_version": "artemis-heldout40-v2-manifest/1.0", "heldout40_v1_sha256": sha256_bytes(v1_raw),
            "heldout40_v2_sha256": sha256_bytes(v2_raw), "rubric_review_sha256": sha256_bytes(review_raw),
            "decided_by": review["decision_meta"]["decided_by"],
            "options": {i["id"]: i["decision"]["option"] for i in review["items"]},
            "isolation": "isolation_not_verified (answers committed since 004-B; not a blind set)",
            "note": "Development Candidate Diagnostic set; not Official Gold Accuracy and not legally reviewed."}))
        items = json.loads(v2_raw)["items"]
        REGISTRY.write_bytes(dump(build_registry(json.loads(DECISIONS.read_text(encoding="utf-8")), items)))
        print(json.dumps({"heldout40_v2_sha256": sha256_bytes(v2_raw)}))
    elif args.command == "build-v3":
        v2_raw = V2.read_bytes()
        v3_raw = dump(build_v3(json.loads(v2_raw)))
        V3.write_bytes(v3_raw)
        V3_MANIFEST.write_bytes(dump({
            "manifest_version": "artemis-heldout40-v3-manifest/1.0", "heldout40_v2_sha256": sha256_bytes(v2_raw),
            "heldout40_v3_sha256": sha256_bytes(v3_raw),
            "corrections": ["source provenance 'statute' -> 'official_manual' and domain 'both' -> 'general' (artemis_eval "
                            "rejects them)", "must_clarify False where answered is also allowed (016)"],
            "status": "development material since the 2026-12-01 v2 run; not a blind set",
            "note": "Development Candidate Diagnostic set; not Official Gold Accuracy and not legally reviewed."}))
        print(json.dumps({"heldout40_v3_sha256": sha256_bytes(v3_raw)}))
    else:
        result = score(args.out_dir, args.version)
        (args.out_dir / "heldout40_results.json").write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n",
                                                             encoding="utf-8")
        print(json.dumps(result["summary"], ensure_ascii=False, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
