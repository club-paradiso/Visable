"""Offline diagnostics. Do not publish source text or import independent answer keys."""
import argparse
from datetime import date
import json
from pathlib import Path

from .preservation import contract_sft_m016, trace_targets, read
from .readiness import transitions
from artemis_service.engine import corpus

BASE = "https://github.com/club-paradiso/Visable/blob/dea4e0c848c4399f864c32d69d74b835d4675c77/experiments/waymaker-ai/"


def quarantine():
    trace_targets()
    for row in contract_sft_m016.load("train"):
        group = row["group"]
        if group == "m015_injection":
            source = "training/contract_sft_m015.py"
            method = "claude_documented_channel_unknown"
        elif group == "m016_injection":
            source = "training/contract_sft_m016.py"
            method = "common_author_inferred_only"
        else:
            source = f"artemis_bootstrap/validation/{group}_acceptance_reference_answers.json"
            method = "synthetic_provider_unknown"
        yield dict(source_id=row["id"], source_url=BASE + source, source_version="contract_v18_m016",
                   retrieved_at="2026-12-22", effective_date=None, authoring_method=method,
                   license_or_permission="unresolved", training_eligibility="quarantine",
                   verification_status="builder_checked_rights_unverified",
                   language=row["meta"]["reply_language"], task_type=row["meta"]["category"],
                   content_hash=row["example_sha256"])


def compare_cases(before, after):
    """Pair by suite digest and item key before computing any change."""
    if not before.get("suite_sha256") or before["suite_sha256"] != after["suite_sha256"]:
        raise ValueError("unpaired suites")
    def index(result):
        rows = result["cases"]
        output = {r["case_id"]: r for r in rows}
        if result["complete"] is not True or not rows or len(output) != len(rows):
            raise ValueError("duplicate cases or partial run")
        return output
    left, right = index(before), index(after)
    if left.keys() != right.keys() or any(left[k]["category"] != right[k]["category"] for k in left):
        raise ValueError("unpaired categories")
    def channel(rows, name):
        if name == "end_to_end":
            return {k: r[name]["correct"] for k, r in rows.items()}
        return {k: {"pass": True, "fail": False}[r[name]["outcome"]]
                for k, r in rows.items() if r["model_called"]}
    changes = {name: transitions(channel(left, name), channel(right, name))
               for name in ("grounded", "end_to_end")}
    changes["loss_reasons"] = {k: dict(category=right[k]["category"],
        checks=[key for key, v in right[k]["grounded"]["checks"].items() if v is False or v == "fail"],
        retry=right[k]["end_to_end"].get("retry_outcome")) for k in changes["grounded"]["lost"]}
    return changes


def revision_delta(old, new, today):
    """Compare complete reviewed snapshots by content and applicability. No index mutation."""
    lost, added = set(old) - set(new), set(new) - set(old)
    changed = {k for k in old.keys() & new.keys() if old[k] != new[k]}
    expired = 0
    for key, record in new.items():
        start = date.fromisoformat(record["effective_from"])
        end = date.fromisoformat(record["effective_until"]) if record.get("effective_until") else date.max
        if start > end or key != record["evidence_id"]:
            raise ValueError("invalid version window or identity")
        if record.get("superseded_by") or not start <= today <= end:
            expired += 1
    return dict(removed=len(lost), added=len(added), changed=len(changed), inactive=expired,
                review_required=bool(lost or added or changed or expired), published=False)


def review_snapshot(bundle, registry):
    docs, records = corpus(bundle, registry)
    if {doc["id"] for doc in docs} != set(records.records):
        raise ValueError("incomplete reviewed corpus")
    return records.records


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    mode = p.add_mutually_exclusive_group(required=True)
    mode.add_argument("--quarantine", action="store_true")
    mode.add_argument("--compare", type=Path, nargs=2, metavar=("BEFORE", "AFTER"))
    mode.add_argument("--revisions", type=Path, nargs=4, metavar=("OLD_BUNDLE", "OLD_REGISTRY", "NEW_BUNDLE", "NEW_REGISTRY"))
    args = p.parse_args()
    if args.quarantine:
        for entry in quarantine():
            print(json.dumps(entry))
    elif args.compare:
        print(json.dumps(compare_cases(*map(read, args.compare)), indent=2))
    else:
        a, b, c, d = args.revisions
        print(json.dumps(revision_delta(review_snapshot(a, b), review_snapshot(c, d), date.today())))
