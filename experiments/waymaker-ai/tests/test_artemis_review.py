from collections import Counter
from datetime import date

import pytest
from artemis_research import review
from artemis_research.preservation import replay_audit
from artemis_research.edge_export import architecture


def test_every_quarantined_row_has_lineage():
    rows = list(review.quarantine())
    assert len({r["content_hash"] for r in rows}) == 418
    assert Counter(r["authoring_method"] for r in rows) == dict(
        claude_documented_channel_unknown=60, common_author_inferred_only=54, synthetic_provider_unknown=304)
    assert {r["training_eligibility"] for r in rows} == {"quarantine"}


def test_reasons_and_pair_integrity():
    def result(name):
        return review.read(next((replay_audit.RUNS / name).glob("*__results.json")))
    a, b = result("after_train_m015"), result("after_train_m016")
    delta = review.compare_cases(a, b)
    assert delta["grounded"]["net"] == -3
    assert delta["end_to_end"]["net"] == -2
    assert delta["loss_reasons"]["A12-55"]["checks"] == ["claim_support"]
    with pytest.raises(ValueError):
        review.compare_cases(a, dict(b, suite_sha256="changed"))


def test_amended_scope_even_if_text_unchanged():
    old = dict(evidence_id="n", content_sha256="a" * 64, status_scope=["D-2"], effective_from="2025-01-01")
    new = dict(old, status_scope=["D-2-1"], effective_until="2025-12-31")
    delta = review.revision_delta({"n":old}, {"n":new}, date(2026, 1, 1))
    assert delta["changed"] == delta["inactive"] == 1
    assert delta["review_required"] and not delta["published"]


def test_no_unverified_conversion(tmp_path):
    config = tmp_path / "config.json"
    config.write_text('{"architectures":["Gemma4ForConditionalGeneration"]}')
    with pytest.raises(ValueError):
        architecture(config, config, config)


def test_gguf_probe_does_not_accept_an_unverified_model_or_train_split(tmp_path):
    from artemis_research import gguf_probe as probe
    model = tmp_path / "fake.gguf"
    model.write_bytes(b"GGUF")
    with pytest.raises(ValueError):
        probe.run(None, model)
    with pytest.raises(ValueError):
        probe.example(next(probe.clean_pilot.generate("train")))
    for row in probe.clean_pilot.load("validation"):
        prompt, target = probe.example(row)
        assert target.isdigit() and len(target) == 2
        assert row["model_item"]["question"] in prompt and row["source_id"] not in prompt


def _record(**overrides):
    record = dict(evidence_id="n", content_sha256="a" * 64, status_scope=["D-2"],
                  effective_from="2025-01-01", effective_until=None, superseded_by=None)
    record.update(overrides)
    return record


@pytest.mark.parametrize("snapshot", [
    None,
    [],
    {"": _record(evidence_id="")},
    {"n": "not-a-record"},
    {"n": _record(evidence_id="other")},
    {"n": {k: v for k, v in _record().items() if k != "effective_from"}},
    {"n": _record(effective_from="20250101")},
    {"n": _record(effective_from="2025-02-30")},
    {"n": _record(effective_from=20250101)},
    {"n": _record(effective_until="")},
    {"n": _record(effective_from="2026-01-01", effective_until="2025-12-31")},
    {"n": _record(superseded_by="n")},
    {"n": _record(superseded_by="missing")},
    {"n": _record(superseded_by=7)},
    {"n": _record(content_sha256="same")},
    {"n": _record(status_scope="D-2")},
    {"n": _record(status_scope=[])},
    {"n": _record(superseded_by="m"),
     "m": _record(evidence_id="m", superseded_by="n")},
])
def test_revision_delta_rejects_malformed_snapshots(snapshot):
    good = {"n": _record()}
    with pytest.raises(ValueError):
        review.revision_delta(snapshot, good, date(2026, 1, 1))
    with pytest.raises(ValueError):
        review.revision_delta(good, snapshot, date(2026, 1, 1))


def test_revision_delta_rejects_non_date_today_and_counts_superseded():
    from datetime import datetime
    old = {"n": _record()}
    new = {"n": _record(superseded_by="m"), "m": _record(evidence_id="m")}
    with pytest.raises(ValueError):
        review.revision_delta(old, new, datetime(2026, 1, 1))
    with pytest.raises(ValueError):
        review.revision_delta(old, new, "2026-01-01")
    delta = review.revision_delta(old, new, date(2026, 1, 1))
    assert delta == dict(removed=0, added=1, changed=1, inactive=1,
                         review_required=True, published=False)


def test_edge_export_rejects_malformed_inputs(tmp_path):
    from artemis_research import edge_export
    config = tmp_path / "config.json"
    config.write_text('["Gemma4ForConditionalGeneration"]')
    with pytest.raises(ValueError):
        edge_export.architecture(config, config, config)
    config.write_text('{"architectures":["Gemma4ForConditionalGeneration"]}')
    with pytest.raises(ValueError):
        edge_export.architecture(config, tmp_path / "missing.py", config)
    with pytest.raises(ValueError, match="unknown adapter key"):
        edge_export.convert(tmp_path, tmp_path, tmp_path, "nope", tmp_path / "out")


def test_edge_export_partial_failure_leaves_no_output(tmp_path, monkeypatch):
    from artemis_research import edge_export
    base = tmp_path / "rev1"
    run = tmp_path / "run1"
    (run / "adapter").mkdir(parents=True)
    (run / "adapter" / "adapter_model.safetensors").write_bytes(b"x")
    base.mkdir()
    monkeypatch.setattr(edge_export, "plan", lambda: {
        "m014": dict(revision="rev1", run="run1", adapter_sha256="a" * 64)})
    monkeypatch.setattr(edge_export.subprocess, "check_output",
                        lambda *a, **k: edge_export.LLAMA if "rev-parse" in a[0] else "")
    monkeypatch.setattr(edge_export, "architecture", lambda *a: "Gemma4ForConditionalGeneration")
    monkeypatch.setattr(edge_export.weights_store, "adapter_sha256", lambda *a: "a" * 64)
    calls = []

    def fake_run(command, **kwargs):
        calls.append(command)
        target = command[command.index("--outfile") + 1]
        # First conversion writes a plausible file; the second writes junk.
        target.write_bytes(b"GGUF" + b"\0" * 8 if len(calls) == 1 else b"junk")
    monkeypatch.setattr(edge_export.subprocess, "run", fake_run)
    output = tmp_path / "export"
    with pytest.raises(ValueError, match="invalid GGUF header"):
        edge_export.convert(tmp_path, base, run, "m014", output)
    assert not output.exists()  # retry is not blocked by a partial export
    # Existing output and output inside the checkout are refused up front.
    output.mkdir()
    with pytest.raises(ValueError, match="new output directory"):
        edge_export.convert(tmp_path, base, run, "m014", output)
    inside = edge_export.ROOT / "edge-export-should-not-exist"
    with pytest.raises(ValueError, match="outside git"):
        edge_export.convert(tmp_path, base, run, "m014", inside)
    assert not inside.exists()
