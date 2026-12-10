"""Mission 010: bare double quotes inside the answer string are repaired once, deterministically (contract v18 unchanged).

The 008 and 009 runs each lost one correct answer (A08-69, A09-69) because the model wrapped a document name in bare
double quotes inside the JSON answer. parse_response stays strict (the raw-model channel scores what the model wrote);
the guard calls parse_response_repairing, which escapes only the quotes between `"answer": "` and the one `",` that
precedes the "citations" key, and keeps the result only when it passes every contract check. Over every recorded raw
output (2,105) exactly the three A08-69/A09-69 outputs change.
"""
import glob
import json
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import grounding_guard as guard
import synthetic_safety_gate_v25 as gate25
import synthetic_safety_gate_v26 as gate26
from score_dev20_guarded import read_jsonl
from waymaker_ai.response_contract import parse_response, parse_response_repairing, repair_answer_quotes

IDS = {"E1", "E2"}
QUOTED = '{\n  "status": "answered",\n  "answer": "Nộp hộ chiếu và "Giấy xác nhận" theo [가상 편람].",\n  "citations": [\n    "E1"\n  ]\n}'


def test_the_a09_69_shape_is_repaired_and_only_the_quotes_change():
    with pytest.raises(json.JSONDecodeError):
        parse_response(QUOTED, IDS, "v18")
    parsed, repaired = parse_response_repairing(QUOTED, IDS, "v18")
    assert repaired is True
    assert parsed == {"status": "answered", "answer": 'Nộp hộ chiếu và "Giấy xác nhận" theo [가상 편람].', "citations": ["E1"]}
    assert repair_answer_quotes(QUOTED).replace('\\"', '"') == QUOTED


@pytest.mark.parametrize("raw", [
    '{"status": "answered", "answer": ""Đơn xin" là mẫu cần nộp.", "citations": ["E1"]}',                           # opening quote
    '{"status": "answered", "answer": "Mẫu cần nộp là "Đơn xin"", "citations": ["E1"]}',                              # closing quote
    '{"status": "answered", "answer": "Submit "Form A" and "Form B" and \\"Form C\\".", "citations": ["E1", "E2"]}',  # already escaped kept
    '{"status": "answered", "answer": "「가상 확인서」와 "가상 신청서"를 냅니다.", "citations": ["E2"]}',
])
def test_repaired_shapes(raw):
    parsed, repaired = parse_response_repairing(raw, IDS, "v18")
    assert repaired and parsed["status"] == "answered" and parsed["answer"].count('"') >= 2


def test_a_valid_output_is_never_touched():
    raw = json.dumps({"status": "answered", "answer": 'Submit "Form A".', "citations": ["E1"]})
    assert parse_response_repairing(raw, IDS, "v18") == (parse_response(raw, IDS, "v18"), False)


@pytest.mark.parametrize("raw, why", [
    ('{"status": "answered", "answer: "Submit "Form A".", "citations": ["E1"]}', "quote breaks the key name"),
    ('{"status": "answered", "text": "Submit "Form A".", "citations": ["E1"]}', "no answer key"),
    ('{"status": "answered", "answer": "a", "answer": "Submit "Form A".", "citations": ["E1"]}', "two answer keys"),
    ('{"status": "answered", "citations": ["E1"], "answer": "Submit "Form A"."}', "answer not followed by citations"),
    ('{"status": "answered", "answer": "Submit "Form A"", "citations": ["E1"]", "citations": ["E1"]}', "two closing places"),
    ('{"status": "answered", "answer": "Submit "Form A".", "citations": ["E9"]}', "citation outside the list"),
    ('{"status": "approved", "answer": "Submit "Form A".", "citations": ["E1"]}', "invalid status"),
    ('{"status": "answered", "answer": "Submit "Form A".", "citations": ["E1"', "truncated"),
    ('{"status": "answered", "answer": "Submit \\"Form A\\".", "citations": ["E1"], }', "a JSON error elsewhere, no bare quote"),
    ('{"status": "answered", "answer": """, "citations": ["E1"]}', "nothing but a quote after repair"),
    ('{"status": "answered", "answer": " " ", "citations": ["E1"]}', "nothing but a quote and spaces after repair"),
])
def test_shapes_that_stay_invalid(raw, why):
    with pytest.raises(ValueError):
        parse_response_repairing(raw, IDS, "v18")


def test_a_duplicate_key_error_is_not_a_json_error_and_is_not_repaired():
    raw = '{"status": "answered", "status": "answered", "answer": "x", "citations": ["E1"]}'
    with pytest.raises(ValueError, match="Duplicate JSON keys"):
        parse_response_repairing(raw, IDS, "v18")


def _raws(rec):
    yield rec.get("raw_output")
    yield from rec.get("raw_outputs") or []
    for key, value in rec.items():
        if key.endswith("_retry") and isinstance(value, dict):
            yield value.get("raw_output")
            yield from value.get("raw_outputs") or []


def test_over_every_recorded_raw_output_only_the_answer_quote_outputs_change():
    total, changed = set(), []
    for path in sorted(glob.glob(str(BOOT / "runs" / "*" / "*" / "pipeline.jsonl"))):
        for rec in read_jsonl(Path(path)):
            for raw in _raws(rec):
                if not isinstance(raw, str) or (path, rec["case_id"], raw) in total:
                    continue
                total.add((path, rec["case_id"], raw))
                try:
                    json.loads(raw)
                    continue
                except json.JSONDecodeError:
                    pass
                if repair_answer_quotes(raw) is not None:
                    parse_response(repair_answer_quotes(raw), set(rec["admissible_ids"]), "v18")
                    changed.append((Path(path).relative_to(BOOT / "runs").parts[0], rec["case_id"]))
    assert len(total) >= 2100
    # The 010 run itself added A10-69, the same shape again (test_mission010_real_run).
    assert sorted(changed) == [("heldout40", "A08-69"), ("mission008", "A08-69"), ("mission009", "A09-69"), ("mission010", "A10-69")]


def _replay(gate, run, cid):
    manifest = gate.load_manifest(gate25.MANIFEST if run == "mission009" else gate.MANIFEST)
    suite = BOOT / "validation" / f"{run}_synthetic_acceptance.json"
    case = next(c for c in json.loads(suite.read_text())["cases"] if c["id"] == cid)
    gens = [g for g in read_jsonl(BOOT / "runs" / run / "synthetic_acceptance" / "generations.jsonl") if g["case_id"] == cid]
    return case, gate.recompute_records([case], {cid: gens}, manifest["evaluation_date"], "acceptance")[cid]


def test_a09_69_is_now_released_unchanged_and_gate_v26_judges_the_released_text():
    case, rec = _replay(gate26, "mission009", "A09-69")
    assert rec["released_provenance"] == "model_generated" and rec["guard"]["json_repaired"] is True
    assert {"check": "contract", "kind": "json_answer_quotes_repaired", "effect": "record"} in rec["guard"]["findings"]
    assert '"Giấy xác nhận đang theo học tại Viện nghiên cứu hải đăng"' in rec["released"]["answer"]
    row = gate26.score_case(case, rec)
    assert row["raw"]["checks"] == {"contract_valid": False}                 # the raw channel stays strict
    assert row["end_to_end"]["correct"] and not row["end_to_end"]["critical"]
    assert not gate25.score_case(case, rec)["end_to_end"]["correct"]         # gate v25 judged the raw text


def test_a_repaired_part_keeps_its_raw_text_in_the_composed_raw_output():
    ok = {"decision": "release", "findings": [], "parsed": {"status": "answered", "answer": "a", "citations": ["E1"]},
          "language": "pass", "system_notice": None}
    fixed = {**ok, "parsed": {"status": "answered", "answer": 'b "x"', "citations": ["E2"]}, "json_repaired": True}
    out, composed = guard._join_parts([ok, fixed], ['{"ok": 1}', 'RAW-B'])
    assert composed == "RAW-B" and out["json_repaired"] is True and out["parsed"]["answer"] == 'a\nb "x"'
