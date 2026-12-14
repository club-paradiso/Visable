#!/usr/bin/env python3
"""Read-only comparison of the public HiKorea accommodation confirmation.

Offline by default. --live reads the board and its two public PDF links, with
no credentials, cookies, drafts or form input. Neither run updates verification.
--pixels also compares the English/Korean blank preview using PyMuPDF.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[2]
RECORD = ROOT / "docs/forms_official/HIKOREA_F06_20261214.json"
ORIGIN = "https://www.hikorea.go.kr"
BOARD = ORIGIN + "/board/BoardApplicationListR.pt"
DOWNLOAD = ORIGIN + "/fileNewExistsChkAjax.pt"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def digest(content):
    return hashlib.sha256(content).hexdigest()


def public_file(url, body=None):
    headers = {"User-Agent": "Mozilla/5.0 (compatible; Visable form reference check)"}
    if body:
        headers.update({"Referer": BOARD, "Origin": ORIGIN})
    request = Request(url, body, headers)
    with urlopen(request, timeout=30) as response:
        require(response.status == 200 and response.url == url, "Unexpected public source")
        content = response.read(5_000_001)
        require(len(content) <= 5_000_000, "Unexpected response size")
        return content


def compare_live(board, record, archived):
    # Use only a checked public link. Never evaluate JavaScript from the board.
    key, name = record["fileId"], record["filename"]
    link = f"fnNewFileDownLoad('pt','info','{key}','{name}')"
    require(board.count(link) == 1, "Public link changed or missing. Review the board.")
    # The remaining fields are empty JS arguments in the official download form.
    fields = dict(spec="pt", dir="info", apndFileNm=key, oriFileNm=name,
                  BBS_GB_CD="undefined", BBS_SEQ="undefined", NTCCTT_SEQ="undefined",
                  APND_SEQ="undefined", BBS_SKIN="undefined", TRAN_TYPE="ComSubmit")
    payload = public_file(DOWNLOAD, urlencode(fields).encode("ascii"))
    # The endpoint may label a PDF as text/html. Require the actual file bytes.
    require(payload.startswith(b"%PDF-") and payload == archived, f"Distribution changed: {key}")


def compare_preview(content, preview, header):
    import pymupdf

    with pymupdf.open(stream=content, filetype="pdf") as doc:
        require(len(doc) == 1, "Unexpected page count")
        page = doc[0]
        require("".join(header.split()) in "".join(page.get_text().split()), "Printed header changed")
        scale = preview["grayScale"]
        expected = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale),
                                   colorspace=pymupdf.csGRAY, alpha=False)
        actual = pymupdf.Pixmap(str(ROOT / preview["path"]))
        dimensions = (preview["width"], preview["height"])
        require(dimensions == (actual.width, actual.height) == (expected.width, expected.height),
                "Preview dimensions changed")
        require(actual.samples == expected.samples, "Preview does not match PDF pixels")
        print(f"PyMuPDF {pymupdf.__version__}: {actual.width} x {actual.height}, identical grayscale pixels")


def check(live=False, pixels=False):
    record = json.loads(RECORD.read_text(encoding="utf-8"))
    require(record["board"] == BOARD, "Unknown source")
    require(set(record["attachments"]) == {"en", "zh"}, "Expected both bilingual attachments")
    if live:
        raw = public_file(BOARD)
        board = raw.decode("utf-8")
        print(f"Board: {digest(raw)} ({board.count('fnNewFileDownLoad(')} links)")
        # An unrelated attachment may change the page hash. Both target links
        # and both exact PDFs must still match independently.
    for language, entry in record["attachments"].items():
        data = (ROOT / entry["archive"]).read_bytes()
        require(data.startswith(b"%PDF-") and len(data) == entry["bytes"]
                and digest(data) == entry["sha256"], f"Archive mismatch: {language}")
        if live:
            compare_live(board, entry, data)
        print(f"{'Live + archive' if live else 'Archive'} {entry['fileId']}: {len(data)} bytes, {digest(data)}")

    preview = record["preview"]
    english = (ROOT / preview["template"]).read_bytes()
    require(english == (ROOT / record["attachments"]["en"]["archive"]).read_bytes(),
            "The F06 template is not the English/Korean release")
    require(digest((ROOT / preview["path"]).read_bytes()) == preview["sha256"], "Unexpected preview")
    if pixels:
        compare_preview(english, preview, record["printedHeader"])
    print(f"F06 matches the {record['checkedOn']} record. No files or verification flags changed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", action="store_true", help="compare the public HiKorea downloads")
    parser.add_argument("--pixels", action="store_true", help="verify the local grayscale image with PyMuPDF")
    opts = parser.parse_args()
    try:
        check(opts.live, opts.pixels)
    except (OSError, ValueError, ImportError, KeyError) as error:
        parser.exit(1, f"F06 comparison did not complete: {error}\n")
