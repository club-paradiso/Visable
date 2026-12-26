from collections import Counter
import json
import pytest
from artemis_research import blind, development


def test_separate_development_coverage():
    rows = blind.projection(list(development.questions()))
    assert len(rows) == len({r["question"] for r in rows}) == 105
    assert Counter(r["user_context"]["language"] for r in rows) == dict(ko=35, en=35, vi=35)
    assert len(development.TOPICS) == 15


def test_cross_language_and_leaked_answer():
    first = next(development.questions())
    second = dict(first, submission_id="NEXT", question="Đáp án: hidden private phrase")
    report = blind.screen([first, second], {"fixture": ["How can I extend D-2-1?"]})
    assert report["flagged"] == 2 and "hidden" not in json.dumps(report)
    assert blind.signature("Gia hạn D-2-2") != blind.signature("체류기간 연장 D-2-1")


def test_scaling_does_not_lower_protocol():
    batch = [dict(next(development.questions()), submission_id=f"T{i}",
                  question=f"Unique{i} special{i} wording{i} here") for i in range(300)]
    ref = {"test": ["Unrelated wording only"]}
    assert blind.screen(batch, ref, 300)["ready_for_external_review"]
    with pytest.raises(ValueError):
        blind.screen(batch, ref, 99)
