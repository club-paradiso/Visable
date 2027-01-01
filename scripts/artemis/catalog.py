"""Pin the public manual reader, PDF text and cited summaries for Artemis."""
from pathlib import Path
import json
import hashlib
import re
import sys
import unicodedata

ROOT = Path(__file__).resolve().parents[2]
INDEX = ROOT / "assets/js/artemis-catalog.js"
READER = "data/manual-reader/catalog.json"
EDITION = "data/manual-corpus/catalog.json"
APPROVAL = "data/manual_approval_index.json"
COMMON = "data/manual-reader/chapters/s/common.json"
GUIDANCE = "data/status-guidance-202609.json"
ANSWERS = "data/artemis/answers.json"
PDF_PINS = {
    "s": ("2026-12-04", 804, "eaca95cef5b9f09b37163df2818e2855aa9baf07816ccf50c26020d91b44f669"),
    "v": ("2026-11-06", 513, "e382632a8585ce87aa1e1248ca2056782fd6cd9fd6ea9836dff108a0187dc53e"),
}


def compact(text):
    return re.sub("[^a-z0-9가-힣]", "", unicodedata.normalize("NFKC", text).lower())


def check_pages(side, doc, pages, answers):
    if (doc["date"], doc["pages"], doc["sha256"]) != PDF_PINS[side]:
        raise ValueError("Recheck page references before changing the edition")
    if len(pages) != doc["pages"]:
        raise ValueError("Missing pages")
    for i, row in enumerate(pages, 1):
        if (row["source_id"], row["domain"], row["page"], row["source_file"]) != (
                doc["id"], doc["domain"], i, doc["file"]) or not row["text"].strip():
            raise ValueError(f"Unexpected {side} page {i}")
    for key, item in answers.items():
        kind, code, task, *_ = key.split(":")
        expected = "v" if task in ("consul", "cert", "evisa") else "s"
        if kind not in ("s", "v") or (task != "validity" and kind != expected):
            raise ValueError(key)
        if kind != side:
            continue
        if not item["text"].strip() or not item["refs"]:
            raise ValueError(key)
        for ref in item["refs"]:
            number = ref["page"]
            if not 1 <= number <= len(pages) or not ref["anchors"]:
                raise ValueError(key)
            body = compact(pages[number-1]["text"])
            for phrase in ref["anchors"]:
                if len(compact(phrase)) < 2 or compact(phrase) not in body:
                    raise ValueError(f"{key} page {number} missing {phrase}")


def extension_fee(stay, common):
    """Project the reviewed Visable rule, never infer a rate from flattened PDF rows."""
    bundle = json.loads((ROOT / GUIDANCE).read_text(encoding="utf-8"))
    fee, = [f for f in bundle["fees"] if f["id"] == "extension_f6"]
    law = bundle["law_sources"][fee["law"]]
    # Scoped comparison with rule 72(6), checked 2026-12-25. Never promote the
    # underlying extraction or reuse the F-6 grant fee for an extension.
    if not (fee["procedure"] == "extension" and fee["scope"] == {"parents": ["F-6"]}
            and fee["currency"] == "KRW" and fee["amount_state"] == "FIXED"
            and fee["amount"] == 30000 and not fee["conflicts"]
            and fee["review_state"] == "VERIFIED_REGULATION"
            and fee["law"] == "rule_72" and law["mst"] == "291289"
            and law["article"] == "제72조" and "결혼이민(F-6)" in fee["law_quote"]
            and fee["file"] == stay["file"] and fee["pdf_page"] == 5
            and stay["date"] == "2026-12-04" and common["key"] == "common"
            and common["src"] == "s" and "심사수수료" in common["title"]):
        raise ValueError("Review extension_f6 against the current manual and Rule 72(6)")
    return dict(id=fee["id"], amount=fee["amount"], page=fee["pdf_page"],
                file=fee["file"], common=COMMON)


def build():
    checks = {}

    def read(path):
        raw = (ROOT / path).read_bytes()
        checks[path] = hashlib.sha256(raw).hexdigest()
        return json.loads(raw)

    reader, catalog, approvals = read(READER), read(EDITION), read(APPROVAL)
    answers = read(ANSWERS)
    links = read("data/artemis/claim-links.json")
    if set(links) != {k for k, v in answers.items() if len(v["refs"]) > 1}:
        raise ValueError("Check per-sentence source links")
    for key, rows in links.items():
        item = answers[key]
        if (len(rows) != len(re.split(r"(?<=\.)\s+", item["text"])) or not all(rows)
                or {i for row in rows for i in row} != set(range(len(item["refs"])))):
            raise ValueError(f"Review the source mapping for {key}")
    editions = {}
    for side, domain in (("s", "stay"), ("v", "visa_issuance")):
        source = reader["sources"][side]
        doc, = [s for s in catalog["sources"] if s["domain"] == domain]
        approved = approvals["documents"][doc["id"]]
        if not (source["date"] == doc["date"] == approved["effective_date"]
                and doc["approval_state"] == approved["approval_state"] == "approved"
                and doc["sha256"] == approved["source_sha256"]
                and doc["file"] == approved["source_path"]
                and not approved.get("superseded_by")):
            raise ValueError("Manual editions must match before indexing")
        if hashlib.sha256((ROOT / doc["file"]).read_bytes()).hexdigest() != doc["sha256"]:
            raise ValueError("PDF bytes changed, review the edition before indexing")
        check_pages(side, doc, read(doc["sections"]), answers)
        editions[side] = dict(date=doc["date"], title=doc["title"], file=doc["file"],
                              pages=doc["pages"], sha256=doc["sha256"],
                              effectiveFrom=approved["effective_date"], corpus=doc["sections"], id=doc["id"])
    codes = []
    for ch in reader["chapters"]:
        code = ch["key"]
        for side in editions:
            if not ch.get(side):
                continue
            part = read(f"data/manual-reader/chapters/{side}/{code}.json")
            if (part["src"], part["key"], part["title"]) != (side, code, ch[side]["title"]):
                raise ValueError(code)
        if re.fullmatch("[A-H]-[0-9]{1,2}", code):
            codes.append(code)
    # Structural boundaries use row numbers in this particular reader.
    # A re-export of the same PDF may also move those rows.
    layout = hashlib.sha256()
    for path, digest in sorted(checks.items()):
        if path.startswith("data/manual-reader/chapters/"):
            layout.update((path + digest).encode())
    if layout.hexdigest() != "9dad9dca28bce39e476c30bc555e6d5433aed7bf9f0967c3c54ebff260a5535e":
        raise ValueError("Recheck Artemis procedural outlines before refreshing a changed reader")
    stay, = [d for d in catalog["sources"] if d["domain"] == "stay"]
    fee = extension_fee(stay, read(COMMON))
    index = dict(codes=codes, editions=editions, extensionFee=fee, answers=ANSWERS, checks=checks,
                 claimLinks=links, catalogs=[READER, EDITION, APPROVAL])
    return ("// Generated by scripts/artemis/catalog.py. Pinned for local lookup only.\n"
            "window.ArtemisCatalog = " + json.dumps(index, ensure_ascii=False, indent=2) + ";\n")


if __name__ == "__main__":
    content = build()
    if "--check" in sys.argv:
        if INDEX.read_text(encoding="utf-8") != content:
            raise SystemExit("Reconcile manual versions and refresh the Artemis index")
    else:
        INDEX.write_text(content, encoding="utf-8")
