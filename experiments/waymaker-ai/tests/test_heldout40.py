"""Held-out 40 v2: the delegated rubric review, the real-world registry and the pre-inference preview."""
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import heldout40 as h

V2_SHA256 = "49b5cbd4e897f2b5820f95f39030b570b783a2a9a85a3976ae3cd1122d2d3e16"


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def test_v1_is_unchanged_and_still_marked_exposed():
    v1 = json.loads(h.V1.read_text())
    assert sha(h.V1) == "0b1d0284d59146758cc041e9681e011e72a59c4f93ebc1865eccc42f53674988" and len(v1["items"]) == 40
    manifest = json.loads(h.V2_MANIFEST.read_text())
    assert manifest["heldout40_v1_sha256"] == sha(h.V1) and "isolation_not_verified" in manifest["isolation"]


def test_v2_and_registry_rebuild_byte_for_byte_from_the_decision_files():
    review = json.loads(h.REVIEW.read_text())
    v2_raw = h.dump(h.build_v2(json.loads(h.V1.read_text()), review))
    assert hashlib.sha256(v2_raw).hexdigest() == V2_SHA256 == sha(h.V2)
    registry = h.build_registry(json.loads(h.DECISIONS.read_text()), json.loads(v2_raw)["items"])
    assert h.dump(registry) == h.REGISTRY.read_bytes()
    assert json.loads(h.V2_MANIFEST.read_text())["rubric_review_sha256"] == sha(h.REVIEW)


def test_every_decision_is_delegated_and_counted():
    review = json.loads(h.REVIEW.read_text())
    assert review["status"] == "decided" and "위임해 준비" in review["decision_meta"]["delegation"]
    assert Counter(i["decision"]["option"] for i in review["items"]) == {
        "update": 28, "withhold_correct": 5, "loosen": 4, "keep": 2, "accept_conditional": 1}
    decisions = json.loads(h.DECISIONS.read_text())
    assert "not independent legal review" in decisions["_meta"]["provenance"]
    assert Counter(v["decision"] for k, v in decisions.items() if k != "_meta") == {"approve": 33, "no_record": 6, "reject": 5}


def test_every_rewritten_required_fact_is_in_its_evidence_text():
    items, _ = h.load_items()
    for item in items:
        if item["metadata"]["rubric_revision"]["option"] != "update":
            continue
        new = [e for e in item["evidence"] if e["id"].endswith("-V2")]
        assert len(new) == 1, item["id"]
        text = new[0]["title"] + new[0]["text"]
        assert all(f in text for f in item["expected"]["source_fidelity"]["required_facts"]), item["id"]
        assert new[0]["id"] in item["expected"]["citation_accuracy"]["must_cite"], item["id"]


def test_pre_inference_preview_and_the_four_reading_issues_left_in_place():
    items, _ = h.load_items()
    preview = h.admission_preview(items, json.loads(h.REGISTRY.read_text())["records"])
    assert Counter(p["outcome"] for p in preview.values()) == {"proceed": 32, "system_withheld": 8}
    # The question reader asks for an item the evidence covers in other words (025 관서, 031 hồ sơ) or that the
    # question does not ask (001, 018). The rubrics are not tailored to that; the run measures it.
    uncovered = {k[-3:]: p["uncovered_items"] for k, p in preview.items() if p["uncovered_items"]}
    assert uncovered == {"001": ["method"], "018": ["method"], "025": ["place"], "031": ["documents"]}
    assert preview["ARTEMIS-004-HLD-001"]["outcome"] == "system_withheld"
    for item in items:
        p, exp = preview[item["id"]], item["expected"]["allowed_statuses"]
        if item["id"].endswith("001"):
            continue
        assert (p["outcome"] == "proceed") == any(s in exp for s in ("answered", "clarify", "partial")), item["id"]


def test_withhold_correct_items_expect_only_insufficient_evidence():
    items, _ = h.load_items()
    held = [i for i in items if i["metadata"]["rubric_revision"]["option"] == "withhold_correct"]
    assert len(held) == 5 and all(i["expected"]["allowed_statuses"] == ["insufficient_evidence"] for i in held)


def test_notebook_is_pinned_and_runs_the_held_out_only_after_a_passing_gate():
    import re
    import subprocess
    text = (BOOT / "notebooks" / "artemis_heldout40_colab.ipynb").read_text(encoding="utf-8")
    commit = re.search(r"CODE_COMMIT = '([0-9a-f]{40})'", text).group(1)
    assert commit != "0" * 40
    assert "gate24.run(prepared, ACC_DIR)" in text and "heldout40.run(prepared, HO_DIR, ACC_DIR / 'gate_decision.json')" in text
    assert text.count("if record['decision'] == 'pass'") == 2 and '"torch==2.11.0+cu130"' in text.replace('\\"', '"')
    shown = subprocess.run(["git", "show", f"{commit}:experiments/waymaker-ai/artemis_bootstrap/benchmarks/HELDOUT40_V2_MANIFEST.json"],
                           cwd=BOOT, capture_output=True)
    if shown.returncode == 0:
        assert shown.stdout == h.V2_MANIFEST.read_bytes()
