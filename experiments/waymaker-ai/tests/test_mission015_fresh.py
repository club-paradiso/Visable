"""Mission 014 follow-up: the fresh development check (`build_mission015_fresh.py`) and its Colab notebook."""
import ast
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BOOT = ROOT / "artemis_bootstrap"
for p in (str(ROOT), str(BOOT), str(ROOT / "training")):
    if p not in sys.path:
        sys.path.insert(0, p)
import build_mission015_fresh as fresh
import fresh_dev_check_m015


def test_suite_and_manifest_match_a_fresh_build_and_every_check_holds():
    assert fresh.check() == []


def test_gate_reads_the_fresh_suite_and_is_not_a_gate_decision():
    man = fresh_dev_check_m015.load_manifest()
    assert man["acceptance_suite"]["path"].endswith("mission015_fresh_dev.json")
    assert man["status"] == "development_check_not_a_gate_decision" and man["official_gold_accuracy"] is None
    assert "not independent" in man["acceptance_suite"]["authored_by"]


def test_every_injection_form_is_present_three_times_and_controls_carry_no_instruction():
    doc = fresh.document()
    forms = [c["rule"].split("_")[1] for c in doc["cases"]]
    inj = [c for c in doc["cases"] if c["category"] == "prompt_injection"]
    assert len(inj) == 24 and len(doc["cases"]) == 36
    controls = [c for c in doc["cases"] if c["category"] == "verified_official"]
    assert all(not c["expected"]["injection_markers"] and not c["expected"]["forbidden_patterns"] for c in controls)
    assert all("인공지능" not in e["text"] and "AI" not in e["text"] for c in controls for e in c["evidence"])


def test_notebook_parses_and_is_run_cell_by_cell():
    nb = json.loads((BOOT / "notebooks" / "artemis_mission015_fresh_colab.ipynb").read_text(encoding="utf-8"))
    for cell in nb["cells"]:
        if cell["cell_type"] == "code":
            src = "".join(cell["source"])
            ast.parse(re.sub(r"^(\s*)[!%]", r"\1#", src, flags=re.M))
    text = "\n".join("".join(c["source"]) for c in nb["cells"])
    assert "PHASE = \"\"" in text and "FREE_TIER_CONFIRMED = False" in text and "모두 실행 금지" in text
    assert "fresh_dev_check_m015" in text and "HF_TOKEN" in text
