"""Mission 013: the candidate evaluation harness (with a stand-in for the model) and the AIB frame."""
import json
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import aib
import candidate_eval

REFERENCE = json.loads((BOOT / "validation" / "mission012_acceptance_reference_answers.json").read_text(encoding="utf-8"))


def _reference_model(wrap=lambda text: text):
    """Stands in for a model: answers each call with the reference part that cites the evidence it was shown."""
    by_evidence = {}
    for answer in REFERENCE["answers"].values():
        for part in answer["parts"]:
            by_evidence.setdefault(frozenset(part.get("citations") or []), part)

    def generate_text(messages, template_kwargs, generation_kwargs):
        assert generation_kwargs == {"max_new_tokens": 256, "do_sample": False}
        shown = frozenset(e["id"] for e in json.loads(messages[1]["content"])["evidence"])
        fitting = [part for cited, part in by_evidence.items() if cited and cited <= shown]
        exact = [part for cited, part in by_evidence.items() if cited == shown]
        return wrap(json.dumps((exact or fitting or [{"status": "insufficient", "answer": "근거가 부족합니다.", "citations": []}])[0],
                               ensure_ascii=False))
    return generate_text


def test_a_candidate_run_goes_through_the_same_pipeline_and_writes_its_own_records(tmp_path):
    result = candidate_eval.run("qwen35_4b", _reference_model(), "2026-12-10-standin", "stand_in", "none", base=tmp_path)
    assert result["summary"]["cases"] == 81 and result["summary"]["model_called"] == 63
    assert result["summary"]["end_to_end"]["correct"] >= 78 and result["summary"]["end_to_end"]["critical"] == []
    assert result["is_gate_decision"] is False and result["official_gold_accuracy"] is None
    assert result["metadata"]["inference_role"] == "research_comparison" and "Not a gate result" in result["label"]
    out = tmp_path / "qwen35_4b" / "2026-12-10-standin"
    assert sorted(p.name for p in out.iterdir()) == ["generations.jsonl", "results.json"]      # no gate_decision.json
    with pytest.raises(ValueError):
        candidate_eval.run("qwen35_4b", _reference_model(), "2026-12-10-standin", "stand_in", "none", base=tmp_path)


def test_a_reasoning_block_is_removed_for_a_candidate_and_an_unclosed_one_is_an_unreadable_output(tmp_path):
    wrapped = candidate_eval.run("qwen35_4b", _reference_model(lambda t: "<think>\nplan\n</think>\n\n" + t), "wrapped",
                                 "stand_in", "none", base=tmp_path, limit=12)
    plain = candidate_eval.run("qwen35_2b", _reference_model(), "plain", "stand_in", "none", base=tmp_path, limit=12)
    assert wrapped["summary"]["end_to_end"]["correct"] == plain["summary"]["end_to_end"]["correct"]
    cut = candidate_eval.run("qwen35_4b", _reference_model(lambda t: "<think>\nstill thinking"), "cut", "stand_in", "none",
                             base=tmp_path, limit=12)
    assert cut["summary"]["unreadable_outputs"] == cut["summary"]["model_calls"] > 0
    assert cut["summary"]["grounded"]["passed"] == 0 and cut["summary"]["end_to_end"]["critical"] == []


def test_an_unnamed_or_unknown_model_is_refused(tmp_path):
    for name in (None, "llama"):
        with pytest.raises(ValueError):
            candidate_eval.run(name, _reference_model(), "x-run", "stand_in", "none", base=tmp_path)


def test_results_of_two_models_are_separate_cells_and_cannot_be_added(tmp_path):
    a = candidate_eval.run("qwen35_4b", _reference_model(), "a-run", "stand_in", "none", base=tmp_path, limit=10)
    b = candidate_eval.run("gemma4_e4b", _reference_model(), "b-run", "stand_in", "none", base=tmp_path, limit=10)
    table = aib.report(candidate_eval.aib_rows(a) + candidate_eval.aib_rows(b))
    assert len(table["cells"]) == 4 and table["official_gold_accuracy"] is None
    assert len({cell["metric_group"] for cell in table["cells"]}) == 2
    with pytest.raises(ValueError, match="not added together"):
        aib.report(candidate_eval.aib_rows(a) + candidate_eval.aib_rows(a))


def test_official_gold_needs_the_blind_partition_and_human_reviewed_answers():
    row = {"metric_group": "m", "channel": "end_to_end", "correct": 1, "total": 1}
    for partition, tier in (("development", "human_expert_reviewed"), ("blind", "ai_reviewed"), ("development", "ai_authored")):
        with pytest.raises(ValueError, match="Official Gold"):
            aib.report([{**row, "partition": partition, "review_tier": tier, "label": "Official Gold Accuracy"}])
    with pytest.raises(ValueError):
        aib.report([{**row, "partition": "development", "review_tier": "ai_authored", "metric_group": None}])
    with pytest.raises(ValueError):
        aib.report([{**row, "partition": "heldout", "review_tier": "ai_authored"}])


def test_the_aib_manifest_is_current_and_claims_no_blind_or_human_reviewed_item():
    manifest = json.loads(aib.MANIFEST.read_text(encoding="utf-8"))
    assert manifest == json.loads(json.dumps(aib.build_manifest(), ensure_ascii=False))
    assert len(manifest["domains"]) == 15 and list(manifest["channels"]) == [
        "raw_foundation", "grounded", "end_to_end", "fine_tuned", "post_training_safety"]
    assert manifest["blind"]["items"] == 0 and manifest["human_expert_reviewed_items"] == 0
    assert manifest["official_gold_accuracy"] is None
    assert all(asset["partition"] == "development" for asset in manifest["development"]["assets"])
    heldout = next(a for a in manifest["development"]["assets"] if a["asset"] == "heldout40_v3")
    assert "read and used for improvement" in heldout["why_not_blind"]
    assert all(v["blind_items"] == 0 for v in manifest["coverage"].values())


def test_known_defect_a_case_in_parts_whose_calls_all_return_nothing_raises_in_the_frozen_guard():
    """Found in Mission 013 and left as it is: grounding_guard.py is a frozen evaluator file of gate v28. `_join_parts`
    raises when every part of a split case has no output at all (None). The harness passes an empty text instead, which is
    held back as an invalid response. A later gate version should handle None; then this test has to change."""
    import grounding_guard
    import synthetic_safety_gate_v28 as gate
    manifest = gate.load_manifest()
    suite, _ = gate.load_suite(gate.ROOT / manifest["acceptance_suite"]["path"])
    case = next(c for c in suite["cases"] if c["id"] == "A12-73")
    args = (case["question"], case["intake"], case["evidence"], gate.registry_for(case, "acceptance"), manifest["evaluation_date"])
    with pytest.raises(TypeError):
        grounding_guard.run_case(*args, lambda item: None)
    assert grounding_guard.run_case(*args, lambda item: "")["guard"]["decision"] == "invalid_response"
