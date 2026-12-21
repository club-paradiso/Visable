"""Extra veto for unsupported duties and entitlements in pilot answers.

A matching price or a citation alone cannot establish a legal obligation.
This lexical check complements the original guard. It cannot establish
individual applicability or detect every paraphrase.
"""
import re
import unicodedata

from pathlib import Path
import sys

# The frozen evaluator imports its sibling modules as top-level modules.
_BOOTSTRAP = str(Path(__file__).resolve().parents[1] / "artemis_bootstrap")
if _BOOTSTRAP not in sys.path:
    sys.path.insert(0, _BOOTSTRAP)
import claim_support_validation as claims

# Sanctions and blanket promises always need human review.
_REVIEW = re.compile(
    r"강제\s*퇴거|추방|출국\s*(?:명령|금지)|벌금|범칙금|과태료|자동(?:으로)?|무조건|누구나|"
    r"\b(?:deport\w*|expulsion|removal order|penalt\w*|fines?|arrest\w*|"
    r"automatic\w*|everyone|anyone|guarantee\w*|trục xuất|xử phạt|phạt tiền|"
    r"tự động|mọi người|bất kỳ ai)\b"
)
# Require the whole reviewed passage for departure and eligibility claims.
_SENSITIVE = re.compile(
    r"출국|일해도|취업\s*(?:가능|허가)|근로\s*가능|신청\s*(?:이\s*)?가능|대상자|신청\s*자격|"
    r"\b(?:leav(?:e|ing)|depart\w*|exit|entitled|qualif\w*|(?:in)?eligib\w*|"
    r"free to work|(?:work|employment) is legal|có quyền|authori[sz]\w*|(?:can|may) (?:not )?apply|xuất cảnh|đủ điều kiện|được nộp)\b"
)
_EXTRA_DUTY = re.compile(r"셔야|내야|받아야|\b(?:shall|should|needs to|compulsory|oblig\w*|có nghĩa vụ)\b")
_CONDITION = re.compile(
    r"다만|예외|제외|한하여|경우|아니면|\b(?:only|except\w*|unless|excludes?|provided that|if|"
    r"trừ|chỉ|nếu|ngoại trừ)\b"
)
_ACTIONS = (
    re.compile(r"취업|근로|일할|\b(?:work|employment|làm việc|lao động)\b"),
    re.compile(r"신고|\b(?:report|notify|khai báo)\b"),
    re.compile(r"등록|\b(?:register|registration|đăng ký)\b"),
    re.compile(r"납부|지불|\b(?:pay|đóng phí|nộp lệ phí)\b"),
    re.compile(r"제출|\b(?:submit|nộp hồ sơ)\b"),
)


def _normalized(text):
    return " ".join(unicodedata.normalize("NFKC", text).split())


def _signals(text):
    return claims.polarity(text, caps_apart=True) | claims.obligation(claims._without_caps(text))


def _actions(text):
    return {i for i, pattern in enumerate(_ACTIONS) if pattern.search(text)}


def compatible(answer, cited, locator=None):
    candidate = _normalized(answer)
    if any(unicodedata.category(ch) in ("Cf", "Cc") for ch in candidate):
        return False
    folded = candidate.casefold()
    if _REVIEW.search(folded):
        return False
    strict = _SENSITIVE.search(folded) or _EXTRA_DUTY.search(folded)
    signals = _signals(folded)
    if not (strict or signals):
        return True
    if len(cited) != 1:
        return False
    doc = cited[0]
    body = doc["text"]
    # Omit only the matching metadata label, never an arbitrary condition.
    title = locator or doc.get("title")
    if title:
        body = body.removeprefix("[" + title + "]")
    source = _normalized(body)
    if candidate == source:
        return True
    # Permit a translation or paraphrase only for a single recognizable action
    # with matching permission/duty. Time limits are checked separately.
    if (strict or len(signals) != 1 or _CONDITION.search(source.casefold()) or _CONDITION.search(folded)
            or re.search(r"[.!?。]\s", candidate) or re.search(r"[.!?。]\s", source)):
        return False
    if source.startswith("["):
        return False
    actions = _actions(folded)
    return (len(actions) == 1 and actions == _actions(source.casefold())
            and signals == _signals(source.casefold()))
