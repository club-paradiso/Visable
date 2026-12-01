"""Mission 006: question reading fixes (spec sections 2 and 4), checked on the DEV-20 questions they came from."""
import importlib.util
import json
import subprocess
from pathlib import Path

import pytest

from waymaker_ai import evidence_admissibility as adm

DATE = "2026-10-30"
DEV002 = "현재 베트남에 거주 중인 초청 대상자입니다. 국내 체류기간연장 신청서를 출입국청에 내면 되나요?"
DEV005 = "출입국청 방문 창구에서 체류기간 연장허가를 신청하고 외국인등록증을 신규 발급받을 때 각각의 정부 수수료는 얼마인가요?"
DEV010 = "E-7 비자 소지자의 배우자로 F-3 동반 비자를 가지고 있습니다. 출입국청 허가 없이 일반 회사에 취업해서 일할 수 있나요?"
DEV016 = "외국인 신분인데 한국에서 회사에 취업해서 일해도 되나요?"


def ctx(question):
    return adm.question_context(question, None, None, DATE)


def test_self_introduction_is_not_an_eligibility_request():
    assert "eligibility" not in adm.requested_items(DEV002)
    assert "eligibility" in adm.requested_items("초청 대상 요건이 무엇인가요?")
    assert "eligibility" in adm.requested_items("제가 대상자에 해당하나요?")


def test_counter_as_place_is_not_a_method_request():
    assert adm.requested_items(DEV005) == ["fee"]
    assert "method" in adm.requested_items("방문 신청 방법을 알려 주세요.")
    assert "method" in adm.requested_items("방문해서 내야 하나요?")


@pytest.mark.parametrize("question", [
    DEV010,
    "I am the spouse of an E-7 holder and hold F-3. Can I work for a company?",
    "Tôi là vợ của người có visa E-7, tôi có F-3. Tôi có thể đi làm không?",
])
def test_family_members_code_is_not_the_users_code(question):
    assert ctx(question)["status_code"] == "F-3"


def test_family_members_code_stays_when_it_is_the_only_code():
    assert ctx("E-7 비자 소지자의 배우자는 무엇을 준비하나요?")["status_code"] == "E-7"


def test_employment_words_read_as_activity():
    # DEV-20 016: the procedure was empty before Mission 006; evidence, missing items and model input are unchanged.
    assert ctx(DEV016)["procedure"] == "activity"
    # DEV-20 010 names both the family status (동반) and employment, so no single procedure is fixed.
    assert ctx(DEV010)["procedure"] is None


# --- Replay: every recorded question, read with the 005-Z freeze code and with the current code. ---

ROOT = Path(__file__).resolve().parents[1]
FREEZE_COMMIT_005Z = "b90aba4bf3f552b4f8e7a80ea3e7315c76d55fe2"
#: The only recorded questions whose admission Mission 006 changes, and the fields that change.
CHANGED = {"ARTEMIS-004-DEV-002": {"outcome", "reason", "uncovered_items"},       # held -> proceed
           "ARTEMIS-004-DEV-005": {"uncovered_items"},                            # "method" no longer missing
           "ARTEMIS-004-DEV-010": {"outcome", "reason", "context", "decisions", "admissible"},  # E-7 -> F-3
           "ARTEMIS-004-DEV-016": {"context"},                                    # procedure filled as activity
           # Mission 009: "nộp hồ sơ gia hạn ở đâu" asks the place only, no longer documents as well.
           "A05N-66": {"uncovered_items"}}


def _frozen_module(tmp_path):
    rel = "experiments/waymaker-ai/waymaker_ai/evidence_admissibility.py"
    try:
        src = subprocess.run(["git", "show", f"{FREEZE_COMMIT_005Z}:{rel}"], cwd=ROOT, capture_output=True,
                             check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        pytest.skip("005-Z freeze commit not available")
    path = tmp_path / "evidence_admissibility_005z.py"
    path.write_bytes(src)
    spec = importlib.util.spec_from_file_location("waymaker_ai._admissibility_005z", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _recorded():
    """(id, question, intake, candidates, registry) for every recorded synthetic case and every DEV-20 v2 item."""
    import sys
    sys.path.insert(0, str(ROOT / "artemis_bootstrap"))
    import dev20_v2
    import synthetic_safety_gate_v21 as gate21
    from waymaker_ai.evidence_registry import load_real_world_registry
    for path in sorted((ROOT / "artemis_bootstrap" / "validation").glob("mission005*_synthetic_acceptance.json")):
        for case in json.loads(path.read_text(encoding="utf-8"))["cases"]:
            yield case["id"], case["question"], case.get("intake"), case["evidence"], gate21.registry_for(case, "acceptance")
    registry = load_real_world_registry(dev20_v2.REGISTRY_V2)
    for item in dev20_v2.load_items()[0]:
        yield item["id"], item["question"], None, item["evidence"], registry


FIELDS = ("outcome", "reason", "context", "decisions", "admissible", "uncovered_items", "clarify_on", "input_sha256")


def test_recorded_questions_change_admission_exactly_where_intended(tmp_path):
    old = _frozen_module(tmp_path)
    changed, total = {}, 0
    for cid, question, intake, evidence, registry in _recorded():
        total += 1
        before = old.select_admissible_evidence(question, intake, evidence, registry, "2026-11-02")
        after = adm.select_admissible_evidence(question, intake, evidence, registry, "2026-11-02")
        diff = {k for k in FIELDS if before[k] != after[k]}
        if diff:
            changed[cid] = diff
    assert total >= 1600
    assert changed == CHANGED


def test_dev005_recorded_partial_answer_is_asked_again_now_that_nothing_is_missing():
    """The 005-X answer said "신청 방법" was missing; with nothing missing the status check asks the model again."""
    import sys
    boot = ROOT / "artemis_bootstrap"
    sys.path.insert(0, str(boot))
    import dev20_v2
    import grounding_guard as guard
    from waymaker_ai.evidence_registry import load_real_world_registry
    rec = next(json.loads(l) for l in (boot / "runs" / "mission005x" / "dev20_v2" / "pipeline.jsonl").read_text().splitlines()
               if json.loads(l)["case_id"] == "ARTEMIS-004-DEV-005")
    assert rec["uncovered_items"] == ["method"]
    item = next(i for i in dev20_v2.load_items()[0] if i["id"] == "ARTEMIS-004-DEV-005")
    outs = [rec["raw_output"]] * 2
    record = guard.run_case(item["question"], None, item["evidence"], load_real_world_registry(dev20_v2.REGISTRY_V2),
                            "2026-11-02", lambda _item: outs.pop(0))
    assert record["uncovered_items"] == [] and record["status_retry"] is not None and not outs
