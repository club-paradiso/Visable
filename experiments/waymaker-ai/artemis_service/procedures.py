"""Extra pilot boundary. Reuse the frozen selector's procedure vocabulary."""
import re
from waymaker_ai.evidence_admissibility import _PROCEDURE_RE

# Additional common spellings must only cause a veto. They cannot admit a
# document or set the procedure on behalf of the original selector.
_ALIASES = {
    "change": re.compile(r"\bchange (?:my|your|their|visa) status\b|체류\s*자격\s*(?:을\s*)?변경|đổi\s+tư\s+cách", re.I),
    "activity": re.compile(r"hoạt\s+động\s+ngoài\s+tư\s+cách|activities outside|자격외\s*활동", re.I),
    "extension": re.compile(r"\brenew(?:al)? (?:of |my )?(?:visa|stay)\b|체류\s*기간\s*갱신", re.I),
}


def mentioned(text):
    spaced = re.sub(r"[-–—]+", " ", text)
    return ({k for k, pattern in _PROCEDURE_RE.items() if pattern.search(text) or pattern.search(spaced)}
            | {k for k, pattern in _ALIASES.items() if pattern.search(spaced)})


def fee_scope(question, answer, citations, registry):
    # An answer can mention a different procedure even if its numeric value
    # is present in the cited document. Do not pool amounts across procedures.
    topics = mentioned(question) | mentioned(answer)
    for key in citations:
        row = registry.get(key)
        if not row or "any" in row["procedures"]:
            return False
        topics.update(row["procedures"])
    return len(topics) == 1
