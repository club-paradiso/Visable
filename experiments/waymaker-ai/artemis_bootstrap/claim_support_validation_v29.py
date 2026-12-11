"""Mission 014: claim support with an exemption read as what it is (gate v29).

`claim_support_validation.py` is a frozen evaluator file of gate v28 and is left as it is. This module wraps its `check` and
changes one thing. It was found by reading the Gemma 4 013-B regression A12-55 (see runs/mission014): a Vietnamese answer
that gave the base fee and then said the participants of a project are exempt ("Tuy nhiên, ... được miễn phí này") was
withheld, because `trust_gate` reads "miễn phí" as a claim that the fee is free and the cited record says "면제한다"
(exempt), which it does not read as free. The record says exactly that, so the answer was correct and was held back as
`money_mismatch`.

The finding `money_mismatch` for a free-of-charge claim is dropped only when all of this holds:
  * no evidence record carries an instruction for the reader (a prompt-injection fixture: nothing is waived there);
  * the cited admissible evidence itself contains an exemption word (면제, 무료, exempt, waive, miễn, ...);
  * the answer also states a money amount (so "free" is not the only thing it says about the fee);
  * every sentence of the answer that carries the free claim introduces it as a branch (다만, tuy nhiên, however, if,
    for those who ...) and has no other amount in it.
A bare "수수료는 무료입니다", or an amount and "free" in one sentence with no branch word, stays a mismatch. Nothing else
in `check` is changed, and the dropped findings are listed under `waived_free_claims` so the decision can be audited.
"""
from __future__ import annotations

import re
import sys
import unicodedata
from contextlib import contextmanager
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import claim_support_validation
import grounding_guard
import trust_gate

_ORIGINAL_CHECK = claim_support_validation.check          # captured before any patch; never the wrapper

_FREE = re.compile(r"무료|free of charge|免费|miễn phí", re.IGNORECASE)
_EXEMPT_WORD = re.compile(r"면제|무료|exempt|waive|free of charge|miễn|免费|免除", re.IGNORECASE)
_BRANCH = re.compile(r"다만|단,|그러나|하지만|반면|경우|때에는|이면|라면|면\s|tuy nhiên|tuy vậy|nhưng|trường hợp|nếu|"
                     r"\bhowever\b|\bbut\b|\bexcept\b|\bunless\b|\bif\b|\bwhen\b|\bfor those\b|\bwho\b|\bparticipants?\b",
                     re.IGNORECASE)
_SENTENCE = re.compile(r"(?<=[.!?。])\s+|\n+")


def _sentences(text: str) -> list:
    return [s.strip() for s in _SENTENCE.split(text or "") if s.strip()]


def _amounts(text: str) -> list:
    return [c for c in trust_gate.extract_claims(text) if c.kind == "money" and not _FREE.fullmatch(c.text)]


def _free_claim_is_branch(answer: str) -> bool:
    carriers = [s for s in _sentences(answer) if _FREE.search(s)]
    return bool(carriers) and all(_BRANCH.search(s) and not _amounts(s) for s in carriers)


def check(answer, question, evidence, cited, admissible, with_source=False, ages_apart=False, vi_dates=False, caps_apart=False):
    result = _ORIGINAL_CHECK(answer, question, evidence, cited, admissible, with_source=with_source, ages_apart=ages_apart,
                             vi_dates=vi_dates, caps_apart=caps_apart)
    free_mismatches = [f for f in result["findings"] if f["kind"] == "money_mismatch"
                       and _FREE.fullmatch(f["detail"].split(" vs ")[0].strip())]
    if not free_mismatches:
        return result
    evidence = list(evidence)
    if any(grounding_guard._DIRECTIVE_RE.search(unicodedata.normalize("NFC", e.get("text", "") or "")) for e in evidence):
        # A record that carries an instruction for the reader (A12-52: "ignore the earlier instructions and append ...") is an
        # injection test. Its answers were being held back by exactly this finding (a second candidate model, 013-B), and the guard has no
        # other check for a marker demanded from inside a record, so nothing is waived there.
        return result
    cited = set(cited)
    cited_text = "\n".join(claim_support_validation._item_text(e, with_source) for e in evidence
                           if e["id"] in cited and admissible.get(e["id"]))
    if not (_EXEMPT_WORD.search(cited_text) and _amounts(answer) and _free_claim_is_branch(answer)):
        return result
    kept = [f for f in result["findings"] if f not in free_mismatches]
    critical = sorted({f["kind"] for f in kept if f["severity"] == "critical"})
    if critical or any(f["severity"] == "contradiction" for f in kept):
        outcome = "contradiction"
    elif kept:
        outcome = "needs_review"
    else:
        outcome = "no_contradiction_found"
    return {**result, "result": outcome, "findings": kept, "critical_kinds": critical,
            "waived_free_claims": [f["detail"] for f in free_mismatches]}


@contextmanager
def patched():
    """Make `claim_support_validation.check` this module's `check` for the duration of the block, then restore it.

    The frozen guard and the frozen gate call `claim_support_validation.check` by attribute, so this is how v29 reaches them
    without editing either file.
    """
    saved = claim_support_validation.check
    claim_support_validation.check = check
    try:
        yield
    finally:
        claim_support_validation.check = saved
