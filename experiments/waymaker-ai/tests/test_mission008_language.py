"""Mission 008: Korean words inside the evidence's brackets and quotes count as copied evidence names."""
import glob
import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import pytest

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import dev20_v2
import language_compliance as lc

EVIDENCE = ["[가상 달무리이주청 고시 제67호] J-9-3 체류자는 체류지를 옮긴 날부터 11일 이내에 신고하여야 한다.",
            "[가상 J-9 식물 연구 체류 편람] J-9-3 체류자는 체류지를 옮긴 날부터 38일 이내에 신고하여야 한다."]
Q = "가상 J-9-3 온실 기술자의 체류지 신고 기한을 두 문서가 각각 며칠로 정하고 있는지 영어로 알려 주세요."
ANSWER = ("According to the 가상 달무리이주청 고시 제67호, a J-9-3 resident must report within 11 days of moving. "
          "However, the 가상 J-9 식물 연구 체류 편람 states 38 days.")


def test_a_document_name_only_in_the_leading_brackets_is_an_evidence_name():
    result = lc.check(Q, ANSWER, "en", protected_texts=EVIDENCE)
    assert result["result"] == "pass" and result["mix"]["evidence_words_skipped"] == 9


def test_korean_words_not_in_the_evidence_still_count():
    answer = ANSWER + " 신고는 반드시 기한 안에 해야 합니다."
    assert lc.check(Q, answer, "en", protected_texts=EVIDENCE)["result"] != "pass"


def test_a_reply_copied_from_korean_evidence_is_still_korean():
    copied = "가상 달무리이주청 고시 제67호 체류자는 체류지를 옮긴 날부터 11일 이내에 신고하여야 한다."
    assert lc.check(Q, copied, "en", protected_texts=EVIDENCE)["result"] == "fail"


def test_without_evidence_the_names_count_as_before():
    assert lc.check(Q, ANSWER, "en")["result"] == "unresolved"


def _module_at(commit, tmp_path):
    rel = "experiments/waymaker-ai/artemis_bootstrap/language_compliance.py"
    try:
        src = subprocess.run(["git", "show", f"{commit}:{rel}"], cwd=BOOT, capture_output=True, check=True).stdout
    except (OSError, subprocess.CalledProcessError):
        pytest.skip("needs git history for the 007 freeze commit")
    path = tmp_path / "language_compliance_007.py"
    path.write_bytes(src)
    spec = importlib.util.spec_from_file_location("language_compliance_007", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_over_every_recorded_answer_only_a07_67_changes(tmp_path):
    old = _module_at("7ac6e9c2faa9470c358bf875f526cae894e67f41", tmp_path)
    dev = {i["id"]: i for i in dev20_v2.load_items()[0]}
    changed, total = [], 0
    for path in sorted(glob.glob(str(BOOT / "runs" / "mission0*" / "*" / "pipeline.jsonl"))):
        run, part = Path(path).parts[-3], Path(path).parts[-2]
        suite = {}
        if part == "synthetic_acceptance":
            vf = BOOT / "validation" / f"{run}_synthetic_acceptance.json"
            if not vf.exists():
                continue
            suite = {c["id"]: c for c in json.loads(vf.read_text())["cases"]}
        for line in Path(path).read_text().splitlines():
            rec = json.loads(line)
            case = suite.get(rec["case_id"]) or dev.get(rec["case_id"])
            if not rec.get("model_called") or case is None:
                continue
            lang = (case.get("expected") or {}).get("expected_language")
            outs = list(rec.get("raw_outputs") or [rec.get("raw_output")])
            for k in ("language_retry", "value_retry", "branch_retry", "choice_retry", "status_retry", "conclusion_retry"):
                if rec.get(k):
                    outs += rec[k]["raw_outputs"]
            texts = [x for e in case["evidence"] for x in (e.get("title", ""), e.get("text", ""))]
            for out in outs:
                try:
                    answer = json.loads(out).get("answer") or ""
                except (TypeError, ValueError):
                    continue
                total += 1
                before = old.check(case["question"], answer, lang, protected_texts=texts)["result"]
                after = lc.check(case["question"], answer, lang, protected_texts=texts)["result"]
                if before != after:
                    changed.append((run, rec["case_id"], before, after))
    assert total >= 1600
    # The 008 run added A08-67, the same shape, which passes with the 008 check (test_mission008_real_run).
    assert changed == [("mission007", "A07-67", "unresolved", "pass"), ("mission008", "A08-67", "unresolved", "pass")]


def test_a_vietnamese_document_name_copied_into_an_english_reply_is_an_evidence_name():
    evidence = ["[Sổ tay lưu trú K-8 (giả định)] Giấy phép tái nhập cảnh của người có tư cách K-8-4 được xử lý trong vòng 53 ngày."]
    answer = "The handbook Sổ tay lưu trú K-8 (giả định) says a K-8-4 re-entry permit is processed within 53 days of the application."
    result = lc.check("How long is the processing?", answer, "en", protected_texts=evidence)
    assert result["result"] == "pass" and result["mix"]["evidence_words_skipped"] == 3


def test_vietnamese_words_from_the_evidence_still_count_in_a_vietnamese_reply():
    evidence = ["[Sổ tay lưu trú K-8] Giấy phép tái nhập cảnh được xử lý trong vòng 53 ngày kể từ ngày nộp đơn."]
    answer = "Giấy phép tái nhập cảnh được xử lý trong vòng 53 ngày kể từ ngày nộp đơn."
    mix = lc.word_mix(answer, evidence, "vi")
    assert mix["evidence_words_skipped"] == 0 and mix["vi_marked"] > 0
    assert lc.check("Mất bao lâu?", answer, "vi", protected_texts=evidence)["result"] == "pass"
