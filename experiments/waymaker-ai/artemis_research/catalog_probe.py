"""Find candidate pages for manual review. This diagnostic never approves, trains or answers."""
from __future__ import annotations

import argparse
from datetime import datetime
import json
from pathlib import Path
import re
import sys
from zoneinfo import ZoneInfo

from artemis_service import engine
from waymaker_ai.evidence_admissibility import requested_items

REPO = Path(__file__).resolve().parents[3]
PROMPTS = {
    "extension": ("{c} 체류기간 연장 제출 서류를 알려 주세요.",
                  "Which documents do I need for a {c} extension of stay?",
                  "Cần giấy tờ gì để gia hạn lưu trú {c}?"),
    "issuance": ("{c} 사증 발급을 위해 어떤 서류가 필요한가요?",
                 "Which documents are required for {c} visa issuance?",
                 "Cần giấy tờ gì để xin cấp thị thực {c}?"),
}
TOPICS = {"extension": ("stay", "체류기간 연장"), "issuance": ("visa_issuance", "사증 발급")}


def read(path):
    return json.loads(path.read_text(encoding="utf-8"))


def inventory(root, day):
    """Check linked edition, dates, page identity and paired approval. Do not infer page-level approval."""
    sources = read(root / "data/manual-corpus/catalog.json")["sources"]
    approvals = read(root / "data/manual_approval_index.json")["documents"]
    pages = {}
    for doc in sources:
        key = doc["id"]
        record = approvals[key]
        section = root / "data" / "manual-corpus" / (key+".json")
        if (not re.fullmatch(r"[a-z0-9_]+", key) or section.is_symlink()
                or section.relative_to(root).as_posix() != doc["sections"]
                or doc["approval_state"] != "approved" or record["approval_state"] != "approved"
                or record.get("superseded_by") or record["source_sha256"] != doc["sha256"]
                or record["source_path"] != doc["file"] or record["effective_date"] != doc["date"]
                or datetime.fromisoformat(doc["date"]).date() > day):
            raise ValueError("Missing or mismatched current edition")
        rows = read(section)
        if len(rows) != doc["pages"]:
            raise ValueError("Page count changed")
        for n, row in enumerate(rows, 1):
            if (row["page"] != n or (key, n) in pages or row["source_id"] != key or row["domain"] != doc["domain"]
                    or row["source_file"] != doc["file"] or not row["text"].strip()):
                raise ValueError("Bad page identity")
            pages[key, n] = (doc["domain"], doc["version"], row["text"].strip())
    return pages


def lookup(question, db, pages, day, backend):
    # Only the explicit question is parsed. Never suggest a visa code from a similar search.
    code = engine.CODE.findall(question.upper())
    ctx = engine.question_context(question, None, None, day.isoformat())
    procedure = ctx["procedure"]
    if (len(code) != 1 or not re.fullmatch("[A-H]-[0-9]{1,2}(?:-[0-9]{1,2})?", code[0])
            or engine.PRIVATE.search(question) or engine.REVIEW.search(question) or engine.INSTRUCTION.search(question)
            or ctx["status_code"] != code[0] or ctx["as_of"] != day.isoformat() or procedure not in TOPICS
            or engine.procedures.mentioned(question) != {procedure} or requested_items(question) != ["documents"]):
        return []
    scope, term = TOPICS[procedure]
    parent = "-".join(code[0].split("-")[:2])
    child = code[0] if code[0] != parent else None
    result = backend.retrieve_manual_evidence(
        f"{code[0]} {term} 제출 서류", visa_code=parent, visa_sub_code=child,
        task_type="extension" if procedure == "extension" else None, path=str(db))
    if result["status"] != backend.STATUS_USED or [s["scope"] for s in result["scopes"]] != [scope]:
        return []
    excerpts = result["excerpts"]
    bodies = backend.chunk_bodies([r["chunk_id"] for r in excerpts], path=str(db))
    matches = []
    for r in excerpts:
        key = (r["source_id"], r["page"])
        body = bodies.get(r["chunk_id"])
        if (not body or r["scope"] != scope or r["text_kind"] != "pdf_text"
                or pages.get(key) != (scope, r["manual_version"], body)):
            continue
        if r["applicability"] != ("exact_subcode" if child else "parent") or code[0] not in r["applies_to"]:
            continue
        matches.append(dict(source=key[0], page=key[1], domain=scope))
    return matches


def run(index):
    sys.path.insert(0, str(REPO))
    from backend.services import manual_evidence
    day = datetime.now(ZoneInfo("Asia/Seoul")).date()
    pages = inventory(REPO, day)
    if not index.is_file():
        raise FileNotFoundError(index)
    results = []
    for code in ("D-2", "D-4", "E-7", "F-6"):
        for task, forms in PROMPTS.items():
            for lang, form in zip(engine.LANGS, forms):
                candidates = lookup(form.format(c=code), index.resolve(), pages, day, manual_evidence)
                results.append(dict(code=code, language=lang, task=task, candidates=candidates))
    return dict(date=day.isoformat(), pages=len(pages), probes=len(results),
                with_candidate=sum(bool(r["candidates"]) for r in results), results=results,
                review_only=True, answer_accuracy=None, approval_written=False)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--index", type=Path, default=REPO / "build/manual_search_index.sqlite3")
    print(json.dumps(run(parser.parse_args().index), ensure_ascii=False, indent=2))
