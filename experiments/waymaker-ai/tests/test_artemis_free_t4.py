"""free_t4.ipynb cell 4 verifies an export from its manifest, not only sha256.json.

sha256.json is written after the development evaluation, so a session that ends
between packing and evaluation leaves a complete tar + manifest but no
sha256.json. Cell 4 must still verify that export (2026-12-22 incident).
"""
import json
import shutil
from pathlib import Path

import pytest
from artemis_research import preservation

NOTEBOOK = Path(__file__).resolve().parents[1] / "artemis_research" / "free_t4.ipynb"


def cell4_source():
    notebook = json.loads(NOTEBOOK.read_text(encoding="utf-8"))
    return "".join(notebook["cells"][4]["source"])


def run_cell4(root):
    namespace = {"root": root, "PRIVATE_DRIVE": True, "Path": Path, "shutil": shutil}
    exec(compile(cell4_source(), "free_t4 cell 4", "exec"), namespace)
    return namespace


def make_export(root, *, with_sha256=False):
    run = root / "gemma4_e4b" / "smoke-clean-desk-v1-seed42"
    (run / "adapter").mkdir(parents=True)
    (run / "adapter/adapter_model.safetensors").write_bytes(b"adapter-bytes")
    (run / "adapter/adapter_config.json").write_text("{}")
    checkpoint = run / "checkpoints/step-15"
    checkpoint.mkdir(parents=True)
    (checkpoint / "trainer_state.pt").write_bytes(b"trainer-state")
    record = {"steps": 20, "adapter_sha256": preservation.weights_store.adapter_sha256(run / "adapter")}
    (run / "run_record.json").write_text(json.dumps(record))
    (run / "train_log.jsonl").write_text("{}\n")
    (run / "MODEL_CARD.md").write_text("# card\n")
    export = root / "export-0123456789ab"
    export.mkdir()
    manifest = preservation.weights_store.pack(run, export)
    if with_sha256:
        hashes = {p.name: preservation.weights_store.sha256_file(p) for p in export.iterdir()}
        (export / "sha256.json").write_text(json.dumps(hashes, indent=2))
    return export, manifest


def test_manifest_only_export_verifies(tmp_path, capsys):
    export, _ = make_export(tmp_path)
    assert not (export / "sha256.json").exists()
    run_cell4(tmp_path)
    out = capsys.readouterr().out
    assert "검증 완료" in out and "sha256.json이 없어" in out


def test_manifest_and_sha256_export_verifies(tmp_path, capsys):
    make_export(tmp_path, with_sha256=True)
    run_cell4(tmp_path)
    out = capsys.readouterr().out
    assert "검증 완료" in out and "주의" not in out


def test_tampered_tar_is_rejected(tmp_path):
    export, manifest = make_export(tmp_path)
    tar = export / manifest["tar"]["name"]
    tar.write_bytes(bytes(manifest["tar"]["size"]))
    with pytest.raises(RuntimeError, match="tar SHA-256"):
        run_cell4(tmp_path)


def test_tampered_member_is_rejected(tmp_path):
    export, manifest = make_export(tmp_path)
    # Rewrite the manifest so the tar hash matches but a member entry does not:
    # member-level checking must still catch it.
    manifest_path = export / "smoke-clean-desk-v1-seed42.manifest.json"
    data = json.loads(manifest_path.read_text())
    data["files"][0]["sha256"] = "0" * 64
    manifest_path.write_text(json.dumps(data))
    with pytest.raises(RuntimeError, match="SHA-256 불일치"):
        run_cell4(tmp_path)


def test_missing_export_is_rejected(tmp_path):
    with pytest.raises(RuntimeError, match="내보내기 미완료"):
        run_cell4(tmp_path)
