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
    old = dict(evidence_id="n", content_sha256="same", status_scope=["D-2"], effective_from="2025-01-01")
    new = dict(old, status_scope=["D-2-1"], effective_until="2025-12-31")
    delta = review.revision_delta({"n":old}, {"n":new}, date(2026, 1, 1))
    assert delta["changed"] == delta["inactive"] == 1
    assert delta["review_required"] and not delta["published"]


def test_no_unverified_conversion(tmp_path):
    config = tmp_path / "config.json"
    config.write_text('{"architectures":["Gemma4ForConditionalGeneration"]}')
    with pytest.raises(ValueError):
        architecture(config, config, config)
