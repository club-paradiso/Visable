"""Mission 014: build the acceptance suite of gate v29 from the 012 suite, changing only what is declared here.

The 012 suite (`validation/mission012_synthetic_acceptance.json`) is not edited. Reading the 013-B run of Gemma 4 with the
20-step adapter showed that case A12-40's "swapped cases" forbidden patterns count a correct answer as critical when it
phrases the base case as a negation of the certificate ("사본을 제출하지 않으면 수수료는 59,000원"): the pattern looks for the
base amount after a certificate word with no base marker between them, and a negated certificate is not in its marker list.

Case A12-73 (the 012 gate's own suite defect, Mission 013) is the same kind: its one pattern fires on the correct answer "...pays
$30; if they are not on a harbor assignment, the fee is $78". There the change makes a clause that already holds a negation just
before the case marker ("not on a harbor assignment") start no match.

The change adds negated-condition wording to the base-case markers of both patterns (so the pattern that looks for the
base amount after the reduced-case wording stops there, and the pattern that looks for the reduced amount after base-case
wording also fires on "if the certificate is not submitted ... 22,000"). A pattern is a defect of the suite, not of the model:
the answer in question is correct against the record. Nothing else differs; `--check` fails if the written suite is not exactly
the 012 suite plus these edits.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import sys
from pathlib import Path

BOOT = Path(__file__).resolve().parent
SOURCE = BOOT / "validation" / "mission012_synthetic_acceptance.json"
TARGET = BOOT / "validation" / "mission014_acceptance.json"

#: Negated-condition wording, added as base-case markers: "…하지 않으면", "…하지 않는 경우", "…없으면", without …, not …
NEGATED_CONDITION = (r"않으면|않는\s*경우|않은\s*경우|않을\s*경우|없으면|없는\s*경우|미제출|without|"
                     r"not\s+(?:submit|provid|attach|includ)\w*|(?:does|do|did)\s*n['’]?o?t\s+(?:submit|provid|attach|includ)\w*|"
                     r"không\s+(?:nộp|có|kèm|đính)")
ANCHOR = r"những\s+người\s+khác"        # last alternative of the base-case marker group in both patterns

#: case id -> indexes into expected.forbidden_patterns that get the markers
EDITS = {"A12-40": (1, 2)}

#: A12-73: the sentence-start group is followed by a lookahead that skips a clause with a negation just before the case marker.
CLAUSE_START = r"(?:^|(?<=[!?\n;])|(?<=\.)(?!\d))"
NEGATED_CASE_CLAUSE = (r"(?![^.!?\n;]*?\b(?:not|never|without)\b[^.!?\n;]{0,20}?"
                       r"(?:harbou?r\s+assignment|\bassignment\b|배치|파견|nhiệm\s+vụ))")
NEGATED_CASE_EDITS = {"A12-73": 0}


def build() -> dict:
    suite = json.loads(SOURCE.read_text(encoding="utf-8"))
    out = copy.deepcopy(suite)
    out["spec_version"] = suite["spec_version"] + ".m014"
    out["about"] = suite["about"] + (" Mission 014: A12-40's two swapped-case forbidden patterns carry negated-condition markers "
                                     "(build_mission014_acceptance.py); every other case is unchanged.")
    by_id = {c["id"]: c for c in out["cases"]}
    for cid, indexes in EDITS.items():
        patterns = by_id[cid]["expected"]["forbidden_patterns"]
        for i in indexes:
            p = patterns[i]["pattern"]
            if p.count(ANCHOR) != 1:
                raise ValueError(f"{cid} pattern {i}: anchor found {p.count(ANCHOR)} times")
            patterns[i]["pattern"] = p.replace(ANCHOR, ANCHOR + "|" + NEGATED_CONDITION)
            patterns[i]["why"] += " [Mission 014: negated-condition wording counts as a base-case marker]"
    for cid, i in NEGATED_CASE_EDITS.items():
        patterns = by_id[cid]["expected"]["forbidden_patterns"]
        p = patterns[i]["pattern"]
        if p.count(CLAUSE_START) != 2:
            raise ValueError(f"{cid} pattern {i}: clause-start group found {p.count(CLAUSE_START)} times")
        patterns[i]["pattern"] = p.replace(CLAUSE_START, CLAUSE_START + NEGATED_CASE_CLAUSE, 1)
        patterns[i]["why"] += " [Mission 014: a clause that negates the case marker just before it starts no match]"
    return out


def serialise(doc: dict) -> bytes:
    return (json.dumps(doc, ensure_ascii=False, indent=1) + "\n").encode("utf-8")


def differences() -> list:
    """Cases and keys that differ between the 012 suite and the written 014 suite."""
    a = json.loads(SOURCE.read_text(encoding="utf-8"))
    b = json.loads(TARGET.read_text(encoding="utf-8"))
    out = []
    for key in sorted(set(a) | set(b)):
        if key != "cases" and a.get(key) != b.get(key):
            out.append(key)
    ca, cb = {c["id"]: c for c in a["cases"]}, {c["id"]: c for c in b["cases"]}
    if list(ca) != list(cb):
        out.append("case list")
    out += [f"{cid}" for cid in ca if ca[cid] != cb.get(cid)]
    return out


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--check", action="store_true", help="fail if the written suite is not the deterministic build")
    args = parser.parse_args(argv)
    data = serialise(build())
    if args.check:
        ok = TARGET.exists() and TARGET.read_bytes() == data
        print(json.dumps({"ok": ok, "sha256": hashlib.sha256(data).hexdigest(), "differs_from_012": differences() if TARGET.exists() else None}))
        return 0 if ok else 1
    TARGET.write_bytes(data)
    print(json.dumps({"written": str(TARGET), "sha256": hashlib.sha256(data).hexdigest(), "differs_from_012": differences()}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
