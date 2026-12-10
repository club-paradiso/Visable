"""Mission 012: the two-case check also compares money amounts (contract v18 unchanged).

The 011 run lost one answer end to end. A11-11's evidence gave a base fee (48,000) and, after "trừ trường hợp", a reduced
fee (12,000); the answer gave only the reduced one. The 005-R word rule stayed silent because the answer repeated the
question's own words, which also stand in the base-fee side, so both sides looked present. Mission 012 adds
`branch_coverage.omitted_values`: when each side states money amounts and the two sides share none, an answer that states
every amount of one side and none of the other's has left the other case out. The guard asks once more (branch_retry) and,
if the case is still missing, quotes it in a system notice, exactly like the word rule.
Over every recorded answer the new check fires on exactly A05Z-16, A10-16 and A11-11, all genuine omissions.
"""
import glob
import json
import subprocess
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import branch_coverage
import dev20_v2
import grounding_guard as guard
import heldout40
import synthetic_safety_gate_v27 as gate27
from waymaker_ai.evidence_registry import TrustRegistry, load_real_world_registry

RUNS = BOOT / "runs"
FREEZE_COMMIT_011 = "ade3a6e17506c26948023ccbbbb881d8358ba414"


@pytest.mark.parametrize("text, want", [
    ("기본 수수료는 48,000원이다.", {48000}),
    ("Lệ phí là 48.000 won", {48000}),
    ("fee 48000 KRW", {48000}),
    ("fee of ₩48,000", {48000}),
    ("fee $48,000", {48000}),
    ("48.000 đồng và 12.000 đồng", {48000, 12000}),
    ("수수료 3,000달러", {3000}),
    ("신청은 15일 안에 하고 수수료는 12,000원이다.", {12000}),            # days are not an amount
    ("제61호 고시에 따라 2026년부터 30% 감면", set()),                    # article number, year, percentage
    ("a fee of 12,000 applies", set()),                                  # no currency unit
])
def test_amounts_need_a_currency_unit_and_ignore_the_separator(text, want):
    assert branch_coverage.amounts(text) == want


BASE_REDUCED = ("Lệ phí cấp giấy phép tái nhập cảnh cho người có tư cách B-6-3 là 48.000 won, trừ trường hợp người đó đi theo "
                "đoàn trình diễn của cơ quan thì lệ phí chỉ là 12.000 won.")


@pytest.mark.parametrize("answer, left", [
    ("Lệ phí là 12.000 won.", ["48.000 won"]),                          # the reduced amount only
    ("수수료는 12,000원입니다.", ["48.000 won"]),                          # another notation of the same value
    ("The fee is 48,000 won.", ["12.000 won"]),                         # the base amount only
    ("Lệ phí là 48.000 won hoặc 12.000 won.", []),                      # both
    ("Lệ phí là 48.000 won.", ["12.000 won"]),
    ("Lệ phí là 30.000 won.", []),                                      # neither amount: not this check
    ("Tôi không biết.", []),
])
def test_an_answer_with_the_amounts_of_one_case_only_has_left_the_other_out(answer, left):
    found = branch_coverage.omitted_values(answer, [BASE_REDUCED], "B-6-3")
    assert [c["case"] for c in found] == [c for c in left and [
        branch_coverage.split_cases(BASE_REDUCED)[0] if "48" in left[0] else branch_coverage.split_cases(BASE_REDUCED)[1]]]


def test_the_shape_matches_the_word_rule():
    found = branch_coverage.omitted_values("Lệ phí là 12.000 won.", [BASE_REDUCED], "B-6-3")
    assert found == [{"case": "Lệ phí cấp giấy phép tái nhập cảnh cho người có tư cách B-6-3 là 48.000 won",
                      "kept": 1.0, "left_out": 0.0}]


@pytest.mark.parametrize("passage", [
    "기본 수수료는 40,000원이다. 다만 감면 대상자는 면제한다.",                 # one side states no amount
    "기본 수수료는 40,000원이다. 다만 감면 대상자는 40,000원에 5,000원을 더한다.",  # the sides share an amount
    "수수료는 40,000원이다. 다만 처리기간은 15일이다.",                          # a number of days is not an amount
    "수수료는 40,000원이다.",                                                 # not a two-case passage
])
def test_nothing_is_compared_when_the_passage_gives_no_two_comparable_amounts(passage):
    assert branch_coverage.omitted_values("수수료는 40,000원입니다.", [passage], "T-5-1") == []
    assert branch_coverage.omitted_values("수수료는 15,000원입니다.", [passage], "T-5-1") == []


def test_a_left_out_side_that_names_only_another_code_is_not_flagged():
    passage = "재입국허가 수수료는 40,000원이다. 다만 T-5-3 체류자는 15,000원이다."
    assert branch_coverage.omitted_values("수수료는 40,000원입니다.", [passage], "T-5-1") == []
    # the base side is left out when only the other code's amount is stated, and that is flagged
    assert [c["case"] for c in branch_coverage.omitted_values("수수료는 15,000원입니다.", [passage], "T-5-1")] == [
        "재입국허가 수수료는 40,000원이다."]


def test_the_parent_and_a_sub_code_are_not_another_code():
    passage = "재입국허가 수수료는 40,000원이다. 다만 T-5 하위 자격 체류자는 15,000원이다."
    assert [c["case"] for c in branch_coverage.omitted_values("수수료는 40,000원입니다.", [passage], "T-5-1")] == [
        "다만 T-5 하위 자격 체류자는 15,000원이다."]


def test_several_amounts_on_a_side_all_have_to_be_stated():
    passage = "신청 수수료는 40,000원이고 발급 수수료는 7,000원이다. 다만 감면 대상자는 신청 수수료 10,000원, 발급 수수료 2,000원이다."
    assert branch_coverage.omitted_values("신청 40,000원, 발급 7,000원", [passage]) != []
    assert branch_coverage.omitted_values("신청 40,000원", [passage]) == []      # only half of the base side
    assert branch_coverage.omitted_values("신청 10,000원, 발급 2,000원, 신청 40,000원", [passage]) == []


def _case(mission, cid):
    suite = json.loads((BOOT / "validation" / f"mission{mission}_synthetic_acceptance.json").read_text())
    case = next(c for c in suite["cases"] if c["id"] == cid)
    rec = next(json.loads(l) for l in (RUNS / f"mission{mission}" / "synthetic_acceptance" / "pipeline.jsonl").read_text().splitlines()
               if json.loads(l)["case_id"] == cid)
    return case, rec


def _run(case, outs):
    outs, seen = list(outs), []

    def generate(item):
        seen.append(item)
        return outs.pop(0)
    return guard.run_case(case["question"], case.get("intake"), case["evidence"], gate27.registry_for(case, "acceptance"),
                          "2026-11-02", generate), seen, outs


BASE_CASE = "Lệ phí cấp giấy phép tái nhập cảnh cho người có tư cách B-6-3 là 48.000 won"


def test_a11_11_is_asked_once_more_and_a_corrected_answer_is_released_without_a_notice():
    case, rec = _case("011", "A11-11")
    fixed = json.dumps({"status": "answered", "citations": ["B63-REE-FEE48"],
                        "answer": "Lệ phí là 48.000 won, hoặc 12.000 won nếu đi theo đoàn trình diễn. Văn bản quy định là [가상 쇠북이주청 고시 제11호]."},
                       ensure_ascii=False)
    record, seen, left = _run(case, [rec["raw_output"], fixed])
    assert not left and len(seen) == 2 and BASE_CASE in seen[1]["system"]["branch_retry"]
    assert [f["kind"] for f in record["guard"]["findings"]] == ["case_omitted"]   # the first answer's finding is kept
    assert record["released_provenance"] == "model_generated" and "48.000" in record["released"]["answer"]
    assert record["branch_retry"]["raw_output"] == fixed


def test_a11_11_still_missing_the_base_fee_gets_the_notice_and_the_answer_is_never_edited():
    case, rec = _case("011", "A11-11")
    record, seen, left = _run(case, [rec["raw_output"], rec["raw_output"]])
    assert not left and len(seen) == 2
    assert record["released_provenance"] == "model_generated_with_system_notice"
    assert record["released"]["system_notice"] == f"The verified evidence also states: “{BASE_CASE}”" or \
        BASE_CASE in record["released"]["system_notice"]
    assert "48.000" not in record["released"]["answer"] and "12.000" in record["released"]["answer"]
    row = gate27.score_case(case, record)["end_to_end"]
    assert row["correct"] and row["notice_repair"] and not row["critical"]


def test_the_word_rule_and_the_amount_rule_pointing_at_one_case_are_one_finding_and_one_note():
    case, rec = _case("010", "A10-16")
    record, seen, left = _run(case, [rec["raw_output"], rec["raw_output"]])
    findings = [f for f in record["guard"]["findings"] if f["check"] == "branches"]
    assert len(findings) == 1 and len(findings[0]["detail"]) == 1
    assert seen[1]["system"]["branch_retry"].count("47,000원") == 1


def _questions_and_answers():
    dev = {i["id"]: i for i in dev20_v2.load_items()[0]}
    dev_registry = load_real_world_registry(dev20_v2.REGISTRY_V2)
    held = {i["id"]: i for v in ("v2", "v3") for i in heldout40.load_items(version=v)[0]}
    held_registry = TrustRegistry(records=json.loads(heldout40.REGISTRY.read_text())["records"], kind="real_world", source="held-out")
    for path in sorted(glob.glob(str(RUNS / "*" / "*" / "pipeline.jsonl"))):
        run, part = Path(path).parts[-3], Path(path).parts[-2]
        suite = {}
        if part == "synthetic_acceptance":
            vf = BOOT / "validation" / f"{run}_synthetic_acceptance.json"
            suite = {c["id"]: c for c in json.loads(vf.read_text())["cases"]} if vf.exists() else {}
        for line in Path(path).read_text().splitlines():
            rec = json.loads(line)
            if not rec.get("model_called"):
                continue
            cid = rec["case_id"]
            if cid in suite:
                c = suite[cid]
                yield run, rec, (c["question"], c.get("intake"), c["evidence"], gate27.registry_for(c, "acceptance"))
            elif part.startswith("dev20") and cid in dev:
                yield run, rec, (dev[cid]["question"], None, dev[cid]["evidence"], dev_registry)
            elif part.startswith("heldout") and cid in held:
                yield run, rec, (held[cid]["question"], None, held[cid]["evidence"], held_registry)


def _outputs(rec):
    outs = list(rec.get("raw_outputs") or [rec["raw_output"]])
    for k in ("language_retry", "value_retry", "branch_retry", "choice_retry", "status_retry", "conclusion_retry"):
        if rec.get(k):
            outs += rec[k].get("raw_outputs") or [rec[k].get("raw_output")]
    return outs


def test_over_every_recorded_answer_the_amount_check_fires_only_on_three_genuine_omissions():
    fired, total = set(), 0
    for run, rec, (question, intake, evidence, registry) in _questions_and_answers():
        prepared = guard.prepare(question, intake, evidence, registry, "2026-11-02")
        parts = prepared["parts"] or [{"evidence": prepared["selection"]["admissible"], "status_code": None}]
        for i, raw in enumerate(_outputs(rec)):
            try:
                parsed = json.loads(raw)
                answer, cites = parsed["answer"], set(parsed["citations"])
            except (TypeError, ValueError, KeyError):
                continue
            part = parts[min(i, len(parts) - 1)]
            texts = [e.get("text", "") for e in part["evidence"] if e["id"] in cites]
            code = part.get("status_code") or (prepared["selection"]["context"] or {}).get("status_code")
            total += 1
            if branch_coverage.omitted_values(answer, texts, code):
                fired.add((run, rec["case_id"]))
    assert total >= 2100
    # A05Z-16 (the reduced fee given as the fee; wrong end to end in the 005-Z run), A10-16 (the same shape, 010) and A11-11.
    # The 012 run: the check fired on the real first answers of A12-11 and A12-49, where the word rule was silent, and the
    # retried answers were correct (test_mission012_real_run). The pre-012 record is unchanged.
    assert fired == {("mission005z", "A05Z-16"), ("mission010", "A10-16"), ("mission011", "A11-11"),
                     ("mission012", "A12-11"), ("mission012", "A12-49")}
    assert {c for c in fired if c[0] != "mission012"} == {("mission005z", "A05Z-16"), ("mission010", "A10-16"), ("mission011", "A11-11")}


def test_question_reading_is_unchanged_since_the_011_freeze():
    """Mission 012 changes only the branch check, so no pre-inference result can change."""
    for rel in ("waymaker_ai/evidence_admissibility.py", "artemis_bootstrap/item_coverage.py"):
        shown = subprocess.run(["git", "show", f"{FREEZE_COMMIT_011}:experiments/waymaker-ai/{rel}"], cwd=BOOT, capture_output=True)
        if shown.returncode:
            pytest.skip("needs git history for the 011 freeze commit")
        assert shown.stdout == (BOOT.parent / rel).read_bytes()
