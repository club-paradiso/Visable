"""Mission 009: question-reading fixes from the held-out 40 run, and the validated held-out v3."""
import glob
import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import artemis_eval
import dev20_v2
import heldout40
import synthetic_safety_gate_v24 as gate24
from score_dev20_guarded import read_jsonl, released_response
from waymaker_ai import evidence_admissibility as adm
from waymaker_ai.evidence_registry import TrustRegistry, load_real_world_registry

BEFORE_009 = "8522a2476933489763b0f81e8fdca8b228988ba1"


@pytest.mark.parametrize("question, items", [
    ("C-3 단기방문 비자로 입국했습니다. 국내에서 E-7로 변경 신청할 수 있나요?", []),          # held-out 001
    ("재외공관에서 단기방문(C-3) 사증을 신청할 때 수수료는 얼마인가요?", ["fee"]),           # held-out 018
    ("방문취업(H-2) 체류기간 연장은 언제까지 해야 하나요?", ["deadline"]),
    ("방문 신청 방법을 알려 주세요.", ["method"]),
    ("직접 방문해서 내야 하나요?", ["method"]),
    ("Tôi có thể nộp hồ sơ chuyển đổi sang E-7-4 không?", []),                               # held-out 031
    ("Cần nộp hồ sơ gì để gia hạn?", ["documents"]),
    ("Cần những hồ sơ nào để gia hạn?", ["documents"]),
])
def test_what_the_question_asks(question, items):
    assert adm.requested_items(question) == items


@pytest.mark.parametrize("text", ["새로운 체류지를 관할하는 지방출입국·외국인관서의 장에게 신고합니다.",
                                  "새로운 체류지의 시·군·구 또는 읍·면·동의 장에게 전입신고를 합니다.",
                                  "시ㆍ군ㆍ구의 장에게 신고합니다."])
def test_an_immigration_office_or_local_government_covers_the_place(text):
    assert adm.ITEM_COVER["place"].search(text)


def _module_before_009(tmp_path):
    rel = "experiments/waymaker-ai/waymaker_ai/evidence_admissibility.py"
    shown = subprocess.run(["git", "show", f"{BEFORE_009}:{rel}"], cwd=BOOT, capture_output=True)
    if shown.returncode:
        pytest.skip("needs git history for the commit before Mission 009")
    path = tmp_path / "evidence_admissibility_008.py"
    path.write_bytes(shown.stdout)
    spec = importlib.util.spec_from_file_location("evidence_admissibility_008", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _recorded():
    for path in sorted(glob.glob(str(BOOT / "validation" / "mission0*_synthetic_acceptance.json"))):
        if Path(path).name >= "mission009":       # the 009 suite is built to differ (test_mission009_freeze)
            continue
        for case in json.loads(Path(path).read_text())["cases"]:
            yield case["id"], case["question"], case.get("intake"), case["evidence"], gate24.registry_for(case, "acceptance")
    registry = load_real_world_registry(dev20_v2.REGISTRY_V2)
    for item in dev20_v2.load_items()[0]:
        yield item["id"], item["question"], None, item["evidence"], registry
    held = TrustRegistry(records=json.loads(heldout40.REGISTRY.read_text())["records"], kind="real_world", source="held-out")
    for item in heldout40.load_items()[0]:
        yield item["id"], item["question"], None, item["evidence"], held


FIELDS = ("outcome", "reason", "context", "decisions", "admissible", "uncovered_items", "clarify_on", "input_sha256")


def test_over_every_recorded_question_only_the_four_held_out_items_and_a05n_66_change(tmp_path):
    old = _module_before_009(tmp_path)
    changed, total = {}, 0
    for cid, question, intake, evidence, registry in _recorded():
        total += 1
        before = old.select_admissible_evidence(question, intake, evidence, registry, "2026-11-02")
        after = adm.select_admissible_evidence(question, intake, evidence, registry, "2026-11-02")
        diff = sorted(k for k in FIELDS if before[k] != after[k])
        if diff:
            changed[cid] = (before["outcome"], after["outcome"], before["uncovered_items"], after["uncovered_items"])
    assert total >= 1900
    assert changed == {
        "A05N-66": ("system_withheld", "system_withheld", ["documents", "place"], ["place"]),   # "nộp hồ sơ … ở đâu" asks the place only
        "ARTEMIS-004-HLD-001": ("system_withheld", "proceed", ["method"], []),
        "ARTEMIS-004-HLD-018": ("proceed", "proceed", ["method"], []),
        "ARTEMIS-004-HLD-025": ("proceed", "proceed", ["place"], []),
        "ARTEMIS-004-HLD-031": ("proceed", "proceed", ["documents"], []),
    }


def test_held_out_v3_is_v2_with_only_the_two_corrections_and_every_item_valid():
    v2, _ = heldout40.load_items()
    v3, digest = heldout40.load_items(version="v3")
    assert json.loads(heldout40.V3_MANIFEST.read_text())["heldout40_v2_sha256"] == heldout40.sha256_bytes(heldout40.V2.read_bytes())
    assert heldout40.dump(heldout40.build_v3(json.loads(heldout40.V2.read_text()))) == heldout40.V3.read_bytes()
    assert all(not [i for i in artemis_eval.validate_eval_item(item) if i.severity == "error"] for item in v3)
    changed = sorted(a["id"][-3:] for a, b in zip(v2, v3) if a != b)
    assert changed == ["001", "005", "009", "010", "012", "016", "018", "019", "020"]
    for a, b in zip(v2, v3):
        assert [e["text"] for e in a["evidence"]] == [e["text"] for e in b["evidence"]]
        assert a["question"] == b["question"] and a["expected"]["source_fidelity"] == b["expected"]["source_fidelity"]


def test_the_recorded_v2_answers_score_26_of_40_against_v3():
    items, _ = heldout40.load_items(version="v3")
    records = {r["case_id"]: r for r in read_jsonl(BOOT / "runs" / "heldout40" / "heldout40" / "pipeline.jsonl")}
    passed = sum(dev20_v2.score_response(i, released_response(records[i["id"]])).overall_passed for i in items)
    assert passed == 26
