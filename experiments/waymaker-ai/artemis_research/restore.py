"""Restore one historical tar into a new private tree using only the pinned public manifest."""
import argparse
import json
from pathlib import Path
import shutil
import tempfile

from .preservation import ROOT, inventory, read, replay_audit, weights_store


def manifest_for(key):
    return read(replay_audit.RUNS / replay_audit.ADAPTERS[key][1])


def plan():
    return {k: dict(ref, archive=manifest_for(k)["tar"], files=manifest_for(k)["files"],
                    revision=read(replay_audit.RUNS / replay_audit.ADAPTERS[k][0] /
                                  "summary.json")["train_record"]["model"]["revision"])
            for k, ref in inventory().items()}


def restore(key, source, target):
    """Never use a manifest supplied with the bytes. No tensor deserialization."""
    inventory()
    manifest = manifest_for(key)
    if source.is_symlink() or not source.is_file() or source.stat().st_size != manifest["tar"]["size"]:
        raise ValueError("expected a regular tar of the recorded size")
    parent = target.parent.resolve(strict=True)
    if parent.is_relative_to(ROOT.parents[1]) or target.exists() or target.is_symlink():
        raise ValueError("use a new private directory outside this checkout")
    # Snapshot first. The original might be on a removable or synchronizing volume.
    with tempfile.TemporaryDirectory(dir=parent) as tmp:
        snapshot = Path(tmp) / "archive.tar"
        shutil.copyfile(source, snapshot)
        if weights_store.sha256_file(snapshot) != manifest["tar"]["sha256"]:
            raise ValueError("archive SHA-256 mismatch")
        weights_store.unpack(snapshot, manifest, Path(tmp) / "verified")
        target.mkdir(mode=0o700, exist_ok=False)
        (Path(tmp) / "verified" / manifest["model_key"]).rename(target / manifest["model_key"])
    return dict(run=manifest["run_id"], verified_files=len(manifest["files"]),
                adapter_sha256=manifest["adapter_sha256"], model_loaded=False)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--key", choices=replay_audit.ADAPTERS)
    p.add_argument("--tar", type=Path)
    p.add_argument("--new-root", type=Path)
    a = p.parse_args()
    if any(vars(a).values()) and not all(vars(a).values()):
        p.error("supply --key, --tar and --new-root together")
    print(json.dumps(restore(a.key, a.tar, a.new_root) if a.key else plan(), indent=2))
