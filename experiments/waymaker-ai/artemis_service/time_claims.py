"""Extra veto for explicit numeric durations in reviewed pilot answers.

Do not infer entitlements. Unsupported comparisons or ambiguous work limits
require review. This is a lexical cross-check, not semantic entailment.
"""
from datetime import date
import re
import unicodedata

_UNITS = {
    "hour": r"hours?\b|hrs?\b|giờ\b|시간",
    "day": r"days?\b|ngày\b|일",
    "week": r"weeks?\b|tuần\b|주",
    "month": r"months?\b|tháng\b|개월|달",
    "year": r"years?\b|năm\b|년",
}
_DURATION = re.compile(r"(?<![\d.])(?P<number>\d+(?:\.\d+)?)\s*[-–]?\s*(?:" +
                       "|".join(f"(?P<{key}>{pat})" for key, pat in _UNITS.items()) + ")")
_RATES = {
    "day": r"\b(?:per |a |each |every |mỗi |một )(?:day|ngày)\b|\bdaily\b|/\s*(?:day|ngày)\b|하루|매일|일일|일당",
    "week": r"\b(?:per |a |each |every |mỗi |một )(?:week|tuần)\b|\bweekly\b|/\s*(?:week|tuần)\b|(?:매주|주당|주마다|일주일|(?<![가-힣])주(?=\s*(?:최대|총|\d)))",
    "month": r"\b(?:per |a |each |every |mỗi |một )(?:month|tháng)\b|\bmonthly\b|/\s*(?:month|tháng)\b|매월|월간|월당|한 달",
    "year": r"\b(?:per |a |each |every |mỗi |một )(?:year|năm)\b|\byearly\b|annually|/\s*(?:year|năm)\b|매년|연간",
}
_UPPER = re.compile(r"\b(?:within|up to|at most|maximum|cannot exceed|not exceed|no more than|limited to|"
                    r"trong vòng|tối đa|không quá|không vượt quá)\b(?: of)?$|최대$")
_SUFFIX = re.compile(r"^(?:을|를)?\s*(?:이내|이하|넘지 않|초과하지 않)")
# A minimum, a guarantee or a duty to work is always escalated in this pilot.
_ESCALATE = re.compile(
    r"\b(?:at least|minimum|no less than|unlimited|guarantee\w*|without (?:any )?limits?|"
    r"(?:must|shall|have to|has to|required to) (?:work|be employed)|"
    r"tối thiểu|ít nhất|không giới hạn|đảm bảo|bảo đảm|phải (?:làm|làm việc))\b|"
    r"최소|이상|무제한|제한 없|보장|(?:근무|취업|일)\s*(?:해야|하여야)"
)


def _normalize(text):
    return "\n".join(" ".join(line.split()) for line in unicodedata.normalize("NFKC", text).casefold().splitlines())


_CALENDAR = re.compile(
    r"(?<!\d)(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일|"
    r"\bngày (\d{1,2}) tháng (\d{1,2}) năm (\d{4})\b|"
    r"(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)"
)


def _split_dates(text):
    # A Vietnamese calendar date would otherwise look like two durations.
    dates = set()

    def collect(match):
        fields = match.groups()
        if fields[0]:
            ymd = fields[:3]
        elif fields[3]:
            ymd = fields[3:6][::-1]
        else:
            ymd = fields[6:]
        dates.add(date(*map(int, ymd)))
        return " "

    remaining = _CALENDAR.sub(collect, text)
    return dates, remaining


def _claims(text):
    for clause in re.split(r"[!?。;\n]|\.(?!\d)", text):
        rates = frozenset(k for k, pattern in _RATES.items() if re.search(pattern, clause))
        for match in _DURATION.finditer(clause):
            before = clause[:match.start()].rstrip()
            after = clause[match.end():].lstrip()
            upper = bool(_UPPER.search(before[-32:]) or _SUFFIX.match(after[:20]))
            yield (match["number"], match.lastgroup, rates, upper)


def compatible(answer, cited_texts):
    text = _normalize(answer)
    if _ESCALATE.search(text):
        return False
    supported, calendar = set(), set()
    try:
        answer_dates, text = _split_dates(text)
        for body in cited_texts:
            dates, content = _split_dates(_normalize(body))
            calendar.update(dates)
            supported.update(_claims(content))
    except ValueError:
        return False
    if not answer_dates <= calendar:
        return False
    for claim in _claims(text):
        _, unit, rates, upper = claim
        if claim not in supported or len(rates) > 1:
            return False
        if unit == "hour" and (not upper or not rates):
            return False
    return True
