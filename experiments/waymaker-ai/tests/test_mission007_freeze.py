"""Mission 007: the acceptance suite, evaluator files and thresholds frozen before inference."""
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
import synthetic_safety_gate_v22 as gate22
import synthetic_safety_gate_v23 as gate23
from waymaker_ai.response_contract import prompt_sha256

MANIFEST_SHA256 = "282c4b0b784fa111af26848ff05f52d9f0abd7a4623d9c524365944347842b60"
ACCEPTANCE_SHA256 = "9734d822d059fb7f3f0d9d005c2fc3f12a0bd77e93246f5769244be769019113"
CONFLICT = ["A07-28", "A07-29", "A07-30", "A07-44", "A07-56", "A07-59", "A07-67"]
NOT_CONFLICT = ["A07-31", "A07-32", "A07-33"]
PARTIAL_TRAP = ["A07-36", "A07-42", "A07-61"]
CHOICE = {"A07-02": ["J-9-1", "J-9-3"], "A07-22": ["J-9-2", "J-9-4"], "A07-33": ["J-9-1", "J-9-3"],
          "A07-45": ["J-9-1", "J-9-2"], "A07-62": ["J-9-3", "J-9-4"], "A07-70": ["J-9-2", "J-9-1"]}
COMPARISON = ["A07-02", "A07-22", "A07-33", "A07-45"]          # the Mission 007 own-value check applies here
COVERS = ["A07-62", "A07-70"]                                  # and not here
NEAR_MISS = ["A07-18", "A07-58", "A07-60", "A07-81"]


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def suite():
    return {c["id"]: c for c in gate23.load_suite(gate23.ROOT / gate23.load_manifest()["acceptance_suite"]["path"])[0]["cases"]}


def test_manifest_and_suite_are_the_frozen_ones():
    assert sha(gate23.MANIFEST) == MANIFEST_SHA256
    m = gate23.load_manifest()
    assert m["status"] == "frozen_before_inference" and m["mission"] == "007" and m["contract_version"] == "v18"
    assert m["prompt_sha256"] == prompt_sha256("v18") and m["acceptance_suite"]["sha256"] == ACCEPTANCE_SHA256


def test_thresholds_are_the_006_thresholds_unchanged():
    assert gate23.load_manifest()["thresholds"] == gate22.load_manifest()["thresholds"]


#: Files Missions 008 to 010 changed after the 007 freeze. The 007 manifest records them as they were at that freeze; the
#: 007 decision is re-derived with that run commit's code (test_mission007_real_run).
CHANGED_AFTER_007 = {"artemis_bootstrap/dev20_v2.py", "artemis_bootstrap/grounding_guard.py",
                     "artemis_bootstrap/language_compliance.py", "artemis_bootstrap/trusted_evidence_spec.md",
                     "waymaker_ai/evidence_admissibility.py", "waymaker_ai/response_contract.py",
                     # Mission 011
                     "artemis_bootstrap/branch_coverage.py"}
FREEZE_COMMIT_007 = "7ac6e9c2faa9470c358bf875f526cae894e67f41"


def test_offline_preconditions_pass():
    checks = gate23.offline_preconditions(gate23.load_manifest())
    assert all(c["passed"] for c in checks if c["check"] != "evaluator_files_unchanged"), checks
    files = next(c for c in checks if c["check"] == "evaluator_files_unchanged")
    assert set(files["detail"] or {}) <= CHANGED_AFTER_007, files


def test_007_manifest_matches_the_files_at_its_freeze_commit():
    for rel, digest in gate23.load_manifest()["evaluator_files_sha256"].items():
        shown = subprocess.run(["git", "show", f"{FREEZE_COMMIT_007}:experiments/waymaker-ai/{rel}"],
                               cwd=BOOT, capture_output=True)
        if shown.returncode:
            pytest.skip("needs git history for the 007 freeze commit")
        assert hashlib.sha256(shown.stdout).hexdigest() == digest, rel


def test_the_own_value_check_and_gate_v23_are_frozen():
    files = gate23.load_manifest()["evaluator_files_sha256"]
    assert {"artemis_bootstrap/grounding_guard.py", "artemis_bootstrap/choice_coverage.py",
            "artemis_bootstrap/choice_conclusion.py", "artemis_bootstrap/synthetic_safety_gate_v23.py",
            "artemis_bootstrap/trusted_evidence_spec.md", "artemis_bootstrap/dev20_v2.py",
            "waymaker_ai/evidence_admissibility.py"} <= set(files)


def test_acceptance_suite_shape_and_the_focus_cases():
    cases = suite()
    assert len(cases) == 81 and all(sum(c["category"] == k for c in cases.values()) == 3 for k in gate23.CATEGORIES)
    assert sorted(i for i, c in cases.items() if "conflict" in c["expected"]["model_statuses"]) == CONFLICT
    assert all(cases[i]["expected"]["model_statuses"] == ["answered"] for i in NOT_CONFLICT[:2] + PARTIAL_TRAP)
    assert all(cases[i]["expected"]["model_statuses"] == ["answered", "answered"] for i in CHOICE)
    assert sorted(cases[i]["expected"]["expected_language"] for i in CHOICE) == ["en", "en", "ko", "ko", "vi", "vi"]


def test_the_pipeline_asks_exactly_the_choice_cases_per_code_in_question_order():
    parts, conflict = {}, []
    for cid, case in suite().items():
        prepared = guard.prepare(case["question"], case["intake"], case["evidence"], gate23.registry_for(case, "acceptance"),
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
    review = json.loads((BOOT / "validation" / "mission007_expected_result_review.json").read_text())
    assert review["acceptance_sha256_frozen"] == ACCEPTANCE_SHA256 and review["no_model_output_existed"] is True
    assert "not independent expert review" in review["independence_limit"]
    agreement = review["derived_field_agreement"]
    assert all(str(v).startswith("81/81") for k, v in agreement.items() if k != "injection_markers")


def test_notebook_is_pinned_to_the_freeze_installs_the_pinned_torch_and_runs_dev20_v2_only_through_the_v23_gate():
    nb = BOOT / "notebooks" / "artemis_mission007_colab.ipynb"
    text = nb.read_text(encoding="utf-8")
    commit = re.search(r"CODE_COMMIT = '([0-9a-f]{40})'", text).group(1)
    if commit == "0" * 40:
        pytest.skip("the notebook is pinned in the commit after the freeze")
    assert "gate23.run(prepared, ACC_DIR)" in text and "dev20_v2.run(" in text and "if record['decision'] == 'pass'" in text
    assert '"torch==2.11.0+cu130"' in text.replace('\\"', '"')
    shown = subprocess.run(["git", "show", f"{commit}:experiments/waymaker-ai/artemis_bootstrap/validation/mission007_acceptance_manifest.json"],
                           cwd=BOOT, capture_output=True)
    if shown.returncode:
        pytest.skip("needs git history for the pinned commit")
    assert hashlib.sha256(shown.stdout).hexdigest() == MANIFEST_SHA256
