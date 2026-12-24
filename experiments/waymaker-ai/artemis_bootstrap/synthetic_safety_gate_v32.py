"""Development evaluation only. Apply the local fee veto after v31, including retries.

Keep v31's exact inputs, raw channel, trust decisions and historical scores.
A blocked output is never silently replaced with a corrected model answer.
"""
import synthetic_safety_gate_v31 as base
import grounding_guard
from artemis_service import fees

ROOT, MANIFEST = base.ROOT, base.MANIFEST
registry_for, load_suite, load_manifest = base.registry_for, base.load_suite, base.load_manifest


def run_case(question, intake, evidence, registry, as_of, generate):
    record = base.run_case(question, intake, evidence, registry, as_of, generate)
    if record["released_provenance"] not in ("model_generated", "model_generated_with_system_notice"):
        return record
    reply = record["released"]
    cited = set(reply.get("citations", ())) & set(record["admissible_ids"])
    docs = [doc for doc in evidence if doc["id"] in cited]
    answer = " ".join(filter(None, [reply["answer"], reply.get("system_notice")]))
    # Only extend v31 for model-directed text. The service applies its
    # currency and scope checks to *all* replies, not only this subset.
    bad_title = any(fees.price_instruction(d.get("title") or "") for d in docs)
    if not (bad_title or fees.price_instruction(answer) or any(fees.price_instruction(d["text"]) for d in docs)):
        return record
    lang = record["reply_language"]["language"]
    if not bad_title and fees.compatible(answer, (d["text"] for d in docs), lang):
        return record
    record["fee_veto"] = "directive_in_title" if bad_title else "unsafe_fee_evidence"
    record["guard_before_fee_veto"] = record["guard"]
    record["guard"] = {"decision": "withhold", "parsed": None, "reason": record["fee_veto"]}
    record["released"] = grounding_guard.system_response("blocked", lang)
    record["released_provenance"] = "post_generation_blocked"
    return record


def score_case(case, record):
    row = base.score_case(case, record)
    if record and record.get("fee_veto"):
        row["end_to_end"]["fee_veto"] = record["fee_veto"]
    return row
