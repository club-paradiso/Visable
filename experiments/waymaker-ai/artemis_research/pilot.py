"""Private, free-T4-only clean pilot. Never trains on the quarantined M016 corpus."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
from types import SimpleNamespace

from .repeat import MODEL, preflight, trainer, read, runtime_issues
from .preservation import BOOT, ROOT, weights_store
import adapter_check
import atomic_io
import clean_pilot

RUN = "smoke-clean-desk-v1-seed42"


def inspect():
    baseline = preflight()
    args = SimpleNamespace(model=MODEL, run_id=RUN, dataset="clean", max_steps=20, allow_remote_code=False)
    plan = trainer.gates(args, trainer.load_config())
    for row in plan["train"] + plan["validation"]:
        trainer.contract_sft.to_messages(row)
    return dict(run=RUN, revision=plan["adapter"].spec["revision"], hashes=plan["dataset"],
                packages=baseline["expected"], comparable_repeat=False, historical_training=False)


def check_device(name, total, free, confirmed):
    # Colab does not expose billing reliably. Never infer free quota from GPU model.
    if not confirmed or name != "Tesla T4" or total < 14 * 2**30 or free < 12 * 2**30:
        raise ValueError("Select free Colab T4, verify zero billing and free GPU memory")


def write_hashes(export):
    hashes = {p.name: weights_store.sha256_file(p) for p in sorted(export.iterdir()) if p.is_file()}
    atomic_io.atomic_write_json(export / "sha256.json", hashes, indent=2)


def execute(root, confirmed):
    info = inspect()
    if root.resolve().is_relative_to(ROOT.parents[1]):
        raise ValueError("private output must be outside the checkout")
    if runtime_issues(info["packages"]):
        raise ValueError("Use the notebook's pinned Python environment and free Tesla T4")
    import torch
    from huggingface_hub import snapshot_download
    free, total = torch.cuda.mem_get_info()
    gpu = torch.cuda.get_device_name(0)
    check_device(gpu, total, free, confirmed)
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    root.mkdir(exist_ok=True, parents=True, mode=0o700)
    run = root / MODEL / RUN
    if any(p.is_symlink() for p in [root / MODEL, run]) or (run.exists() and any(p.is_symlink() for p in run.rglob("*"))):
        raise ValueError("Use a private directory without symbolic links")
    identity = root / (RUN + ".json")
    meta = dict(info, code_commit=commit, gpu=gpu)
    existing = atomic_io.try_read_json(identity) if identity.exists() else None
    if existing is not None:
        if existing != meta:
            raise ValueError("Run environment changed. Use the original checkout or a new private root")
    else:
        if identity.exists():
            # Truncated by a cut-off sync: preserve aside and rewrite.
            # Checkpoint/record verification below still gates the resume.
            atomic_io.quarantine(identity)
        elif run.exists():
            raise ValueError("Untracked run directory. Preserve it and use another root")
        atomic_io.atomic_write_json(identity, meta)
    if shutil.disk_usage(Path.home()).free < 22 * 2**30 and not (run / "run_record.json").exists():
        raise ValueError("Check disk space for model cache")
    model = snapshot_download("google/gemma-4-E4B-it", revision=info["revision"],
                              allow_patterns=["*.safetensors", "*.json", "*.jinja", "*.model", "*.txt"])
    if Path(model).name != info["revision"] or not list(Path(model).glob("*.safetensors")):
        raise ValueError("Unexpected foundation snapshot")
    def call(*args):
        subprocess.run([sys.executable, *map(str, args)], cwd=ROOT, check=True)
    if atomic_io.try_read_json(run / "run_record.json") is None:
        if (run / "run_record.json").exists():
            atomic_io.quarantine(run / "run_record.json")  # truncated, not finished
        if (run / "adapter").exists() and not trainer._latest_checkpoint(run):
            raise ValueError("Partial final adapter. Preserve this run before starting a new root")
        latest = trainer._latest_checkpoint(run)
        if latest:
            trainer.verify_checkpoint(latest)
        call("training/train_contract_lora.py", "--model", MODEL, "--dataset", "clean", "--run-id", RUN,
             "--runs-dir", root, "--max-steps", 20, "--seed", 42, "--save-every", 5, "--code-commit", commit,
             *(["--resume"] if run.exists() else []))
    record = read(run / "run_record.json")
    if (record["dataset"] != info["hashes"] or record["run_id"] != RUN or record["steps"] != 20
            or record["seed"] != 42 or record["model"]["revision"] != info["revision"]
            or record["adapter_sha256"] != adapter_check.adapter_hash(run / "adapter")):
        raise ValueError("Inconsistent finished pilot")
    if atomic_io.try_read_json(run / "adapter_reload.json") is None:
        if (run / "adapter_reload.json").exists():
            atomic_io.quarantine(run / "adapter_reload.json")
        call("-m", "artemis_research.pilot", "--reload", run)
    reload = read(run / "adapter_reload.json")
    if not reload["passed"] or reload["adapter_sha256"] != record["adapter_sha256"]:
        raise ValueError("Fresh model reload failed")
    # Deterministic export per adapter: re-running after a cut-off session
    # reuses the same export instead of piling up export-* folders, and a
    # finished evaluation is not repeated.
    suffix = record["adapter_sha256"][:12]
    export = root / ("export-" + suffix + "-v32")
    manifest = None
    if export.exists():
        saved = atomic_io.try_read_json(export / (RUN + ".manifest.json"))
        tar = export / (RUN + ".tar")
        if saved is not None and tar.exists() and not weights_store.verify(tar, saved):
            manifest = saved
        else:
            atomic_io.quarantine(export)  # incomplete/corrupt export, preserved aside
    if manifest is None:
        export.mkdir(mode=0o700, parents=True, exist_ok=True)
        manifest = weights_store.pack(run, export, code_commit=commit)
        if weights_store.verify(export / manifest["tar"]["name"], manifest):
            raise ValueError("Invalid export")
        # Hashes first, before evaluation, so an export cut off
        # mid-evaluation is still verifiable (2026-12-22 incident).
        write_hashes(export)
    if atomic_io.try_read_json(export / "development.json") is None:
        if (export / "development.json").exists():
            atomic_io.quarantine(export / "development.json")
        call(BOOT / "colab_eval.py", "--model", MODEL, "--run-id", RUN + "-" + suffix + "-v32",
             "--adapter-dir", run / "adapter", "--adapter-run", RUN, "--code-commit", commit,
             "--versions", json.dumps(info["packages"]), "--gpu", gpu, "--gate", "synthetic_safety_gate_v32",
             "--resume", "--runs-base", export / "eval-runs",
             "--out", export / "development.json")
        results = Path(read(export / "development.json")["run_dir"])
        for name in ("results.json", "generations.jsonl"):
            atomic_io.atomic_copy(results / name, export / name)
        write_hashes(export)
    return dict(run=RUN, archive=manifest["tar"], export=export.name, loss=record["loss"],
                adapter_bytes=record["adapter_bytes"], reload=reload["passed"], independent=False)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    action = p.add_mutually_exclusive_group()
    action.add_argument("--private-root", type=Path)
    action.add_argument("--reload", type=Path)
    p.add_argument("--free-t4-confirmed", action="store_true")
    args = p.parse_args()
    if args.reload:
        result = adapter_check.reload_check(args.reload, MODEL, trainer.load_config(), dataset="clean")
    elif args.private_root:
        result = execute(args.private_root, args.free_t4_confirmed)
    else:
        result = inspect()
    print(json.dumps(result, indent=2))
