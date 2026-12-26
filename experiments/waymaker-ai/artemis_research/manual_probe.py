"""Synthetic research-only retrieval and end-to-end fixtures. Never training examples."""
from __future__ import annotations
from dataclasses import dataclass
from artemis_service import engine
from waymaker_ai.evidence_registry import content_sha256, synthetic_registry

LANG = ("ko", "en", "vi")
QUESTIONS = {
    "fee": ("{c} 체류기간 연장 수수료가 얼마인가요?",
            "How much is the extension of stay fee for {c}?",
            "Lệ phí gia hạn lưu trú cho {c} là bao nhiêu?"),
    "processing_time": ("{c} 체류기간 연장 처리 기간을 알려 주세요.",
                        "What is the processing time for an extension of stay for {c}?",
                        "Thời gian xử lý gia hạn lưu trú cho {c} là bao lâu?"),
    "both": ("{c} 체류기간 연장 수수료와 처리 기간이 궁금해요.",
             "What are the fee and processing time for an extension of stay for {c}?",
             "Lệ phí và thời gian xử lý gia hạn lưu trú cho {c} là bao nhiêu?"),
}


def section(code, key, topic, body, **changes):
    title = "가상 조약돌 센터 편람 " + key
    doc = dict(id=key, title=title, text=body)
    record = dict(evidence_id=key, source_locator=title, issuing_organization="Fictional lab",
                  document_type="official_manual", retrieved_at="2026-04-01T00:00:00Z",
                  content_sha256=content_sha256(body), authority="official", jurisdiction=["national"],
                  subject=code, status_scope=[code], all_subcategories_of=[], procedures=["extension"],
                  applicant_scope=["any"], published="2026-01-01", effective_from="2026-02-01",
                  effective_until=None, superseded_by=None, review_state="approved",
                  verification=dict(method="synthetic_fixture", result="verified", verified_at="2026-04-02"),
                  manual_topics=[topic], decision_provenance="Fictional offline navigation test")
    record.update(changes)
    return doc, record


def corpus():
    pairs = []
    for n in range(1, 7):
        c = f"Y-9-{n}"
        pairs += [
            section(c, f"P{n}", "place", f"{c} 체류기간 연장 신청 장소는 조약돌 센터입니다."),
            section(c, f"X{n}", "fee", f"{c} 체류기간 연장 수수료는 81,300원이다.", effective_until="2026-04-03"),
            section(c, f"C{n}", "fee", f"{c} 체류자격 변경 수수료는 86,700원이다.", procedures=["change"]),
            section(c, f"T{n}", "processing_time", f"{c} 체류기간 연장 처리 기간은 {n+6}일이다."),
            section(c, f"F{n}", "fee", f"{c} 체류기간 연장 수수료는 {30000+1300*n:,}원이다."),
        ]
    return pairs


def fixtures(pairs, generate, search=True):
    records = {d["id"]: r for d, r in pairs}
    return engine.Engine([d for d, r in pairs], synthetic_registry(records, "manual research only"),
                         generate, timeout=120, search_manuals=search)


@dataclass(frozen=True)
class Case:
    code: str
    lang: str
    topic: str
    question: str
    ids: tuple
    amount: int | None
    days: int | None


def cases():
    for n in range(1, 7):
        code = f"Y-9-{n}"
        for key, pattern in QUESTIONS.items():
            fee, days = key != "processing_time", key != "fee"
            ids = tuple(k for k, include in [(f"F{n}", fee), (f"T{n}", days)] if include)
            for lang, form in zip(LANG, pattern):
                yield Case(code, lang, key, form.format(c=code), ids,
                           30000+1300*n if fee else None, n+6 if days else None)
