"""Mission 011: does an answer leave out the source document a question asks for although the evidence names it?

A10-61 asked "외국인등록 수수료는 얼마이고 어느 고시에 나와 있나요?". The evidence named the notice (고시 제61호)
and the fee; the model wrote only the fee. The partial check (005-H) looks only at items the evidence does not
cover, so nothing looked at a covered item the answer dropped.

Only the source item is checked. It counts as stated when the answer gives a document name of the evidence
(source.document_id or a leading bracketed title; whitespace and case ignored), or a document number the evidence
gives ("제61호", "No. 61", "số 61") with the same number. The other items were tried with their asking and covering
words (evidence_admissibility.ITEMS) and left out: over the recorded answers that check fired on 153 answers that did
state the item in other words ("13일 이내에 처리합니다", "processed within 29 days", "hộ chiếu"), so it is not a
deterministic test. The check never changes the guard's decision.
"""
from __future__ import annotations

import re
import unicodedata
from typing import Mapping, Optional

from waymaker_ai.evidence_admissibility import requested_items

_NUMBER = re.compile(r"제\s*(\d+)\s*호|\bNo\.?\s*(\d+)|\bsố\s*(\d+)|#\s*(\d+)", re.IGNORECASE)
_TITLE = re.compile(r"^\s*\[([^\]\n]{4,})\]")


def _nfc(text: Optional[str]) -> str:
    return unicodedata.normalize("NFC", text or "")


def _squash(text: str) -> str:
    return re.sub(r"\s+", "", _nfc(text)).casefold()


def document_names(evidence: list) -> list:
    """The document names the evidence gives: source.document_id and a leading bracketed title, in evidence order."""
    names = []
    for e in evidence:
        src = e.get("source") if isinstance(e.get("source"), Mapping) else {}
        if isinstance(src.get("document_id"), str) and src["document_id"].strip():
            names.append(_nfc(src["document_id"]).strip())
        m = _TITLE.match(_nfc(e.get("text", "")))
        if m:
            names.append(m.group(1).strip())
    return list(dict.fromkeys(names))


def _numbers(text: str) -> set:
    return {next(g for g in m.groups() if g) for m in _NUMBER.finditer(_nfc(text))}


def states_source(answer: str, evidence: list) -> bool:
    names = document_names(evidence)
    flat = _squash(answer)
    if any(_squash(n) in flat for n in names):
        return True
    wanted = set().union(*(_numbers(n) for n in names)) if names else set()
    return bool(wanted & _numbers(answer))


#: The items this check looks at (see the module docstring for why only source).
CHECKED = ("source",)


def omitted_items(question: str, answer: str, cited: list, admissible: list, uncovered: list) -> list:
    """Each checked item the question asks for and the admissible evidence covers that the answer does not state:
    {"item": key, "sentence": the cited (else admissible) evidence's document names}. Without a name to quote the item
    is left out, so the retry and notice always quote the evidence."""
    out = []
    for item in requested_items(question):
        if item not in CHECKED or item in uncovered:
            continue
        pool = cited or admissible
        if states_source(answer, pool):
            continue
        names = document_names(pool) or document_names(admissible)
        if names:
            out.append({"item": item, "sentence": " / ".join(names)})
    return out
