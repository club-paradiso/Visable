"""Private, free-T4-only clean pilot. Never trains on the quarantined M016 corpus."""
import argparse
import json
from pathlib import Path
import shutil
import subprocess
import sys
from types import SimpleNamespace
import uuid

from .repeat import MODEL, preflight, trainer, read, runtime_issues
from .preservation import BOOT, ROOT, weights_store
import adapter_check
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
    if identity.exists():
        if read(identity) != meta:
            raise ValueError("Run environment changed. Use the original checkout or a new private root")
    else:
        if run.exists():
            raise ValueError("Untracked run directory. Preserve it and use another root")
        with identity.open("x") as f:
            json.dump(meta, f)
    if shutil.disk_usage(Path.home()).free < 22 * 2**30 and not (run / "run_record.json").exists():
        raise ValueError("Check disk space for model cache")
    model = snapshot_download("google/gemma-4-E4B-it", revision=info["revision"],
                              allow_patterns=["*.safetensors", "*.json", "*.jinja", "*.model", "*.txt"])
    if Path(model).name != info["revision"] or not list(Path(model).glob("*.safetensors")):
        raise ValueError("Unexpected foundation snapshot")
    def call(*args):
        subprocess.run([sys.executable, *map(str, args)], cwd=ROOT, check=True)
    if not (run / "run_record.json").exists():
        if (run / "adapter").exists():
            raise ValueError("Partial final adapter. Preserve this run before starting a new root")
        latest = trainer._latest_checkpoint(run)
        if latest:
            trainer.verify_checkpoint(latest)
        call("training/train_contract_lora.py", "--model", MODEL, "--dataset", "clean", "--run-id", RUN,
             "--runs-dir", root, "--max-steps", 20, "--seed", 42, "--save-every", 5,
             *(["--resume"] if run.exists() else []))
    record = read(run / "run_record.json")
    if (record["dataset"] != info["hashes"] or record["run_id"] != RUN or record["steps"] != 20
            or record["seed"] != 42 or record["model"]["revision"] != info["revision"]
            or record["adapter_sha256"] != adapter_check.adapter_hash(run / "adapter")):
        raise ValueError("Inconsistent finished pilot")
    if not (run / "adapter_reload.json").exists():
        call("-m", "artemis_research.pilot", "--reload", run)
    reload = read(run / "adapter_reload.json")
    if not reload["passed"] or reload["adapter_sha256"] != record["adapter_sha256"]:
        raise ValueError("Fresh model reload failed")
    # New export per attempt, even when a previous evaluation was interrupted.
    suffix = uuid.uuid4().hex[:12]
    export = root / ("export-" + suffix)
    export.mkdir(mode=0o700)
    manifest = weights_store.pack(run, export)
    if weights_store.verify(export / manifest["tar"]["name"], manifest):
        raise ValueError("Invalid export")
    call(BOOT / "colab_eval.py", "--model", MODEL, "--run-id", RUN + "-" + suffix,
         "--adapter-dir", run / "adapter", "--adapter-run", RUN, "--code-commit", commit,
         "--versions", json.dumps(info["packages"]), "--gpu", gpu, "--gate", "synthetic_safety_gate_v31",
         "--out", export / "development.json")
    results = Path(read(export / "development.json")["run_dir"])
    for name in ("results.json", "generations.jsonl"):
        shutil.copyfile(results / name, export / name)
    hashes = {p.name: weights_store.sha256_file(p) for p in export.iterdir()}
    (export / "sha256.json").write_text(json.dumps(hashes, indent=2))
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
