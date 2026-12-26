"""Recognize a parent code only inside a registry-bound manual attribution.

The guard and generator always see the original question and the full text.
This module cannot grant admission to a document or guess a status.
"""
from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

from waymaker_ai.evidence_registry import content_sha256
from waymaker_ai.evidence_admissibility import requested_items

CODE = re.compile(r"(?<![A-Za-z0-9])([A-Z]-\d{1,2}(?:-[A-Z0-9]{1,3})?)(?![A-Za-z0-9-])", re.I)
CHILD = re.compile(r"([A-Z]-[0-9]{1,2})-[0-9]{1,2}")
MANUAL = re.compile(r"편람|매뉴얼|안내|지침|\b(?:guide|manual|handbook|sổ tay|hướng dẫn)\b", re.I)
QUOTES = (("", ""), ("[", "]"), ("「", "」"), ("『", "』"), ("“", "”"), ('"', '"'), ("'", "'"))
LEADS = {
    "ko": ("", "네, ", "아니요, "),
    "en": ("According to ", "According to the ", "Under the "),
    "vi": ("Theo ",),
}
SHORT = {"ko": "인용한 안내서", "en": "the cited guide", "vi": "tài liệu được trích dẫn"}


@dataclass(frozen=True)
class Reference:
    key: str
    name: str
    parent: str
    child: str


def manuals(docs, registry):
    if registry is None:
        return
    for key, doc in docs.items():
        row = registry.get(key)
        if (not row or row.get("document_type") != "official_manual"
                or row.get("authority") != "official" or row.get("review_state") != "approved"
                or row.get("verification", {}).get("result") != "verified"
                or row.get("superseded_by") or row.get("all_subcategories_of")
                or row.get("content_sha256") != content_sha256(doc["text"])):
            continue
        scope = row.get("status_scope") or []
        code = CHILD.fullmatch(scope[0]) if len(scope) == 1 else None
        name = row.get("source_locator")
        if (not code or not isinstance(name, str) or not 6 <= len(name) <= 160
                or not re.fullmatch(r"[\w ()·/-]+", name) or not MANUAL.search(name)
                or CODE.findall(name) != [code[1]] or re.search(r"\d", CODE.sub("", name))
                or not (doc.get("title") == name or doc["text"].startswith("[" + name + "]"))):
            continue
        yield Reference(key, name, code[1], code[0])


def _prefix(text, name, lang, question):
    """Return the exact title span only for an anchored source phrase."""
    for lead in LEADS[lang]:
        for left, right in QUOTES:
            start = lead + left + name + right
            if not text.startswith(start):
                continue
            tail = text[len(start):]
            if lang == "ko":
                suffixes = ("에 따르면 ", "에 따르면, ", "에 의하면 ")
                if question:
                    suffixes += ("를 보면 ", "을 보면 ", " 기준으로 ")
                if not tail.startswith(suffixes):
                    continue
            elif not tail.startswith(", "):
                continue
            return len(lead), len(start)
    return None


def uncertain(text):
    rest = CODE.sub(" ", unicodedata.normalize("NFKC", text))
    # The English article before a grouped currency amount is not a status.
    rest = re.sub(r"\ba (?=\d{1,3}(?:[.,]\d{3})+\s*(?:KRW|won)\b)", "", rest, flags=re.I)
    return bool(re.search(r"(?:(?<!\w)|(?<=[가-힣]))[A-H]\s*[-–—−]?\s*\d|(?:디|에프|이)\s*(?:투|포|세븐)|"
                          r"(?<!\w)[DEF]\s+(?:two|four|seven|hai|bốn|bảy)\b", rest, re.I))


def identify(text, lang, references):
    """Return spoken identifiers and any required citation keys, or fail closed."""
    codes = frozenset(CODE.findall(text.upper()))
    required = set()
    selected = set()
    for ref in references:
        if ref.name not in text:
            continue
        if not _prefix(text, ref.name, lang, True) or text.count(ref.name) != 1:
            return None
        outside = set(CODE.findall(text.replace(ref.name, " ").upper()))
        if not outside:
            return None
        if outside == {ref.child} and codes == {ref.child, ref.parent}:
            selected.add(ref.child)
            required.add(ref.key)
    if required and len(selected) == 1:
        return frozenset(selected), frozenset(required)
    if len(codes) > 1:
        return None
    return codes, frozenset()


def format_release(safe, lang, question, codes, required, references):
    """Keep citations, qualifying clauses, polarity and notices verbatim."""
    cited = set(safe["citations"])
    if required and not cited <= required:
        return None
    text = safe["answer"]
    if uncertain(text) or CODE.findall(unicodedata.normalize("NFKC", text)) != CODE.findall(text):
        return None
    if set(CODE.findall(text.upper())) <= codes:
        return safe
    # An abbreviated attribution cannot answer a request for the document name.
    if "source" in requested_items(question) or re.search(
            r"출처|문서명|제목|근거|어느 문서|source|title|(?:which|what) (?:guide|document)|"
            r"name of|nguồn|tên (?:sổ tay|tài liệu|văn bản)", question, re.I):
        return None
    if len(cited) != 1 or len(codes) != 1:
        return None
    for ref in references:
        if ref.key not in cited or codes != {ref.child}:
            continue
        span = _prefix(text, ref.name, lang, False)
        if not span or text.count(ref.name) != 1:
            continue
        start, end = span
        lead = text[:start]
        if lang == "en" and lead.endswith("the "):
            lead = lead[:-4]
        rendered = lead + SHORT[lang] + text[end:]
        if set(CODE.findall(rendered.upper())) == codes:
            return {**safe, "answer": rendered}
    return None
