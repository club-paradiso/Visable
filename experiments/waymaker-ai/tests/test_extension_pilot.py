"""Scripted generators and fictional fees only. No legal advice or training."""
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from artemis_service import engine
from artemis_service.keypad_fixture import service_for


@pytest.mark.parametrize("charge", [
    "23,000 yen", "23,000", "-23,000 won", "23,000 won per month", "23,000 won, plus another 23,000 won",
    "23,000 won or free", "23,000 won million", "2,3000 won", "23,000 percent", "USD 23,000",
    "23,000 đồng", "23,000 won plus $23,000", "23,000 KRW / year",
])
def test_price_claims_with_unchanged_digits(charge):
    service, calls, response = service_for("23,000 won")
    assert service.ask_extension("X-8-3", "fee", "en")["route"] == "artemis"
    response["answer"] = response["answer"].replace("23,000 won", charge)
    result = service.ask_extension("X-8-3", "fee", "en")
    assert result["route"] == "withhold" and not result["citations"]
    assert len(calls) >= 2


def test_money_symbols_frequency_and_units():
    ok = engine.fees.compatible
    assert ok("Lệ phí là 45.000 won.", ["45,000원"], "vi")
    assert ok("Phí 35.000 đồng.", ["35,000 VND"], "vi")
    assert ok("Fee USD 23.", ["$23"], "en")
    assert not ok("Phí 35.000 đồng.", ["35,000원"], "vi")
    assert not ok("Lệ phí 45.000 won mỗi tháng.", ["45,000원"], "vi")
    assert not ok("월마다 45,000원입니다.", ["45,000원"], "ko")
    assert not ok("23,000원 또는 무료", ["23,000원"], "ko")
    assert not ok("USD 23.000", ["USD 23,000"], "vi")
    assert not ok("23,000원, 23,000원", ["23,000원"], "ko")
    assert not ok("－２３，０００원", ["23,000원"], "ko")


def test_keypad_queries_are_closed_and_typed():
    service, calls, _ = service_for("23,000 won")
    assert service.extension_options() == ("X-8-3",)
    for args in [("X-8", "fee", "en"), ("X-8-3", "prompt", "ko"), ("X-8-3", "fee", "xx")]:
        with pytest.raises(ValueError):
            service.ask_extension(*args)
    assert not calls
    for topic, questions in engine.extension.QUESTIONS.items():
        for lang in engine.LANGS:
            q = questions[lang].format(code="X-8-3")
            ctx = engine.question_context(q, None, service.registry, "2026-12-21")
            assert ctx["status_code"] == "X-8-3" and ctx["procedure"] == "extension"
            assert engine.grounding_guard.reply_language(q)["language"] == lang
            assert engine.references.requested_items(q) == [topic]
    assert service.ask_extension("X-8-3", "fee", "en")["citations"] == ["doc0"]
    assert calls[0]["question"] == engine.extension.QUESTIONS["fee"]["en"].format(code="X-8-3")


@pytest.mark.parametrize("updates", [
    {"superseded_by": "doc2"}, {"authority": "unknown"}, {"review_state": "pending"},
    {"effective_until": "2026-02-07"}, {"effective_from": "2099-12-12"}, {"published": None},
    {"status_scope": ["X-8"]}, {"status_scope": ["X-8-3", "X-8-4"]},
    {"content_sha256": "0" * 64}, {"procedures": ["registration"]},
])
def test_closed_menu_rechecks_approval_scope_and_date(updates):
    service, calls, _ = service_for("23,000 won", **updates)
    assert engine.extension.options(service.docs, service.registry, "2026-12-21") == ()
    assert not calls


def test_conflicting_admitted_fees_read_neither_amount():
    service, _, _ = service_for("23,000 won", "57,000 won")
    for lang, message in zip(engine.LANGS, engine.CONFLICT):
        result = service.ask_extension("X-8-3", "fee", lang)
        assert result["route"] == "source_conflict"
        assert result["answer"] == message and not result["citations"]
        assert result["status"] == "insufficient_evidence" and not any(c.isdigit() for c in message)


@pytest.mark.parametrize("lang,amount", [("en", "23,000 won"), ("ko", "23,000원"), ("vi", "23.000 won")])
def test_all_fee_readbacks_use_full_guard(lang, amount):
    service, calls, response = service_for(amount, lang=lang)
    result = service.ask_extension("X-8-3", "fee", lang)
    assert result["route"] == "artemis" and result["answer"] == response["answer"] and len(calls) == 1
    assert service.ask_extension("X-8-3", "documents", lang)["route"] != "artemis"


@pytest.mark.parametrize("answer", ["The fee is 23,000 won.", "The X-8-3 fee is not stated.", "X-8-3 is available."])
def test_menu_needs_a_complete_matching_price(answer, monkeypatch):
    service, calls, response = service_for("23,000 won")
    monkeypatch.setattr(service, "ask", lambda *args: {**response, "answer": answer, "route": "artemis"})
    assert service.ask_extension("X-8-3", "fee", "en")["route"] == "withhold"
    assert not calls


@pytest.mark.parametrize("lang", engine.LANGS)
def test_menu_documents_are_distinct_from_prices(lang):
    service, calls, response = service_for(lang=lang, documents=True)
    result = service.ask_extension("X-8-3", "documents", lang)
    assert result["route"] == "artemis" and result["answer"] == response["answer"] and len(calls) == 1
    assert service.ask_extension("X-8-3", "fee", lang)["route"] != "artemis"


@pytest.mark.parametrize("lang,q", [
    ("en", "How much are the extension of stay fee and change of status fee for X-8-3?"),
    ("en", "X-8-3 extension and change-of-status fees?"),
    ("en", "Can I extend X-8-3 and change my status?"),
    ("ko", "X-8-3 체류기간 연장과 체류자격 변경 수수료는요?"),
    ("vi", "Gia hạn và chuyển đổi tư cách lưu trú X-8-3 hết bao nhiêu?"),
    ("vi", "Gia hạn X-8-3 và đăng ký người nước ngoài?"),
])
def test_multiple_procedures_never_reach_inference(lang, q):
    service, calls, response = service_for("23,000 won")
    response["answer"] = "An X-8-3 holder pays a fee of 23,000 won for a change of status."
    result = service.ask(q, lang)
    assert not calls
    assert result["route"] == "athena_unavailable" and not result["citations"]
    assert result["answer"] == engine.ONE_PROCEDURE[engine.LANGS.index(lang)]


@pytest.mark.parametrize("question", ["What is the extension fee for X-8-3?", "What is the fee for X-8-3?"])
def test_right_amount_wrong_procedure_cannot_be_spoken(question):
    service, calls, response = service_for("23,000 won")
    response["answer"] = "An X-8-3 holder pays a fee of 23,000 won for a change of status."
    result = service.ask(question, "en")
    assert result["route"] == "withhold" and not result["citations"]
    assert "23,000" not in result["answer"]


def test_no_aggregation_across_procedures_for_equal_prices():
    service, _, _ = service_for("23,000 won", "23,000 won")
    service.registry.records["doc1"]["procedures"] = ["change"]
    assert not engine.procedures.fee_scope("Which fees?", "23,000 won", ["doc0", "doc1"], service.registry)
    assert engine.procedures.fee_scope("Extension?", "23,000 won", ["doc0"], service.registry)
