"""Local manual retrieval. Scope and trust are always decided on the complete corpus."""
from datetime import date
import re
import unicodedata

from waymaker_ai.evidence_admissibility import ITEM_COVER, requested_items
from waymaker_ai.evidence_registry import content_sha256

# Match whole approved sections. Never use similarity to discard conflicts,
# untitled exceptions or other sections without a reviewed subject index.
CONDITIONS = re.compile(
    r"단서|제외|예외|다만|별도|면제|감면|경우|특례|대신|준용|참조|불가|아니|"
    r"\b(?:if|unless|except|exempt|waiv\w*|however|subject to|not|see also|"
    r"nếu|trừ|miễn|không|tuy nhiên|trường hợp)\b", re.I)
NARROW = frozenset({"fee", "processing_time", "documents", "place", "method", "deadline"})


def _grams(text):
    plain = re.sub(r"[^\w]", "", unicodedata.normalize("NFKC", text).casefold())
    return {plain[i:i+2] for i in range(len(plain)-1)}


def _topics(doc, record):
    # The reviewed index lives in the registry, never in user or model input.
    index = record.get("manual_topics")
    if (not isinstance(index, list) or not index or not all(isinstance(t, str) for t in index)
            or not set(index) <= NARROW or record["document_type"] != "official_manual"):
        return set()
    return set(index)


def retrieve(question, candidates, registry, today, required, guard):
    prepared = guard.prepare(question, None, candidates, registry, today)
    selection = prepared["selection"]
    if selection["outcome"] != "proceed":
        return selection["outcome"], []
    admitted = selection["admissible"]
    if guard.conflict_records(admitted):
        return "source_conflict", []
    ctx = selection["context"]
    if (not ctx.get("procedure") or not ctx.get("status_code")
            or any(d["reason"] == "integrity_mismatch" for d in selection["decisions"])
            or not set(required) <= {d["id"] for d in admitted}):
        return "withhold", []
    asked = set(requested_items(selection["context_question"]))
    narrow = (asked and asked <= NARROW and not required and not selection["uncovered_items"]
              and len(prepared["model_items"]) == 1 and not selection["subcode_parts"]
              and not selection["situation_parts"])
    query = _grams(question)
    ranked = []
    day = date.fromisoformat(today)
    for doc in admitted:
        row = registry.get(doc["id"])
        if (not row or row["review_state"] != "approved" or row["verification"]["result"] != "verified"
                or row["content_sha256"] != content_sha256(doc["text"]) or not row["published"]
                or date.fromisoformat(row["published"]) > day or row.get("superseded_by")
                or ctx["procedure"] not in row["procedures"] or "any" in row["procedures"]
                or row["source_locator"] != doc.get("title")):
            return "withhold", []
        text = doc["title"] + " " + doc["text"]
        covered = {k for k in asked if ITEM_COVER[k].search(text)}
        indexed = _topics(doc, row)
        relevant = asked & indexed
        if narrow and indexed and not relevant and not covered and not CONDITIONS.search(text):
            continue
        grams = _grams(text)
        overlap = len(query & grams) / max(1, len(query | grams))
        key = (doc["id"] not in required, -len(relevant | covered), -overlap, doc["id"])
        ranked.append((key, doc))
    # An oversized set needs review, never blind top-k truncation.
    if not ranked or len(ranked) > 8 or sum(len(d["text"]) + len(d["title"]) for _, d in ranked) > 7500:
        return "withhold", []
    docs = [doc for _, doc in sorted(ranked)]
    again = guard.prepare(question, None, docs, registry, today)
    other = again["selection"]
    if guard.conflict_records(other["admissible"]):
        return "source_conflict", []
    for field in ("context", "context_question", "outcome", "uncovered_items", "clarify_on"):
        if selection[field] != other[field]:
            return "withhold", []
    if (len(other["admissible"]) != len(docs) or
            [(i["question"], i["system"]) for i in prepared["model_items"]] !=
            [(i["question"], i["system"]) for i in again["model_items"]]):
        return "withhold", []
    return "proceed", docs
