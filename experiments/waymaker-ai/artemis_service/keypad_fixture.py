"""Fictional test service only. Never imported by the request handlers."""
import json

from . import engine
from waymaker_ai.evidence_registry import synthetic_registry, content_sha256


def service_for(*amounts, lang="en", documents=False, **changes):
    sentences = {
        "en": "An X-8-3 holder pays a fee of {amount} for an extension of stay.",
        "ko": "X-8-3 체류자의 체류기간 연장 수수료는 {amount}입니다.",
        "vi": "Lệ phí gia hạn lưu trú của người có tư cách X-8-3 là {amount}.",
    }
    if documents:
        sentences = {
            "en": "An X-8-3 holder needs a coral research certificate for an extension of stay.",
            "ko": "X-8-3 체류자의 체류기간 연장 제출 서류는 산호 연구 증명서입니다.",
            "vi": "Người có tư cách X-8-3 cần nộp giấy chứng nhận nghiên cứu san hô để gia hạn lưu trú.",
        }
        amounts = ("",)
    records, docs, calls = {}, [], []
    for i, amount in enumerate(amounts):
        key = f"doc{i}"
        title = f"Example manual {i}"
        text = f"[{title}] " + sentences[lang].format(amount=amount)
        docs.append(dict(id=key, title=title, text=text))
        row = dict(evidence_id=key, source_locator=title, issuing_organization="Synthetic",
                   document_type="official_manual", retrieved_at="2026-04-01T00:00:00Z",
                   content_sha256=content_sha256(text), authority="official", jurisdiction=["national"],
                   subject="X-8", status_scope=["X-8-3"], all_subcategories_of=[], procedures=["extension"],
                   applicant_scope=["any"], published="2026-01-01", effective_from="2026-02-01",
                   effective_until=None, superseded_by=None, review_state="approved",
                   verification=dict(method="synthetic_fixture", result="verified", verified_at="2026-04-02"),
                   decision_provenance="Synthetic offline navigation test")
        records[key] = {**row, **changes}
    response = dict(status="answered", answer=docs[0]["text"].split("] ")[1], citations=["doc0"])

    def generate(item):
        calls.append(item)
        return json.dumps(response, ensure_ascii=False)
    return engine.Engine(docs, synthetic_registry(records, "offline"), generate), calls, response
