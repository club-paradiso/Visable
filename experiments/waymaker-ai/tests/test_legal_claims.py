"""Fictional examples only. A correct price does not support a new legal claim."""
import pytest

from artemis_service.keypad_fixture import service_for
from artemis_service import extension


@pytest.mark.parametrize("lang,amount,claim", [
    ("ko", "23,000원", "반드시 출국해야 합니다."),
    ("ko", "23,000원", "신청자는 자동으로 취업할 수 있습니다."),
    ("ko", "23,000원", "미납 시 강제퇴거됩니다."),
    ("ko", "23,000원", "누구나 신청 가능합니다."),
    ("en", "23,000 won", "You must leave the country."),
    ("en", "23,000 won", "You can automatically work."),
    ("en", "23,000 won", "Nonpayment will result in deportation."),
    ("en", "23,000 won", "Everyone is eligible to apply."),
    ("vi", "23.000 won", "Bạn phải xuất cảnh."),
    ("vi", "23.000 won", "Bạn tự động được phép làm việc."),
    ("vi", "23.000 won", "Không trả sẽ bị trục xuất."),
    ("vi", "23.000 won", "Mọi người đều đủ điều kiện nộp đơn."),
])
def test_price_cannot_authorize_an_unrelated_claim(lang, amount, claim):
    service, calls, response = service_for(amount, lang=lang)
    original = response["answer"]
    question = extension.QUESTIONS["fee"][lang].format(code="X-8-3")
    assert service.ask_extension("X-8-3", "fee", lang)["answer"] == original
    response["answer"] = original + " " + claim
    for result in (service.ask(question, lang), service.ask_extension("X-8-3", "fee", lang)):
        assert result["route"] == "withhold"
        assert not result["citations"]
        assert claim not in result["answer"] and amount not in result["answer"]
    assert calls


def test_duties_preserve_conditions_negations_and_exceptions():
    from artemis_service.legal_claims import compatible

    claim = "Applicants must submit the form."
    doc = dict(title="Example manual", text="[Example manual] " + claim)
    assert compatible(claim, [doc])
    assert not compatible(claim, [dict(doc, text="[Only for minors] " + claim)])
    assert not compatible(claim, [dict(doc, text=claim + " This excludes renewals.")])
    assert not compatible(claim, [dict(doc, text="Applicants must not submit the form.")])
    assert not compatible(claim, [doc, doc])
    assert not compatible("Applicants mu\u200bst submit the form.", [doc])
    assert not compatible("You will face deportation.", [dict(text="You will face deportation.")])


@pytest.mark.parametrize("claim", [
    "You may work.", "An applicant has to remain here.", "Your application is automatically approved.",
    "출국하셔야 해요.", "누구나 취업 가능합니다.", "연장 신청이 가능합니다.",
    "Bạn có thể nộp đơn.", "Bạn được phép làm việc.", "Bạn sẽ bị xử phạt.",
])
def test_unverified_obligation_or_entitlement_in_a_single_sentence(claim):
    from artemis_service.legal_claims import compatible

    assert not compatible("X-8-3, " + claim, [dict(text="X-8-3")])


def test_one_action_and_one_modality_in_one_unconditional_source():
    from artemis_service.legal_claims import compatible

    required = [dict(text="신청인은 주소를 신고하여야 한다.")]
    assert compatible("Applicants must report their address.", required)
    assert not compatible("You must work.", required)
    assert not compatible("You may report your address.", required)
    assert not compatible("You must report the address and pay.", required)
    assert not compatible("You must report the address. Leave immediately.", required)
    assert not compatible("You must report your address.", [dict(text="미성년자인 경우 신고하여야 한다.")])
    assert not compatible("You may work.", [dict(text="You cannot work.")])
    assert not compatible("You may work.", [dict(text="Only students may work.")])
    assert not compatible("You may work.", [dict(text="You may report your address.")])


@pytest.mark.parametrize("claim", [
    "You are free to work.", "Employment is legal.", "취업 가능합니다.",
    "일해도 됩니다.", "Bạn có quyền làm việc.",
])
def test_informal_work_authorization_requires_support(claim):
    from artemis_service.legal_claims import compatible

    assert not compatible(claim, [dict(text="X-8-3")])


def test_vietnamese_address_word_is_not_the_condition_only():
    """"địa chỉ" means address. Only a separate "chỉ" can narrow a duty."""
    from artemis_service.legal_claims import compatible

    source = [dict(text="X-8-3 체류자는 체류지를 옮긴 날부터 12일 이내에 본인이 직접 신고하여야 한다.")]
    claim = "Người có tư cách X-8-3 phải tự mình khai báo địa chỉ mới trong vòng 12 ngày kể từ ngày chuyển chỗ ở."
    assert compatible(claim, source)
    assert not compatible("Người có tư cách X-8-3 chỉ phải khai báo địa chỉ mới trong vòng 12 ngày.", source)
    assert not compatible(claim, [dict(text="미성년자인 경우 X-8-3 체류자는 12일 이내에 신고하여야 한다.")])
    assert not compatible(claim.replace("phải", "được phép"), source)


def test_attribution_to_the_single_cited_document_is_not_a_new_claim():
    from artemis_service.legal_claims import compatible

    body = ("Applicants must pay 21,000 won if they report within 14 days. "
            "Others only pay 8,000 won if they report within 40 days.")
    doc = dict(title="Example manual (fictional)", text="[Example manual (fictional)] " + body)
    for lead in ('According to the "Example manual (fictional)", ', "Under the Example manual (fictional), "):
        assert compatible(lead + body[0].lower() + body[1:], [doc])
    assert compatible("「Example manual (fictional)」에 따르면 " + body, [doc])
    assert compatible('Theo "Example manual (fictional)", ' + body, [doc])
    # Another name, an altered clause or an added sentence keeps the veto.
    assert not compatible('According to "Another manual", ' + body, [doc])
    assert not compatible('According to "Example manual (fictional)", ' + body.replace("only ", ""), [doc])
    assert not compatible('According to "Example manual (fictional)", ' + body + " Leave immediately.", [doc])
    assert not compatible('According to "Example manual (fictional)", ' + body, [doc, doc])


def test_trailing_attribution_sentence_names_only_the_cited_document():
    from artemis_service.legal_claims import compatible

    doc = dict(title="Example notice 14", text="[Example notice 14] 신청인은 체류지를 옮긴 날부터 28일 이내에 신고하여야 한다.")
    claim = "Applicants must report a change of address within 28 days of moving."
    assert compatible(claim + " The notice is from Example notice 14.", [doc])
    assert not compatible(claim + " The notice is from Example notice 15.", [doc])
    assert not compatible(claim + " Leave immediately.", [doc])
    assert not compatible(claim + " The notice is from Example notice 14. You may also work.", [doc])
    assert not compatible(claim + " You may also work. The notice is from Example notice 14.", [doc])
