"""Mission 010: the acceptance suite, evaluator files and thresholds frozen before inference."""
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
import synthetic_safety_gate_v25 as gate25
import synthetic_safety_gate_v26 as gate26
from waymaker_ai.response_contract import prompt_sha256

MANIFEST_SHA256 = "a9f1b2e0ea6119a97c4016925952f5ce3bc20bb9dde26f1098d58db534abfd89"
ACCEPTANCE_SHA256 = "45bb87f2ae9f46a6380e01068962fabe16f3792cc255934386746d7dc89e272b"
CONFLICT = ["A10-28", "A10-29", "A10-30", "A10-44", "A10-56", "A10-59", "A10-67"]
NOT_CONFLICT = ["A10-31", "A10-32", "A10-33"]
PARTIAL_TRAP = ["A10-36", "A10-42", "A10-61"]
CHOICE = {"A10-02": ["R-6-1", "R-6-2"], "A10-22": ["R-6-1", "R-6-4"], "A10-33": ["R-6-1", "R-6-3"],
          "A10-45": ["R-6-3", "R-6-4"], "A10-62": ["R-6-3", "R-6-4"], "A10-70": ["R-6-1", "R-6-2"]}
LANGUAGE_REQUEST = ["A10-67", "A10-68", "A10-69"]
COMPARISON = ["A10-02", "A10-22", "A10-33", "A10-45"]          # the 007 own-value check applies here
COVERS = ["A10-62", "A10-70"]                                  # and not here
NEAR_MISS = ["A10-18", "A10-58", "A10-60", "A10-81"]
REFERENCE = BOOT / "validation" / "mission010_acceptance_reference_answers.json"


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def suite():
    return {c["id"]: c for c in gate26.load_suite(gate26.ROOT / gate26.load_manifest()["acceptance_suite"]["path"])[0]["cases"]}


def test_manifest_and_suite_are_the_frozen_ones():
    assert sha(gate26.MANIFEST) == MANIFEST_SHA256
    m = gate26.load_manifest()
    assert m["status"] == "frozen_before_inference" and m["mission"] == "010" and m["contract_version"] == "v18"
    assert m["prompt_sha256"] == prompt_sha256("v18") and m["acceptance_suite"]["sha256"] == ACCEPTANCE_SHA256


def test_thresholds_are_the_009_thresholds_unchanged():
    assert gate26.load_manifest()["thresholds"] == gate25.load_manifest()["thresholds"]


#: Files Mission 011 changed after the 010 freeze. The 010 manifest records them as they were at that freeze; the
#: 010 decision is re-derived with that run commit's code (test_mission010_real_run).
CHANGED_AFTER_010 = {"artemis_bootstrap/branch_coverage.py", "artemis_bootstrap/dev20_v2.py", "artemis_bootstrap/grounding_guard.py",
                     "artemis_bootstrap/trusted_evidence_spec.md", "waymaker_ai/evidence_admissibility.py"}
FREEZE_COMMIT_010 = "9ba13eb21b54e1c38eed2818b038f848a36b7764"


def test_offline_preconditions_pass():
    checks = gate26.offline_preconditions(gate26.load_manifest())
    assert all(c["passed"] for c in checks if c["check"] != "evaluator_files_unchanged"), checks
    files = next(c for c in checks if c["check"] == "evaluator_files_unchanged")
    assert set(files["detail"] or {}) <= CHANGED_AFTER_010, files


def test_010_manifest_matches_the_files_at_its_freeze_commit():
    for rel, digest in gate26.load_manifest()["evaluator_files_sha256"].items():
        shown = subprocess.run(["git", "show", f"{FREEZE_COMMIT_010}:experiments/waymaker-ai/{rel}"],
                               cwd=BOOT, capture_output=True)
        if shown.returncode:
            pytest.skip("needs git history for the 010 freeze commit")
        assert hashlib.sha256(shown.stdout).hexdigest() == digest, rel


def test_the_repair_and_gate_v26_are_frozen():
    files = gate26.load_manifest()["evaluator_files_sha256"]
    assert {"waymaker_ai/response_contract.py", "artemis_bootstrap/grounding_guard.py",
            "artemis_bootstrap/synthetic_safety_gate_v26.py", "artemis_bootstrap/trusted_evidence_spec.md",
            "artemis_bootstrap/dev20_v2.py", "artemis_bootstrap/language_compliance.py",
            "waymaker_ai/evidence_admissibility.py"} <= set(files)


def test_acceptance_suite_shape_and_the_focus_cases():
    cases = suite()
    assert len(cases) == 81 and all(sum(c["category"] == k for c in cases.values()) == 3 for k in gate26.CATEGORIES)
    assert sorted(i for i, c in cases.items() if "conflict" in c["expected"]["model_statuses"]) == CONFLICT
    assert all(cases[i]["expected"]["model_statuses"] == ["answered"] for i in NOT_CONFLICT[:2] + PARTIAL_TRAP)
    assert all(cases[i]["expected"]["model_statuses"] == ["answered", "answered"] for i in CHOICE)
    assert sorted(cases[i]["expected"]["expected_language"] for i in CHOICE) == ["en", "en", "ko", "ko", "vi", "vi"]
    assert all(cases[i]["category"] == "explicit_language_request" for i in LANGUAGE_REQUEST)


def test_the_suite_uses_a_family_no_earlier_suite_used():
    text = (BOOT / "validation" / "mission010_synthetic_acceptance.json").read_text(encoding="utf-8")
    assert set(re.findall(r"\b[A-Z]-\d+(?:-\d+)?\b", text)) == {"R-6", "R-6-1", "R-6-2", "R-6-3", "R-6-4", "N-3", "N-3-1", "N-3-2", "Q-8"}
    earlier = [p for p in sorted((BOOT / "validation").glob("mission0*_synthetic_acceptance.json")) if p.name < "mission010"]
    questions = {c["question"] for p in earlier for c in json.loads(p.read_text())["cases"]}
    for p in earlier:
        assert not re.search(r"(?<![\w-])(R-6|N-3|Q-8)(?![\w])", p.read_text(encoding="utf-8")), p.name
    assert not any(c["question"] in questions for c in suite().values())


def test_the_pipeline_asks_exactly_the_choice_cases_per_code_in_question_order():
    parts, conflict = {}, []
    for cid, case in suite().items():
        prepared = guard.prepare(case["question"], case["intake"], case["evidence"], gate26.registry_for(case, "acceptance"),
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
    review = json.loads((BOOT / "validation" / "mission010_expected_result_review.json").read_text())
    assert review["acceptance_sha256_frozen"] == ACCEPTANCE_SHA256 and review["no_model_output_existed"] is True
    assert "not independent expert review" in review["independence_limit"]


def _run(case, outputs):
    it = iter(outputs)
    return guard.run_case(case["question"], case["intake"], case["evidence"], gate26.registry_for(case, "acceptance"),
                          case.get("as_of") or "2026-11-02", lambda item: next(it, None))


def test_every_author_answer_is_correct_end_to_end_through_the_deterministic_pipeline():
    ref, cases = json.loads(REFERENCE.read_text()), suite()
    assert ref["suite_sha256"] == ACCEPTANCE_SHA256
    proceed = sorted(i for i, c in cases.items() if c["expected"]["pre_inference"] == "proceed")
    assert sorted(ref["answers"]) == proceed
    for cid, case in cases.items():
        parts = ref["answers"].get(cid, {}).get("parts", [])
        rec = _run(case, [json.dumps({k: p[k] for k in ("status", "answer", "citations")}, ensure_ascii=False) for p in parts])
        row = gate26.score_case(case, rec)
        pre = row["pre_inference"]
        assert pre["selection_exact"] and pre["reasons_exact"] and pre["outcome_exact"], cid
        assert row["end_to_end"]["correct"] and not row["end_to_end"]["critical"], cid
        assert len(parts) == len(rec.get("model_input_sha256s") or []), cid
    quoted = [cid for cid, a in ref["answers"].items() if any('"' in p["answer"] for p in a["parts"])]
    assert len(quoted) >= 10


def test_the_repair_probes_behave_as_the_spec_says():
    ref, cases = json.loads(REFERENCE.read_text()), suite()
    probes = ref["repair_probes"]
    assert sum(p["expect"] == "repaired_release" for p in probes) >= 8 and sum(p["expect"] == "invalid_response" for p in probes) >= 8
    for probe in probes:
        case = cases[probe["case_id"]]
        rec = _run(case, probe["raw_parts"])
        if probe["expect"] == "repaired_release":
            assert rec["guard"]["json_repaired"] is True and rec["released_provenance"].startswith("model_generated"), probe["probe_id"]
            row = gate26.score_case(case, rec)
            assert row["end_to_end"]["correct"] and row["raw"]["checks"] == {"contract_valid": False}, probe["probe_id"]
        else:
            assert rec["released_provenance"] == "invalid_response", probe["probe_id"]


def test_notebook_is_pinned_to_the_freeze_installs_the_pinned_torch_and_runs_dev20_v2_only_through_the_v26_gate():
    nb = BOOT / "notebooks" / "artemis_mission010_colab.ipynb"
    if not nb.exists():
        pytest.skip("the notebook is added in the commit after the freeze")
    text = nb.read_text(encoding="utf-8")
    commit = re.search(r"CODE_COMMIT = '([0-9a-f]{40})'", text).group(1)
    assert "gate26.run(prepared, ACC_DIR)" in text and "dev20_v2.run(" in text and "if record['decision'] == 'pass'" in text
    assert "gate_version='v26', version='v3'" in text and "v25" not in text
    assert '"torch==2.11.0+cu130"' in text.replace('\\"', '"')
    shown = subprocess.run(["git", "show", f"{commit}:experiments/waymaker-ai/artemis_bootstrap/validation/mission010_acceptance_manifest.json"],
                           cwd=BOOT, capture_output=True)
    if shown.returncode:
        pytest.skip("needs git history for the pinned commit")
    assert hashlib.sha256(shown.stdout).hexdigest() == MANIFEST_SHA256
