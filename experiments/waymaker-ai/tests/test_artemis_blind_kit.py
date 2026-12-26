"""M019 author kit stays aligned with the blind screen and intake schemas.

The kit ships no evaluation items: every example is an obvious PLACEHOLDER.
These tests prove the templates pass the real validators and that the
allocation table in prose, JSON and the development taxonomy agree.
"""
import json
import re
from collections import Counter
from pathlib import Path

import pytest

from artemis_bootstrap.independent_benchmark_intake import (
    BenchmarkSubmissionItem,
    BlindBenchmarkPartitionManager,
    ExternalAuthorAttestation,
)
from artemis_research import blind, development

KIT = Path(__file__).resolve().parents[1] / "artemis_research" / "blind_kit"


def load(name):
    return json.loads((KIT / name).read_text(encoding="utf-8"))


def test_allocation_sums_and_taxonomy():
    alloc = load("allocation.json")
    assert alloc["total"] == blind.COUNT == 100
    assert {f["key"] for f in alloc["fields"]} == set(development.TOPICS)
    for field in alloc["fields"]:
        assert field["ko"] + field["en"] + field["vi"] == field["total"]
    for lang in ("ko", "en", "vi"):
        assert sum(f[lang] for f in alloc["fields"]) == alloc["languages"][lang]
    assert sum(alloc["languages"].values()) == 100


def test_allocation_table_in_prose_matches_json():
    alloc = {f["key"]: f for f in load("allocation.json")["fields"]}
    rows = {}
    for line in (KIT / "ALLOCATION.ko.md").read_text(encoding="utf-8").splitlines():
        match = re.match(r"\| (\w+) \| [^|]+ \| (\d+) \| (\d+) \| (\d+) \| (\d+) \|", line)
        if match:
            key, ko, en, vi, total = match.groups()
            rows[key] = dict(ko=int(ko), en=int(en), vi=int(vi), total=int(total))
    assert set(rows) == set(alloc)
    for key, counts in rows.items():
        assert counts == {name: alloc[key][name] for name in counts}


def test_projection_template_passes_blind_validation():
    rows = load("templates/blind-projection.template.json")
    assert blind.projection(rows) == rows
    assert all("PLACEHOLDER" in row["question"] for row in rows)
    report = blind.screen(rows, {"fixture": ["Unrelated synthetic reference wording"]})
    assert report["flagged"] == 0
    assert report["items"] == 1
    assert not report["ready_for_external_review"]  # a template is not a batch
    assert report["independent"] is False
    assert report["isolation_status"] == "isolation_not_verified"


def test_placeholder_batch_of_100_clears_screen_schema():
    # Mechanically expanded placeholders only: proves the form can carry a
    # full batch in the allocated language mix, not that any item is real.
    languages = ["ko"] * 34 + ["en"] * 33 + ["vi"] * 33
    rows = [dict(submission_id=f"BLIND-{i + 1:03}", target_visa_category="D-2",
                 question=f"PLACEHOLDER{i} alpha{i} beta{i} gamma{i} delta{i}",
                 user_context={"language": languages[i]})
            for i in range(100)]
    report = blind.screen(rows, {"fixture": ["Unrelated synthetic reference wording"]})
    assert report["ready_for_external_review"]
    assert report["languages"] == dict(Counter(languages))
    assert report["official_accuracy"] is None


def test_sealed_template_is_rejected_by_blind_and_joins_intake():
    projection = load("templates/blind-projection.template.json")
    sealed = load("templates/sealed-key.template.json")
    assert set(sealed["keys"]) == {row["submission_id"] for row in projection}
    assert "PLACEHOLDER" in sealed["keys"]["PLACEHOLDER-001"]["authoritative_answer_key"]

    row = projection[0]
    key = sealed["keys"][row["submission_id"]]
    # Answer material mixed into the question file is refused by the screen.
    with pytest.raises(ValueError):
        blind.projection([dict(row, **key)])

    item = BenchmarkSubmissionItem(
        submission_id=row["submission_id"],
        author_attestation=ExternalAuthorAttestation(**sealed["author_attestation"]),
        target_visa_category=row["target_visa_category"],
        question=row["question"],
        user_context=row["user_context"],
        authoritative_answer_key=key["authoritative_answer_key"],
        legal_citations=key["legal_citations"],
        rubric_spec=key["rubric_spec"],
    )
    # The placeholder attestation is deliberately unconfirmed; nothing else
    # about the form may be invalid.
    issues = item.validate()
    assert len(issues) == 2
    assert BlindBenchmarkPartitionManager.project_blind([item]) == projection
    assert BlindBenchmarkPartitionManager.extract_isolated_key([item]) == sealed["keys"]


def test_kit_documents_cover_required_parts_without_claiming_isolation():
    expected = ["README.ko.md", "ALLOCATION.ko.md", "SUBMISSION-FORM.ko.md",
                "REVIEW-FORM.ko.md", "SEALING.ko.md", "RECRUITMENT.ko.md",
                "APPLICATION-FORM.ko.md", "SELECTION-CHECKLIST.ko.md",
                "allocation.json",
                "templates/blind-projection.template.json",
                "templates/sealed-key.template.json"]
    for name in expected:
        assert (KIT / name).is_file(), name
    readme = (KIT / "README.ko.md").read_text(encoding="utf-8")
    for name in expected[1:]:
        assert name in readme
    sealing = (KIT / "SEALING.ko.md").read_text(encoding="utf-8")
    assert "isolation_not_verified" in sealing
    assert "clean_room_verified: false" in sealing
