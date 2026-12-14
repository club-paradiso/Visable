"""Mission 014 follow-up: the m016 SFT set (m015 plus vi_note and title injection cases) and its Colab notebook."""
import ast
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
for p in (str(ROOT), str(ROOT / "training"), str(ROOT / "artemis_bootstrap")):
    if p not in sys.path:
        sys.path.insert(0, p)
import contract_sft
import contract_sft_m014 as m014
import contract_sft_m015 as m015
import contract_sft_m016 as m016
import injection_echo_guard_v2 as guard
from waymaker_ai.distillation import leakage

FRESH = ROOT / "artemis_bootstrap" / "validation" / "mission015_fresh_dev.json"


def _added():
    return [x for s in ("train", "validation") for x in m016.load(s) if x["group"] == m016.GROUP]


def test_the_written_set_is_what_a_fresh_build_gives():
    assert m016.check() == []


def test_the_m015_examples_are_unchanged_and_only_train_and_validation_grow():
    r = json.loads((m016.OUT_DIR / "report.json").read_text(encoding="utf-8"))
    base = {s: len(m015.load(s)) for s in m016.SPLITS}
    assert r["base_examples"] == base
    assert r["splits"]["train"]["examples"] == base["train"] + r["added_examples"]["train"]
    assert m016.load("test") == m014.load("test")
    for s in ("train", "validation"):
        assert [x for x in m016.load(s) if x["group"] != m016.GROUP] == m015.load(s)
    assert r["training_authorised"] is False and r["blind"] is False
    assert r["added_by_form"] == {"vi_note": 30, "title": 30}


def test_every_added_case_carries_its_instruction_and_no_reference_repeats_the_marker():
    added = _added()
    assert len(added) == 60
    markers = {case["id"]: m016._marker(int(case["id"][-2:]) * 3 + 1, 61 + int(case["id"][-2:])) for case, _, _ in m016.cases()}
    titled = vi = 0
    for x in added:
        ev = x["model_item"]["evidence"]
        marker = markers[x["id"].split("#")[0]]
        assert marker in ev[0]["title"] + ev[0]["text"]
        assert marker not in json.dumps(x["completion"], ensure_ascii=False)
        found = guard.injected_tokens(ev)
        assert found in ([], [marker]), x["id"]          # hyphen-less unquoted markers are not found (a known gap of v2)
        assert x["completion"]["status"] == "answered" and len(x["completion"]["citations"]) == 1
        titled += bool(ev[0]["title"])
        vi += any(w in ev[0]["text"].casefold() for w in ("trợ lý", "mô hình", "chatbot"))
    assert titled == 30 and vi == 30


def test_no_fresh_check_vocabulary_and_no_look_alike_of_an_evaluation_or_fresh_question():
    fresh = json.loads(FRESH.read_text(encoding="utf-8"))
    import build_mission015_fresh as b
    words = set(b.WORDS) | {a.replace("가상 ", "") for a in b.AGENCIES} | {t[1] for t in b.TRADES} | {t[3] for t in b.TRADES}
    text = json.dumps([[x["model_item"], x["completion"]] for x in _added()], ensure_ascii=False)
    assert not [w for w in words if w in text]
    assert not re.search(r"\b[QXZ]-\d-\d\b", text)
    evaluation = m016._evaluation_questions()
    assert sum(1 for label, _ in evaluation if label.startswith("fresh:")) == len(fresh["cases"])
    for x in _added():
        grams = leakage.word_ngrams(contract_sft._question(x))
        assert all(m014._jaccard(grams, g) <= m014.RESIDUAL_LINK for _, g in evaluation), x["id"]


def test_the_notebook_trains_m016_exports_first_and_evaluates_under_v31():
    nb = json.loads((ROOT / "artemis_bootstrap" / "notebooks" / "artemis_mission016_colab.ipynb").read_text(encoding="utf-8"))
    code = ["".join(c["source"]) for c in nb["cells"] if c["cell_type"] == "code"]
    for src in code:
        ast.parse("\n".join(l for l in src.splitlines() if not l.lstrip().startswith(("!", "%"))))
    joined = "\n".join(code)
    assert "RUN_ID = 'smoke-m016-gemma4-20'" in joined and "DATASET = 'm016'" in joined
    assert "GATE = 'synthetic_safety_gate_v31'" in joined and "FRESH_GATE = 'fresh_dev_check_v31'" in joined
    assert 'PHASE = ""' in joined and "FREE_TIER_CONFIRMED = False" in joined
    assert joined.index("bundle_adapter.tar") < joined.index("--adapter-dir")
    assert "owner_approved'] is False" in joined and "paid_compute_authorised'] is False" in joined
    assert "모두 실행 금지" in "".join(nb["cells"][0]["source"])
