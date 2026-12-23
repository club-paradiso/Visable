"""Session cut-off resilience: atomic records, evaluation resume, export reuse.

A free Colab session ended twice on 2026-12-22. These tests pin the three
fixes from the follow-up audit: (1) record writes are atomic and truncated
records are quarantined instead of blocking resume forever, (2) evaluation
persists per-case progress and resumes, exports are deterministic per
adapter, (3) run_record/manifest carry code_commit and memory/duration
scope fields.
"""
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "training"))
sys.path.insert(0, str(ROOT / "artemis_bootstrap"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import atomic_io
import candidate_eval
import weights_store as W
from test_candidate_eval_and_aib import _reference_model


def test_atomic_write_never_leaves_a_partial_file(tmp_path):
    target = tmp_path / "run_record.json"
    atomic_io.atomic_write_json(target, {"steps": 20})
    assert atomic_io.read_json(target) == {"steps": 20}
    assert [p.name for p in tmp_path.iterdir()] == ["run_record.json"]  # no temp leftovers
    atomic_io.atomic_write_json(target, {"steps": 20, "loss": 0.1})
    assert atomic_io.read_json(target)["loss"] == 0.1


def test_truncated_record_is_detected_and_quarantined(tmp_path):
    target = tmp_path / "run_record.json"
    target.write_text('{"steps": 20, "adapter_sha', encoding="utf-8")  # cut-off sync
    assert atomic_io.try_read_json(target) is None
    moved = atomic_io.quarantine(target)
    assert moved.name == "run_record.json.corrupt" and moved.exists() and not target.exists()
    target.write_text("{}", encoding="utf-8")
    assert atomic_io.quarantine(target).name == "run_record.json.corrupt-2"


def test_read_json_lines_skips_truncated_tail(tmp_path):
    log = tmp_path / "train_log.jsonl"
    log.write_text('{"step": 0}\n{"step": 5}\n{"step": 1', encoding="utf-8")
    assert atomic_io.read_json_lines(log) == [{"step": 0}, {"step": 5}]


def _run(tmp_path, record):
    run = tmp_path / "gemma4_e4b" / "smoke-clean-desk-v1-seed42"
    (run / "adapter").mkdir(parents=True)
    (run / "adapter/adapter_model.safetensors").write_bytes(b"adapter")
    (run / "train_log.jsonl").write_text("{}\n")
    (run / "MODEL_CARD.md").write_text("# card\n")
    if record is not None:
        (run / "run_record.json").write_text(record, encoding="utf-8")
    return run


def test_pack_records_code_commit_even_before_evaluation(tmp_path):
    run = _run(tmp_path, None)
    (run / "run_record.json").write_text(json.dumps(
        {"steps": 20, "adapter_sha256": W.adapter_sha256(run / "adapter")}), encoding="utf-8")
    manifest = W.pack(run, tmp_path / "export-x", code_commit="a" * 40)
    assert manifest["code_commit"] == "a" * 40
    assert W.public_manifest(manifest, "drive")["code_commit"] == "a" * 40
    assert W.verify(tmp_path / "export-x" / manifest["tar"]["name"], manifest) == []


def test_pack_survives_a_truncated_run_record(tmp_path):
    run = _run(tmp_path, '{"steps": 20, "adapter_sha')  # truncated
    manifest = W.pack(run, tmp_path / "export-y", code_commit="b" * 40)
    assert manifest["finished"] is False and manifest["code_commit"] == "b" * 40


def test_evaluation_resumes_from_per_case_progress(tmp_path):
    calls = {"n": 0}
    reference = _reference_model()

    def cut_off(messages, template_kwargs, generation_kwargs):
        calls["n"] += 1
        if calls["n"] > 3:
            raise RuntimeError("session cut off")
        return reference(messages, template_kwargs, generation_kwargs)

    with pytest.raises(RuntimeError):
        candidate_eval.run("gemma4_e4b", cut_off, "resume-run", "stand_in", "none",
                           base=tmp_path, limit=12)
    out = tmp_path / "gemma4_e4b" / "resume-run"
    progress = atomic_io.read_json(out / "progress.json")
    assert 0 < len(progress["rows"]) < 12  # partial results preserved

    resumed_calls = {"n": 0}

    def counting(messages, template_kwargs, generation_kwargs):
        resumed_calls["n"] += 1
        return reference(messages, template_kwargs, generation_kwargs)

    result = candidate_eval.run("gemma4_e4b", counting, "resume-run", "stand_in", "none",
                                base=tmp_path, limit=12, resume=True)
    assert result["summary"]["cases"] == 12
    assert resumed_calls["n"] < 12  # finished cases were not re-evaluated
    assert not (out / "progress.json").exists()
    assert (out / "results.json").exists() and (out / "generations.jsonl").exists()

    # A finished evaluation is returned, not repeated.
    again = candidate_eval.run("gemma4_e4b", counting, "resume-run", "stand_in", "none",
                               base=tmp_path, limit=12, resume=True)
    assert again["summary"] == result["summary"]


def test_trainer_record_fields_exist_in_source():
    # The full trainer needs a GPU; pin the recorded field names so the
    # audit items cannot silently regress.
    source = (ROOT / "training/train_contract_lora.py").read_text(encoding="utf-8")
    for field in ("peak_allocated_bytes", "peak_reserved_bytes", "code_commit",
                  "wall_seconds_scope", "session_tokens_per_second",
                  "last_gradient_norm", "final_learning_rate", "driver_version",
                  "session_started_at", "session_finished_at"):
        assert f'"{field}"' in source, field
    assert "atomic_write_json(run_dir / \"run_record.json\"" in source
