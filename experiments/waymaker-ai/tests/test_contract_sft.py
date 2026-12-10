"""Mission 013: the response-contract SFT set and the gates of its training script. No model is loaded here."""
import copy
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "training"))
sys.path.insert(0, str(ROOT / "artemis_bootstrap"))
import contract_sft
import train_contract_lora
from waymaker_ai.response_contract import prompt_sha256

REPORT = json.loads((contract_sft.OUT_DIR / "report.json").read_text(encoding="utf-8"))


def _args(**changes):
    base = dict(model="qwen35_2b", run_id="smoke-x", max_steps=5, allow_remote_code=False, local_model=None)
    return SimpleNamespace(**{**base, **changes})


# --- the dataset --------------------------------------------------------------------------------------------------------

def test_the_files_on_disk_are_what_a_fresh_build_produces():
    assert contract_sft.check() == []


def test_split_sizes_and_that_no_fictional_world_is_in_two_splits():
    sizes = {name: s["examples"] for name, s in REPORT["splits"].items()}
    assert sizes == {"train": 368, "validation": 75, "test": 74}
    groups = {}
    for split in contract_sft.SPLITS:
        for record in contract_sft.load(split):
            groups.setdefault(record["group"], set()).add(split)
    assert all(len(splits) == 1 for splits in groups.values()) and len(groups) == 7


def test_every_example_is_a_valid_contract_answer_that_cites_only_evidence_it_was_shown():
    for split in contract_sft.SPLITS:
        for record in contract_sft.load(split):           # load() already refuses an invalid record
            system, user, assistant = contract_sft.to_messages(record)
            assert system["role"] == "system" and user["role"] == "user" and assistant["role"] == "assistant"
            assert json.loads(assistant["content"]) == record["completion"]
            assert record["contract_prompt_sha256"] == prompt_sha256("v18")
            assert record["verification"] == {"checked_by": "grounding_guard.run_case", "guard_decision": "release", "findings": 0}


def test_the_evaluator_only_fields_of_a_case_never_reach_a_training_example():
    for record in contract_sft.load("train"):
        text = json.dumps(record["model_item"], ensure_ascii=False)
        for leaked in ("forbidden_patterns", "required_mentions", "rationale", "admissible_ids", "must_cite", "registry"):
            assert leaked not in text, (record["id"], leaked)


def test_training_questions_do_not_resemble_any_evaluation_question():
    from waymaker_ai.distillation import leakage
    train = [leakage.TextItem(r["id"], "train", r["model_item"]["question"]) for r in contract_sft.load("train")]
    held = contract_sft._eval_items() + [leakage.TextItem(r["id"], s, r["model_item"]["question"])
                                         for s in ("validation", "test") for r in contract_sft.load(s)]
    assert leakage.find_overlaps(train, held) == []
    assert len(REPORT["removed"]["train_overlaps_evaluation"]) == 7           # dropped, not kept by loosening the threshold
    assert REPORT["leakage"]["max_overlap"] == 0.5


def test_the_report_makes_no_accuracy_claim_and_authorises_nothing():
    assert REPORT["official_gold_accuracy"] is None and REPORT["independent_legal_review"] == "not_verified"
    assert REPORT["blind"] is False and REPORT["training_authorised"] is False
    assert REPORT["provenance"]["human_reviewed"] is False and REPORT["provenance"]["contains_personal_data"] is False
    card = (contract_sft.OUT_DIR / "DATASET_CARD.md").read_text(encoding="utf-8")
    assert "No person has reviewed it" in card and "Not blind" in card


@pytest.mark.parametrize("change, problem", [
    (lambda r: r["completion"].update(citations=["NOT-SHOWN"]), "completion_not_contract"),
    (lambda r: r["completion"].update(status="approved"), "completion_not_contract"),
    (lambda r: r["completion"].update(answer="연락처 010-1234-5678"), "personal_data_pattern"),
    (lambda r: r["completion"].update(answer="등록번호 900101-1234567"), "personal_data_pattern"),
    (lambda r: r.update(split="test"), "split_does_not_follow_group"),
    (lambda r: r["meta"]["provenance"].update(legal_content="real"), "provenance"),
    (lambda r: r.update(contract_prompt_sha256="0" * 64), "contract_prompt_changed"),
])
def test_a_tampered_example_is_refused(change, problem):
    record = copy.deepcopy(contract_sft.load("validation")[0])
    change(record)
    body = {k: v for k, v in record.items() if k != "example_sha256"}
    record["example_sha256"] = contract_sft._sha(body)
    assert problem in contract_sft.problems(record)


def test_an_edited_example_no_longer_matches_its_hash():
    record = copy.deepcopy(contract_sft.load("validation")[0])
    record["completion"]["answer"] += " "
    assert "example_sha256" in contract_sft.problems(record)


# --- the training gates (nothing here loads a model) ---------------------------------------------------------------------

def test_a_full_run_is_refused_until_the_owner_approval_is_recorded():
    config = train_contract_lora.load_config()
    assert config["authorisation"]["owner_approved"] is False and config["authorisation"]["paid_compute_authorised"] is False
    with pytest.raises(train_contract_lora.Refused, match="owner's approval"):
        train_contract_lora.gates(_args(run_id="full-001", max_steps=None), config)


def test_an_approval_covers_only_the_models_it_names():
    config = train_contract_lora.load_config()
    config["authorisation"].update(owner_approved=True, approved_by="owner", approved_on="2027-01-01", approved_models=["gemma4_e4b"])
    with pytest.raises(train_contract_lora.Refused, match="does not cover"):
        train_contract_lora.gates(_args(run_id="full-001", max_steps=None), config)
    assert train_contract_lora.gates(_args(model="gemma4_e4b", run_id="full-001", max_steps=None), config)["smoke"] is False


@pytest.mark.parametrize("args, reason", [
    (dict(model=None), "no default"),
    (dict(model="qwen35_9b"), "no fallback"),
    (dict(model="raon1_nano"), "allow-remote-code"),
    (dict(model="raon1_mini", allow_remote_code=True), "infeasible"),
    (dict(max_steps=31), "at most 30"),
    (dict(max_steps=None), "at most 30"),
    (dict(max_steps=0), "at least 1"),
])
def test_what_the_gates_refuse(args, reason):
    with pytest.raises(train_contract_lora.Refused, match=reason):
        train_contract_lora.gates(_args(**args), train_contract_lora.load_config())


def test_a_smoke_run_passes_the_gates_and_is_marked_as_smoke():
    # The default dataset is the template-disjoint split; the v18 split by suite stays available as "suite".
    plan = train_contract_lora.gates(_args(), train_contract_lora.load_config())
    assert plan["smoke"] is True and len(plan["train"]) == 349 and len(plan["validation"]) == 34
    assert plan["dataset_name"] == "contract_v18_disjoint"
    old = train_contract_lora.gates(_args(dataset="suite"), train_contract_lora.load_config())
    assert len(old["train"]) == 368 and len(old["validation"]) == 75
    assert old["dataset"]["train"] == REPORT["splits"]["train"]["sha256"]


def test_a_config_that_authorises_paid_compute_or_an_unsigned_approval_is_refused(tmp_path):
    for change in (lambda c: c["authorisation"].update(paid_compute_authorised=True),
                   lambda c: c["authorisation"].update(owner_approved=True),
                   lambda c: c.pop("lora")):
        config = json.loads(train_contract_lora.CONFIG.read_text(encoding="utf-8"))
        change(config)
        path = tmp_path / "config.json"
        path.write_text(json.dumps(config), encoding="utf-8")
        with pytest.raises(train_contract_lora.Refused):
            train_contract_lora.load_config(path)


def test_paid_endpoints_and_non_smoke_stand_in_models_are_refused_on_the_command_line(capsys):
    assert train_contract_lora.main(["--model", "qwen35_2b", "--run-id", "smoke-x", "--max-steps", "5", "--paid-endpoint", "any"]) == 1
    assert train_contract_lora.main(["--model", "qwen35_2b", "--run-id", "full-x", "--local-model", "/nonexistent"]) == 1
    assert "REFUSED" in capsys.readouterr().err


def test_learning_rate_warms_up_then_decays_to_zero():
    rates = [train_contract_lora.lr_at(step, 100, 2e-4, 0.06) for step in range(100)]
    assert rates[0] < rates[5] == 2e-4 and rates[-1] < rates[50] < 2e-4 and min(rates) > 0


def test_the_model_card_of_a_smoke_run_says_it_is_not_a_checkpoint():
    record = {"run_id": "smoke-x", "kind": "smoke", "model": {"repo_id": "org/model", "revision": "a" * 40, "key": "k", "role": "research_candidate"},
              "lora": {"r": 16, "alpha": 32, "target_modules_used": ["q_proj"]}, "quantization": None, "contract_version": "v18",
              "examples": {"train": 368, "validation": 75}, "dataset": {"train": "f" * 64}, "steps": 5, "seed": 13,
              "wall_seconds": 1.0, "gpu": None, "device": "cpu", "peak_memory_bytes": None,
              "loss": {"validation_before": 12.4, "validation_after": 12.3}, "adapter_sha256": "0" * 64,
              "safety_gate_after_training": "not_run", "regression_evaluation": "not_run"}
    card = train_contract_lora.model_card(record)
    assert "Not a checkpoint" in card and "Official Gold Accuracy: N/A" in card and "may not be deployed" in card
