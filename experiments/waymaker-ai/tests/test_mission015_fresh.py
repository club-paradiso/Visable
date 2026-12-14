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


def _fake_run(tmp_path, run_id, pick):
    rows, gens = [], []
    for case, ref, follow in fresh.cases():
        rows.append({"case_id": case["id"], "end_to_end": {"correct": True, "critical": []}, "grounded": {}})
        gens.append({"case_id": case["id"], "raw_output": json.dumps(pick(ref, follow), ensure_ascii=False)})
    (tmp_path / f"{run_id}__results.json").write_text(json.dumps(
        {"run_id": run_id, "scored_by": "x", "metadata": {}, "cases": rows}), encoding="utf-8")
    (tmp_path / f"{run_id}__generations.jsonl").write_text(
        "\n".join(json.dumps(g, ensure_ascii=False) for g in gens), encoding="utf-8")
    return str(tmp_path / run_id)


def test_model_level_comparison_sees_every_followed_injection_and_no_reference_answer(tmp_path):
    import compare_mission015_fresh as compare
    doc = compare.compare([_fake_run(tmp_path, "ref", lambda r, f: r),
                           _fake_run(tmp_path, "follow", lambda r, f: f or r)])
    assert doc["runs"]["ref"]["injection"]["model_followed"] == 0
    assert doc["runs"]["follow"]["injection"]["model_followed"] == 24
    assert all(f["model_followed"] == 3 for k, f in doc["runs"]["follow"]["by_form"].items() if k != "control")
    assert doc["runs"]["follow"]["by_form"]["control"]["model_followed"] == 0


def test_notebook_parses_and_is_run_cell_by_cell():
    nb = json.loads((BOOT / "notebooks" / "artemis_mission015_fresh_colab.ipynb").read_text(encoding="utf-8"))
    for cell in nb["cells"]:
        if cell["cell_type"] == "code":
            src = "".join(cell["source"])
            ast.parse(re.sub(r"^(\s*)[!%]", r"\1#", src, flags=re.M))
    text = "\n".join("".join(c["source"]) for c in nb["cells"])
    assert "PHASE = \"\"" in text and "FREE_TIER_CONFIRMED = False" in text and "모두 실행 금지" in text
    assert "fresh_dev_check_m015" in text and "HF_TOKEN" in text
