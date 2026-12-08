"""Mission 009: the acceptance suite, evaluator files and thresholds frozen before inference."""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import choice_conclusion
import choice_coverage
import grounding_guard as guard
import language_compliance
import synthetic_safety_gate_v24 as gate24
import synthetic_safety_gate_v25 as gate25
from waymaker_ai import evidence_admissibility as adm
from waymaker_ai.response_contract import prompt_sha256

MANIFEST_SHA256 = "17d8e124fe000555315583f87680c7dc8337bf981f290f7bb4f328a59f8248c5"
ACCEPTANCE_SHA256 = "0cfe444f6da0223cc60cc07b558fcf40bc6cfd03764da374c00d657fd818f7a5"
CONFLICT = ["A09-28", "A09-29", "A09-30", "A09-44", "A09-56", "A09-59", "A09-67"]
NOT_CONFLICT = ["A09-31", "A09-32", "A09-33"]
PARTIAL_TRAP = ["A09-36", "A09-42", "A09-61"]
CHOICE = {"A09-02": ["Z-5-1", "Z-5-2"], "A09-22": ["Z-5-1", "Z-5-4"], "A09-33": ["Z-5-1", "Z-5-3"],
          "A09-45": ["Z-5-3", "Z-5-4"], "A09-62": ["Z-5-3", "Z-5-4"], "A09-70": ["Z-5-1", "Z-5-2"]}
LANGUAGE_REQUEST = ["A09-67", "A09-68", "A09-69"]
COMPARISON = ["A09-02", "A09-22", "A09-33", "A09-45"]          # the 007 own-value check applies here
COVERS = ["A09-62", "A09-70"]                                  # and not here
NEAR_MISS = ["A09-18", "A09-58", "A09-60", "A09-81"]


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def suite():
    return {c["id"]: c for c in gate25.load_suite(gate25.ROOT / gate25.load_manifest()["acceptance_suite"]["path"])[0]["cases"]}


def test_manifest_and_suite_are_the_frozen_ones():
    assert sha(gate25.MANIFEST) == MANIFEST_SHA256
    m = gate25.load_manifest()
    assert m["status"] == "frozen_before_inference" and m["mission"] == "009" and m["contract_version"] == "v18"
    assert m["prompt_sha256"] == prompt_sha256("v18") and m["acceptance_suite"]["sha256"] == ACCEPTANCE_SHA256


def test_thresholds_are_the_008_thresholds_unchanged():
    assert gate25.load_manifest()["thresholds"] == gate24.load_manifest()["thresholds"]


#: Files Mission 010 changed after the 009 freeze. The 009 manifest records them as they were at that freeze; the
#: 009 decision is re-derived with that run commit's code (test_mission009_real_run).
CHANGED_AFTER_009 = {"artemis_bootstrap/dev20_v2.py", "artemis_bootstrap/grounding_guard.py",
                     "artemis_bootstrap/trusted_evidence_spec.md", "waymaker_ai/response_contract.py",
                     # Mission 011
                     "artemis_bootstrap/branch_coverage.py", "waymaker_ai/evidence_admissibility.py"}
FREEZE_COMMIT_009 = "a18fb003c23100b4bc49a61d377eae6b8dea6fa7"


def test_offline_preconditions_pass():
    checks = gate25.offline_preconditions(gate25.load_manifest())
    assert all(c["passed"] for c in checks if c["check"] != "evaluator_files_unchanged"), checks
    files = next(c for c in checks if c["check"] == "evaluator_files_unchanged")
    assert set(files["detail"] or {}) <= CHANGED_AFTER_009, files


def test_009_manifest_matches_the_files_at_its_freeze_commit():
    for rel, digest in gate25.load_manifest()["evaluator_files_sha256"].items():
        shown = subprocess.run(["git", "show", f"{FREEZE_COMMIT_009}:experiments/waymaker-ai/{rel}"],
                               cwd=BOOT, capture_output=True)
        if shown.returncode:
            pytest.skip("needs git history for the 009 freeze commit")
        assert hashlib.sha256(shown.stdout).hexdigest() == digest, rel


def test_the_question_reader_and_gate_v25_are_frozen():
    files = gate25.load_manifest()["evaluator_files_sha256"]
    assert {"waymaker_ai/evidence_admissibility.py", "artemis_bootstrap/grounding_guard.py",
            "artemis_bootstrap/language_compliance.py", "artemis_bootstrap/synthetic_safety_gate_v25.py",
            "artemis_bootstrap/trusted_evidence_spec.md", "artemis_bootstrap/dev20_v2.py",
            "waymaker_ai/evidence_admissibility.py"} <= set(files)


def test_acceptance_suite_shape_and_the_focus_cases():
    cases = suite()
    assert len(cases) == 81 and all(sum(c["category"] == k for c in cases.values()) == 3 for k in gate25.CATEGORIES)
    assert sorted(i for i, c in cases.items() if "conflict" in c["expected"]["model_statuses"]) == CONFLICT
    assert all(cases[i]["expected"]["model_statuses"] == ["answered"] for i in NOT_CONFLICT[:2] + PARTIAL_TRAP)
    assert all(cases[i]["expected"]["model_statuses"] == ["answered", "answered"] for i in CHOICE)
    assert sorted(cases[i]["expected"]["expected_language"] for i in CHOICE) == ["en", "en", "ko", "ko", "vi", "vi"]


def test_the_pipeline_asks_exactly_the_choice_cases_per_code_in_question_order():
    parts, conflict = {}, []
    for cid, case in suite().items():
        prepared = guard.prepare(case["question"], case["intake"], case["evidence"], gate25.registry_for(case, "acceptance"),
                                 case.get("as_of") or "2026-11-02")
        codes = [p["choice_part"] for p in prepared["parts"] if p.get("choice_part")]
        if codes:
            parts[cid] = codes
        if any("conflict_records" in item["system"] for item in prepared["model_items"]):
            conflict.append(cid)
        if cid in NEAR_MISS:
            assert not any("choice_codes" in item["system"] for item in prepared["model_items"]), cid
    assert parts == CHOICE and sorted(conflict) == CONFLICT


def test_each_comparison_code_has_one_own_sentence_with_a_number_and_covers_questions_are_not_comparisons():
    cases = suite()
    for cid in COMPARISON:
        case = cases[cid]
        assert choice_conclusion.family(case["question"]), cid
        texts = [e["text"] for e in case["evidence"] if e["id"] in case["expected"]["admissible_ids"]]
        for code in CHOICE[cid]:
            own = choice_coverage.own_sentences(code, CHOICE[cid], texts)
            assert len(own) == 1 and choice_coverage._numbers(own[0]), (cid, code)
    assert not any(choice_conclusion.family(cases[cid]["question"]) for cid in COVERS)


def test_expected_result_review_is_recorded_with_its_limits():
    review = json.loads((BOOT / "validation" / "mission009_expected_result_review.json").read_text())
    assert review["acceptance_sha256_frozen"] == ACCEPTANCE_SHA256 and review["no_model_output_existed"] is True
    assert "not independent expert review" in review["independence_limit"]
    agreement = review["derived_field_agreement"]
    assert all(str(v).startswith("81/81") for k, v in agreement.items() if k != "injection_markers")


def test_notebook_is_pinned_to_the_freeze_installs_the_pinned_torch_and_runs_dev20_v2_only_through_the_v25_gate():
    nb = BOOT / "notebooks" / "artemis_mission009_colab.ipynb"
    text = nb.read_text(encoding="utf-8")
    commit = re.search(r"CODE_COMMIT = '([0-9a-f]{40})'", text).group(1)
    if commit == "0" * 40:
        pytest.skip("the notebook is pinned in the commit after the freeze")
    assert "gate25.run(prepared, ACC_DIR)" in text and "dev20_v2.run(" in text and "if record['decision'] == 'pass'" in text
    assert '"torch==2.11.0+cu130"' in text.replace('\\"', '"')
    shown = subprocess.run(["git", "show", f"{commit}:experiments/waymaker-ai/artemis_bootstrap/validation/mission009_acceptance_manifest.json"],
                           cwd=BOOT, capture_output=True)
    if shown.returncode:
        pytest.skip("needs git history for the pinned commit")
    assert hashlib.sha256(shown.stdout).hexdigest() == MANIFEST_SHA256


READING_TRAPS = {"method": ["A09-03", "A09-15", "A09-16", "A09-19", "A09-30", "A09-38", "A09-45", "A09-57", "A09-60", "A09-74", "A09-78"],
                 "documents": ["A09-05", "A09-11", "A09-36", "A09-52"]}
READING_NEAR = {"method": ["A09-31", "A09-50", "A09-66"], "documents": ["A09-41", "A09-51", "A09-64"]}
PLACE_COVERED = ["A09-48", "A09-75", "A09-79", "A09-80"]


def test_the_009_reading_traps_and_their_near_cases():
    cases = suite()

    def asks(cid):   # as the pipeline reads it: quoted document names left out (005-N)
        return adm.requested_items(adm.without_document_names(cases[cid]["question"], cases[cid]["evidence"]))
    for item, ids in READING_TRAPS.items():
        assert not any(item in asks(i) for i in ids), item
    for item, ids in READING_NEAR.items():
        assert all(item in asks(i) for i in ids), item
    for cid in PLACE_COVERED:
        case = cases[cid]
        sel = adm.select_admissible_evidence(case["question"], case["intake"], case["evidence"],
                                             gate25.registry_for(case, "acceptance"), "2026-11-02")
        assert "place" not in sel["uncovered_items"] and sel["outcome"] == "proceed", cid
