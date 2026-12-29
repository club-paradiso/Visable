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
# "địa chỉ" is the Vietnamese word for address. Only a separate "chỉ" (only)
# narrows a duty, so the word is masked before the condition check.
_ADDRESS_VI = re.compile(r"địa\s+chỉ")
# Opening and closing marks around a document name, all optional.
_OPEN, _CLOSE = r"[\"“「『\[]?", r"[\"”」』\]]?"
_ACTIONS = (
    re.compile(r"취업|근로|일할|\b(?:work|employment|làm việc|lao động)\b"),
    re.compile(r"신고|\b(?:report|notify|khai báo)\b"),
    re.compile(r"등록|\b(?:register|registration|đăng ký)\b"),
    re.compile(r"납부|지불|\b(?:pay|đóng phí|nộp lệ phí)\b"),
    re.compile(r"제출|\b(?:submit|nộp hồ sơ)\b"),
)


# A matching verb alone must not turn one group's duty into another's,
# or a notification of a new address into a workplace report.
_SCOPE_PATTERNS = {
    "minor": r"미성년|아동|어린이|\b(?:minors?|child(?:ren)?|juveniles?|trẻ em|vị thành niên)\b",
    "adult": r"(?<!미)성년|성인|\b(?:adults?|người trưởng thành)\b",
    "applicant": r"신청인|신청자|\b(?:applicants?|người nộp đơn|người nộp hồ sơ)\b",
    "employee": r"근로자|직원|피고용인|\b(?:employees?|workers?|người lao động|nhân viên)\b",
    "sibling": r"형제|자매|\b(?:siblings?|brothers?|sisters?|anh chị em)\b",
    "student": r"학생|\b(?:students?|sinh viên|học sinh)\b",
    "sponsor": r"초청인|보증인|\b(?:sponsors?|guarantors?|người bảo lãnh)\b",
    "employer": r"고용주|사업주|\b(?:employers?|người sử dụng lao động)\b",
    "parent": r"부모|보호자|\b(?:parents?|guardians?|cha mẹ|người giám hộ)\b",
    "spouse": r"배우자|\b(?:spouse|spouses|husband|wife|vợ|chồng)\b",
    "address": r"주소|체류지|거주지|\b(?:address(?:es)?|place of residence|địa chỉ|nơi cư trú|chỗ ở)\b",
    "workplace": r"근무처|사업장|직장|\b(?:workplaces?|places? of (?:work|employment)|nơi làm việc)\b",
}
_SCOPE = {key: re.compile(value) for key, value in _SCOPE_PATTERNS.items()}
_BLANKET = re.compile(r"관계없이|상관없이|불문하고|\b(?:regardless|irrespective|without exception|bất kể)\b")


def _scope(text):
    return {key for key, regex in _SCOPE.items() if regex.search(text)}


def _normalized(text):
    return " ".join(unicodedata.normalize("NFKC", text).split())


def _signals(text):
    return claims.polarity(text, caps_apart=True) | claims.obligation(claims._without_caps(text))


def _condition(text):
    return _CONDITION.search(_ADDRESS_VI.sub(" ", text))


def _without_attribution(text, name):
    """Drop one fixed attribution that names exactly the single cited document.

    Only the exact registered name with a fixed lead or a fixed final sentence
    is removed. Every other word, clause and sentence is still compared.
    """
    if not name:
        return text
    n = _OPEN + re.escape(_normalized(name).casefold()) + _CLOSE
    lead = re.match(rf"(?:(?:according to|under) (?:the )?|theo ){n}, |{n}에 (?:따르면|의하면),? ", text)
    if lead:
        text = text[lead.end():]
    trail = re.search(rf"(?<=[.!?。]) (?:the (?:notice|handbook|guide|manual|source|document) is (?:from )?|"
                      rf"source: |출처: |nguồn: ){n}\.?$", text)
    if trail:
        text = text[:trail.start()]
    return text.strip()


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
    if not (strict or signals or _BLANKET.search(folded)):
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
    # Sanctions, blanket promises and sensitive words were checked on the
    # full answer above. Only the comparison below omits the attribution.
    folded = _without_attribution(folded, title)
    if folded == source.casefold():
        return True
    if _BLANKET.search(folded) or _BLANKET.search(source.casefold()):
        # A universal qualifier may not be introduced, removed or moved.
        # Compare the complete sentence, allowing only final Korean politeness.
        quoted = folded
        if source.endswith("할 수 없다.") and candidate.startswith("아니요, "):
            quoted = _without_attribution(candidate.removeprefix("아니요, ").casefold(), title)
        return re.sub(r"(있|없)습니다[.]$", r"\1다.", quoted) == source.casefold()
    signals = _signals(folded)
    # Permit a translation or paraphrase only for a single recognizable action
    # with matching permission/duty. Time limits are checked separately.
    if (strict or len(signals) != 1 or _condition(source.casefold()) or _condition(folded)
            or re.search(r"[.!?。]\s", folded) or re.search(r"[.!?。]\s", source)):
        return False
    if source.startswith("["):
        return False
    scope = _scope(folded)
    # Two participants can swap roles while keeping the same set of words.
    # Such passages need the exact attribution-stripped match above.
    if len(scope - {"address", "workplace"}) > 1 or {"address", "workplace"} <= scope:
        return False
    actions = _actions(folded)
    return (len(actions) == 1 and actions == _actions(source.casefold())
            and scope == _scope(source.casefold())
            and signals == _signals(source.casefold()))


# Do not validate invented legal locators just because all the numbers appear
# somewhere in the snippets. These are vetoes after admission, not a law lookup.
_LOCATOR = re.compile(
    r"(?:[가-힣]+(?:법|령|규칙)\s*)?제\s*\d+\s*조(?:의\d+)?(?:\s*제?\d+항)?|"
    r"(?:대법원\s*)?\d{4}\s*[가-힣]{1,3}\s*\d{2,}|"
    r"\b(?:article|điều|section|case no\.?|bản án số)\s*\d+(?:[./-]\d+|\(\d+\))*", re.I)


def scoped_values(answer, bodies, lang, names=()):
    """Bind each fee and period to its subtype when evidence spans several codes."""
    from . import fees, time_claims
    from .references import CODE

    texts = [_normalized(body) for body in bodies]
    text = _normalized(answer)
    def locators(s):
        return {re.sub(r"\s+", "", m[0].casefold()) for m in _LOCATOR.finditer(s)}
    if not locators(text) <= set().union(*(locators(s) for s in texts)):
        return False
    # Only registry-supplied attribution can be removed for subject matching.
    # The main release guard still examines the full answer and all titles.
    if names:
        texts = [body.removeprefix("[" + _normalized(name) + "]") if name else body
                 for body, name in zip(texts, names, strict=True)]
        if len(names) == 1 and names[0]:
            text = _without_attribution(text.casefold(), names[0])
    codes = set(CODE.findall(" ".join(texts).upper()))
    if len(codes) < 2:
        return True
    def clauses(s):
        return re.split(r"[!?。;]|\.(?!\d)|,\s*(?=trừ trường hợp|except for|다만)", s, flags=re.I)
    for clause in clauses(text):
        if not fees.has_price(clause, lang) and not list(time_claims._claims(time_claims._normalize(clause))):
            continue
        subjects = set(CODE.findall(clause.upper()))
        if len(subjects) != 1:
            return False
        spans = []
        for body in texts:
            for part in clauses(body):
                mentioned = set(CODE.findall(part.upper()))
                # A single joint Korean deadline ("like ...") can apply to both.
                joint = (subjects <= mentioned and len(mentioned) == 2
                         and re.search(r"(?:과|와) 같이 ", part) and not fees.has_price(part, lang)
                         and len(list(time_claims._claims(time_claims._normalize(part)))) == 1)
                if mentioned == subjects or joint:
                    spans.append(part)
        if not any(fees.compatible(clause, [part], lang) and time_claims.compatible(clause, [part])
                   for part in spans):
            return False
    return True
