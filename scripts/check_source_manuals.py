#!/usr/bin/env python3
"""Validate the current source manual manifest."""

from __future__ import annotations

import hashlib
import json
import shutil
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / "docs/source-manuals/source_manifest.json"
REQUIRED_ROLES = ("visa_issuance_manual", "stay_residence_manual")

# The ministry publishes 배포용 HWP; the PDF editions are exports of it. A PDF is
# pinned by its page count, which an HWP has no equivalent of — so an HWP entry
# is pinned by a recomputed SHA-256 of the declared file instead. That is a
# stronger identity check than a page count, not a weaker one, so neither format
# can be swapped underneath the manifest unnoticed.
EXPECTED_PAGES = {
    "backend/data/sources/manuals/260617_visa_manual_exported.pdf": 487,
    "backend/data/sources/manuals/260623_stay_manual_exported.pdf": 780,
    "docs/source-manuals/2026-09/visa_manual_260901.pdf": 519,
    "docs/source-manuals/2026-09/stay_manual_260918.pdf": 810,
    "docs/source-manuals/2026-10-19/visa_manual_261019.pdf": 519,
    "docs/source-manuals/2026-10-19/stay_manual_261019.pdf": 812,
    "docs/source-manuals/2026-11-02/stay_manual_261102.pdf": 813,
    "docs/source-manuals/2026-11-06/visa_manual_261106.pdf": 513,
    "docs/source-manuals/2026-12-04/stay_manual_261204.pdf": 804,
}
REQUIRED_FIELDS = {
    "title_ko",
    "title_en",
    "version",
    "authority",
    "file",
    "role",
    "status",
}
PDF_ONLY_FIELDS = {"pages"}
NON_PDF_REQUIRED_FIELDS = {"file_sha256"}


def fail(message: str) -> None:
    raise SystemExit(f"[check_source_manuals] ERROR: {message}")


def load_manifest() -> dict:
    if not MANIFEST_PATH.exists():
        fail(f"manifest not found: {MANIFEST_PATH.relative_to(ROOT)}")
    try:
        return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        fail(f"malformed JSON at line {exc.lineno}, column {exc.colno}: {exc.msg}")


def pdf_page_count(path: Path) -> int | None:
    pdfinfo = shutil.which("pdfinfo")
    if not pdfinfo:
        print("[check_source_manuals] WARNING: pdfinfo not found; skipping PDF page-count verification.")
        return None
    try:
        proc = subprocess.run(
            [pdfinfo, str(path)],
            check=True,
            text=True,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
        )
    except subprocess.CalledProcessError as exc:
        fail(f"pdfinfo failed for {path.relative_to(ROOT)}: {exc.stderr.strip() or exc}")
    for line in proc.stdout.splitlines():
        if line.startswith("Pages:"):
            try:
                return int(line.split(":", 1)[1].strip())
            except ValueError:
                fail(f"pdfinfo returned a non-numeric page count for {path.relative_to(ROOT)}")
    fail(f"pdfinfo did not report Pages for {path.relative_to(ROOT)}")


def main() -> None:
    manifest = load_manifest()
    current = manifest.get("current")
    if not isinstance(current, dict):
        fail("manifest must contain object field `current`")

    if set(current.keys()) != set(REQUIRED_ROLES):
        fail("manifest.current must declare exactly visa_issuance_manual and stay_residence_manual")

    seen_roles: dict[str, int] = {}
    for key in REQUIRED_ROLES:
        entry = current.get(key)
        if not isinstance(entry, dict):
            fail(f"current.{key} must be an object")

        rel_file = entry.get("file")
        if not isinstance(rel_file, str) or not rel_file.endswith((".pdf", ".hwp")):
            fail(f"current.{key}.file must be a .pdf or .hwp path")
        is_pdf = rel_file.endswith(".pdf")

        required = set(REQUIRED_FIELDS)
        required |= PDF_ONLY_FIELDS if is_pdf else NON_PDF_REQUIRED_FIELDS
        missing = sorted(required - set(entry.keys()))
        if missing:
            fail(f"current.{key} missing required field(s): {', '.join(missing)}")

        role = entry.get("role")
        status = entry.get("status")
        if role != key:
            fail(f"current.{key}.role must be {key!r}")
        if status != "current":
            fail(f"current.{key}.status must be 'current'")

        seen_roles[role] = seen_roles.get(role, 0) + 1

        path = ROOT / rel_file
        if not path.exists():
            fail(f"declared manual does not exist: {rel_file}")
        if not path.is_file():
            fail(f"declared manual is not a file: {rel_file}")

        if is_pdf:
            expected_pages = EXPECTED_PAGES.get(rel_file)
            if expected_pages is None:
                fail(f"no expected page count recorded for {rel_file}")
            if entry.get("pages") != expected_pages:
                fail(f"current.{key}.pages must be {expected_pages}")
            actual_pages = pdf_page_count(path)
            if actual_pages is not None and actual_pages != expected_pages:
                fail(f"{rel_file} has {actual_pages} pages; expected {expected_pages}")
        else:
            declared = str(entry.get("file_sha256") or "").lower()
            actual = hashlib.sha256(path.read_bytes()).hexdigest()
            if declared != actual:
                fail(f"{rel_file} sha256 {actual[:12]}… does not match declared "
                     f"{declared[:12] or '(empty)'}…")

        # The other container of the same edition (e.g. the 배포용 HWP next to a
        # current PDF) is approved with it, so it stays pinned to its bytes too.
        for index, alt in enumerate(entry.get("alternate_source_files") or []):
            where = f"current.{key}.alternate_source_files[{index}]"
            alt_rel = alt.get("file") if isinstance(alt, dict) else None
            if not isinstance(alt_rel, str) or not (ROOT / alt_rel).is_file():
                fail(f"{where}.file does not exist: {alt_rel}")
            for field, digest_field in (("file", "file_sha256"), ("extracted_text_file", "extracted_text_sha256")):
                rel = alt.get(field)
                declared = str(alt.get(digest_field) or "").lower()
                if not rel or not declared:
                    continue
                actual = hashlib.sha256((ROOT / rel).read_bytes()).hexdigest()
                if declared != actual:
                    fail(f"{rel} sha256 {actual[:12]}… does not match declared {declared[:12]}…")

        check_derived_texts(key, entry)

    duplicates =[role for role, count in seen_roles.items() if count != 1]
    if duplicates:
        fail(f"duplicate or missing current manual role(s): {', '.join(duplicates)}")

    pending = check_pending_editions(manifest)

    suffix = f" ({pending} pending-review edition(s) also pinned)" if pending else ""
    print(f"[check_source_manuals] OK - current source manuals are registered.{suffix}")


def check_derived_texts(key: str, entry: dict) -> None:
    """A derived text (the owner's HWP→Markdown conversion) is pinned like a
    source file, points at the page map that gives it PDF pages, and must not
    claim a human review it did not get."""
    for index, derived in enumerate(entry.get("derived_texts") or []):
        where = f"current.{key}.derived_texts[{index}]"
        if not isinstance(derived, dict):
            fail(f"{where} must be an object")
        missing = sorted({"id", "file", "file_sha256", "provenance", "verification_status",
                          "page_source_id", "page_map"} - set(derived))
        if missing:
            fail(f"{where} missing required field(s): {', '.join(missing)}")
        path = ROOT / derived["file"]
        if not path.is_file():
            fail(f"{where}.file does not exist: {derived['file']}")
        actual = hashlib.sha256(path.read_bytes()).hexdigest()
        if actual != str(derived["file_sha256"]).lower():
            fail(f"{derived['file']} sha256 {actual[:12]}… does not match declared "
                 f"{str(derived['file_sha256'])[:12]}…")
        status = str(derived["verification_status"])
        if "approved" in status or "not_human_reviewed" not in status:
            fail(f"{where}.verification_status must say it is not human-reviewed and must not claim approval")
        page_map = ROOT / derived["page_map"]
        if not page_map.is_file():
            fail(f"{where}.page_map does not exist: {derived['page_map']}")
        payload = json.loads(page_map.read_text(encoding="utf-8"))
        if payload.get("source_id") != derived["id"] or payload.get("source_sha256") != actual:
            fail(f"{derived['page_map']} was not built from {derived['file']} as pinned; "
                 "run scripts/build_manual_markdown_corpus.py")
        if payload.get("page_source_file") != entry.get("file") or payload.get("page_source_id") != derived["page_source_id"]:
            fail(f"{derived['page_map']} must map onto this edition's PDF {entry.get('file')}")


def check_pending_editions(manifest: dict) -> int:
    """Verify staged, not-yet-approved editions are pinned to their real bytes.

    An officially received edition waits in `pending_review_editions` until a
    human approves its content, because `current` is reserved for approved
    editions. It is not current, but it is committed, so its digest is verified
    here exactly like a current one — otherwise a staged file could be swapped
    underneath the manifest during the review window, which is precisely when
    nobody is watching it.
    """
    entries = manifest.get("pending_review_editions")
    if entries is None:
        return 0
    if not isinstance(entries, list):
        fail("manifest.pending_review_editions must be a list when present")

    for index, entry in enumerate(entries):
        where = f"pending_review_editions[{index}]"
        if not isinstance(entry, dict):
            fail(f"{where} must be an object")

        role = entry.get("role")
        if role not in REQUIRED_ROLES:
            fail(f"{where}.role must be one of {', '.join(REQUIRED_ROLES)}")
        if entry.get("status") != "pending_review":
            fail(f"{where}.status must be 'pending_review'")
        # The whole point of this slot: it must not claim approval.
        if "approved" in str(entry.get("verification_status") or ""):
            fail(f"{where} claims approval; an approved edition belongs in `current`")

        missing = sorted(({"file", "file_sha256", "version", "source_date"}) - set(entry))
        if missing:
            fail(f"{where} missing required field(s): {', '.join(missing)}")

        for field in ("file", "extracted_text_file"):
            rel = entry.get(field)
            if rel is None and field == "extracted_text_file":
                continue
            if not isinstance(rel, str):
                fail(f"{where}.{field} must be a path string")
            path = ROOT / rel
            if not path.is_file():
                fail(f"{where}.{field} does not exist: {rel}")
            digest_field = "file_sha256" if field == "file" else "extracted_text_sha256"
            declared = str(entry.get(digest_field) or "").lower()
            if not declared:
                continue
            actual = hashlib.sha256(path.read_bytes()).hexdigest()
            if declared != actual:
                fail(f"{rel} sha256 {actual[:12]}… does not match declared "
                     f"{declared[:12]}…")

    return len(entries)


if __name__ == "__main__":
    main()
