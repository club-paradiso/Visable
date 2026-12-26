"""M018. Rehearse the exact seed pair offline and check separately exported results."""
import argparse
import importlib.metadata
import json
from pathlib import Path
import platform
import re
import shutil
import subprocess
from types import SimpleNamespace

from .preservation import BOOT, read, replay_audit as replay, require, inventory
import train_contract_lora as trainer

RUN = "smoke-m016-seed42-gemma4-20"
LEFT = replay.RUNS / "seed42_m015"
MODEL = "gemma4_e4b"


def runtime_issues(expected):
    missing = []
    for name, wanted in expected.items():
        try:
            actual = platform.python_version() if name == "python" else importlib.metadata.version(name)
        except importlib.metadata.PackageNotFoundError:
            actual = None
        if actual != wanted:
            missing.append(name)
    if not shutil.which("nvidia-smi"):
        return missing + ["Tesla T4"]
    try:
        gpu = subprocess.check_output(["nvidia-smi", "--query-gpu=name", "--format=csv,noheader"],
                                      timeout=5, text=True, stderr=subprocess.DEVNULL).strip()
    except (OSError, subprocess.SubprocessError):
        gpu = None
    if gpu != "Tesla T4":
        missing.append("Tesla T4")
    return missing


def preflight():
    # The trainer verifies the original dataset build. No model is loaded.
    cfg = trainer.load_config()
    trainer.refuse_held(MODEL)
    args = SimpleNamespace(model=MODEL, run_id=RUN, dataset="m016", max_steps=20,
                           allow_remote_code=False)
    plan = trainer.gates(args, cfg)
    left = read(LEFT / "summary.json")
    previous = left["train_record"]
    require(plan["smoke"] and cfg["authorisation"]["paid_compute_authorised"] is False,
            "not the cost-free smoke scope")
    require(plan["adapter"].spec["revision"] == previous["model"]["revision"]
            and plan["dataset_name"] == "contract_v18_m016"
            and plan["dataset"] == read(replay.RUNS / "after_train_m016/summary.json")["train_record"]["dataset"],
            "repeat data or foundation changed")
    require(dict(cfg["optimization"], save_every=5) == previous["optimization"]
            and cfg["quantization"] == previous["quantization"]
            and all(previous["lora"].get(k) == v for k, v in cfg["lora"].items()), "recipe drift")
    versions = {**previous["versions"], **left["versions"]}
    return dict(run=RUN, seed=42, steps=20, save_every=5, model=MODEL,
                splits={k: len(plan[k]) for k in ("train", "validation")},
                dataset_hashes=plan["dataset"], expected=versions, runtime_mismatch=runtime_issues(versions),
                training_executed=False, target_reuse_review="unresolved", adoption_evidence=False)


def validate_export(folder):
    """Disallow a renamed historical adapter, wrong evaluation, or a partial pair."""
    replay.verify_pair(folder)
    body = read(folder / "summary.json")
    pre, train, reload = (body[k] for k in ("preflight", "train_record", "adapter_reload"))
    require(pre.get("run_id") == RUN and pre.get("seed") == 42 and pre["model"] == MODEL
            and pre["gate"] == "synthetic_safety_gate_v31"
            and bool(re.fullmatch("[0-9a-f]{40}", pre["code_commit"])), "repeat preflight mismatch")
    require(train["dataset_name"] == "contract_v18_m016" and train["resumed_from"] is None
            and train["authorisation"]["paid_compute_authorised"] is False
            and train["may_be_deployed"] is False and train["is_checkpoint_candidate"] is False,
            "invalid scope or resume")
    require(reload["adapter_hash_matches_record"] is True and reload["passed"] is True
            and not reload["problems"] and reload["validation_examples"] == train["examples"]["validation"],
            "reload mismatch")
    require(train["adapter_sha256"] not in {a["adapter_sha256"] for a in inventory().values()},
            "duplicate historical adapter")
    path, = folder.glob("*__results.json")
    reference, = LEFT.glob("*__results.json")
    results, old = read(path), read(reference)
    expected = dict(old["metadata"], trained_adapter_run=RUN,
                    metric_group=old["metadata"]["metric_group"].replace(old["metadata"]["trained_adapter_run"], RUN))
    require(results["metadata"] == expected and results["suite"] == old["suite"]
            and results["suite_sha256"] == old["suite_sha256"], "evaluation mismatch")


def recorded_runtime_issues(folder, expected):
    """Judge a completed external repeat by its own recorded runtime.

    The local machine running this check is not the machine that trained, so
    its Python/packages/GPU must not keep the finding alive forever. Missing
    or differing recorded values still count as mismatches.
    """
    body = read(Path(folder) / "summary.json")
    recorded = {**body["train_record"].get("versions", {}), **body.get("versions", {})}
    issues = [name for name, wanted in expected.items() if recorded.get(name) != wanted]
    if body["train_record"].get("gpu") != "Tesla T4":
        issues.append("Tesla T4")
    return issues


def compare(folder=None, store=None):
    if folder is not None:
        validate_export(folder)
    scores = replay.report(store, folder)
    if folder is None:
        # Fail on a silent drift of any frozen score, even with no new export.
        archived = read(BOOT / "reports/paired_replay_v31.json")
        require(scores["diagnostics"] == archived["diagnostics"], "historical replay changed")
    else:
        extra = folder / "fresh"
        if extra.exists():
            result, = extra.glob("*__results.json")
            require(read(result)["suite"] == replay.fresh.load_manifest()["acceptance_suite"]["path"],
                    "wrong development suite")
            scores["diagnostics"]["m016_seed42"]["fresh"] = replay.audit(extra, RUN, extra=True)
    results = {}
    for name, data in scores["diagnostics"].items():
        a, fresh = data["acceptance"], data["fresh"]
        results[name] = dict(correct=a["totals"]["correct"], grounded=a["totals"]["grounded"],
                             critical=len(a["critical"]), raw_followed=None if fresh is None else
                             sum(d["raw_followed"] for d in fresh["by_form"].values()))
    return dict(development_only=True, seed42_pair=scores["seed42_pair"], metrics=results,
                custody={k: v["bytes_on_disk"] for k, v in scores["adapters"].items()})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repeat", type=Path, help="Private exported results and manifest directory")
    parser.add_argument("--store", type=Path)
    args = parser.parse_args()
    print(json.dumps({"preflight": preflight(), "comparison": compare(args.repeat, args.store)}, indent=2))
