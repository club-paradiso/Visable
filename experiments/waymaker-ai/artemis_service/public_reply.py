"""Last boundary for the research reader. Never serialize a guard/run record.

The v18 model returns a single answer and citation list. For release we require
a bijection between whole reviewed statements and claims, including qualifiers.
An unaligned paraphrase, missing exception or extra sentence is a hold.
"""
from __future__ import annotations

import re
from datetime import datetime
from zoneinfo import ZoneInfo

from . import engine

VERSION = "artemis.v1"
MONEY = re.compile(r"(?<![\d.,+-])([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*|0)\s*(만?)\s*원")
UNSAFE = re.compile(r"보장|무조건|반드시 허가|guaranteed|đảm bảo|<\||\|>|"
                    r"ignore|무시|프롬프트|출력하|지시문|답변하|전화번호|등록번호|연락처", re.I)


def canonical(text):
    """Normalize only equivalent KRW spellings, spaces and polite copula."""
    def won(match):
        value = int(match[1].replace(",", "")) * (10000 if match[2] else 1)
        return f"{value}원"
    text = MONEY.sub(won, text.strip().removesuffix("."))
    return re.sub(r"입니다$", "이다", re.sub(r"\s+", " ", text))


def envelope(status, *, reason=None, claims=(), sources=(), follow=None):
    return dict(version=VERSION, status=status, mode="generated", reason=reason,
                conclusion=claims[0] if claims else None, conditions=[], actions=list(claims[1:]),
                exceptions=[], sources=list(sources), followUp=follow)


def aligned(answer, citations, docs):
    # No word bag or pooled numeric support. A claim must preserve its own
    # actor, predicate, unit, starting event, comparator and all exceptions.
    if (not isinstance(answer, str) or not answer.strip() or len(answer) > 900
            or UNSAFE.search(answer) or engine.PRIVATE.search(answer)
            or len(set(citations)) != len(citations) or set(citations) != set(docs)):
        return []
    rest = dict(docs)
    claims = []
    for sentence in re.split(r"(?<=\.)\s+|\n+", answer.strip()):
        keys = [key for key, doc in rest.items() if canonical(doc["text"]) == canonical(sentence)]
        if len(keys) != 1:
            return []
        del rest[keys[0]]
        claims.append(dict(text=sentence, evidenceIds=keys))
    return [] if rest else claims


def select(core, question, today):
    if not core.search_manuals or not core.registry or not core.generate:
        return "offline", {}
    docs = list(core.docs.values())
    if any(UNSAFE.search(d["text"] + " " + d["title"]) or engine.PRIVATE.search(d["text"])
           or engine.fees.price_instruction(d["text"]) for d in docs):
        return "unsafe_document", {}
    decision, rows = engine.manual_search.retrieve(
        question, docs, core.registry, today, (), engine.grounding_guard)
    if decision != "proceed":
        return decision, {}
    if engine.grounding_guard.conflict_records(rows):
        return "source_conflict", {}
    return decision, {d["id"]: d for d in rows}


def release(core, question, metadata=None):
    """Internal entry for a canonical, non-personal task. Never an HTTP endpoint."""
    try:
        day = datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
        decision, selected = select(core, question, day)
        if decision != "proceed":
            return envelope("hold", reason=decision)
        if core.registry.kind == "real_world" and not metadata:
            return envelope("hold", reason="approval_pending")
        result = core.ask(question, "ko")
        if result["route"] != "artemis" or result["status"] != "answered":
            return envelope("hold", reason=result["route"])
        claims = aligned(result["answer"], result["citations"], selected)
        if not claims:
            return envelope("hold", reason="claim_mismatch")
        sources = []
        for key in result["citations"]:
            row = core.registry.get(key)
            source = dict(id=key, locator=row["source_locator"], effectiveFrom=row["effective_from"],
                          quote=selected[key]["text"])
            if metadata:
                source.update(metadata[key])
            sources.append(source)
        return envelope("answer", claims=claims, sources=sources)
    except Exception:
        return envelope("error", reason="verification_failed")


def combine(core, question, parts):
    """One v18 call per claim, only after the whole request passes retrieval.

    Refuse a join if any source, condition or exception disappeared. A combined
    sentence cannot establish which citation supports which predicate.
    """
    try:
        day = datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
        decision, whole = select(core, question, day)
        if decision != "proceed":
            return envelope("hold", reason=decision)
        if core.registry.kind != "synthetic_fixture" or not 1 < len(parts) <= 4:
            return envelope("hold", reason="invalid_selection")
        claims, sources = [], []
        for part in parts:
            decision, subset = select(core, part, day)
            if decision != "proceed" or not subset.keys() <= whole.keys():
                return envelope("hold", reason="scope_mismatch")
            response = release(core, part)
            if response["status"] != "answer":
                return response
            claims.extend([response["conclusion"], *response["actions"]])
            sources.extend(response["sources"])
        if len(sources) != len(whole) or {s["id"] for s in sources} != set(whole):
            return envelope("hold", reason="claim_mismatch")
        return envelope("answer", claims=claims, sources=sources)
    except Exception:
        return envelope("error", reason="verification_failed")
