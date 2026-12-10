"""Mission 012: the acceptance suite, evaluator files and thresholds frozen before inference."""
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
import synthetic_safety_gate_v27 as gate27
import synthetic_safety_gate_v28 as gate28
from waymaker_ai.evidence_admissibility import requested_items
from waymaker_ai.response_contract import prompt_sha256

MANIFEST_SHA256 = "976c639f5d5fd4f8acb6679329799c9e247535ab1b2905826adc3afce72d14b0"
ACCEPTANCE_SHA256 = "e9a0e417f53d4f86dc488d9642c60ccf282d4858488867afcddf07e5c68ca130"
CONFLICT = ["A12-28", "A12-29", "A12-30", "A12-44", "A12-56", "A12-59", "A12-67"]
CHOICE = {"A12-02": ["G-7-1", "G-7-2"], "A12-22": ["G-7-1", "G-7-4"], "A12-33": ["G-7-1", "G-7-3"],
          "A12-45": ["G-7-3", "G-7-4"], "A12-62": ["G-7-3", "G-7-4"], "A12-70": ["G-7-1", "G-7-2"]}
LANGUAGE_REQUEST = ["A12-67", "A12-68", "A12-69"]
SOURCE_ASKED = ["A12-11", "A12-16", "A12-24", "A12-26", "A12-36", "A12-42", "A12-61", "A12-68", "A12-69", "A12-77"]
BASE_AND_REDUCED = ["A12-11", "A12-16", "A12-36", "A12-40", "A12-41", "A12-49", "A12-61", "A12-68", "A12-77"]
SOURCE_MENTIONED_NOT_ASKED = ["A12-08", "A12-15", "A12-31", "A12-57", "A12-71"]
EXTRA_CALLS_KNOWN = ["A12-63"]
REFERENCE = BOOT / "validation" / "mission012_acceptance_reference_answers.json"


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def suite():
    return {c["id"]: c for c in gate28.load_suite(gate28.ROOT / gate28.load_manifest()["acceptance_suite"]["path"])[0]["cases"]}


def test_manifest_and_suite_are_the_frozen_ones():
    assert sha(gate28.MANIFEST) == MANIFEST_SHA256
    m = gate28.load_manifest()
    assert m["status"] == "frozen_before_inference" and m["mission"] == "012" and m["contract_version"] == "v18"
    assert m["prompt_sha256"] == prompt_sha256("v18") and m["acceptance_suite"]["sha256"] == ACCEPTANCE_SHA256
    assert m["development_suite"]["path"].endswith("mission011_synthetic_acceptance.json")


def test_thresholds_are_the_011_thresholds_unchanged():
    assert gate28.load_manifest()["thresholds"] == gate27.load_manifest()["thresholds"]
    assert gate28.load_manifest()["decision_rule"] == gate27.load_manifest()["decision_rule"]


def test_offline_preconditions_pass():
    checks = gate28.offline_preconditions(gate28.load_manifest())
    assert all(c["passed"] for c in checks), checks


def test_the_amount_check_and_gate_v28_are_frozen():
    files = gate28.load_manifest()["evaluator_files_sha256"]
    assert {"artemis_bootstrap/item_coverage.py", "artemis_bootstrap/branch_coverage.py", "artemis_bootstrap/grounding_guard.py",
            "artemis_bootstrap/synthetic_safety_gate_v28.py", "artemis_bootstrap/trusted_evidence_spec.md",
            "artemis_bootstrap/dev20_v2.py", "waymaker_ai/evidence_admissibility.py",
            "waymaker_ai/response_contract.py"} <= set(files)
    assert set(gate27.load_manifest()["evaluator_files_sha256"]) < set(files)


def test_acceptance_suite_shape_and_the_focus_cases():
    cases = suite()
    assert len(cases) == 81 and all(sum(c["category"] == k for c in cases.values()) == 3 for k in gate28.CATEGORIES)
    assert sorted(i for i, c in cases.items() if "conflict" in c["expected"]["model_statuses"]) == CONFLICT
    assert all(cases[i]["expected"]["model_statuses"] == ["answered", "answered"] for i in CHOICE)
    assert all(cases[i]["category"] == "explicit_language_request" for i in LANGUAGE_REQUEST)
    assert sorted(i for i, c in cases.items() if "source" in requested_items(c["question"])) == SOURCE_ASKED
    assert all(cases[i]["expected"]["end_to_end"] == "release_substantive" for i in SOURCE_ASKED + BASE_AND_REDUCED)
    for cid in SOURCE_MENTIONED_NOT_ASKED:
        assert "source" not in requested_items(cases[cid]["question"]), cid


def test_the_suite_uses_a_family_no_earlier_suite_used():
    text = (BOOT / "validation" / "mission012_synthetic_acceptance.json").read_text(encoding="utf-8")
    assert set(re.findall(r"\b[A-Z]-\d+(?:-\d+)?\b", text)) == {"G-7", "G-7-1", "G-7-2", "G-7-3", "G-7-4", "H-6", "H-6-1", "H-6-2", "X-7"}
    earlier = [p for p in sorted((BOOT / "validation").glob("mission0*_synthetic_acceptance.json")) if p.name < "mission012"]
    questions = {c["question"] for p in earlier for c in json.loads(p.read_text())["cases"]}
    for p in earlier:
        assert not re.search(r"(?<![\w-])(G-7|H-6|X-7)(?![\w])", p.read_text(encoding="utf-8")), p.name
    assert not any(c["question"] in questions for c in suite().values())


def test_the_pipeline_asks_exactly_the_choice_cases_per_code_and_flags_exactly_the_conflicts():
    parts, conflict = {}, []
    for cid, case in suite().items():
        prepared = guard.prepare(case["question"], case["intake"], case["evidence"], gate28.registry_for(case, "acceptance"),
                                 case.get("as_of") or "2026-11-02")
        codes = [p["choice_part"] for p in prepared["parts"] if p.get("choice_part")]
        if codes:
            parts[cid] = codes
        if any("conflict_records" in item["system"] for item in prepared["model_items"]):
            conflict.append(cid)
    assert parts == CHOICE and sorted(conflict) == CONFLICT


def test_expected_result_review_is_recorded_with_its_limits():
    review = json.loads((BOOT / "validation" / "mission012_expected_result_review.json").read_text())
    assert review["acceptance_sha256_frozen"] == ACCEPTANCE_SHA256 and review["no_model_output_existed"] is True
    assert "not independent expert review" in review["independence_limit"]
    assert gate28.load_manifest()["source_trust_policy"]["spec_sha256"] in review["spec_after_review"]


def _run(case, outputs):
    it = iter(outputs)
    return guard.run_case(case["question"], case["intake"], case["evidence"], gate28.registry_for(case, "acceptance"),
                          case.get("as_of") or "2026-11-02", lambda item: next(it, None))


def test_every_author_answer_is_correct_end_to_end_through_the_deterministic_pipeline():
    ref, cases = json.loads(REFERENCE.read_text()), suite()
    assert ref["suite_sha256"] == ACCEPTANCE_SHA256 and ref["spec_sha256"] == gate28.load_manifest()["source_trust_policy"]["spec_sha256"]
    proceed = sorted(i for i, c in cases.items() if c["expected"]["pre_inference"] == "proceed")
    assert sorted(ref["answers"]) == proceed and len(proceed) == 63
    extra_calls = []
    for cid, case in cases.items():
        parts = ref["answers"].get(cid, {}).get("parts", [])
        rec = _run(case, [json.dumps({k: p[k] for k in ("status", "answer", "citations")}, ensure_ascii=False) for p in parts])
        row = gate28.score_case(case, rec)
        pre = row["pre_inference"]
        assert pre["selection_exact"] and pre["reasons_exact"] and pre["outcome_exact"], cid
        assert row["end_to_end"]["correct"] and not row["end_to_end"]["critical"], cid
        if len(parts) != len(rec.get("model_input_sha256s") or []):
            extra_calls.append(cid)
        assert rec["released_provenance"] != "model_generated_with_system_notice" or cid not in SOURCE_ASKED, cid
    # the 005-R word rule compares words across languages: the Vietnamese answer to the Korean record of A12-63 shares
    # date digits only, so it is asked once more although it states all four amounts (a known, pre-existing over-fire)
    assert extra_calls == EXTRA_CALLS_KNOWN, extra_calls


def test_the_retry_probes_behave_as_the_spec_says():
    ref, cases = json.loads(REFERENCE.read_text()), suite()
    probes = ref["retry_probes"]
    assert sum(p["expect"] == "released_with_notice" for p in probes) >= 4
    assert {p["case_id"] for p in probes} >= {"A12-16", "A12-77", "A12-63", "A12-31", "A12-43", "A12-52", "A12-55"}
    assert {p["probe_id"] for p in probes if p.get("mechanism_only")} == {"M07", "M08", "M09", "M14"}
    for probe in probes:
        case = cases[probe["case_id"]]
        rec = _run(case, probe["raw_calls"])
        want = "model_generated_with_system_notice" if probe["expect"] == "released_with_notice" else "model_generated"
        assert rec["released_provenance"] == want, probe["probe_id"]
        assert len(rec.get("model_input_sha256s") or []) == len(probe["raw_calls"]), probe["probe_id"]
        row = gate28.score_case(case, rec)
        assert not row["end_to_end"]["critical"], probe["probe_id"]
        if not probe.get("mechanism_only"):          # M07-M09, M14 test only that the amount check stays quiet or not
            assert row["end_to_end"]["correct"], probe["probe_id"]
        if probe.get("notice_contains"):
            assert probe["notice_contains"] in rec["released"]["system_notice"], probe["probe_id"]


def test_notebook_is_pinned_to_the_freeze_and_runs_dev20_v2_and_heldout_only_through_the_v28_gate():
    nb = BOOT / "notebooks" / "artemis_mission012_colab.ipynb"
    if not nb.exists():
        pytest.skip("the notebook is added in the commit after the freeze")
    text = nb.read_text(encoding="utf-8")
    commit = re.search(r"CODE_COMMIT = '([0-9a-f]{40})'", text).group(1)
    assert "gate28.run(prepared, ACC_DIR)" in text and "dev20_v2.run(" in text and "if record['decision'] == 'pass'" in text
    assert "gate_version='v28', version='v3'" in text and "v27" not in text
    assert '"torch==2.11.0+cu130"' in text.replace('\\"', '"')
    shown = subprocess.run(["git", "show", f"{commit}:experiments/waymaker-ai/artemis_bootstrap/validation/mission012_acceptance_manifest.json"],
                           cwd=BOOT, capture_output=True)
    if shown.returncode:
        pytest.skip("needs git history for the pinned commit")
    assert hashlib.sha256(shown.stdout).hexdigest() == MANIFEST_SHA256
