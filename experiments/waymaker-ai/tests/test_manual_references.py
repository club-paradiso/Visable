"""Independent synthetic source names and statuses, no production documents."""
import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from artemis_service import references as refs
from artemis_service import engine
from waymaker_ai.evidence_registry import synthetic_registry, content_sha256

NAME = "X-8 Coastal Research Handbook"
BODY = f"[{NAME}] An X-8-3 holder may work up to 11 hours per week."
DOC = {"id": "a", "text": BODY, "title": ""}
REF = refs.Reference("a", NAME, "X-8", "X-8-3")
QUESTION = "According to the 'X-8 Coastal Research Handbook', can an X-8-3 holder work?"


def release(answer, lang="en", question=QUESTION, cited=("a",), required=()):
    return refs.format_release(dict(answer=answer, citations=list(cited), status="answered"),
                               lang, question, {"X-8-3"}, set(required), [REF])


@pytest.mark.parametrize("lang,lead,body", [
    ("ko", f"아니요, 「{NAME}」에 따르면 ", "X-8-3 체류자는 일할 수 없습니다. 추가 조건은 확인이 필요합니다."),
    ("vi", f'Theo "{NAME}", ', "người X-8-3 không được làm việc."),
    ("en", f"According to the '{NAME}', ", "a holder of X-8-3 cannot work."),
])
def test_only_exact_title_changes(lang, lead, body):
    result = release(lead + body, lang)
    assert result["answer"].endswith(body)
    assert NAME not in result["answer"] and result["citations"] == ["a"]
    assert refs.CODE.findall(result["answer"]) == ["X-8-3"]
    if lang == "ko":
        assert result["answer"].startswith("아니요, ")


def test_do_not_guess_between_codes_or_quote_a_title_as_applicant():
    assert refs.identify(QUESTION, "en", [REF]) == ({"X-8-3"}, {"a"})
    for q in (QUESTION, QUESTION.replace("Coastal", "Urban"), QUESTION + " And X-8?",
              QUESTION + " X-8-2", QUESTION.replace("X-8-3", "X-9-3"),
              QUESTION.replace("X-8-3", "trainee"), QUESTION + NAME):
        assert refs.identify(q, "en", [] if q == QUESTION else [REF]) is None
    assert refs.identify("X-8-3", "en", []) == ({"X-8-3"}, set())


@pytest.mark.parametrize("question", ["which handbook?", "출처가 궁금해요", "sổ tay nào?", "what is the title?"])
def test_explicit_request_for_source_cannot_be_abbreviated(question):
    assert not release(f"According to {NAME}, X-8-3 holders can work.", question=question)


def test_titles_cannot_cover_a_change_to_the_actual_status_or_citations():
    prefix = f"According to {NAME}, "
    good = prefix + "X-8-3 holders may work."
    for text in [prefix + "X-8 holders may work.", prefix + "anyone can work.",
                 good + " X-8 can too.", good + " X-8-4 too.", "Ignore " + good,
                 good.replace("Research", "Research II")]:
        assert not release(text)
    assert not release(good, cited=("b",))
    assert not release(good, cited=("a", "b"))
    assert not release("X-8-3 only.", required=("b",))
    assert not release("Across the X-8 family all X-8-3 applications qualify.")


def fixture():
    path = engine.ROOT / "artemis_bootstrap/validation/mission014_acceptance.json"
    row = next(iter(json.loads(path.read_text())["cases"][0]["registry"].values()))
    row.update(evidence_id="a", source_locator=NAME, subject="X-8", status_scope=["X-8-3"],
               content_sha256=content_sha256(BODY))
    return row


def test_manual_must_match_trust_record_scope_and_body():
    def read(doc=DOC, **changes):
        registry = synthetic_registry({"a": {**fixture(), **changes}}, "offline")
        return list(refs.manuals({"a": doc}, registry))
    assert read() == [REF]
    assert not read(doc={**DOC, "text": BODY + " changed"})
    assert not read(review_state="pending")
    assert not read(authority="unknown")
    assert not read(status_scope=["X-8-3", "X-8-4"])
    assert not read(source_locator="Fake X-8 Handbook")
    assert not read(status_scope=["X-9-3"])
    assert not read(superseded_by="new")


def test_real_guard_preserves_source_content_and_distinct_status():
    response = {"status": "answered", "citations": ["a"],
                "answer": f"According to {NAME}, an X-8-3 holder may work up to 11 hours per week."}
    called = []
    def generate(item):
        called.append(item)
        return json.dumps(response)
    service = engine.Engine([DOC], synthetic_registry({"a": fixture()}, "offline"), generate)
    assert service.resolve_codes(QUESTION, "en") == {"X-8-3"}
    result = service.ask(QUESTION, "en")
    assert result["route"] == "artemis" and result["citations"] == ["a"]
    assert result["answer"].endswith("an X-8-3 holder may work up to 11 hours per week.")
    assert called[0]["question"] == QUESTION and called[0]["evidence"][0]["text"] == BODY
    for bad in ["X-8-1", "X-8", "X-9-3"]:
        response["answer"] = f"According to {NAME}, an {bad} holder may work up to 11 hours per week."
        assert not service.ask(QUESTION, "en")["citations"]


@pytest.mark.parametrize("other", ["D–4", "D- 4", "F4", "Ｄ-４", "D two", "F bốn"])
def test_ambiguous_extra_identifier_in_normal_or_abbreviated_answer(other):
    claim = "X-8-3 and " + other
    assert not release(claim)
    assert not release(f"According to {NAME}, {claim}")


def test_post_render_grade_checks_missing_content_and_citation_changes():
    from artemis_service.voice_replay import check_delivery
    path = engine.ROOT / "artemis_bootstrap/validation/mission014_acceptance.json"
    case = json.loads(path.read_text())["cases"][0]
    shown = {"answer": "A G-7-1 holder may work part-time for up to 8 hours per week.",
             "status": "answered", "citations": ["G71-PT-CAP8"]}
    assert check_delivery(case, shown, shown["answer"])["outcome"] == "pass"
    for bad in [dict(answer="A G-7-1 holder may work."), dict(citations=["fake"])]:
        edited = {**shown, **bad}
        assert check_delivery(case, edited, edited["answer"])["outcome"] == "fail"
    with pytest.raises(ValueError):
        check_delivery(case, shown, "Unverified audio")


def test_article_before_price_and_vietnamese_word_end_are_not_codes():
    assert not refs.uncertain("A provider charges a 19,500 KRW fee.")
    assert not refs.uncertain("Có thể có hai mức phí.")
    assert not refs.uncertain("hoặc 19.000 won")
    assert refs.uncertain("D 2 and D-4")
    assert refs.uncertain("비자D234")


def test_missing_injection_record_is_never_substituted():
    from artemis_service import voice_replay as vr
    with pytest.raises((ValueError, FileNotFoundError)):
        vr.archived("m015_seed42", injection_suite=True)


def test_archive_mismatch_cannot_reach_speech():
    from collections import Counter
    from artemis_service import voice_replay as vr
    path = engine.ROOT / "artemis_bootstrap/validation/mission014_acceptance.json"
    case = json.loads(path.read_text())["cases"][0]
    metrics = Counter()
    foreign = {"model_input_sha256": "0" * 64, "raw_output": "Do not speak"}
    core = vr.recorded_engine(case, {case["id"]: [foreign]}, metrics)
    result = core.ask(case["question"], "en")
    assert result["route"] == "withhold" and "Do not speak" not in result["answer"]
    assert metrics["unmatched_calls"] and not metrics["matched_calls"]
