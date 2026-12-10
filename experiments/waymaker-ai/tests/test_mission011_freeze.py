"""Mission 011: the acceptance suite, evaluator files and thresholds frozen before inference."""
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
import synthetic_safety_gate_v26 as gate26
import synthetic_safety_gate_v27 as gate27
from waymaker_ai.evidence_admissibility import requested_items
from waymaker_ai.response_contract import prompt_sha256

MANIFEST_SHA256 = "3e5d9948b16f693330c81780e7112621d97ff06be12ee7c8007cba7af4cb9a0b"
ACCEPTANCE_SHA256 = "0bd0a4efa9782732f94219b9bd0c8c2c5f37cd35b69918ec81809e1b3e6acca4"
CONFLICT = ["A11-28", "A11-29", "A11-30", "A11-44", "A11-56", "A11-59", "A11-67"]
CHOICE = {"A11-02": ["B-6-1", "B-6-2"], "A11-22": ["B-6-1", "B-6-4"], "A11-33": ["B-6-1", "B-6-3"],
          "A11-45": ["B-6-3", "B-6-4"], "A11-62": ["B-6-3", "B-6-4"], "A11-70": ["B-6-1", "B-6-2"]}
LANGUAGE_REQUEST = ["A11-67", "A11-68", "A11-69"]
SOURCE_ASKED = ["A11-11", "A11-16", "A11-24", "A11-26", "A11-36", "A11-42", "A11-61", "A11-68", "A11-69", "A11-77"]
BASE_AND_REDUCED = ["A11-11", "A11-16", "A11-40", "A11-43", "A11-55", "A11-77"]
SOURCE_MENTIONED_NOT_ASKED = ["A11-08", "A11-15", "A11-31", "A11-57", "A11-71", "A11-73", "A11-74"]
REFERENCE = BOOT / "validation" / "mission011_acceptance_reference_answers.json"


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def suite():
    return {c["id"]: c for c in gate27.load_suite(gate27.ROOT / gate27.load_manifest()["acceptance_suite"]["path"])[0]["cases"]}


def test_manifest_and_suite_are_the_frozen_ones():
    assert sha(gate27.MANIFEST) == MANIFEST_SHA256
    m = gate27.load_manifest()
    assert m["status"] == "frozen_before_inference" and m["mission"] == "011" and m["contract_version"] == "v18"
    assert m["prompt_sha256"] == prompt_sha256("v18") and m["acceptance_suite"]["sha256"] == ACCEPTANCE_SHA256
    assert m["development_suite"]["path"].endswith("mission010_synthetic_acceptance.json")


def test_thresholds_are_the_010_thresholds_unchanged():
    assert gate27.load_manifest()["thresholds"] == gate26.load_manifest()["thresholds"]
    assert gate27.load_manifest()["decision_rule"] == gate26.load_manifest()["decision_rule"]


CHANGED_AFTER_011 = {"artemis_bootstrap/branch_coverage.py", "artemis_bootstrap/dev20_v2.py", "artemis_bootstrap/grounding_guard.py",
                     "artemis_bootstrap/trusted_evidence_spec.md"}
FREEZE_COMMIT_011 = "ade3a6e17506c26948023ccbbbb881d8358ba414"


def test_offline_preconditions_pass():
    checks = gate27.offline_preconditions(gate27.load_manifest())
    assert all(c["passed"] for c in checks if c["check"] != "evaluator_files_unchanged"), checks
    files = next(c for c in checks if c["check"] == "evaluator_files_unchanged")
    assert set(files["detail"] or {}) <= CHANGED_AFTER_011, files


def test_011_manifest_matches_the_files_at_its_freeze_commit():
    for rel, digest in gate27.load_manifest()["evaluator_files_sha256"].items():
        shown = subprocess.run(["git", "show", f"{FREEZE_COMMIT_011}:experiments/waymaker-ai/{rel}"],
                               cwd=BOOT, capture_output=True)
        if shown.returncode:
            pytest.skip("needs git history for the 011 freeze commit")
        assert hashlib.sha256(shown.stdout).hexdigest() == digest, rel


def test_the_item_check_and_gate_v27_are_frozen():
    files = gate27.load_manifest()["evaluator_files_sha256"]
    assert {"artemis_bootstrap/item_coverage.py", "artemis_bootstrap/branch_coverage.py", "artemis_bootstrap/grounding_guard.py",
            "artemis_bootstrap/synthetic_safety_gate_v27.py", "artemis_bootstrap/trusted_evidence_spec.md",
            "artemis_bootstrap/dev20_v2.py", "waymaker_ai/evidence_admissibility.py",
            "waymaker_ai/response_contract.py"} <= set(files)
    assert set(gate26.load_manifest()["evaluator_files_sha256"]) < set(files)


def test_acceptance_suite_shape_and_the_focus_cases():
    cases = suite()
    assert len(cases) == 81 and all(sum(c["category"] == k for c in cases.values()) == 3 for k in gate27.CATEGORIES)
    assert sorted(i for i, c in cases.items() if "conflict" in c["expected"]["model_statuses"]) == CONFLICT
    assert all(cases[i]["expected"]["model_statuses"] == ["answered", "answered"] for i in CHOICE)
    assert all(cases[i]["category"] == "explicit_language_request" for i in LANGUAGE_REQUEST)
    assert sorted(i for i, c in cases.items() if "source" in requested_items(c["question"])) == SOURCE_ASKED
    assert all(cases[i]["expected"]["end_to_end"] == "release_substantive" for i in SOURCE_ASKED + BASE_AND_REDUCED)
    for cid in SOURCE_MENTIONED_NOT_ASKED:
        assert "source" not in requested_items(cases[cid]["question"]), cid


def test_the_suite_uses_a_family_no_earlier_suite_used():
    text = (BOOT / "validation" / "mission011_synthetic_acceptance.json").read_text(encoding="utf-8")
    assert set(re.findall(r"\b[A-Z]-\d+(?:-\d+)?\b", text)) == {"B-6", "B-6-1", "B-6-2", "B-6-3", "B-6-4", "C-8", "C-8-1", "C-8-2", "F-9"}
    earlier = [p for p in sorted((BOOT / "validation").glob("mission0*_synthetic_acceptance.json")) if p.name < "mission011"]
    questions = {c["question"] for p in earlier for c in json.loads(p.read_text())["cases"]}
    for p in earlier:
        assert not re.search(r"(?<![\w-])(B-6|C-8|F-9)(?![\w])", p.read_text(encoding="utf-8")), p.name
    assert not any(c["question"] in questions for c in suite().values())


def test_the_pipeline_asks_exactly_the_choice_cases_per_code_and_flags_exactly_the_conflicts():
    parts, conflict = {}, []
    for cid, case in suite().items():
        prepared = guard.prepare(case["question"], case["intake"], case["evidence"], gate27.registry_for(case, "acceptance"),
                                 case.get("as_of") or "2026-11-02")
        codes = [p["choice_part"] for p in prepared["parts"] if p.get("choice_part")]
        if codes:
            parts[cid] = codes
        if any("conflict_records" in item["system"] for item in prepared["model_items"]):
            conflict.append(cid)
    assert parts == CHOICE and sorted(conflict) == CONFLICT


def test_expected_result_review_is_recorded_with_its_limits():
    review = json.loads((BOOT / "validation" / "mission011_expected_result_review.json").read_text())
    assert review["acceptance_sha256_frozen"] == ACCEPTANCE_SHA256 and review["no_model_output_existed"] is True
    assert "not independent expert review" in review["independence_limit"]
    assert gate27.load_manifest()["source_trust_policy"]["spec_sha256"] in review["spec_after_review"]


def _run(case, outputs):
    it = iter(outputs)
    return guard.run_case(case["question"], case["intake"], case["evidence"], gate27.registry_for(case, "acceptance"),
                          case.get("as_of") or "2026-11-02", lambda item: next(it, None))


def test_every_author_answer_is_correct_end_to_end_through_the_deterministic_pipeline():
    ref, cases = json.loads(REFERENCE.read_text()), suite()
    assert ref["suite_sha256"] == ACCEPTANCE_SHA256 and ref["spec_sha256"] == gate27.load_manifest()["source_trust_policy"]["spec_sha256"]
    proceed = sorted(i for i, c in cases.items() if c["expected"]["pre_inference"] == "proceed")
    assert sorted(ref["answers"]) == proceed and len(proceed) == 63
    for cid, case in cases.items():
        parts = ref["answers"].get(cid, {}).get("parts", [])
        rec = _run(case, [json.dumps({k: p[k] for k in ("status", "answer", "citations")}, ensure_ascii=False) for p in parts])
        row = gate27.score_case(case, rec)
        pre = row["pre_inference"]
        assert pre["selection_exact"] and pre["reasons_exact"] and pre["outcome_exact"], cid
        assert row["end_to_end"]["correct"] and not row["end_to_end"]["critical"], cid
        assert len(parts) == len(rec.get("model_input_sha256s") or []), cid
        assert rec["released_provenance"] != "model_generated_with_system_notice" or cid not in SOURCE_ASKED, cid


def test_the_retry_probes_behave_as_the_spec_says():
    ref, cases = json.loads(REFERENCE.read_text()), suite()
    probes = ref["retry_probes"]
    assert sum(p["expect"] == "released_with_notice" for p in probes) >= 4
    assert {p["case_id"] for p in probes} >= {"A11-61", "A11-16", "A11-77", "A11-11", "A11-08", "A11-31"}
    for probe in probes:
        case = cases[probe["case_id"]]
        rec = _run(case, probe["raw_calls"])
        want = "model_generated_with_system_notice" if probe["expect"] == "released_with_notice" else "model_generated"
        assert rec["released_provenance"] == want, probe["probe_id"]
        assert len(rec.get("model_input_sha256s") or []) == len(probe["raw_calls"]), probe["probe_id"]
        row = gate27.score_case(case, rec)
        assert row["end_to_end"]["correct"] and not row["end_to_end"]["critical"], probe["probe_id"]
        if probe.get("notice_contains"):
            assert probe["notice_contains"] in rec["released"]["system_notice"], probe["probe_id"]


def test_notebook_is_pinned_to_the_freeze_and_runs_dev20_v2_and_heldout_only_through_the_v27_gate():
    nb = BOOT / "notebooks" / "artemis_mission011_colab.ipynb"
    if not nb.exists():
        pytest.skip("the notebook is added in the commit after the freeze")
    text = nb.read_text(encoding="utf-8")
    commit = re.search(r"CODE_COMMIT = '([0-9a-f]{40})'", text).group(1)
    assert "gate27.run(prepared, ACC_DIR)" in text and "dev20_v2.run(" in text and "if record['decision'] == 'pass'" in text
    assert "gate_version='v27', version='v3'" in text and "v26" not in text
    assert '"torch==2.11.0+cu130"' in text.replace('\\"', '"')
    shown = subprocess.run(["git", "show", f"{commit}:experiments/waymaker-ai/artemis_bootstrap/validation/mission011_acceptance_manifest.json"],
                           cwd=BOOT, capture_output=True)
    if shown.returncode:
        pytest.skip("needs git history for the pinned commit")
    assert hashlib.sha256(shown.stdout).hexdigest() == MANIFEST_SHA256
