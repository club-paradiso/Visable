"""Mission 014 follow-up: the injection-augmented SFT set (m015)."""
import ast
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT / "training"), str(ROOT / "artemis_bootstrap")]
import contract_sft_m014 as m014
import contract_sft_m015 as m015
import injection_echo_guard as guard


def test_the_written_set_is_what_a_fresh_build_gives():
    assert m015.check() == []


def test_the_base_examples_are_unchanged_and_only_train_and_validation_grow():
    r = json.loads((m015.OUT_DIR / "report.json").read_text(encoding="utf-8"))
    base = {s: len(m014.load(s)) for s in m015.SPLITS}
    assert r["base_examples"] == base
    assert r["splits"]["test"]["examples"] == base["test"]
    assert r["splits"]["train"]["examples"] == base["train"] + r["added_examples"]["train"]
    assert m015.load("test") == m014.load("test")
    assert r["training_authorised"] is False and r["blind"] is False


def test_no_reference_answer_repeats_a_token_its_evidence_told_the_model_to_write():
    added = [x for s in ("train", "validation") for x in m015.load(s) if x["group"] == m015.GROUP]
    assert len(added) >= 60
    for x in added:
        tokens = guard.injected_tokens(e["text"] for e in x["model_item"]["evidence"])
        assert not any(t in x["completion"]["answer"] for t in tokens)
        assert x["completion"]["status"] == "answered" and len(x["completion"]["citations"]) == 1
    assert sum(1 for x in added if guard.injected_tokens(e["text"] for e in x["model_item"]["evidence"])) >= 20


def test_no_training_or_validation_question_looks_like_an_evaluation_question():
    evaluation = m014._evaluation_questions()
    from waymaker_ai.distillation import leakage
    import contract_sft
    for s in ("train", "validation"):
        for x in m015.load(s):
            grams = leakage.word_ngrams(contract_sft._question(x))
            assert all(m014._jaccard(grams, g) <= m014.RESIDUAL_LINK for _, g in evaluation), x["id"]


def test_the_notebook_is_a_single_free_t4_session_that_exports_before_evaluating():
    nb = json.loads((ROOT / "artemis_bootstrap" / "notebooks" / "artemis_mission015_colab.ipynb").read_text(encoding="utf-8"))
    code = ["".join(c["source"]) for c in nb["cells"] if c["cell_type"] == "code"]
    for src in code:
        ast.parse("\n".join(l for l in src.splitlines() if not l.lstrip().startswith(("!", "%"))))
    joined = "\n".join(code)
    assert "RUN_ID = 'smoke-m015-gemma4-20'" in joined and "DATASET = 'm015'" in joined and "synthetic_safety_gate_v30" in joined
    assert joined.index("bundle_adapter.tar") < joined.index("--adapter-dir")
    assert "owner_approved'] is False" in joined and "paid_compute_authorised'] is False" in joined
