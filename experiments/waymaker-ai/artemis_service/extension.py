"""Fixed extension questions for an explicitly chosen keypad entry.

These codes are for navigation only. The regular Engine must still adjudicate
the whole corpus at request time. A menu can never select a document.
"""
from datetime import date
import re
from waymaker_ai.evidence_registry import content_sha256


QUESTIONS = {
    "fee": {
        "ko": "{code} 체류자의 체류기간 연장 수수료는 얼마인가요?",
        "en": "How much is the extension of stay fee for a {code} holder?",
        "vi": "Lệ phí gia hạn lưu trú của người có tư cách {code} là bao nhiêu?",
    },
    "documents": {
        "ko": "{code} 체류자의 체류기간 연장에 필요한 제출 서류는 무엇인가요?",
        "en": "Which documents does a {code} holder need for an extension of stay?",
        "vi": "Người có tư cách {code} cần nộp giấy tờ gì để gia hạn lưu trú?",
    },
}


def options(docs, registry, today):
    if not registry:
        return ()
    day = date.fromisoformat(today)
    codes = set()
    for key, doc in docs.items():
        row = registry.get(key)
        if (not row or row["authority"] != "official" or row["review_state"] != "approved"
                or row["verification"]["result"] != "verified"
                or row["content_sha256"] != content_sha256(doc["text"])
                or row["superseded_by"] or row["all_subcategories_of"]
                or "extension" not in row["procedures"] or len(row["status_scope"]) != 1):
            continue
        try:
            if (date.fromisoformat(row["published"]) > day or date.fromisoformat(row["effective_from"]) > day
                    or row["effective_until"] and date.fromisoformat(row["effective_until"]) < day):
                continue
        except (TypeError, ValueError):
            continue
        code = row["status_scope"][0]
        if (re.fullmatch(r"[A-Z]-[0-9]{1,2}(?:-[0-9]{1,2})?", code)
                and re.search(r"(?<![A-Za-z0-9-])" + code + r"(?![A-Za-z0-9-])", doc["text"])):
            codes.add(code)
    # Never silently discard options or leave a caller to choose a parent
    # status instead of a more specific, unlisted one.
    return tuple(sorted(codes)) if len(codes) <= 8 else ()
