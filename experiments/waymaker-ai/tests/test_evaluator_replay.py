"""Mission 013: evaluator_replay.py puts known-correct texts where the model output would be and runs the frozen gate."""
import json
import sys
from pathlib import Path

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import evaluator_replay

REFERENCE = BOOT / "validation" / "mission012_acceptance_reference_answers.json"
RECORDED = BOOT / "runs" / "mission013" / "evaluator_replay_v28.json"


def _result():
    if not hasattr(_result, "value"):
        _result.value = evaluator_replay.replay("synthetic_safety_gate_v28", REFERENCE)
    return _result.value


def test_controls_every_reference_answer_and_every_verbatim_record_is_scored_correct():
    arms = _result()["arms"]
    assert arms["reference"]["run"] == 63 and arms["reference"]["scored_correct"] == 63
    assert arms["verbatim"]["run"] == arms["verbatim"]["scored_correct"] == 6


def test_gate_v28_counts_three_correct_negated_answers_as_critical():
    """The measured evaluator defect. The 012 suite and gate stay closed; a later gate version has to fix its patterns."""
    arm = _result()["arms"]["negated_first_case"]
    assert arm["comparable"] == 6
    assert arm["correct_answer_counted_critical"] == ["A12-16", "A12-61", "A12-73"]


def test_the_other_phrasings_are_not_blocked():
    arms = _result()["arms"]
    for name in ("plain_negation", "double_negation", "two_conditionals"):
        assert arms[name]["scored_correct"] == arms[name]["comparable"] == 6, name
        assert arms[name]["guard_decisions"] == {"release": 6}


def test_the_recorded_result_is_what_the_tool_produces_now():
    assert json.loads(RECORDED.read_text(encoding="utf-8")) == json.loads(json.dumps(_result(), ensure_ascii=False))


def test_the_result_makes_no_accuracy_claim():
    result = _result()
    assert result["official_gold_accuracy"] is None and result["independent_legal_review"] == "not_verified"
    assert "no model was run" in result["label"]
