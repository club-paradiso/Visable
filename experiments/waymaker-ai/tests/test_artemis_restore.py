import pytest
from artemis_research import restore


def test_pinned_inventory():
    plan = restore.plan()
    assert len(plan) == 4
    assert all(x["archive"]["size"] == 145633280 and len(x["revision"]) == 40
               and "checkpoints/step-15/trainer_state.pt" in {f["path"] for f in x["files"]}
               for x in plan.values())


def test_verified_snapshot_only(tmp_path, monkeypatch):
    run = tmp_path / "gemma4_e4b" / "smoke-test"
    (run / "adapter").mkdir(parents=True)
    (run / "adapter/adapter_model.safetensors").write_bytes(b"synthetic")
    m = restore.weights_store.pack(run, tmp_path)
    monkeypatch.setattr(restore, "manifest_for", lambda key: m)
    monkeypatch.setattr(restore, "inventory", lambda: {})
    source, target = tmp_path / m["tar"]["name"], tmp_path / "private"
    assert restore.restore("test", source, target)["verified_files"] == 1
    with pytest.raises(ValueError):
        restore.restore("test", source, target)
    source.write_bytes(bytes(m["tar"]["size"]))
    with pytest.raises(ValueError, match="SHA-256"):
        restore.restore("test", source, tmp_path / "second")
    assert not (tmp_path / "second").exists()
    assert (target / "gemma4_e4b/smoke-test/adapter/adapter_model.safetensors").read_bytes() == b"synthetic"
