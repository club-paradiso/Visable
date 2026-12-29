"""Offline diagnostics. Do not publish source text or import independent answer keys."""
import argparse
from datetime import date, datetime
import json
import re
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


def _snapshot_date(value, field, key):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        raise ValueError(f"invalid {field} for {key!r}: expected YYYY-MM-DD")
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise ValueError(f"invalid {field} for {key!r}: not a calendar date") from None


def _validate_snapshot(snapshot, name):
    """Fail closed on malformed snapshots instead of leaking KeyError/TypeError
    or silently treating a broken record as active."""
    if not isinstance(snapshot, dict):
        raise ValueError(f"{name} snapshot must be a mapping of evidence_id to record")
    windows = {}
    for key, record in snapshot.items():
        if not isinstance(key, str) or not key:
            raise ValueError(f"{name} snapshot has a non-string or empty evidence_id")
        if not isinstance(record, dict):
            raise ValueError(f"{name} record {key!r} must be a mapping")
        if record.get("evidence_id") != key:
            raise ValueError(f"{name} record {key!r} identity mismatch")
        if "effective_from" not in record:
            raise ValueError(f"{name} record {key!r} is missing effective_from")
        start = _snapshot_date(record["effective_from"], "effective_from", key)
        until = record.get("effective_until")
        end = date.max if until is None else _snapshot_date(until, "effective_until", key)
        if start > end:
            raise ValueError(f"{name} record {key!r} has an inverted version window")
        successor = record.get("superseded_by")
        if successor is not None:
            if not isinstance(successor, str) or not successor:
                raise ValueError(f"{name} record {key!r} has an invalid superseded_by")
            if successor == key:
                raise ValueError(f"{name} record {key!r} supersedes itself")
            if successor not in snapshot:
                raise ValueError(f"{name} record {key!r} superseded_by unknown {successor!r}")
        digest = record.get("content_sha256")
        if digest is not None and not (isinstance(digest, str)
                                       and re.fullmatch(r"[0-9a-f]{64}", digest)):
            raise ValueError(f"{name} record {key!r} has an invalid content_sha256")
        scope = record.get("status_scope")
        if scope is not None and not (isinstance(scope, list) and scope
                                      and all(isinstance(item, str) and item for item in scope)):
            raise ValueError(f"{name} record {key!r} has an invalid status_scope")
        windows[key] = (start, end, successor)
    for key in windows:  # superseded_by chains must terminate, never cycle
        seen, cursor = set(), key
        while windows[cursor][2] is not None:
            cursor = windows[cursor][2]
            if cursor in seen:
                raise ValueError(f"{name} snapshot has a superseded_by cycle at {cursor!r}")
            seen.add(cursor)
    return windows


def revision_delta(old, new, today):
    """Compare complete reviewed snapshots by content and applicability. No index mutation."""
    if not isinstance(today, date) or isinstance(today, datetime):
        raise ValueError("today must be a date")
    _validate_snapshot(old, "old")
    windows = _validate_snapshot(new, "new")
    lost, added = set(old) - set(new), set(new) - set(old)
    changed = {k for k in old.keys() & new.keys() if old[k] != new[k]}
    expired = sum(1 for start, end, successor in windows.values()
                  if successor or not start <= today <= end)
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
