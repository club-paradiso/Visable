import json
from types import SimpleNamespace

import pytest
from artemis_research import pilot as p

data = p.clean_pilot


def test_generated_only_and_contract():
    assert data.check() == []
    assert p.inspect()["comparable_repeat"] is False
    groups = []
    for split, count in zip(data.SPLITS, (180, 30, 30)):
        rows = data.load(split)
        assert len(rows) == count
        assert {r["language"] for r in rows} == {"ko", "en", "vi"}
        assert all((r["training_eligibility"] == "smoke_only") == (split == "train") for r in rows)
        assert all(p.trainer.contract_sft.to_messages(r) for r in rows)
        groups.append({r["source_id"] for r in rows})
    assert sum(map(len, groups)) == len(set.union(*groups))


def test_relabel_or_overwrite_blocked(tmp_path, monkeypatch):
    monkeypatch.setattr(data, "OUT_DIR", tmp_path)
    for name, content in data.files().items():
        (tmp_path / name).write_bytes(content)
    path = tmp_path / "train.jsonl"
    path.write_bytes(path.read_bytes().replace(b"smoke_only", b"unknown", 1))
    assert data.check() == ["train.jsonl"]
    args = SimpleNamespace(model=p.MODEL, run_id=p.RUN, dataset="clean", max_steps=20)
    with pytest.raises(p.trainer.Refused):
        p.trainer.gates(args, p.trainer.load_config())
    args.dataset = "m016"
    with pytest.raises(p.trainer.Refused, match="historical"):
        p.trainer.gates(args, p.trainer.load_config())


def test_cross_split_dedup():
    row = next(data.generate("train"))
    assert data.deduplicate([row, row]) == [row]
    with pytest.raises(ValueError):
        data.deduplicate([row, dict(row, split="test")])


def test_free_only_and_checkpoint_corruption(tmp_path):
    p.check_device("Tesla T4", 15 << 30, 13 << 30, True)
    for name, gib, ok in [("Tesla T4", 13, False), ("Tesla T4", 9, True), ("A100", 32, True)]:
        with pytest.raises(ValueError):
            p.check_device(name, 15 << 30, gib << 30, ok)
    for name in ("trainer_state.pt", "adapter_state.pt"):
        (tmp_path / name).write_bytes(b"fixture")
    (tmp_path / "digests.json").write_text(json.dumps(p.trainer.checkpoint_digests(tmp_path)))
    p.trainer.verify_checkpoint(tmp_path)
    (tmp_path / "trainer_state.pt").write_bytes(b"changed")
    with pytest.raises(p.trainer.Refused):
        p.trainer.verify_checkpoint(tmp_path)
