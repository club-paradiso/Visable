import csv
import json
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / "research/triage"


def test_proposal_is_disjoint_and_holds_back_sources():
    data = json.loads((HERE / "source_review.json").read_text())
    assert not data["allow_sft"] and not data["allow_service"]
    with (HERE / "examples.tsv").open() as f:
        rows = list(csv.DictReader(f, delimiter="\t"))
    assert {x["label"] for x in rows} == set(data["labels"])
    questions = {x[lang] for x in rows for lang in ("ko", "en", "vi")}
    assert len(questions) == 72
    result = json.loads((HERE / "diagnostic.json").read_text())
    assert not result["adopt"] and result["development_only"]
    assert all(rec["exact_unique"] == 0 for k, rec in result["overlap"].items() if "probe_" in k)
    assert result["overlap"]["test/mission014_acceptance"]["exact_rows_left"] == 68
    assert result["quarantine_proposal_only"]
    for pair, rec in result["overlap"].items():
        if pair.startswith("train/"):
            assert all(left in result["quarantine_proposal_only"] for left, _ in rec["masked_flags"])
