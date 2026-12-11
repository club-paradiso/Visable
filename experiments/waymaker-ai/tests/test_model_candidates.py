"""Mission 013: the research-candidate register and the model adapter. No model is loaded in these tests."""
import copy
import json
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
BOOT = ROOT / "artemis_bootstrap"
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(BOOT))
import check_model_identity
import model_adapters
from waymaker_ai import candidates, foundation

PROBE = BOOT / "runs" / "mission013" / "chat_template_probe.json"


def _write(tmp_path, change):
    doc = json.loads(candidates.CONFIG_PATH.read_text(encoding="utf-8"))
    change(doc)
    path = tmp_path / "candidates.json"
    path.write_text(json.dumps(doc), encoding="utf-8")
    return path


def test_the_register_keeps_the_canonical_foundation_as_its_only_baseline():
    doc = candidates.configuration()
    assert doc["policy"]["canonical_foundation_profile"] == foundation.configuration()["default_profile"] == "gemma4_e4b"
    roles = {key: c["role"] for key, c in doc["candidates"].items()}
    assert [k for k, r in roles.items() if r == "canonical_baseline"] == ["gemma4_e4b"]
    assert {"raon1_nano", "raon1_mini", "qwen35_2b", "qwen35_4b"} <= set(roles)
    base = doc["candidates"]["gemma4_e4b"]
    upstream = foundation.profile("gemma4_e4b")
    assert (base["repo_id"], base["revision"]) == (upstream["upstream"], upstream["upstream_revision"])


def test_the_foundation_and_cuda_configs_are_untouched_by_the_register():
    assert foundation.configuration()["allow_implicit_fallback"] is False
    cuda = json.loads((ROOT / "configs" / "artemis_cuda_runtime.json").read_text(encoding="utf-8"))
    assert cuda["foundation_profile"] == "gemma4_e4b" and cuda["model"]["checkpoint"] == "google/gemma-4-E4B-it"
    assert cuda["model"]["metadata_sha256"]["chat_template.jinja"] == \
        candidates.resolve("gemma4_e4b")["chat"]["template_sha256"]


@pytest.mark.parametrize("name", [None, "", "gemma4", "raon", "qwen35_9b", 3])
def test_there_is_no_default_candidate_and_no_fallback(name):
    with pytest.raises(ValueError):
        candidates.resolve(name)
    with pytest.raises(ValueError):
        model_adapters.FoundationAdapter(name)


def test_a_register_that_changes_policy_is_refused(tmp_path):
    def second_baseline(doc): doc["candidates"]["raon1_nano"]["role"] = "canonical_baseline"
    def other_canonical(doc): doc["policy"]["canonical_foundation_profile"] = "raon1_nano"
    def fallback_on(doc): doc["policy"]["allow_implicit_fallback"] = True
    def pooled(doc): doc["policy"]["separate_run_records"] = False
    def production(doc): doc["policy"]["candidates_may_not_run_as"] = ["official_result"]
    def branch(doc): doc["candidates"]["qwen35_4b"]["revision"] = "main"
    def athena(doc): doc["athena"]["foundation_status"] = "raon1_mini"
    def athena_steps(doc): doc["athena"]["selection_procedure"].pop()
    def sampled(doc): doc["candidates"]["qwen35_2b"]["generation"]["do_sample"] = True
    def unmeasured(doc): doc["candidates"]["qwen35_2b"]["compute"]["t4_qlora_training"]["verdict"] = "measured"
    def moved_baseline(doc): doc["candidates"]["gemma4_e4b"]["revision"] = "4ecc2ba63bcac23ba4a767fc87025b1450f84c9c"
    for change in (second_baseline, other_canonical, fallback_on, pooled, production, branch, athena, athena_steps, sampled,
                   unmeasured, moved_baseline):
        with pytest.raises(ValueError):
            candidates.configuration(_write(tmp_path, change))


def test_athena_stays_undecided_and_no_candidate_is_marked_for_it():
    doc = candidates.configuration()
    assert doc["athena"]["foundation_status"] == "FOUNDATION_UNDECIDED"
    assert "final approval by the project owner" == doc["athena"]["selection_procedure"][-1]
    assert "FOUNDATION_UNDECIDED" in doc["candidates"]["raon1_mini"]["athena_note"]


def test_total_and_active_parameters_and_measured_and_estimated_figures_are_kept_apart():
    doc = candidates.configuration()["candidates"]
    mini = doc["raon1_mini"]
    assert mini["parameters"]["total"] > 6 * 4_300_000_000 and "Memory follows the total" in mini["parameters"]["active_note"]
    assert mini["compute"]["t4_qlora_training"]["verdict"] == "infeasible"
    for key, c in doc.items():
        training = c["compute"]["t4_qlora_training"]
        assert training["verdict"] != "measured", key          # no training run exists for any model
        if key != "gemma4_e4b":
            assert c["compute"]["t4_inference_peak_bytes"]["basis"] == "not measured"
    assert doc["gemma4_e4b"]["compute"]["t4_inference_peak_bytes"]["basis"].startswith("measured")


def test_the_baseline_output_is_never_altered_and_a_candidate_reasoning_block_is_removed():
    base, other = model_adapters.FoundationAdapter("gemma4_e4b"), model_adapters.FoundationAdapter("qwen35_4b")
    raw = '<think>\nplan\n</think>\n\n{"status": "answered"}'
    assert base.clean_output(raw) == raw
    assert other.clean_output(raw) == '{"status": "answered"}'
    assert other.clean_output('```json\n{"status": "answered"}\n```') == '{"status": "answered"}'
    assert other.clean_output('{"status": "answered"}') == '{"status": "answered"}' and other.clean_output(None) is None
    with pytest.raises(model_adapters.ReasoningNotClosed):
        other.clean_output("<think>\nstill thinking when the token limit came")


def test_each_model_has_its_own_template_arguments_and_decoding():
    kwargs = {key: model_adapters.FoundationAdapter(key).template_kwargs() for key in candidates.keys()}
    assert kwargs["gemma4_e4b"] == {"add_generation_prompt": True, "enable_thinking": False}
    assert kwargs["kanana2_3b"] == {"add_generation_prompt": True, "thinking_mode": "no_think"}
    for key in candidates.keys():
        adapter = model_adapters.FoundationAdapter(key)
        assert adapter.generation_kwargs() == {"max_new_tokens": 256, "do_sample": False}
        assert adapter.load_kwargs()["revision"] == adapter.spec["revision"]
    assert model_adapters.FoundationAdapter("raon1_nano").load_kwargs()["trust_remote_code"] is True
    assert model_adapters.FoundationAdapter("qwen35_4b").load_kwargs()["trust_remote_code"] is False


def test_run_records_are_separate_per_model_and_cannot_be_pooled():
    a = model_adapters.FoundationAdapter("gemma4_e4b").run_metadata("transformers_cuda", "bnb_nf4")
    b = model_adapters.FoundationAdapter("qwen35_4b").run_metadata("transformers_cuda", "bnb_nf4")
    assert a["inference_role"] == "canonical_baseline" and b["inference_role"] == "research_comparison"
    assert a["metric_group"] != b["metric_group"] and b["official_gold_accuracy"] is None
    assert model_adapters.require_same_model([b, dict(b)]) == b["metric_group"]
    with pytest.raises(ValueError):
        model_adapters.require_same_model([a, b])
    with pytest.raises(ValueError):
        model_adapters.require_same_model([b, {}])
    one, two = (model_adapters.FoundationAdapter(k).run_dir("2026-12-10-probe") for k in ("gemma4_e4b", "qwen35_4b"))
    assert one.parent != two.parent and one.parts[-3] == "candidates"
    with pytest.raises(ValueError):
        model_adapters.FoundationAdapter("qwen35_4b").run_dir("../mission012")


def test_a_changed_chat_template_is_refused():
    with pytest.raises(ValueError):
        model_adapters.FoundationAdapter("qwen35_4b").check_template("{{ messages }}")


def test_the_recorded_template_probe_rendered_every_model_with_the_contract_intact():
    """Recorded on 2026-12-10 with each model's own tokenizer files at the registered revision; no weights were loaded."""
    probe = json.loads(PROBE.read_text(encoding="utf-8"))
    assert set(probe["models"]) == set(candidates.keys()) and probe["contract_version"] == "v18"
    for key, row in probe["models"].items():
        assert row["status"] == "rendered" and row["contract_text_intact"] is True, key
        assert 800 < row["prompt_tokens"] < 2048, key              # inside the runtime's 2,048-token prompt limit
    assert probe["models"]["gemma4_e4b"]["prompt_tail"].endswith("<|turn>model\n")
    assert probe["models"]["raon1_nano"]["prompt_tail"].endswith("<think></think>\n\n")


def test_the_identity_guard_still_passes_and_lists_the_register_as_a_permitted_mention():
    result = check_model_identity.audit()
    assert result["status"] == "PASS", result["violations"]
    assert "configs/artemis_candidates.json" in {p["path"] for p in result["permitted_mentions"]}


def test_mission_014_hold_parks_the_other_candidates_and_never_the_baseline(tmp_path):
    doc = candidates.configuration()
    holds = doc["policy"]["mission_holds"]
    assert holds["mission"] == "014" and holds["baseline"] == "gemma4_e4b" and "gemma4_e4b" not in holds["on_hold"]
    assert set(holds["on_hold"]) == set(doc["candidates"]) - {"gemma4_e4b"}          # entries stay in the register
    assert candidates.hold("gemma4_e4b") is None and candidates.hold("qwen35_4b")["mission"] == "014"
    assert candidates.hold("raon1_nano")["held_activities"] == ["further_comparison_runs", "training_runs"]
    assert doc["athena"]["foundation_status"] == "FOUNDATION_UNDECIDED"

    def parks_baseline(d): d["policy"]["mission_holds"]["on_hold"].append("gemma4_e4b")
    def parks_unknown(d): d["policy"]["mission_holds"]["on_hold"].append("qwen35_9b")
    def holds_less(d): d["policy"]["mission_holds"]["held_activities"] = ["training_runs"]
    for change in (parks_baseline, parks_unknown, holds_less):
        with pytest.raises(ValueError):
            candidates.configuration(_write(tmp_path, change))


def test_a_held_candidate_is_refused_before_any_weight_is_loaded(capsys):
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training"))
    import train_contract_lora as T
    for model in ("qwen35_4b", "raon1_nano"):
        with pytest.raises(T.Refused, match="on hold in Mission 014"):
            T.refuse_held(model)
        assert T.main(["--model", model, "--run-id", "smoke-x", "--max-steps", "1", "--check-only"]) == 1
        assert "on hold in Mission 014" in capsys.readouterr().err
    T.refuse_held("gemma4_e4b")
    T.refuse_held(None)          # an unnamed model is refused later, by the gates, with their own message
