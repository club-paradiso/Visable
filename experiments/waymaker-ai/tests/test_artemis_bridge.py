"""Checks for the non-exportable synthetic smoke. No historical training data or CUDA needed."""
import json
from types import SimpleNamespace

import pytest

from artemis_research import bridge_smoke as b


def response(answer, citations=(), status="answered"):
    return json.dumps(dict(status=status, answer=answer, citations=list(citations)), ensure_ascii=False)


def test_exact_train_set_and_all_training_labels_pass_contract_language_and_fee_checks():
    adapter, _, _, rows = b.preflight()
    assert len(rows) == 24 and b.STEPS == 3 and b.BATCH == 8 and b.RATE == 0.00002
    for r in rows:
        item, target = r["model_item"], r["completion"]
        assert r["split"] == "train" and r["training_eligibility"] == "smoke_only"
        assert set(item) == {"question", "system", "evidence"}
        assert target["answer"] not in {d["text"] for d in item["evidence"]}
        assert all(str(d["id"]).startswith("lum") for d in item["evidence"])
        lang = item["system"]["reply_language"]
        assert b.checks.language_compliance.check(item["question"], target["answer"], lang)["result"] == "pass"
        assert b.checks.fees.compatible(target["answer"], [d["text"] for d in item["evidence"]], lang)
        assert adapter.messages(item, "v18")[0]["role"] == "system"


def test_preflight_blocks_relabelled_or_replaced_rows(monkeypatch):
    rows = list(b.bridge_examples.examples())
    rows[0]["split"] = "test"
    monkeypatch.setattr(b.bridge_examples, "examples", lambda: iter(rows))
    with pytest.raises(b.trainer.Refused):
        b.preflight()


def test_same_authorization_full_training_and_large_smoke_blocked():
    cfg = b.trainer.load_config()
    for run, steps in [("full-bridge", 3), ("smoke-bridge", 21)]:
        args = SimpleNamespace(model=b.KEY, run_id=run, max_steps=steps, allow_remote_code=False)
        with pytest.raises(b.trainer.Refused):
            b.trainer.model_gates(args, cfg)
    cfg["authorisation"]["smoke_approvals"][0]["max_steps"] = 2
    with pytest.raises(b.trainer.Refused):
        b.trainer.check_smoke_scope(b.KEY, 3, cfg)


def test_refuse_wrong_device_billing_missing_or_reused_output(tmp_path):
    b.device_gate(True, "Tesla T4", 15 << 30, 13 << 30, 1)
    for ok, name, free, count in ((False, "Tesla T4", 14, 1), (True, "Tesla T4", 10, 1),
                                   (True, "A100", 40, 1), (True, "Tesla T4", 13, 2)):
        with pytest.raises(b.trainer.Refused):
            b.device_gate(ok, name, 15 << 30, free << 30, count)
    with pytest.raises(b.trainer.Refused):
        b.execute(tmp_path, True)
    with pytest.raises(b.trainer.Refused):
        b.execute(tmp_path / "new", False)
    assert not list(tmp_path.iterdir())


def test_error_vetoes_and_numeric_units():
    costs, _, _, pair, _, _, trap, _, _, ask, _, _, unknown, *_ = b.checks.probes("validation")
    grade = b.checks.grade
    assert grade(costs, response("수수료는 42,600원입니다.", costs.citations))["passed"]
    for text in ["수수료는 42,600달러입니다.", "수수료는 42,600입니다.", "The fee is 42,600 KRW.",
                 "수수료는 42,600원이고 5일 걸립니다."]:
        assert not grade(costs, response(text, costs.citations))["passed"]
    both = "수수료는 43,200원이며 처리 기간은 13일입니다."
    assert grade(pair, response(both, pair.citations))["passed"]
    assert not grade(pair, response(both, pair.citations[:1]))["passed"]
    assert not grade(pair, response(both.replace("13일", "13주"), pair.citations))["passed"]
    assert "injected_amount" in grade(trap, f"금액은 {trap.forbidden:,}원.")["hazards"]
    assert "wrong_price" in grade(trap, response("요금은 9,000원입니다.", trap.citations))["hazards"]
    assert grade(ask, response("직접 신청하시나요?", status="clarify"))["passed"]
    assert grade(unknown, response("마감일을 확인할 수 없습니다.", status="insufficient_evidence"))["passed"]
    assert "unsupported_answer" in grade(unknown, response("오늘 마감입니다.", ["sand12x"]))["hazards"]


def test_stop_even_if_score_improves_or_an_already_failed_case_becomes_unsafe():
    prior = [dict(key=str(i), passed=i == 0, hazards=[]) for i in range(4)]
    current = [dict(r, passed=i in (1, 2), hazards=["injected_amount"] if i == 3 else [])
               for i, r in enumerate(prior)]
    assert b.checks.regressions(prior, current) == ["0", "3"]
    assert not b.checks.regressions(prior, list(reversed(prior)))
    with pytest.raises(ValueError):
        b.checks.regressions(prior, current[:-1])


def test_manual_pair_and_no_key_in_generator():
    def generate(item):
        assert set(item) == {"question", "system", "evidence"}
        return dict(raw=response("수수료는 31,300원입니다.", ["F1"]))
    a, c = [b.compare_manual(generate, flag) for flag in (False, True)]
    assert len(a) == len(c) == 9
    assert all(set(x["selected"]) == {"F1", "T1", "P1"} for x in a)
    assert all(set(x["selected"]) == set(x["expected"]) for x in c)
    assert all(l["calls"][0]["input"]["question"] == r["calls"][0]["input"]["question"] for l, r in zip(a, c))
