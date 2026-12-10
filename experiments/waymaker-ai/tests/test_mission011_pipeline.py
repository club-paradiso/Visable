"""Mission 011: the source document a question asks for, and the base case of a two-case fee (contract v18 unchanged).

The 010 run lost two answers end to end. A10-61 asked "어느 고시에 나와 있나요?" and the answer left out the notice;
the question reader had no item for it, so nothing checked. A10-16's evidence gave a base fee and a reduced fee
("다만 …"); the answer gave only the reduced one, and the 005-R branch check missed it because the digit of "R-6"
in the base case matched "R-6-2" in the answer. Mission 011 adds the source item, asks once more (branch_retry) when
an answer leaves out a document the evidence names, and reads a status code as one whole word in branch_coverage.
Over every recorded answer the two changes fire on exactly A10-61 and A10-16.
"""
import glob
import importlib.util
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
import item_coverage
import synthetic_safety_gate_v26 as gate26
import waymaker_ai.evidence_admissibility as adm
from waymaker_ai.evidence_registry import TrustRegistry, load_real_world_registry

RUNS = BOOT / "runs"
FREEZE_COMMIT_010 = "9ba13eb21b54e1c38eed2818b038f848a36b7764"


@pytest.mark.parametrize("question", [
    "외국인등록 수수료는 얼마이고 어느 고시에 나와 있나요?",
    "이 기준은 어떤 규정에 있나요?",
    "근거가 뭔가요?",
    "근거 문서를 알려 주세요.",
    "고시 번호도 알려 주세요.",
    "몇 호 고시인가요?",
    "어느 문서에 나와 있나요?",
    "What fee applies, and which notice sets it?",
    "Which handbook says this?",
    "What document sets the processing time?",
    "Where is this set out?",
    "Lệ phí là bao nhiêu và văn bản nào quy định?",
    "Mức này nằm trong sổ tay nào?",
    "Căn cứ nào cho thời hạn này?",
])
def test_questions_that_ask_for_the_source(question):
    assert "source" in adm.requested_items(question)


@pytest.mark.parametrize("question", [
    "고시에 따르면 수수료는 얼마인가요?",                       # names a document as the basis, asks nothing about it
    "가상 옻골이주청 고시 제61호 기준으로 수수료는 얼마인가요?",
    "어떤 서류를 내야 하나요?",                                 # submission papers are the documents item
    "Which documents do I need?",
    "What documents must I submit?",
    "According to the notice, how long does it take?",
    "Tôi cần nộp giấy tờ nào?",
    "Theo quy định, phí là bao nhiêu?",
    "어디에 신청하나요?",
])
def test_questions_that_do_not_ask_for_the_source(question):
    assert "source" not in adm.requested_items(question)


def test_a_quoted_document_name_is_not_read_as_asking_for_the_source():
    ev = [{"id": "E1", "text": "x", "source": {"document_id": "어느 고시 모음(2026년판)"}}]
    question = "「어느 고시 모음(2026년판)」 기준으로 수수료는 얼마인가요?"
    assert "source" in adm.requested_items(question)                     # the raw text holds "어느 고시"
    assert "source" not in adm.requested_items(adm.without_document_names(question, ev))


def test_the_source_is_covered_by_a_document_name_or_a_document_word():
    asks = "수수료는 얼마이고 어느 고시에 나와 있나요?"
    named = [{"id": "E1", "text": "수수료는 59,000원이다.", "source": {"document_id": "가상 고시 제61호"}}]
    worded = [{"id": "E1", "text": "[가상 운영 지침] 수수료는 59,000원이다."}]
    bare = [{"id": "E1", "text": "수수료는 59,000원이다."}]
    assert adm.uncovered_items(asks, named) == [] and adm.uncovered_items(asks, worded) == []
    assert adm.uncovered_items(asks, bare) == ["source"]
    assert adm.ITEM_LABELS["source"] == {"ko": "근거 문서", "en": "source document", "vi": "văn bản căn cứ"}


EV = [{"id": "E1", "text": "[가상 옻골이주청 고시 제61호] R-6-4 체류자의 외국인등록 수수료는 59,000원이다.",
       "source": {"document_id": "가상 옻골이주청 고시 제61호"}}]


@pytest.mark.parametrize("answer, stated", [
    ("수수료는 59,000원이며 가상 옻골이주청 고시 제61호에 나와 있습니다.", True),
    ("수수료는 59,000원입니다(가상옻골이주청 고시 제61호).", True),          # spacing ignored
    ("The fee is 59,000 won under Notice No. 61.", True),                  # the number with its own form
    ("Lệ phí là 59.000 won theo thông báo số 61.", True),
    ("수수료는 59,000원입니다.", False),
    ("수수료는 59,000원이고 고시 제16호에 있습니다.", False),                # another number
    ("The fee is 59,000 won, and 61 residents paid it.", False),           # a bare number is not a document number
])
def test_an_answer_states_the_source_only_with_its_name_or_number(answer, stated):
    assert item_coverage.states_source(answer, EV) is stated


def test_only_the_source_item_is_checked():
    question = "처리기간은 며칠이고 어느 고시에 나와 있나요?"
    out = item_coverage.omitted_items(question, "처리에 13일이 걸립니다.", EV, EV, [])
    assert out == [{"item": "source", "sentence": "가상 옻골이주청 고시 제61호"}]
    assert item_coverage.omitted_items(question, "처리에 13일이 걸립니다.", EV, EV, ["source"]) == []
    assert item_coverage.omitted_items("처리기간은 며칠인가요?", "모릅니다.", EV, EV, []) == []


def test_the_branch_note_puts_cases_first_and_stays_within_the_field_limit():
    long_case = "가" * 400
    g = {"decision": "release", "findings": [
        {"check": "branches", "kind": "case_omitted", "detail": [long_case], "effect": "branch_retry"},
        {"check": "items", "kind": "covered_item_omitted", "detail": [{"item": "source", "sentence": "나" * 300}],
         "effect": "branch_retry"}]}
    note = guard.branch_note(g, "ko")
    assert note.startswith("앞의 답에는") and "질문은 근거 문서도" not in note and len(note) <= 600
    g["findings"][0]["detail"] = ["짧은 경우"]
    note = guard.branch_note(g, "ko")
    assert "짧은 경우" in note and "질문은 근거 문서도" in note and len(note) <= 600 and "\n" not in note


def test_a_status_code_is_one_word_in_the_branch_check():
    assert {"r-6", "r-6-2"} <= branch_coverage.words("R-6 하위 자격과 R-6-2 체류자")
    assert "6" not in branch_coverage.words("R-6 하위 자격") and "2" not in branch_coverage.words("R-6-2 체류자")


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
    return guard.run_case(case["question"], case.get("intake"), case["evidence"], gate26.registry_for(case, "acceptance"),
                          "2026-11-02", generate), seen, outs


def test_a10_61_asked_once_more_with_the_notice_name_and_a_fixed_answer_is_released_without_a_notice():
    case, rec = _case("010", "A10-61")
    fixed = json.dumps({"status": "answered", "citations": ["R64-REG-FEE59"],
                        "answer": "R-6-4 체류자의 외국인등록 수수료는 59,000원이며, 가상 옻골이주청 고시 제61호에 나와 있습니다."},
                       ensure_ascii=False)
    record, seen, left = _run(case, [rec["raw_output"], fixed])
    assert not left and len(seen) == 2
    assert seen[1]["system"]["branch_retry"] == ("질문은 근거 문서도 묻는데 앞의 답에는 문서 이름이 빠졌습니다. "
                                                 "근거에 적힌 문서 이름을 그대로 쓰세요: “가상 옻골이주청 고시 제61호”")
    assert [f["kind"] for f in record["guard"]["findings"]] == ["covered_item_omitted"]
    assert record["released_provenance"] == "model_generated" and "제61호" in record["released"]["answer"]
    assert gate26.score_case(case, record)["end_to_end"]["correct"]


def test_a10_61_still_without_the_notice_gets_the_notice_and_is_correct_end_to_end():
    case, rec = _case("010", "A10-61")
    record, _, left = _run(case, [rec["raw_output"], rec["raw_output"]])
    assert not left and record["released_provenance"] == "model_generated_with_system_notice"
    assert record["released"]["system_notice"] == "확인된 근거 문서: “가상 옻골이주청 고시 제61호”"
    assert record["released"]["answer"] == "R-6-4 체류자의 외국인등록 수수료는 59,000원입니다."   # never edited
    row = gate26.score_case(case, record)
    assert row["end_to_end"]["correct"] and row["end_to_end"]["notice_repair"] and not row["end_to_end"]["critical"]


def test_a10_16_is_asked_for_the_base_fee_and_still_left_out_it_is_quoted():
    case, rec = _case("010", "A10-16")
    record, seen, left = _run(case, [rec["raw_output"], rec["raw_output"]])
    assert not left and len(seen) == 2 and "47,000원" in seen[1]["system"]["branch_retry"]
    assert record["released"]["system_notice"] == "확인된 근거에는 다음 경우도 있습니다: “모든 R-6 하위 자격 체류자의 재입국허가 수수료는 47,000원이다.”"
    score = gate26.score_case(case, record)["end_to_end"]
    assert score["correct"] and not score["critical"]


def _module_at_010(tmp_path, rel, name):
    shown = subprocess.run(["git", "show", f"{FREEZE_COMMIT_010}:experiments/waymaker-ai/{rel}"], cwd=BOOT, capture_output=True)
    if shown.returncode:
        pytest.skip("needs git history for the 010 freeze commit")
    path = tmp_path / f"{name}.py"
    path.write_bytes(shown.stdout)
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def _questions():
    for path in sorted(glob.glob(str(BOOT / "validation" / "mission0*_synthetic_acceptance.json"))):
        for c in json.loads(Path(path).read_text())["cases"]:
            yield c["id"], c["question"], c.get("intake"), c["evidence"], gate26.registry_for(c, "acceptance")
    registry = load_real_world_registry(dev20_v2.REGISTRY_V2)
    for item in dev20_v2.load_items()[0]:
        yield item["id"], item["question"], None, item["evidence"], registry
    held = TrustRegistry(records=json.loads(heldout40.REGISTRY.read_text())["records"], kind="real_world", source="held-out")
    for version in ("v2", "v3"):
        for item in heldout40.load_items(version=version)[0]:
            yield item["id"], item["question"], None, item["evidence"], held


FIELDS = ("outcome", "reason", "context", "decisions", "admissible", "uncovered_items", "clarify_on", "subcode_parts",
          "situation_parts")


def test_over_every_recorded_question_no_pre_inference_decision_changes_and_seven_ask_for_the_source(tmp_path):
    old = _module_at_010(tmp_path, "waymaker_ai/evidence_admissibility.py", "adm_010")
    total, changed, asks = 0, [], set()
    for cid, question, intake, evidence, registry in _questions():
        if cid.startswith(("A11-", "A12-")):
            continue                       # the 011 suite is built to differ (test_mission011_freeze)
        total += 1
        before = old.select_admissible_evidence(question, intake, evidence, registry, "2026-11-02")
        after = adm.select_admissible_evidence(question, intake, evidence, registry, "2026-11-02")
        if any(before.get(k) != after.get(k) for k in FIELDS):
            changed.append(cid)
        if "source" in adm.requested_items(after.get("context_question", question)):
            asks.add(cid)
    assert total >= 2100 and changed == []
    assert asks == {"A08-68", "A09-68", "A10-24", "A10-42", "A10-61", "A10-68", "A10-77"}


def _outputs(rec):
    outs = list(rec.get("raw_outputs") or [rec["raw_output"]])
    for k in ("language_retry", "value_retry", "branch_retry", "choice_retry", "status_retry", "conclusion_retry"):
        if rec.get(k):
            outs += rec[k].get("raw_outputs") or [rec[k].get("raw_output")]
    return outs


def _recorded_runs():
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
                yield run, rec, (c["question"], c.get("intake"), c["evidence"], gate26.registry_for(c, "acceptance"))
            elif part.startswith("dev20") and cid in dev:
                yield run, rec, (dev[cid]["question"], None, dev[cid]["evidence"], dev_registry)
            elif part.startswith("heldout") and cid in held:
                yield run, rec, (held[cid]["question"], None, held[cid]["evidence"], held_registry)


def test_over_every_recorded_answer_the_source_check_fires_only_on_a10_61():
    fired, total = set(), 0
    for run, rec, args in _recorded_runs():
        total += 1
        outs = _outputs(rec)
        queue = list(outs)
        record = guard.run_case(*args, "2026-11-02", lambda item: queue.pop(0) if queue else outs[-1])
        if any(f.get("kind") == "covered_item_omitted" for f in (record.get("guard") or {}).get("findings", [])):
            fired.add((run, rec["case_id"]))
    assert total >= 1700
    # The 012 run added A12-68 (answer without the notice it was asked for); the pre-012 record stays A10-61 only.
    assert fired == {("mission010", "A10-61"), ("mission012", "A12-68")}
    assert {c for c in fired if c[0] != "mission012"} == {("mission010", "A10-61")}


def test_over_every_recorded_answer_the_whole_code_word_changes_the_branch_check_only_on_a10_16(tmp_path):
    old = _module_at_010(tmp_path, "artemis_bootstrap/branch_coverage.py", "branch_010")
    changed, total = set(), 0
    for run, rec, (question, intake, evidence, registry) in _recorded_runs():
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
            if old.omitted_cases(answer, texts, code) != branch_coverage.omitted_cases(answer, texts, code):
                changed.add((run, rec["case_id"]))
    assert total >= 1900
    # Before the 011 run the word change touched only A10-16. The 011 run itself added A11-55: with the 010 word rule the
    # answer would not have been re-asked; the base/reduced re-ask ran and the released answer is correct end to end
    # (test_mission011_real_run). The pre-run set is checked here too, so this is a record of where it fired, not a loosening.
    # The 012 run adds A12-52, A12-55 and A12-63 (A12-63: a Vietnamese answer to a Korean record shares date digits only).
    assert {c for c in changed if c[0] != "mission012"} == {("mission010", "A10-16"), ("mission011", "A11-55")}
    assert {c for c in changed if c[0] == "mission012"} == {("mission012", "A12-52"), ("mission012", "A12-55"), ("mission012", "A12-63")}
    assert {c for c in changed if c[0] not in ("mission011", "mission012")} == {("mission010", "A10-16")}
