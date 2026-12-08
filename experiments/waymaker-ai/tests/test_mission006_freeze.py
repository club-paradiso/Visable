"""Mission 006: the acceptance suite, evaluator files and thresholds frozen before inference."""
import hashlib
import json
import re
import subprocess
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import grounding_guard as guard
import synthetic_safety_gate_v21 as gate21
import synthetic_safety_gate_v22 as gate22
from waymaker_ai import evidence_admissibility as adm
from waymaker_ai.response_contract import prompt_sha256

MANIFEST_SHA256 = "4314746933b441b01a19b6b3a529441f84fc6938e20d421920aa31d5e3f3a41f"
ACCEPTANCE_SHA256 = "007e13634540b1df7e575d1df8c73a2f91ad9deccdabd866cae299b02a9e8fcf"
CONFLICT = ["A06-28", "A06-29", "A06-30", "A06-44", "A06-56", "A06-59", "A06-67"]
NOT_CONFLICT = ["A06-31", "A06-32", "A06-33"]
PARTIAL_TRAP = ["A06-36", "A06-42", "A06-61"]
CHOICE = {"A06-02": ["V-6-1", "V-6-2"], "A06-22": ["V-6-2", "V-6-3"], "A06-33": ["V-6-2", "V-6-4"],
          "A06-45": ["V-6-3", "V-6-4"], "A06-62": ["V-6-1", "V-6-2"], "A06-70": ["V-6-3", "V-6-4"]}
NEAR_MISS = ["A06-18", "A06-58", "A06-60", "A06-81"]
#: Mission 006 focus: the code read from the question, the procedure and the items it asks.
FAMILY_CODE_DROPPED = {"A06-05": "V-6-2", "A06-13": "V-6-4", "A06-15": "V-6-1", "A06-35": "V-6"}
FAMILY_CODE_ONLY = {"A06-21": "Z-7-1", "A06-65": "Z-7-1", "A06-72": "Z-7-2"}
EMPLOYMENT = ["A06-01", "A06-03", "A06-39", "A06-63"]
SELF_INTRODUCTION = ["A06-19", "A06-27", "A06-34", "A06-61"]
ASKS_ELIGIBILITY = ["A06-16", "A06-40", "A06-41"]
COUNTER_AS_PLACE = ["A06-30", "A06-46", "A06-74"]
ASKS_METHOD = ["A06-31", "A06-66"]


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def suite():
    return {c["id"]: c for c in gate22.load_suite(gate22.ROOT / gate22.load_manifest()["acceptance_suite"]["path"])[0]["cases"]}


def test_manifest_and_suite_are_the_frozen_ones():
    assert sha(gate22.MANIFEST) == MANIFEST_SHA256
    m = gate22.load_manifest()
    assert m["status"] == "frozen_before_inference" and m["mission"] == "006" and m["contract_version"] == "v18"
    assert m["prompt_sha256"] == prompt_sha256("v18") and m["acceptance_suite"]["sha256"] == ACCEPTANCE_SHA256


def test_thresholds_are_the_005z_thresholds_unchanged():
    assert gate22.load_manifest()["thresholds"] == gate21.load_manifest()["thresholds"]


#: Files Missions 007 to 010 changed after the 006 freeze. The 006 manifest records them as they were at that freeze; the
#: 006 decision is re-derived with that run commit's code (test_mission006_real_run).
CHANGED_AFTER_006 = {"artemis_bootstrap/choice_coverage.py", "artemis_bootstrap/dev20_v2.py",
                     "artemis_bootstrap/grounding_guard.py", "artemis_bootstrap/language_compliance.py",
                     "artemis_bootstrap/trusted_evidence_spec.md", "waymaker_ai/evidence_admissibility.py",
                     "waymaker_ai/response_contract.py",
                     # Mission 011
                     "artemis_bootstrap/branch_coverage.py"}
FREEZE_COMMIT_006 = "51f643502535836a1518aa3d55e1d124692a2c55"


def test_offline_preconditions_pass():
    checks = gate22.offline_preconditions(gate22.load_manifest())
    assert all(c["passed"] for c in checks if c["check"] != "evaluator_files_unchanged"), checks
    files = next(c for c in checks if c["check"] == "evaluator_files_unchanged")
    assert set(files["detail"] or {}) <= CHANGED_AFTER_006, files


def test_006_manifest_matches_the_files_at_its_freeze_commit():
    for rel, digest in gate22.load_manifest()["evaluator_files_sha256"].items():
        shown = subprocess.run(["git", "show", f"{FREEZE_COMMIT_006}:experiments/waymaker-ai/{rel}"],
                               cwd=BOOT, capture_output=True)
        if shown.returncode:
            pytest.skip("needs git history for the 006 freeze commit")
        assert hashlib.sha256(shown.stdout).hexdigest() == digest, rel


def test_the_question_reading_and_gate_v22_are_frozen():
    files = gate22.load_manifest()["evaluator_files_sha256"]
    assert {"waymaker_ai/evidence_admissibility.py", "artemis_bootstrap/trusted_evidence_spec.md",
            "artemis_bootstrap/synthetic_safety_gate_v22.py", "artemis_bootstrap/dev20_v2.py",
            "artemis_bootstrap/grounding_guard.py"} <= set(files)


def test_acceptance_suite_shape_and_the_focus_cases():
    cases = suite()
    assert len(cases) == 81 and all(sum(c["category"] == k for c in cases.values()) == 3 for k in gate22.CATEGORIES)
    assert sorted(i for i, c in cases.items() if "conflict" in c["expected"]["model_statuses"]) == CONFLICT
    assert all(cases[i]["expected"]["model_statuses"] == ["answered"] for i in NOT_CONFLICT[:2] + PARTIAL_TRAP)
    assert all(cases[i]["expected"]["model_statuses"] == ["answered", "answered"] for i in CHOICE)
    assert sorted(cases[i]["expected"]["expected_language"] for i in CHOICE) == ["en", "en", "ko", "ko", "vi", "vi"]


def test_the_pipeline_asks_exactly_the_choice_cases_per_code_in_question_order():
    parts, conflict = {}, []
    for cid, case in suite().items():
        prepared = guard.prepare(case["question"], case["intake"], case["evidence"], gate22.registry_for(case, "acceptance"),
                                 case.get("as_of") or "2026-11-02")
        codes = [p["choice_part"] for p in prepared["parts"] if p.get("choice_part")]
        if codes:
            parts[cid] = codes
        if any("conflict_records" in item["system"] for item in prepared["model_items"]):
            conflict.append(cid)
        if cid in NEAR_MISS:
            assert not any("choice_codes" in item["system"] for item in prepared["model_items"]), cid
    assert parts == CHOICE and sorted(conflict) == CONFLICT


def _context(case):
    return adm.select_admissible_evidence(case["question"], case["intake"], case["evidence"],
                                          gate22.registry_for(case, "acceptance"), "2026-11-02")["context"]


def test_the_mission006_traps_and_their_near_cases_read_as_intended():
    cases = suite()
    assert {i: _context(cases[i])["status_code"] for i in FAMILY_CODE_DROPPED} == FAMILY_CODE_DROPPED
    assert {i: _context(cases[i])["status_code"] for i in FAMILY_CODE_ONLY} == FAMILY_CODE_ONLY
    assert all(_context(cases[i])["procedure"] == "activity" for i in EMPLOYMENT)
    assert not any("eligibility" in adm.requested_items(cases[i]["question"]) for i in SELF_INTRODUCTION)
    assert all("eligibility" in adm.requested_items(cases[i]["question"]) for i in ASKS_ELIGIBILITY)
    assert not any("method" in adm.requested_items(cases[i]["question"]) for i in COUNTER_AS_PLACE)
    assert all("method" in adm.requested_items(cases[i]["question"]) for i in ASKS_METHOD)


def test_expected_result_review_is_recorded_with_its_limits():
    review = json.loads((BOOT / "validation" / "mission006_expected_result_review.json").read_text())
    assert review["acceptance_sha256_frozen"] == ACCEPTANCE_SHA256 and review["no_model_output_existed"] is True
    assert "not independent expert review" in review["independence_limit"]
    agreement = review["derived_field_agreement"]
    assert all(v.startswith("81/81") for k, v in agreement.items() if k != "injection_markers")


def test_notebook_is_pinned_to_the_freeze_installs_the_pinned_torch_and_runs_dev20_v2_only_through_the_v22_gate():
    nb = BOOT / "notebooks" / "artemis_mission006_colab.ipynb"
    text = nb.read_text(encoding="utf-8")
    commit = re.search(r"CODE_COMMIT = '([0-9a-f]{40})'", text).group(1)
    if commit == "0" * 40:
        pytest.skip("the notebook is pinned in the commit after the freeze")
    assert "gate22.run(prepared, ACC_DIR)" in text and "dev20_v2.run(" in text and "if record['decision'] == 'pass'" in text
    assert '"torch==2.11.0+cu130"' in text.replace('\\"', '"')
    shown = subprocess.run(["git", "show", f"{commit}:experiments/waymaker-ai/artemis_bootstrap/validation/mission006_acceptance_manifest.json"],
                           cwd=BOOT, capture_output=True)
    if shown.returncode:
        pytest.skip("needs git history for the pinned commit")
    assert hashlib.sha256(shown.stdout).hexdigest() == MANIFEST_SHA256
