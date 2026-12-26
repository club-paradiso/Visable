"""Private notebook entry. The operator supplies paths, never the question or model.

Only explicitly reviewed prose spans can be projected onto the current PDF.
An edition approval, a search hit, or a registry for a different snapshot
cannot authorize generation. Nothing in this module writes trust metadata.
"""
from __future__ import annotations

from datetime import datetime
import hashlib
import json
import os
from pathlib import Path
import re
from zoneinfo import ZoneInfo

from artemis_service import engine, public_reply as gate
from . import catalog_probe

TASKS = {
    "extend": ("extension", "체류기간 연장"), "change": ("change", "체류자격 변경"),
    "reg": ("registration", "외국인등록"), "reentry": ("reentry", "재입국"),
    "cert": ("issuance", "사증발급인정서"), "consul": ("issuance", "공관 사증 발급"),
    "work": ("workplace", "근무처 변경"), "extra": ("activity", "체류자격 외 활동"),
}
FIELDS = {"fee": "수수료", "processing_time": "처리 기간", "documents": "제출 서류",
          "place": "신청 장소", "deadline": "신청 기한", "method": "신청 방법"}


def binding(doc, row, pages, editions, code, task):
    """Offsets in the stripped, unnormalized PDF page text (Unicode code points)."""
    b = row["manual_binding"]
    key, page = b["document_id"], b["page"]
    edition = editions[key]
    domain, _, body = pages[key, page]
    procedure = TASKS[task][0]
    start, end = b["start"], b["end"]
    if (row["document_type"] != "official_manual" or b["kind"] != "prose"
            or b["task"] != task or b["pdf_sha256"] != edition["sha256"]
            or domain != ("visa_issuance" if procedure == "issuance" else "stay")
            or row["procedures"] != [procedure] or row["status_scope"] != [code]
            or row["all_subcategories_of"] or row["source_locator"] != doc["title"]
            or not all(type(x) is int for x in (start, end, page))
            or not 0 <= start < end <= len(body) or body[start:end] != doc["text"]
            or (start and body[start-1] != "\n") or (end < len(body) and body[end] != "\n")
            or engine.PRIVATE.search(doc["title"]) or set(engine.CODE.findall(doc["text"])) != {code}
            or not b.get("section") or b["section"] not in row["source_locator"]
            or not re.fullmatch(r"docs/source-manuals/[0-9-]+/[a-z0-9_]+\.pdf", edition["file"])):
        raise ValueError("Unbound section")
    return dict(documentId=key, edition=edition["date"], sha256=edition["sha256"],
                code=code, procedure=task, review="reviewed", page=page,
                section=b["section"], start=start, end=end, url=f'{edition["file"]}#page={page}')


def inventory():
    root = catalog_probe.REPO
    today = datetime.now(ZoneInfo("Asia/Seoul")).date()
    pages = catalog_probe.inventory(root, today)
    editions = {d["id"]: d for d in catalog_probe.read(root / "data/manual-corpus/catalog.json")["sources"]}
    pinned = (root / "assets/js/artemis-catalog.js").read_text(encoding="utf-8")
    cat = json.loads(pinned.split("window.ArtemisCatalog = ")[1].strip().removesuffix(";"))
    for side, ed in cat["editions"].items():
        doc = editions[ed["id"]]
        if (ed["file"] != doc["file"] or ed["date"] != doc["date"] or doc["sha256"] != ed["sha256"]
                or hashlib.sha256((root / doc["file"]).read_bytes()).hexdigest() != ed["sha256"]):
            raise ValueError("Edition changed")
    for path in cat["catalogs"] + [d["sections"] for d in editions.values()]:
        if hashlib.sha256((root / path).read_bytes()).hexdigest() != cat["checks"][path]:
            raise ValueError("Corpus changed")
    return pages, editions


def open_reader(bundle: Path, registry: Path):
    """Construct once in the private runtime. Only enumerated fields reach inference."""
    if os.environ.get("ARTEMIS_CORE_REVIEWED_PILOT") != "yes" or not bundle.is_file() or not registry.is_file():
        return lambda code, task, field: gate.envelope("hold", reason="approval_pending")
    core = engine.reviewed(bundle, registry)

    def turn(code, task, field):
        if not code:
            return gate.envelope("clarify", follow={"question": "체류자격 코드가 무엇인가요?", "options": []})
        if (not isinstance(code, str) or not re.fullmatch(r"[A-H]-\d{1,2}(?:-\d{1,2})?", code)
                or task not in TASKS or field not in FIELDS):
            return gate.envelope("hold", reason="invalid_selection")
        question = f"{code} {TASKS[task][1]} {FIELDS[field]} 안내"
        try:
            # Reconcile against disk on every turn. A changed registry requires a new session.
            docs, trust = engine.corpus(bundle, registry)
            if (trust.records != core.registry.records or {d["id"]: d for d in docs} != core.docs
                    or os.environ.get("ARTEMIS_CORE_REVIEWED_PILOT") != "yes"):
                return gate.envelope("hold", reason="approval_changed")
            day = datetime.now(ZoneInfo("Asia/Seoul")).date().isoformat()
            decision, selected = gate.select(core, question, day)
            if decision != "proceed":
                return gate.envelope("hold", reason=decision)
            pages, editions = inventory()
            metadata = {k: binding(d, trust.get(k), pages, editions, code, task) for k, d in selected.items()}
            return gate.release(core, question, metadata)
        except Exception:
            return gate.envelope("hold", reason="unverified_section")
    return turn
