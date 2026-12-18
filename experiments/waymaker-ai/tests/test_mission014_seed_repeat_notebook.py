"""Mission 014 follow-up: the seed-repeat notebook (m015/m016, seed other than 13)."""
import ast
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def test_the_notebook_repeats_one_dataset_with_a_new_seed_and_exports_first():
    nb = json.loads((ROOT / "artemis_bootstrap" / "notebooks"
                     / "artemis_mission014_seed_repeat_colab.ipynb").read_text(encoding="utf-8"))
    code = ["".join(c["source"]) for c in nb["cells"] if c["cell_type"] == "code"]
    for src in code:
        ast.parse("\n".join(l for l in src.splitlines() if not l.lstrip().startswith(("!", "%"))))
    joined = "\n".join(code)
    # One dataset per session, a seed that differs from every recorded run (13),
    # and a smoke run id that carries both.
    assert "DATASET = ''" in joined and "DATASET in ('m015', 'm016')" in joined
    assert "SEED = 42" in joined and "SEED != 13" in joined
    assert "RUN_ID = f'smoke-{DATASET}-seed{SEED}-gemma4-20'" in joined
    assert "--seed {SEED}" in joined and "rec['seed'] == SEED" in joined
    # Same gates as the m016 run, adapter exported before any evaluation.
    assert "GATE = 'synthetic_safety_gate_v31'" in joined
    assert "FRESH_GATE = 'fresh_dev_check_v31'" in joined
    assert 'PHASE = ""' in joined and "FREE_TIER_CONFIRMED = False" in joined
    assert joined.index("bundle_adapter.tar") < joined.index("--adapter-dir")
    assert "owner_approved'] is False" in joined and "paid_compute_authorised'] is False" in joined
    assert "모두 실행 금지" in "".join(nb["cells"][0]["source"])
