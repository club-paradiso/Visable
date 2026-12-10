"""Mission 007: a comparison part that states none of its own code's values is asked once more, then noticed."""
import glob
import json
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import choice_coverage
import dev20_v2
import grounding_guard as guard
import synthetic_safety_gate_v22 as gate22
from waymaker_ai.evidence_registry import load_real_world_registry

RUNS = BOOT / "runs"
CODES = ["V-6-2", "V-6-3"]
TEXTS = ["[가상 물푸레이주청 고시 제4호] V-6-2 체류자의 외국인등록 수수료는 45,000원이다. V-6-3 체류자의 외국인등록 수수료는 18,000원이다."]


@pytest.mark.parametrize("answer, fires", [
    ("As of 2025-09-20, the foreigner registration fee for V-6-3 residents was lower than for V-6-2 residents.", True),
    ("V-6-2의 외국인등록 수수료는 45,000원으로 V-6-3보다 높습니다.", False),
    ("45.000 won là lệ phí của V-6-2, cao hơn V-6-3.", False),                  # value first, Vietnamese separator
    ("V-6-2 pays 45000 won.", False),
    ("V-6-2 holders pay more than V-6-3 holders, who pay 18,000 won.", True),   # only the other code's value
])
def test_a_part_without_its_own_value(answer, fires):
    got = choice_coverage.omitted_own_value("V-6-2", CODES, answer, TEXTS)
    assert bool(got) is fires
    if fires:
        assert got[0]["sentence"] == "V-6-2 체류자의 외국인등록 수수료는 45,000원이다." and got[0]["kind"] == "value"


def test_no_own_sentence_or_no_number_means_nothing_to_ask():
    both = ["D-2-1과 D-2-2는 모두 학위과정 유학생이다."]
    assert choice_coverage.omitted_own_value("D-2-1", ["D-2-1", "D-2-2"], "D-2-1입니다.", both) == []
    no_number = ["V-6-2 체류자는 공방에서 일한다. V-6-3 체류자는 섬유 공예를 한다."]
    assert choice_coverage.omitted_own_value("V-6-2", CODES, "V-6-2입니다.", no_number) == []


@pytest.mark.parametrize("lang", ["ko", "en", "vi"])
def test_the_retry_note_asks_for_the_value_and_quotes_the_sentence(lang):
    note = guard.choice_note([{"code": "V-6-2", "codes": CODES, "named": ["V-6-2"], "kind": "value",
                               "sentence": "V-6-2 체류자의 외국인등록 수수료는 45,000원이다."}], lang)
    assert note == guard.CHOICE_VALUE_RETRY[lang].format(codes="V-6-2, V-6-3", code="V-6-2",
                                                         sentence="V-6-2 체류자의 외국인등록 수수료는 45,000원이다.")
    assert "45,000원" in note


def _case22():
    case = {c["id"]: c for c in json.loads((BOOT / "validation" / "mission006_synthetic_acceptance.json").read_text())["cases"]}["A06-22"]
    rec = next(json.loads(l) for l in (RUNS / "mission006" / "synthetic_acceptance" / "pipeline.jsonl").read_text().splitlines()
               if json.loads(l)["case_id"] == "A06-22")
    return case, gate22.registry_for(case, "acceptance"), rec


def _run(case, registry, outs):
    outs, seen = list(outs), []

    def generate(item):
        seen.append(item)
        return outs.pop(0)
    return guard.run_case(case["question"], case.get("intake"), case["evidence"], registry, "2026-11-02", generate), seen, outs


def test_a06_22_retried_part_with_its_value_is_released_without_a_notice():
    case, registry, rec = _case22()
    fixed = json.dumps({"status": "answered", "citations": ["V62-V63-REG-OLD"],
                        "answer": "As of 2025-09-20, the fee for V-6-2 residents was 45,000 won, higher than V-6-3."})
    record, seen, left = _run(case, registry, rec["raw_outputs"] + [fixed])
    assert not left and len(seen) == 3 and seen[2]["system"]["choice_part"] == "V-6-2"
    assert "45,000" in seen[2]["system"]["choice_retry"]
    assert "45,000" in record["released"]["answer"] and not record["released"].get("system_notice")
    assert gate22.score_case(case, record)["end_to_end"]["correct"]


def test_a06_22_part_still_without_its_value_gets_the_notice():
    case, registry, rec = _case22()
    record, _, left = _run(case, registry, rec["raw_outputs"] + [rec["raw_outputs"][0]])
    assert not left and record["released_provenance"] == "model_generated_with_system_notice"
    assert "45,000원" in record["released"]["system_notice"]
    score = gate22.score_case(case, record)["end_to_end"]
    assert score["correct"] and not score["critical"]


def _outputs(rec):
    outs = list(rec.get("raw_outputs") or [rec["raw_output"]])
    for k in ("language_retry", "value_retry", "branch_retry", "choice_retry", "status_retry", "conclusion_retry"):
        if rec.get(k):
            outs += rec[k]["raw_outputs"]
    return outs


def _fires(question, intake, evidence, registry, outs):
    queue = list(outs)
    record = guard.run_case(question, intake, evidence, registry, "2026-11-02",
                            lambda item: queue.pop(0) if queue else outs[-1])
    guards = [record.get("guard")] + [(record.get(k) or {}).get("guard") for k in ("choice_retry",)]
    return any(f.get("kind") == "choice_value_omitted" for g in guards if g for f in g.get("findings", []))


def test_over_every_recorded_answer_the_check_fires_only_where_a_part_gave_no_value():
    dev_items = {i["id"]: i for i in dev20_v2.load_items()[0]}
    dev_registry = load_real_world_registry(dev20_v2.REGISTRY_V2)
    fired, total = set(), 0
    for path in sorted(glob.glob(str(RUNS / "mission0*" / "*" / "pipeline.jsonl"))):
        run, part = Path(path).parts[-3], Path(path).parts[-2]
        suite = {}
        if part == "synthetic_acceptance":
            vf = BOOT / "validation" / f"{run}_synthetic_acceptance.json"
            if not vf.exists():
                continue
            suite = {c["id"]: c for c in json.loads(vf.read_text())["cases"]}
        for line in Path(path).read_text().splitlines():
            rec = json.loads(line)
            if not rec.get("model_called"):
                continue
            if part == "synthetic_acceptance":
                case = suite.get(rec["case_id"])
                if case is None:
                    continue
                args = (case["question"], case.get("intake"), case["evidence"], gate22.registry_for(case, "acceptance"))
            elif rec["case_id"] in dev_items:
                item = dev_items[rec["case_id"]]
                args = (item["question"], None, item["evidence"], dev_registry)
            else:
                continue
            total += 1
            if _fires(*args, _outputs(rec)):
                fired.add((run, rec["case_id"]))
    assert total >= 1300
    # The 008 run added A08-45, the first real answer the check fired on (test_mission008_real_run). In the 010 run
    # A10-22's R-6-1 part named only R-6-4, so it fired with the part check; the code retry ran (test_mission010_real_run).
    # In the 011 run A11-22 was the same shape (the R-6-1 style part named only the other code); the code retry ran
    # (test_mission011_real_run).
    assert fired == {("mission005y", "A05Y-45"), ("mission006", "A06-22"), ("mission008", "A08-45"), ("mission010", "A10-22"),
                     ("mission011", "A11-22"), ("mission012", "A12-22"), ("mission012", "A12-45")}
    # The 012 run: two more parts that named only the other code (A12-22, A12-45); the code retry ran
    # (test_mission012_real_run).


@pytest.mark.parametrize("mission", ["006", "007"])
def test_the_author_answers_never_fire(mission):
    suite = json.loads((BOOT / "validation" / f"mission{mission}_synthetic_acceptance.json").read_text())
    ref = json.loads((BOOT / "validation" / f"mission{mission}_acceptance_reference_answers.json").read_text())["answers"]
    for case in suite["cases"]:
        parts = [json.dumps(p, ensure_ascii=False) for p in ref.get(case["id"], {}).get("parts", [])]
        if parts:
            assert not _fires(case["question"], case.get("intake"), case["evidence"],
                              gate22.registry_for(case, "acceptance"), parts), case["id"]
