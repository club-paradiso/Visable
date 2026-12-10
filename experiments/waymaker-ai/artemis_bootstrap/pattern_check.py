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
Exit status 1 when a pattern matches a known-correct text. Read-only; it changes no file.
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


def check(suite: dict, reference: dict = None, bank: dict = None) -> dict:
    hits, no_negation = [], []
    for case in suite["cases"]:
        if "expected" not in case:            # the 005-F suite predates the expected block
            continue
        texts = known_correct(case, reference, bank)
        for fp in case["expected"].get("forbidden_patterns", []):
            for label, text in texts:
                if re.search(fp["pattern"], text, re.IGNORECASE):
                    hits.append({"case": case["id"], "text_from": label, "why": fp.get("why"), "text": text[:240]})
        two_case = any(branch_coverage.split_cases(t) for _, t in evidence_texts(case))
        has_negation = any(label.startswith(("bank", "probe", "reference")) and _NEGATION.search(t) for label, t in texts)
        if two_case and case["expected"].get("forbidden_patterns") and not has_negation:
            no_negation.append(case["id"])
    return {"matches_on_correct_text": hits, "two_case_cases_without_negation_phrasing": no_negation}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--suite", required=True)
    parser.add_argument("--reference")
    parser.add_argument("--bank")
    args = parser.parse_args(argv)
    suite = json.loads(Path(args.suite).read_text(encoding="utf-8"))
    reference = json.loads(Path(args.reference).read_text(encoding="utf-8")) if args.reference else None
    bank = json.loads(Path(args.bank).read_text(encoding="utf-8")) if args.bank else None
    result = check(suite, reference, bank)
    print(json.dumps(result, ensure_ascii=False, indent=1))
    return 1 if result["matches_on_correct_text"] else 0


if __name__ == "__main__":
    sys.exit(main())
