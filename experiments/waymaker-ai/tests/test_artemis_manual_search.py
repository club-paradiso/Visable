"""Synthetic reviewed-section pilot. No GPU, production registry, or model downloads."""
import json
from itertools import islice

import pytest
from artemis_research import manual_probe as m
from artemis_service import engine as e

DAY = "2026-12-25"


def selected(rows, c=None, required=(), question=None):
    svc = m.fixtures(rows, None)
    question = question or (c or next(m.cases())).question
    outcome, docs = e.manual_search.retrieve(question, list(svc.docs.values()), svc.registry,
                                              DAY, required, e.grounding_guard)
    return outcome, [d["id"] for d in docs]


@pytest.mark.parametrize("case", list(m.cases()), ids=lambda c: f"{c.code}-{c.lang}-{c.topic}")
def test_scope_topic_and_recall_in_both_orders(case):
    pairs = m.corpus()
    for order in (pairs, list(reversed(pairs))):
        outcome, ids = selected(order, case)
        assert outcome == "proceed" and sorted(ids) == sorted(case.ids)


def test_preserve_named_sections_context_conditions_and_unindexed_sections():
    pairs = m.corpus()
    assert selected(pairs, required=["P1"])[1][0] == "P1"
    assert selected(pairs, required=["X1"]) == ("withhold", [])
    for name, body, changes in (
        ("exc", "Y-9-1 예외는 담당 부서에 확인한다.", {}),
        ("unknown", "Y-9-1 신청인은 별관으로 간다.", {"manual_topics": None}),
        ("badindex", "Y-9-1 신청인은 별관으로 간다.", {"manual_topics": ["bogus"]}),
        ("misfiled", "Y-9-1 수수료를 낸다.", {}),
    ):
        added = m.section("Y-9-1", name, "place", body, **changes)
        assert set(selected(pairs + [added])[1]) == {"F1", name}
    assert set(selected(pairs, question="Y-9-1 체류기간 연장 서류와 수수료를 알려 주세요.")[1]) == {"P1", "F1", "T1"}


def test_bad_scope_old_title_or_damaged_body_never_reaches_model():
    for key, value in [("published", "2099-01-01"), ("procedures", ["any"]),
                       ("source_locator", "different"), ("content_sha256", "0"*64)]:
        rows = m.corpus()
        rows[0][1][key] = value
        assert not selected(rows)[1]
    pairs = m.corpus()
    for question in ("Y-9-1 수수료가 얼마인가요?", "Y-9 체류기간 연장 수수료는 얼마인가요?"):
        assert not selected(pairs, question=question)[1]
    pairs[4][1]["superseded_by"] = "missing-successor"
    assert not selected(pairs)[1]


def test_conflict_checked_before_pruning_and_no_blind_top_k():
    pairs = m.corpus()
    pairs.append(m.section("Y-9-1", "other", "place", "Y-9-1 체류기간 연장 수수료는 54,200원이다."))
    assert selected(pairs) == ("source_conflict", [])
    calls = []
    c = next(m.cases())
    result = m.fixtures(pairs, calls.append).ask(c.question, c.lang)
    assert result["route"] == "source_conflict" and not calls and "sources" not in result
    many = m.corpus() + [m.section("Y-9-1", "note"+str(i), "fee", "Y-9-1 연장 요금 안내") for i in range(8)]
    assert selected(many) == ("withhold", [])


def test_release_only_cited_provenance_and_keep_price_veto():
    case = next(m.cases())
    def answer(item):
        assert [r["id"] for r in item["evidence"]] == ["F1"]
        return json.dumps(dict(status="answered", answer="Y-9-1 체류기간 연장 수수료는 31,300원입니다.", citations=["F1"]))
    result = m.fixtures(m.corpus(), answer).ask(case.question, "ko")
    assert result["route"] == "artemis"
    assert result["sources"] == [dict(id="F1", locator="가상 조약돌 센터 편람 F1", effective_from="2026-02-01")]
    for mutate in (lambda s: s.replace("31,300", "81,300"), lambda s: s.replace("F1", "X1")):
        r = m.fixtures(m.corpus(), lambda i: mutate(answer(i))).ask(case.question, "ko")
        assert r["route"] == "withhold" and not r["citations"] and "sources" not in r


def test_no_retrieval_bypass_of_review_permission(monkeypatch, tmp_path):
    monkeypatch.delenv("ARTEMIS_CORE_REVIEWED_PILOT", raising=False)
    with pytest.raises(ValueError, match="authorization"):
        e.reviewed(tmp_path / "missing", tmp_path / "missing")
    for case in islice(m.cases(), 3):
        assert e.Engine(search_manuals=True).ask(case.question, case.lang)["route"] == "offline"
