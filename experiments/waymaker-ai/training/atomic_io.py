"""Atomic file writes for run records kept on mounted, synced storage.

A free Colab session can end while Google Drive is still syncing. Writing a
record in place can leave a truncated file behind, and a truncated
``run_record.json`` or identity file then blocks every later resume. Writing
to a temporary file in the same directory, fsyncing it, and renaming it over
the target means readers only ever see the old file or the complete new one.
"""
from __future__ import annotations

import json
import os
import tempfile
from pathlib import Path


def atomic_write_bytes(path: Path, data: bytes) -> Path:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(prefix="." + path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp, path)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise
    return path


def atomic_write_text(path: Path, text: str, encoding: str = "utf-8") -> Path:
    return atomic_write_bytes(path, text.encode(encoding))


def atomic_write_json(path: Path, value, **kwargs) -> Path:
    kwargs.setdefault("ensure_ascii", False)
    kwargs.setdefault("indent", 1)
    return atomic_write_text(path, json.dumps(value, **kwargs) + "\n")


def atomic_copy(source: Path, destination: Path) -> Path:
    return atomic_write_bytes(destination, Path(source).read_bytes())


def read_json(path: Path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def try_read_json(path: Path):
    """Parsed JSON, or None when the file is missing, truncated or corrupt."""
    try:
        return read_json(path)
    except (OSError, ValueError):
        return None


def quarantine(path: Path) -> Path:
    """Move a corrupt file aside, preserving it, and return its new path."""
    path = Path(path)
    target = path.with_name(path.name + ".corrupt")
    counter = 1
    while target.exists():
        counter += 1
        target = path.with_name(f"{path.name}.corrupt-{counter}")
    os.replace(path, target)
    return target


def read_json_lines(path: Path) -> list:
    """Parsed JSONL rows, skipping a truncated final line from a cut-off sync."""
    rows = []
    try:
        lines = Path(path).read_text(encoding="utf-8").splitlines()
    except OSError:
        return rows
    for line in lines:
        if not line.strip():
            continue
        try:
            rows.append(json.loads(line))
        except ValueError:
            break  # everything after a truncated line is untrustworthy
    return rows
