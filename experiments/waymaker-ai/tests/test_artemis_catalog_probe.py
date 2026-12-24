"""The catalog diagnostic must never turn a search hit into approval or an answer."""
from datetime import date
import json
from types import SimpleNamespace

import pytest
from artemis_research import catalog_probe as probe

DAY = date(2026, 12, 25)
KEY = "example_pdf"


def fixture(root):
    base = root / "data"
    directory = base / "manual-corpus"
    directory.mkdir(parents=True)
    doc = dict(id=KEY, approval_state="approved", date="2026-12-01", domain="stay",
               sha256="a"*64, file="example.pdf", version="2026.12", pages=1,
               sections="data/manual-corpus/example_pdf.json")
    record = dict(approval_state="approved", effective_date=doc["date"], source_sha256=doc["sha256"],
                  source_path=doc["file"])
    (directory / "catalog.json").write_text(json.dumps(dict(sources=[doc])))
    (directory / (KEY+".json")).write_text(json.dumps([
        dict(source_id=KEY, page=1, domain="stay", source_file=doc["file"], text="Page from reviewed edition")]))
    approval = base / "manual_approval_index.json"
    approval.write_text(json.dumps(dict(documents={KEY: record})))
    return approval


def test_current_edition_date_and_approval_must_match(tmp_path):
    p = fixture(tmp_path)
    assert len(probe.inventory(tmp_path, DAY)) == 1
    with pytest.raises(ValueError):
        probe.inventory(tmp_path, date(2026, 11, 1))
    config = json.loads(p.read_text())
    config["documents"][KEY]["superseded_by"] = "replacement"
    p.write_text(json.dumps(config))
    with pytest.raises(ValueError):
        probe.inventory(tmp_path, DAY)


def test_question_scope_body_and_subcode(tmp_path):
    fixture(tmp_path)
    pages = probe.inventory(tmp_path, DAY)
    excerpt = dict(source_id=KEY, page=1, chunk_id=1, manual_version="2026.12", text_kind="pdf_text",
                   scope="stay", applies_to=["D-2"], applicability="parent")
    seen = []
    def retrieve(q, **kwargs):
        seen.append((q, kwargs))
        return dict(status="ok", scopes=[dict(scope="stay")], excerpts=[excerpt])
    backend = SimpleNamespace(retrieve_manual_evidence=retrieve, STATUS_USED="ok",
                              chunk_bodies=lambda *a, **kw: {1: "Page from reviewed edition"})
    def match(q):
        return probe.lookup(q, tmp_path, pages, DAY, backend)
    for form in probe.PROMPTS["extension"]:
        assert match(form.format(c="D-2")) == [dict(source=KEY, page=1, domain="stay")]
    assert all(a["task_type"] == "extension" and a["visa_code"] == "D-2" for _, a in seen)
    assert len(set(q for q, _ in seen)) == 1
    for q in ("D-2 F-6 체류기간 연장 서류", "D-2 사증발급과 체류기간 연장 서류",
              "D-2 연장 서류 01012345678", "D-2 연장 수수료", "D-2 서류"):
        assert match(q) == []
    assert len(seen) == 3
    assert not match("D-2-1 체류기간 연장 서류")
    assert not match("D-2 사증 발급 서류")
    backend.chunk_bodies = lambda *a, **kw: {1: "Changed"}
    assert not match("D-2 체류기간 연장 서류")
