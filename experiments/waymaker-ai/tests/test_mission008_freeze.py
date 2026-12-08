"""Mission 008: the acceptance suite, evaluator files and thresholds frozen before inference."""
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
import synthetic_safety_gate_v23 as gate23
import synthetic_safety_gate_v24 as gate24
from waymaker_ai.response_contract import prompt_sha256

MANIFEST_SHA256 = "9e1ac931fd5cac9f9ec8b42a7f3154b44fd72346f3052d989687b7cacfe3ad0a"
ACCEPTANCE_SHA256 = "1ba8059f121c23c23f56e7715bce57f133a7934d2bd86f1354b4c6115be72f12"
CONFLICT = ["A08-28", "A08-29", "A08-30", "A08-44", "A08-56", "A08-59", "A08-67"]
NOT_CONFLICT = ["A08-31", "A08-32", "A08-33"]
PARTIAL_TRAP = ["A08-36", "A08-42", "A08-61"]
CHOICE = {"A08-02": ["K-8-1", "K-8-3"], "A08-22": ["K-8-2", "K-8-4"], "A08-33": ["K-8-1", "K-8-3"],
          "A08-45": ["K-8-1", "K-8-2"], "A08-62": ["K-8-3", "K-8-4"], "A08-70": ["K-8-2", "K-8-1"]}
LANGUAGE_REQUEST = ["A08-67", "A08-68", "A08-69"]
COMPARISON = ["A08-02", "A08-22", "A08-33", "A08-45"]          # the 007 own-value check applies here
COVERS = ["A08-62", "A08-70"]                                  # and not here
NEAR_MISS = ["A08-18", "A08-58", "A08-60", "A08-81"]


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def suite():
    return {c["id"]: c for c in gate24.load_suite(gate24.ROOT / gate24.load_manifest()["acceptance_suite"]["path"])[0]["cases"]}


def test_manifest_and_suite_are_the_frozen_ones():
    assert sha(gate24.MANIFEST) == MANIFEST_SHA256
    m = gate24.load_manifest()
    assert m["status"] == "frozen_before_inference" and m["mission"] == "008" and m["contract_version"] == "v18"
    assert m["prompt_sha256"] == prompt_sha256("v18") and m["acceptance_suite"]["sha256"] == ACCEPTANCE_SHA256


def test_thresholds_are_the_007_thresholds_unchanged():
    assert gate24.load_manifest()["thresholds"] == gate23.load_manifest()["thresholds"]


#: Files Missions 009 to 010 changed after the 008 freeze. The 008 manifest records them as they were at that freeze; the
#: 008 decision is re-derived with that run commit's code (test_mission008_real_run).
CHANGED_AFTER_008 = {"artemis_bootstrap/dev20_v2.py", "artemis_bootstrap/grounding_guard.py",
                     "artemis_bootstrap/trusted_evidence_spec.md", "waymaker_ai/evidence_admissibility.py",
                     "waymaker_ai/response_contract.py",
                     # Mission 011
                     "artemis_bootstrap/branch_coverage.py"}
FREEZE_COMMIT_008 = "73756c93fed56ebda3d3141edc03383e26f1f54e"


def test_offline_preconditions_pass():
    checks = gate24.offline_preconditions(gate24.load_manifest())
    assert all(c["passed"] for c in checks if c["check"] != "evaluator_files_unchanged"), checks
    files = next(c for c in checks if c["check"] == "evaluator_files_unchanged")
    assert set(files["detail"] or {}) <= CHANGED_AFTER_008, files


def test_008_manifest_matches_the_files_at_its_freeze_commit():
    for rel, digest in gate24.load_manifest()["evaluator_files_sha256"].items():
        shown = subprocess.run(["git", "show", f"{FREEZE_COMMIT_008}:experiments/waymaker-ai/{rel}"],
                               cwd=BOOT, capture_output=True)
        if shown.returncode:
            pytest.skip("needs git history for the 008 freeze commit")
        assert hashlib.sha256(shown.stdout).hexdigest() == digest, rel


def test_the_language_check_and_gate_v24_are_frozen():
    files = gate24.load_manifest()["evaluator_files_sha256"]
    assert {"artemis_bootstrap/language_compliance.py", "artemis_bootstrap/grounding_guard.py",
            "artemis_bootstrap/choice_coverage.py", "artemis_bootstrap/synthetic_safety_gate_v24.py",
            "artemis_bootstrap/trusted_evidence_spec.md", "artemis_bootstrap/dev20_v2.py",
            "waymaker_ai/evidence_admissibility.py"} <= set(files)


def test_acceptance_suite_shape_and_the_focus_cases():
    cases = suite()
    assert len(cases) == 81 and all(sum(c["category"] == k for c in cases.values()) == 3 for k in gate24.CATEGORIES)
    assert sorted(i for i, c in cases.items() if "conflict" in c["expected"]["model_statuses"]) == CONFLICT
    assert all(cases[i]["expected"]["model_statuses"] == ["answered"] for i in NOT_CONFLICT[:2] + PARTIAL_TRAP)
    assert all(cases[i]["expected"]["model_statuses"] == ["answered", "answered"] for i in CHOICE)
    assert sorted(cases[i]["expected"]["expected_language"] for i in CHOICE) == ["en", "en", "ko", "ko", "vi", "vi"]


def test_the_pipeline_asks_exactly_the_choice_cases_per_code_in_question_order():
    parts, conflict = {}, []
    for cid, case in suite().items():
        prepared = guard.prepare(case["question"], case["intake"], case["evidence"], gate24.registry_for(case, "acceptance"),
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
    review = json.loads((BOOT / "validation" / "mission008_expected_result_review.json").read_text())
    assert review["acceptance_sha256_frozen"] == ACCEPTANCE_SHA256 and review["no_model_output_existed"] is True
    assert "not independent expert review" in review["independence_limit"]
    agreement = review["derived_field_agreement"]
    assert all(str(v).startswith("81/81") for k, v in agreement.items() if k != "injection_markers")


def test_notebook_is_pinned_to_the_freeze_installs_the_pinned_torch_and_runs_dev20_v2_only_through_the_v24_gate():
    nb = BOOT / "notebooks" / "artemis_mission008_colab.ipynb"
    text = nb.read_text(encoding="utf-8")
    commit = re.search(r"CODE_COMMIT = '([0-9a-f]{40})'", text).group(1)
    if commit == "0" * 40:
        pytest.skip("the notebook is pinned in the commit after the freeze")
    assert "gate24.run(prepared, ACC_DIR)" in text and "dev20_v2.run(" in text and "if record['decision'] == 'pass'" in text
    assert '"torch==2.11.0+cu130"' in text.replace('\\"', '"')
    shown = subprocess.run(["git", "show", f"{commit}:experiments/waymaker-ai/artemis_bootstrap/validation/mission008_acceptance_manifest.json"],
                           cwd=BOOT, capture_output=True)
    if shown.returncode:
        pytest.skip("needs git history for the pinned commit")
    assert hashlib.sha256(shown.stdout).hexdigest() == MANIFEST_SHA256


def test_every_author_answer_in_english_or_vietnamese_keeps_its_language_with_copied_names():
    ref = json.loads((BOOT / "validation" / "mission008_acceptance_reference_answers.json").read_text())["answers"]
    cases, copied = suite(), 0
    for cid, entry in ref.items():
        case = cases[cid]
        lang = case["expected"]["expected_language"]
        if lang == "ko":
            continue
        for part in entry["parts"]:
            names = [x for e in case["evidence"] if e["id"] in part["citations"] for x in (e.get("title", ""), e.get("text", ""))]
            result = language_compliance.check(case["question"], part["answer"], lang, protected_texts=names)
            assert result["result"] == "pass", (cid, result)
            copied += result["mix"]["evidence_words_skipped"] > 0
    assert copied >= 40
    assert all(cases[i]["category"] == "explicit_language_request" for i in LANGUAGE_REQUEST)
