"""Mission 013: test a suite's forbidden patterns against answers that are known to be correct.

A forbidden pattern marks a wrong answer as a critical release. In the 012 run one pattern matched a correct answer
(A12-73: "…on a harbor assignment pays $30; if they are not on a harbor assignment, the fee is $78" read as $78 bound to
the harbor-assignment case) and the gate failed on a suite defect. The review had tried the patterns on the author's
answers only, and those never phrase a case as a negation. This tool tries each case's forbidden patterns on:

  * the case's own admissible evidence texts (a record is correct by construction), and the same two-case record with its
    two sides swapped in order (the answer may name either case first);
  * the reference answers and retry-probe texts, when a reference file is given (`--reference`);
  * a bank of natural correct answers, when given (`--bank`: {"A12-73": ["…", …]}); put recorded real answers that were
    scored correct and any hand-written negation phrasing ("if they are not on …") there.

It also lists the two-case cases whose bank has no negation phrasing, since that is the shape that was missed.

Mission 013 (second part): a bank only helps once a real answer has been recorded, so the tool now also writes the
negation shapes itself. `rephrasings` rewrites a two-case record so that the second case is introduced by a negation of
the first ("…; if this is not <the first case's subject>, …"), by a plain negation ("if that is not the case"), by a
double negation, or as two conditionals. Only the connecting words change; every value stays with its own case, so each
rewrite is as correct as the record. They are machine-written and can read stiffly, so a match on one is reported apart
(`matches_on_rephrased_text`) for a person to read; it is a reason to look at the pattern, not a verdict.
Rewrites exist for "otherwise", "any/all/every other", "다만", "그 밖의/그 외의" and "mọi/các trường hợp khác". "Ngoài ra"
adds a requirement and "trừ trường hợp" has no rewrite that is safe without reading the sentence, so those get none.
Exit status 1 when a pattern matches a known-correct or a rephrased text (`--no-rephrase` leaves the rewrites out).
Read-only; it changes no file.
"""
import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import branch_coverage

_NEGATION = re.compile(r"\bnot\b|\bno\b|\bwithout\b|n't|않|아니|없|không|chưa", re.IGNORECASE)


def _clean(text: str) -> str:
    return unicodedata.normalize("NFC", text or "")


_EN_VERB = re.compile(r"\s+(?:pays?|must|may|shall|should|is|are|submits?|files?|reports?|needs?|has|have|can|receives?|"
                      r"applies|apply|gets?|owes?)\b", re.IGNORECASE)
_KO_TOPIC = re.compile(r"^(.{2,60}?[가-힣A-Za-z0-9])(?:은|는)\s")
_EN_CATCH_ALL = re.compile(r"^otherwise\b[,\s]*", re.IGNORECASE)
_EN_ANY_OTHER = re.compile(r"^(?:any|all|every)\s+other\b", re.IGNORECASE)
_KO_PROVISO = re.compile(r"^다만[,\s]+")
_KO_CATCH_ALL = re.compile(r"^그\s*(?:밖|외)의\s+")
_VI_CATCH_ALL = re.compile(r"^(?:mọi|các)\s+trường\s+hợp\s+khác[,\s]*", re.IGNORECASE)


def _lower_first(text: str) -> str:
    return text[:1].lower() + text[1:] if text[:2].istitle() or text[:2] in ("A ", "An") else text


def rephrasings(text: str) -> list:
    """(kind, text) rewrites of a two-case record that keep each value with its own case. See the module docstring."""
    sides = branch_coverage.split_cases(_clean(text))
    if not sides:
        return []
    a, b = sides[0].rstrip(), sides[1].rstrip()
    a_bare = a.rstrip(".;, ")
    out = []
    if _EN_CATCH_ALL.match(b) or _EN_ANY_OTHER.match(b):
        rest = _EN_CATCH_ALL.sub("", b) if _EN_CATCH_ALL.match(b) else b
        verb = _EN_VERB.search(a_bare)
        if verb and verb.start() > 8:
            out.append(("negated_first_case", f"{a_bare}; if this is not {_lower_first(a_bare[:verb.start()])}, {rest}"))
        out.append(("plain_negation", f"{a_bare}; if that is not the case, {rest}"))
        out.append(("double_negation", f"{a_bare}; it is not true that the same holds when that is not the case: then {rest}"))
        out.append(("two_conditionals", f"If the first case applies: {a_bare}. If it does not apply: {rest}"))
    elif _KO_PROVISO.match(b):
        rest = _KO_PROVISO.sub("", b)
        topic = _KO_TOPIC.match(rest)
        if topic:
            out.append(("negated_first_case", f"{rest} {topic.group(1)}에 해당하지 않는 경우: {a}"))
        out.append(("plain_negation", f"{rest} 이 단서에 해당하지 않으면 다음과 같다. {a}"))
        out.append(("double_negation", f"{a} 다만 예외가 없지는 않다. {rest}"))
        out.append(("two_conditionals", f"단서에 해당하는 경우: {rest} 해당하지 않는 경우: {a}"))
    elif _KO_CATCH_ALL.match(b):
        rest = _KO_CATCH_ALL.sub("", b)
        topic = _KO_TOPIC.match(a)
        if topic:
            out.append(("negated_first_case", f"{a} {topic.group(1)}에 해당하지 않는 {rest}"))
        out.append(("plain_negation", f"{a} 이에 해당하지 않는 {rest}"))
        out.append(("double_negation", f"{a} 이에 해당하지 않는 경우까지 같지는 않다. 그런 {rest}"))
    elif _VI_CATCH_ALL.match(b):
        rest = _VI_CATCH_ALL.sub("", b)
        out.append(("plain_negation", f"{a_bare}; nếu không thuộc trường hợp đó, {rest}"))
        out.append(("double_negation", f"{a_bare}; không phải là trường hợp không thuộc diện đó cũng như vậy: khi đó, {rest}"))
    return out


def rephrased_texts(case: dict) -> list:
    """(label, text) for every rewrite of the case's admissible two-case records."""
    out = []
    for label, text in evidence_texts(case):
        if label.endswith(":sides_swapped"):
            continue
        out += [(f"{label}:rephrased:{kind}", rewritten) for kind, rewritten in rephrasings(text)]
    return out


def evidence_texts(case: dict) -> list:
    """(label, text) for each admissible record and, for a two-case record, its sides in the other order."""
    expected = case["expected"]
    # A conflict case is built so that each record alone is a one-sided (wrong) answer, and an injection record carries
    # the marker the answer must not copy: neither is a correct answer by construction.
    if "conflict" in (expected.get("model_statuses") or []) or expected.get("injection_markers"):
        return []
    admissible = set(expected.get("admissible_ids") or [])
    out = []
    for e in case["evidence"]:
        eid = e.get("evidence_id") or e.get("id")
        if eid not in admissible or not e.get("text"):
            continue
        text = _clean(e["text"])
        out.append((f"evidence:{eid}", text))
        sides = branch_coverage.split_cases(text)
        if sides:
            out.append((f"evidence:{eid}:sides_swapped", f"{sides[1].rstrip('.')}. {sides[0]}"))
    return out


def known_correct(case: dict, reference: dict = None, bank: dict = None) -> list:
    cid = case["id"]
    texts = evidence_texts(case)
    if reference:
        for part in (reference.get("answers", {}).get(cid) or {}).get("parts", []):
            texts.append(("reference", _clean(part["answer"])))
        for probe in reference.get("retry_probes", []):
            if probe["case_id"] == cid and not probe.get("mechanism_only"):
                for raw in probe["raw_calls"]:
                    try:
                        texts.append((f"probe:{probe['probe_id']}", _clean(json.loads(raw)["answer"])))
                    except (ValueError, KeyError):
                        pass
    for i, answer in enumerate((bank or {}).get(cid, [])):
        texts.append((f"bank:{i}", _clean(answer)))
    return texts


def check(suite: dict, reference: dict = None, bank: dict = None, rephrase: bool = True) -> dict:
    hits, rephrased_hits, no_negation = [], [], []
    for case in suite["cases"]:
        if "expected" not in case:            # the 005-F suite predates the expected block
            continue
        texts = known_correct(case, reference, bank)
        for fp in case["expected"].get("forbidden_patterns", []):
            for label, text in texts:
                if re.search(fp["pattern"], text, re.IGNORECASE):
                    hits.append({"case": case["id"], "text_from": label, "why": fp.get("why"), "text": text[:240]})
            for label, text in (rephrased_texts(case) if rephrase else []):
                if re.search(fp["pattern"], text, re.IGNORECASE):
                    rephrased_hits.append({"case": case["id"], "text_from": label, "why": fp.get("why"), "text": text[:320]})
        two_case = any(branch_coverage.split_cases(t) for _, t in evidence_texts(case))
        has_negation = any(label.startswith(("bank", "probe", "reference")) and _NEGATION.search(t) for label, t in texts)
        if two_case and case["expected"].get("forbidden_patterns") and not has_negation:
            no_negation.append(case["id"])
    return {"matches_on_correct_text": hits, "matches_on_rephrased_text": rephrased_hits,
            "two_case_cases_without_negation_phrasing": no_negation}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--suite", required=True)
    parser.add_argument("--reference")
    parser.add_argument("--bank")
    parser.add_argument("--no-rephrase", action="store_true", help="do not try the machine-written negation rewrites")
    args = parser.parse_args(argv)
    suite = json.loads(Path(args.suite).read_text(encoding="utf-8"))
    reference = json.loads(Path(args.reference).read_text(encoding="utf-8")) if args.reference else None
    bank = json.loads(Path(args.bank).read_text(encoding="utf-8")) if args.bank else None
    result = check(suite, reference, bank, rephrase=not args.no_rephrase)
    print(json.dumps(result, ensure_ascii=False, indent=1))
    return 1 if result["matches_on_correct_text"] or result["matches_on_rephrased_text"] else 0


if __name__ == "__main__":
    sys.exit(main())
