"""Mission 014: keep LoRA weights and checkpoints beyond the free session that made them, and check them when they come back.

A free Colab runtime is deleted when it ends, and with it `/content`. The 20-step adapter of Mission 013-B was lost that way.
This module packs a finished or cut-off training run into one tar with a manifest of sha256 hashes, verifies a tar against its
manifest, unpacks it safely, and registers it in a durable store on the machine that holds the project. It uses only the
standard library, so the same file runs on Colab and on the Mac.

    python3 training/weights_store.py pack     <run_dir> <out_dir>            # on the machine that trained
    python3 training/weights_store.py verify   <tar> <manifest.json>
    python3 training/weights_store.py unpack   <tar> <manifest.json> <runs_dir>  # on the machine that resumes or evaluates
    python3 training/weights_store.py register <tar> <manifest.json> <store_dir>

What is packed: `adapter/`, the newest `checkpoints/step-N/` (adapter state, optimizer, scheduler position, random state),
`run_record.json`, `train_log.jsonl`, `MODEL_CARD.md` and, if present, `adapter_reload.json`. Not packed: the base model (it is
re-fetched at its pinned revision) and anything else. The tar is uncompressed and deterministic (sorted names, zero times), so
packing the same files twice gives the same sha256.

What a pass means: the files that come back are byte-for-byte the files that were packed. Whether a restored checkpoint
reproduces the training loss is checked separately, by `train_contract_lora.py --resume` (`resume_check`) and by
`adapter_check.reload_check`.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import shutil
import sys
import tarfile
from pathlib import Path

import atomic_io

SCHEMA = "waymaker-artemis-weights-manifest/1.0"
_STEP = re.compile(r"step-(\d+)")
ALWAYS = ("run_record.json", "train_log.jsonl", "MODEL_CARD.md", "adapter_reload.json")


class StoreError(Exception):
    """A tar does not match its manifest, or a path would leave the target directory."""


def sha256_file(path: Path, block: int = 1 << 20) -> str:
    h = hashlib.sha256()
    with Path(path).open("rb") as handle:
        while chunk := handle.read(block):
            h.update(chunk)
    return h.hexdigest()


def adapter_sha256(adapter_dir: Path) -> str:
    """The hash `train_contract_lora.py` writes to `run_record.json` (`adapter_sha256`): file names and bytes, sorted."""
    h = hashlib.sha256()
    for f in sorted(Path(adapter_dir).iterdir()):
        h.update(f.name.encode())
        h.update(f.read_bytes())
    return h.hexdigest()


def newest_checkpoint(run_dir: Path):
    found = sorted((Path(run_dir) / "checkpoints").glob("step-*"), key=lambda p: int(_STEP.fullmatch(p.name).group(1)))
    return found[-1] if found else None


def select_files(run_dir: Path) -> list:
    """Relative paths (posix) of what a run contributes, in sorted order."""
    run_dir = Path(run_dir)
    paths = []
    adapter = run_dir / "adapter"
    if adapter.is_dir():
        paths += [p for p in adapter.rglob("*") if p.is_file()]
    checkpoint = newest_checkpoint(run_dir)
    if checkpoint is not None:
        paths += [p for p in checkpoint.rglob("*") if p.is_file()]
    paths += [run_dir / n for n in ALWAYS if (run_dir / n).is_file()]
    if not paths:
        raise StoreError(f"{run_dir} holds no adapter, checkpoint or record to pack")
    return sorted(p.relative_to(run_dir).as_posix() for p in paths)


def pack(run_dir: Path, out_dir: Path, code_commit: str = None) -> dict:
    run_dir, out_dir = Path(run_dir), Path(out_dir)
    record_path = run_dir / "run_record.json"
    record = atomic_io.try_read_json(record_path)  # a truncated record packs as unfinished, never crashes pack
    files = select_files(run_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    tar_path = out_dir / f"{run_dir.name}.tar"
    entries = []
    # Write beside the target and rename, so a cut-off sync never leaves a
    # truncated tar under the final name.
    import tempfile
    fd, tmp_name = tempfile.mkstemp(prefix="." + tar_path.name + ".", suffix=".tmp", dir=out_dir)
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        with tarfile.open(tmp_path, "w", format=tarfile.PAX_FORMAT) as tar:
            for rel in files:
                source = run_dir / rel
                info = tarfile.TarInfo(rel)
                info.size, info.mtime, info.uid, info.gid, info.uname, info.gname, info.mode = source.stat().st_size, 0, 0, 0, "", "", 0o644
                with source.open("rb") as handle:
                    tar.addfile(info, handle)
                entries.append({"path": rel, "size": info.size, "sha256": sha256_file(source)})
        os.replace(tmp_path, tar_path)
    except BaseException:
        tmp_path.unlink(missing_ok=True)
        raise
    checkpoint = newest_checkpoint(run_dir)
    manifest = {
        "schema_version": SCHEMA,
        "run_id": run_dir.name,
        "model_key": run_dir.parent.name,
        "finished": record is not None,
        "steps": record["steps"] if record else (int(_STEP.fullmatch(checkpoint.name).group(1)) if checkpoint else None),
        "checkpoint": checkpoint.name if checkpoint else None,
        "adapter_sha256": adapter_sha256(run_dir / "adapter") if (run_dir / "adapter").is_dir() else None,
        "adapter_sha256_matches_run_record": (adapter_sha256(run_dir / "adapter") == record["adapter_sha256"]) if record and (run_dir / "adapter").is_dir() else None,
        "tar": {"name": tar_path.name, "size": tar_path.stat().st_size, "sha256": sha256_file(tar_path)},
        "files": entries,
        "base_model_included": False,
        # Present even when packing happens before evaluation, so an export
        # cut off mid-evaluation still names the code that made it.
        "code_commit": code_commit or (record or {}).get("code_commit"),
    }
    atomic_io.atomic_write_json(out_dir / f"{run_dir.name}.manifest.json", manifest)
    return manifest


def _check_member_name(name: str) -> None:
    parts = Path(name).parts
    if not name or name.startswith(("/", "\\")) or ".." in parts or any(p in ("", ".") for p in name.split("/")):
        raise StoreError(f"unsafe path in tar: {name!r}")


def verify(tar_path: Path, manifest: dict) -> list:
    """Problems found (empty means the tar is exactly what the manifest describes)."""
    tar_path = Path(tar_path)
    problems = []
    if manifest.get("schema_version") != SCHEMA:
        return ["not a weights manifest"]
    if tar_path.stat().st_size != manifest["tar"]["size"]:
        problems.append("tar size differs")
    if sha256_file(tar_path) != manifest["tar"]["sha256"]:
        problems.append("tar sha256 differs")
    wanted = {e["path"]: e for e in manifest["files"]}
    seen = set()
    with tarfile.open(tar_path, "r") as tar:
        for member in tar:
            try:
                _check_member_name(member.name)
            except StoreError as exc:
                problems.append(str(exc))
                continue
            if not member.isfile():
                problems.append(f"not a regular file: {member.name}")
                continue
            entry = wanted.get(member.name)
            if entry is None:
                problems.append(f"not in the manifest: {member.name}")
                continue
            seen.add(member.name)
            h = hashlib.sha256()
            handle = tar.extractfile(member)
            size = 0
            while chunk := handle.read(1 << 20):
                h.update(chunk)
                size += len(chunk)
            if size != entry["size"] or h.hexdigest() != entry["sha256"]:
                problems.append(f"content differs: {member.name}")
    problems += [f"missing from the tar: {p}" for p in sorted(set(wanted) - seen)]
    return problems


def unpack(tar_path: Path, manifest: dict, runs_dir: Path) -> Path:
    """Verify, then write the files under `<runs_dir>/<model_key>/<run_id>/`. Refuses a target that already holds files."""
    problems = verify(tar_path, manifest)
    if problems:
        raise StoreError("; ".join(problems[:5]))
    target = Path(runs_dir) / manifest["model_key"] / manifest["run_id"]
    if target.exists() and any(target.iterdir()):
        raise StoreError(f"{target} is not empty")
    target.mkdir(parents=True, exist_ok=True)
    with tarfile.open(tar_path, "r") as tar:
        for member in tar:
            destination = target / member.name
            destination.parent.mkdir(parents=True, exist_ok=True)
            with tar.extractfile(member) as source, destination.open("wb") as handle:
                shutil.copyfileobj(source, handle)
    for entry in manifest["files"]:
        if sha256_file(target / entry["path"]) != entry["sha256"]:
            raise StoreError(f"written file differs: {entry['path']}")
    if manifest.get("adapter_sha256") and (target / "adapter").is_dir() and adapter_sha256(target / "adapter") != manifest["adapter_sha256"]:
        raise StoreError("the unpacked adapter does not have the packed adapter hash")
    return target


def register(tar_path: Path, manifest: dict, store_dir: Path) -> dict:
    """Copy a verified tar and its manifest into the durable store (read-only) and list it in `REGISTRY.json`."""
    problems = verify(tar_path, manifest)
    if problems:
        raise StoreError("; ".join(problems[:5]))
    store_dir = Path(store_dir)
    target = store_dir / manifest["model_key"] / manifest["run_id"]
    target.mkdir(parents=True, exist_ok=True)
    for source, name in ((Path(tar_path), manifest["tar"]["name"]), (None, "manifest.json")):
        destination = target / name
        if destination.exists():
            destination.chmod(0o644)
        if source is not None:
            shutil.copyfile(source, destination)
        else:
            atomic_io.atomic_write_json(destination, manifest)
        destination.chmod(0o444)
    if sha256_file(target / manifest["tar"]["name"]) != manifest["tar"]["sha256"]:
        raise StoreError("the stored copy differs from the verified tar")
    registry_path = store_dir / "REGISTRY.json"
    registry = atomic_io.try_read_json(registry_path) or {"schema_version": SCHEMA + "-registry", "runs": {}}
    registry["runs"][f"{manifest['model_key']}/{manifest['run_id']}"] = {
        "path": str(target), "tar_sha256": manifest["tar"]["sha256"], "tar_size": manifest["tar"]["size"],
        "adapter_sha256": manifest["adapter_sha256"], "steps": manifest["steps"], "checkpoint": manifest["checkpoint"],
        "finished": manifest["finished"]}
    atomic_io.atomic_write_json(registry_path, registry)
    return registry["runs"][f"{manifest['model_key']}/{manifest['run_id']}"]


def public_manifest(manifest: dict, location: str) -> dict:
    """What may be committed: hashes, sizes and where the weights are kept. Never the weights."""
    keep = ("schema_version", "run_id", "model_key", "finished", "steps", "checkpoint", "adapter_sha256",
            "adapter_sha256_matches_run_record", "tar", "files", "base_model_included", "code_commit")
    return {**{k: manifest[k] for k in keep if k in manifest}, "stored_at": location}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)
    for name, args in (("pack", ("run_dir", "out_dir")), ("verify", ("tar", "manifest")), ("unpack", ("tar", "manifest", "runs_dir")),
                       ("register", ("tar", "manifest", "store_dir"))):
        p = sub.add_parser(name)
        for a in args:
            p.add_argument(a)
    a = parser.parse_args(argv)
    try:
        if a.command == "pack":
            m = pack(Path(a.run_dir), Path(a.out_dir))
            print(json.dumps({"tar": m["tar"], "files": len(m["files"]), "adapter_sha256": m["adapter_sha256"], "checkpoint": m["checkpoint"]}))
        else:
            manifest = json.loads(Path(a.manifest).read_text(encoding="utf-8"))
            if a.command == "verify":
                problems = verify(Path(a.tar), manifest)
                print(json.dumps({"ok": not problems, "problems": problems}))
                return 1 if problems else 0
            if a.command == "unpack":
                print(json.dumps({"unpacked_to": str(unpack(Path(a.tar), manifest, Path(a.runs_dir)))}))
            else:
                print(json.dumps(register(Path(a.tar), manifest, Path(a.store_dir))))
    except StoreError as exc:
        print(f"REFUSED: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
