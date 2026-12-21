"""Additional veto for explicit money claims. Never convert an exchange rate.

Bind an integer amount to a currency and cap repetitions at their cited count.
Mixed charges, unsupported units and recurring payments require review. This
does not prove who a discount applies to or that every fee has been mentioned.
"""
from collections import Counter
import re
import unicodedata

from .references import CODE


_UNITS = {"krw": r"₩|원|krw(?![a-z])|won(?![a-z])",
          "vnd": r"₫|đồng\b|vnd\b", "usd": r"\$|usd\b|dollars?\b|달러"}
_UNIT = "(?:" + "|".join(_UNITS.values()) + ")"
_NUMBER = r"[0-9]+(?:[.,][0-9]+)*"
_MONEY = re.compile(
    rf"(?<![a-z])(?P<prefix>₩|₫|\$|krw|vnd|usd)\s*(?P<before>{_NUMBER})"
    rf"|(?<![0-9.,])(?P<after>{_NUMBER})\s*(?P<suffix>{_UNIT})"
)
_WAIVE = re.compile(r"면제|무료|무상|\b(?:waiv\w*|free|exempt\w*|no (?:charge|fee)|miễn|không mất phí)\b")
_ESCALATE = re.compile(
    r"[€£¥%]|\b(?:yen|yuan|euros?|jpy|eur|cny|gbp|percent|thousand|million|billion|"
    r"nghìn|ngàn|triệu|tỷ|daily|weekly|monthly|annually|yearly|"
    r"(?:per|each|every|a|mỗi|hàng) (?:day|week|month|year|ngày|tuần|tháng|năm))\b|"
    r"/\s*(?:day|week|month|year|ngày|tuần|tháng|năm|일|주|월|년)|"
    r"매일|매주|매달|매월|매년|월마다|개월마다|[0-9]\s*[만천백억]\s*원|[0-9]\s*(?:엔|유로|위안)"
)
_FEE = re.compile(r"수수료|요금|비용|\b(?:fees?|charges?|costs?|phí)\b")


def _plain(text):
    return CODE.sub(" ", unicodedata.normalize("NFKC", text).casefold())


def _read(text, lang):
    amounts = Counter()

    def take(m):
        number = m["before"] or m["after"]
        unit = m["prefix"] or m["suffix"]
        currency = next(k for k, pattern in _UNITS.items() if re.fullmatch(pattern, unit))
        if re.search(r"[+−–—0-9-]\s*$|[.,]$", text[:m.start()]) or re.match(
                rf"\s*(?:[0-9]|[.,][0-9]|{_UNIT})", text[m.end():]):
            raise ValueError("ambiguous amount")
        if not re.fullmatch(r"(?:0|[1-9][0-9]*|[1-9][0-9]{0,2}(?:,[0-9]{3})+)", number):
            if lang != "vi" or currency == "usd" or not re.fullmatch(r"[1-9][0-9]{0,2}(?:\.[0-9]{3})+", number):
                raise ValueError("unsupported number format")
        amounts[currency, number.replace(".", "").replace(",", "")] += 1
        return " "

    remaining = _MONEY.sub(take, text)
    return amounts, remaining


def has_price(answer, lang):
    try:
        return bool(_read(_plain(answer), lang)[0])
    except ValueError:
        return False


def compatible(answer, bodies, lang):
    text = _plain(answer)
    sources = [_plain(body) for body in bodies]
    try:
        charges, other = _read(text, lang)
        evidence = Counter()
        for body in sources:
            matched, _ = _read(body, lang)
            evidence.update(matched)
    except ValueError:
        return False
    if charges - evidence:
        return False
    if not (charges or evidence or _FEE.search(text)):
        return True
    if _ESCALATE.search(text):
        return False
    if _WAIVE.search(text) and not any(_WAIVE.search(body) for body in sources):
        return False
    # A number is not a supported price without its unit. Do not mistake a
    # notice number, deadline or calendar date for an amount in a mixed answer.
    prices = {amount for _, amount in evidence}
    for match in re.finditer(_NUMBER, other):
        if re.match(r"\s*(?:호|세|년|월|일|개월|days?\b|ngày\b|years?\b|tuổi\b)", other[match.end():]):
            continue
        if match[0] in prices or re.search(r"[.,]", match[0]):
            return False
    return True
