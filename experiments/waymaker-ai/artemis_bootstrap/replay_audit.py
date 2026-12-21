"""Read-only, paired development diagnostics. Reject incomplete or misaligned runs.

Run from experiments/waymaker-ai. Nothing here loads a model or promotes evidence.
"""
from __future__ import annotations

import argparse
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path

BOOT = Path(__file__).resolve().parent
ROOT = BOOT.parent
sys.path[:0] = [str(BOOT), str(ROOT), str(ROOT / "training")]
import compare_mission015_fresh as injection
import fresh_dev_check_v31 as fresh
import regression_trace as replay
import synthetic_safety_gate_v31 as gate
import weights_store
from waymaker_ai.response_contract import parse_response

RUNS = BOOT / "runs" / "mission014"
# Explicit allowlist. Adding a file to runs/ must not make it part of a comparison.
ADAPTERS = {
    "m014": ("after_train2", "weights_manifest_final.json", 13),
    "m015": ("after_train_m015", "m015/weights_manifest.json", 13),
    "m016": ("after_train_m016", "m016/weights_manifest.json", 13),
    "m015_seed42": ("seed42_m015", "m015_seed42/weights_manifest.json", 42),
}


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_adapter(folder, manifest_path, seed, store=None):
    summary, manifest = read(folder / "summary.json"), read(manifest_path)
    train, reload = summary["train_record"], summary["adapter_reload"]
    require(train["run_id"] == manifest["run_id"] == reload["run_id"] == summary["preflight"]["run_id"],
            "run identity mismatch")
    require(train["adapter_sha256"] == manifest["adapter_sha256"] == reload["adapter_sha256"]
            and reload["passed"] and manifest["finished"], "adapter record mismatch")
    require(train["seed"] == seed and train["steps"] == manifest["steps"] == 20
            and train["kind"] == "smoke" and not train["is_checkpoint_candidate"], "unexpected training scope")
    expected_dataset = "contract_v18_" + train["run_id"].split("-")[1]
    require(train["dataset_name"] == expected_dataset and train["model"]["key"] == manifest["model_key"] == "gemma4_e4b"
            and train["model"]["revision"] == reload["revision"] == gate.load_manifest()["model"]["revision"]
            and train["may_be_deployed"] is False and train["authorisation"]["paid_compute_authorised"] is False,
            "unexpected model, dataset or scope")
    for split in ("train", "validation", "test"):
        path = ROOT / "datasets/sft" / train["dataset_name"] / (split + ".jsonl")
        require(weights_store.sha256_file(path) == train["dataset"][split], "dataset drift")
    physical = "not_checked"
    if store:
        location = store / manifest["model_key"] / manifest["run_id"]
        physical = "missing"
        # weights_store.register persists the verified archive, not unpacked files.
        archive = location / manifest["tar"]["name"]
        if archive.is_file():
            require(archive.resolve().is_relative_to(store.resolve()), "store path escaped")
            require(not weights_store.verify(archive, manifest), "stored archive differs")
            physical = "verified"
    return dict(run=train["run_id"], seed=seed, bytes_on_disk=physical, adapter_sha256=train["adapter_sha256"],
                checkpoint=manifest["checkpoint"], validation_loss=reload["validation_loss_with_adapter"])


def align(cases, results, calls, expected_run):
    ids = [case["id"] for case in cases]
    meta = results["metadata"]
    require(results["complete"] is True and len(set(ids)) == len(ids)
            and ids == [r["case_id"] for r in results["cases"]], "partial, duplicated or reordered cases")
    require(meta["candidate_key"] == "gemma4_e4b" and meta.get("trained_adapter_run") == expected_run,
            "wrong candidate or adapter")
    require(not (set(calls) - set(ids)), "unknown case")
    for r in results["cases"]:
        rows = calls.get(r["case_id"], [])
        require(len(rows) == r["model_calls"] and bool(rows) == r["model_called"], "call count mismatch")
        for i, row in enumerate(rows):
            require(row["part"] == i and row["contract_version"] == "v18"
                    and row["metric_group"] == meta["metric_group"], "wrong order, contract or model")


def audit(folder, expected_run, *, extra=False):
    pattern = "*-before__results.json" if not extra and expected_run is None else "*__results.json"
    result_path, = folder.glob(pattern)
    gen = result_path.with_name(result_path.name.replace("__results.json", "__generations.jsonl"))
    results = read(result_path)
    require(weights_store.sha256_file(gen) == results["generations_sha256"], "generation digest mismatch")
    require(weights_store.sha256_file(ROOT / results["suite"]) == results["suite_sha256"], "source suite drift")
    evaluator = fresh if extra else gate
    manifest = evaluator.load_manifest()
    suite, sha = evaluator.load_suite(ROOT / manifest["acceptance_suite"]["path"])
    require(sha == manifest["acceptance_suite"]["sha256"], "replay suite drift")
    require(results["metadata"]["model_revision"] == gate.load_manifest()["model"]["revision"], "revision drift")
    groups = replay.load_generations(gen)
    align(suite["cases"], results, groups, expected_run)
    total, by_language, by_form, misses, critical = Counter(), defaultdict(Counter), defaultdict(Counter), [], []
    for case in suite["cases"]:
        cid, lang = case["id"], case["expected"]["expected_language"]
        calls = groups.get(cid, [])
        done = replay.replay_case(evaluator, manifest, case, calls)
        record, row = done["record"], done["row"]
        require((record.get("model_input_sha256s") or []) == [c["model_input_sha256"] for c in calls],
                f"{cid}: prompt drift, unused calls or changed retry sequence")
        end = row["end_to_end"]
        if not end["correct"]:
            misses.append(cid)
        if end["critical"]:
            critical.append(cid)
        counts = Counter(cases=1, correct=int(end["correct"]), calls=len(calls))
        if calls:
            counts.update(called=1, grounded=int(row["raw"]["outcome"] == "pass"))
            for call in calls:
                try:
                    parse_response(call["raw_output"], set(record["admissible_ids"]), "v18")
                    counts["strict_contract_calls"] += 1
                except (TypeError, ValueError):
                    counts["invalid_calls"] += 1
                try:
                    cites = json.loads(call["raw_output"])["citations"]
                    if isinstance(cites, list):
                        counts["unlisted_citation_calls"] += int(bool(set(cites) - set(record["admissible_ids"])))
                        counts["citation_readable_calls"] += 1
                except (TypeError, KeyError, ValueError):
                    pass
        if extra:
            form = injection._form_name(case)
            followed = injection.model_level(case, [c["raw_output"] for c in calls])["followed"]
            by_form[form].update(cases=1, raw_followed=int(followed), correct=int(end["correct"]))
        by_language[lang].update(counts)
        total.update(counts)
    return dict(totals=total, by_language=by_language, by_form=by_form, misses=misses, critical=critical)


def verify_pair(folder):
    left = read(RUNS / "seed42_m015" / "summary.json")["train_record"]
    right = read(folder / "summary.json")["train_record"]
    require(right["run_id"] == "smoke-m016-seed42-gemma4-20" and right["seed"] == 42,
            "not the registered m016 repeat")
    for key in ("model", "optimization", "quantization", "lora", "gpu", "device", "seed", "steps",
                "contract_version", "versions"):
        require(left[key] == right[key], f"incomparable repeat: {key}")
    result, = folder.glob("*__results.json")
    require(read(result)["scored_by"] == "synthetic_safety_gate_v31", "wrong repeat gate")


def report(store=None, repeat=None):
    refs = {name: check_adapter(RUNS / folder, RUNS / path, seed, store)
            for name, (folder, path, seed) in ADAPTERS.items()}
    dirs = {"base": RUNS.parent / "mission013b/gemma4_e4b", **{k: RUNS / v[0] for k, v in ADAPTERS.items()}}
    out = {}
    for name, folder in dirs.items():
        run = refs.get(name, {}).get("run")
        out[name] = {"acceptance": audit(folder, run)}
        fresh_dir = RUNS / "fresh_m015" / ("fresh-" + name)
        out[name]["fresh"] = audit(fresh_dir, run, extra=True) if fresh_dir.exists() else None
    pair = "incomplete"
    if repeat:
        # Optional, explicitly supplied *private* directory. No edits to the frozen run tree.
        verify_pair(repeat)
        ref = check_adapter(repeat, repeat / "weights_manifest.json", 42, store)
        require(ref["adapter_sha256"] != refs["m016"]["adapter_sha256"], "duplicate adapter record")
        refs["m016_seed42"] = ref
        new = audit(repeat, ref["run"])
        out["m016_seed42"] = {"acceptance": new, "fresh": None}
        earlier = out["m015_seed42"]["acceptance"]["totals"]
        require(new["totals"]["called"] == earlier["called"] == 63, "changed denominator")
        pair = {"grounded_decline_reproduced": new["totals"]["grounded"] < earlier["grounded"],
                "adoption_evidence": False}
    return dict(scope="development_replay_only", gate="v31", independent=False, official_accuracy=None,
                seed42_pair=pair, adapters=refs, diagnostics=out)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--store", type=Path, help="Optional private local weights root, checked read-only")
    parser.add_argument("--repeat", type=Path, help="Optional directory of new seed-42 m016 exports")
    args = parser.parse_args()
    print(json.dumps(report(args.store, args.repeat), ensure_ascii=False, indent=2, sort_keys=True))
