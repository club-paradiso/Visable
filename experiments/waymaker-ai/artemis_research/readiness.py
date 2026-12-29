"""M023. Compare the same development cases and report existing training constraints.

No downloads, model loading, training or promotion. This is a diagnostic command,
not an authorisation mechanism. A missing second seed stays missing.
"""
import argparse
import json
from pathlib import Path
from types import SimpleNamespace

from .blind import isolation_verification_policy
from .preservation import audit, require, archive_state, read
from .repeat import preflight, compare, trainer, MODEL, replay, recorded_runtime_issues


def grades(folder, expected):
    """The caller has already checked the export. Reproduce raw per-case grades in memory."""
    gate = replay.gate
    manifest = gate.load_manifest()
    suite, digest = gate.load_suite(replay.ROOT / manifest["acceptance_suite"]["path"])
    require(digest == manifest["acceptance_suite"]["sha256"], "suite changed")
    path, = folder.glob("*__generations.jsonl")
    calls = replay.replay.load_generations(path)
    result = {}
    for case in suite["cases"]:
        key = case["id"]
        rows = calls.get(key, [])
        row = replay.replay.replay_case(gate, manifest, case, rows)["row"]
        result[key] = (row["end_to_end"]["correct"], row["raw"]["outcome"] == "pass" if rows else None)
    require(len(result) == 81 and sum(x[1] is not None for x in result.values()) == 63
            and sum(x[0] for x in result.values()) == expected["correct"]
            and sum(x[1] is True for x in result.values()) == expected["grounded"], "grade drift")
    return result


def transitions(before, after):
    require(before.keys() == after.keys() and before, "unpaired case IDs")
    gains, losses = [], []
    for key in sorted(before):
        left, right = before[key], after[key]
        require(type(left) is bool and type(right) is bool, "ungraded case")
        if left != right:
            (losses if left else gains).append(key)
    return dict(n=len(before), gained=gains, lost=losses, net=len(gains)-len(losses))


def pair(left, right):
    def metric(values, idx):
        return {key: v[idx] for key, v in values.items() if v[idx] is not None}
    return {name: transitions(metric(left, i), metric(right, i))
            for i, name in enumerate(("end_to_end", "grounded"))}


def grounding_judgement(paired, repeat_verified):
    """Pre-registered rule (2026-12-23, owner-delegated decision, option 2).

    The gate threshold does not move: grounded net must be >= 0. What changes
    is only which pair carries the judgement once a verified seed42 repeat
    exists. ``repeat_verified`` means the export passed ``repeat.compare()``
    validation (same dataset/recipe, seed 42, reload passed, not a renamed
    historical adapter, evaluation metadata identical) and its recorded
    runtime matches the frozen runtime. Until then the frozen seed13 pair
    judges, so its net -3 keeps the finding. Afterwards the seed42 pair
    judges and seed13 stays in the report as history; a negative seed42 net
    keeps the finding, and this rule is not reversed after seeing the result.
    """
    if repeat_verified and paired["seed42"]:
        return dict(basis="seed42_repeat_verified",
                    decline=paired["seed42"]["grounded"]["net"] < 0)
    return dict(basis="seed13_frozen",
                decline=any(p and p["grounded"]["net"] < 0 for p in paired.values()))


def full_plan():
    # Ask the trainer itself. Never write approvals or synthesize a permissive config.
    config = trainer.load_config()
    args = SimpleNamespace(model=MODEL, run_id="m023-readonly-audit", dataset="m016",
                           max_steps=None, allow_remote_code=False)
    try:
        plan = trainer.gates(args, config)
    except trainer.Refused as exc:
        return dict(trainer_permits_full_run=False, reason=str(exc))
    require(not plan["smoke"], "wrong training scope")
    return dict(trainer_permits_full_run=True, dataset=plan["dataset_name"])


def assess(store=None, repeat=None):
    safety = audit(store)
    rehearsal = preflight()
    # Use the stricter custody check (no symlinks or extraction) for all physical files.
    comparison = compare(repeat)
    custody = {k: v["bytes_on_disk"] for k, v in safety["adapters"].items()}
    folders = {k: replay.RUNS / f for k, (f, _, _) in replay.ADAPTERS.items()}
    if repeat is not None:
        custody["m016_seed42"] = archive_state(store, read(repeat / "weights_manifest.json"))
        folders["m016_seed42"] = repeat
    metrics = comparison["metrics"]
    def matched(suffix):
        keys = ["m015" + suffix, "m016" + suffix]
        return pair(*(grades(folders[k], metrics[k]) for k in keys))
    paired = {"seed13": matched(""), "seed42": matched("_seed42") if repeat is not None else None}
    training = full_plan()
    isolation = isolation_verification_policy()
    issues = []
    if not training["trainer_permits_full_run"]:
        issues.append("full_training_refused")
    if safety["targets"]["reuse_review_required"]:
        issues.append("target_reuse_unresolved")
    # A completed external repeat is judged by its recorded runtime, not by
    # this machine; without one, the local preflight mismatch stands.
    runtime_mismatch = (recorded_runtime_issues(repeat, rehearsal["expected"])
                        if repeat is not None else rehearsal["runtime_mismatch"])
    if runtime_mismatch:
        issues.append("repeat_runtime_mismatch")
    if any(value != "verified" for value in custody.values()):
        issues.append("archive_bytes_unverified")
    if not paired["seed42"]:
        issues.append("seed42_pair_missing")
    grounding = grounding_judgement(paired, repeat is not None and not runtime_mismatch)
    if grounding["decline"]:
        issues.append("grounding_decline")
    if any(m["critical"] for m in metrics.values()):
        issues.append("critical_failure")
    if not isolation["clean_room_verified"]:
        issues.append("independent_evaluation_unverified")
    return dict(scope="development_replay_only", training=training, training_executed=False,
                paired_m015_to_m016=paired, grounding=grounding, custody=custody, findings=issues,
                isolation=isolation["isolation_status"], official_accuracy=None,
                runtime_mismatch=runtime_mismatch, adoption_evidence=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--store", type=Path)
    parser.add_argument("--repeat", type=Path)
    args = parser.parse_args()
    report = assess(args.store, args.repeat)
    print(json.dumps(report, indent=2, sort_keys=True))
    raise SystemExit(2 if report["findings"] else 0)
