"""Routing and release gates. These transport fakes are not inference results."""
import json
from http.client import HTTPConnection
from threading import Thread

import pytest

from artemis_research import waymaker_trial as wm, waymaker_benchmark as bench


@pytest.mark.parametrize("case", [
    {"number": 1, "topic": "fee", "agent": "athena"},
    {"number": True, "topic": "fee"}, {"number": 7, "topic": "both"},
    {"number": 2, "topic": "unknown"}, {"question": "F-6"},
    {"number": 2, "topic": "fee", "manual_topics": ["fee"]},
])
def test_closed_trial_input(case):
    with pytest.raises(ValueError):
        wm.plan(case)


def test_trial_releases_only_supported_claims(monkeypatch):
    loaded = []

    class Fake:
        setup = {}
        selective = False

        def __init__(self, path, size, digest, *, gpu):
            assert not gpu
            loaded.append((path, size, digest))

        def check(self):
            pass

        def generate(self, item, counters, *, serial):
            doc, = item["evidence"]
            counters["logit_rows"] += 1 if self.selective else 2
            counters["model_steps"] += 1
            counters["generated_tokens"] += 1
            return json.dumps(dict(status="answered", answer=doc["text"], citations=[doc["id"]]))

    monkeypatch.setattr(wm.runtime, "Session", Fake)
    runner = wm.Trial("light", "deep")
    for topic, agent, refs in [
        ("fee", "artemis", ["F2"]), ("both", "athena", ["F2", "T2"]), ("processing_time", "artemis", ["T2"]),
    ]:
        result = runner.answer(dict(number=2, topic=topic))
        assert result["agent"] == agent
        assert result["stats"]["calls"] == result["stats"]["supported"] == len(refs)
        assert [s["id"] for s in result["reply"]["sources"]] == refs
        assert result["stats"]["resident"] == (topic == "processing_time")
    report = bench.measure(runner)
    assert len(report["turns"]) == 9 and report["identical"] == 3
    runner = wm.Trial("light", "deep")
    report = bench.profile(runner, tune=True)
    assert report["tuning"]["identical"] == 18
    assert len(report["tuning"]["turns"]) == 18
    assert not runner.serial and not any(s.selective for s in runner.sessions.values())
    assert report["quality"] == dict(unique_answers=18, same_as_full=18, same_as_serial=3,
                                     calls=24, strict_json=24, supported=24)
    assert len(report["controls"]) == 12
    assert len(report["full"]) == len(report["turns"]) == 18
    assert set(report["switches"]) == {"artemis_to_athena", "athena_to_artemis"}
    for comparison in report["switches"].values():
        assert comparison["switch"]["session_us"]["n"] == 6
        assert comparison["same_role"]["route_us"]["n"] == 6
        assert comparison["paired_total_delta_ms"]["n"] == 6
    assert all(r["resident"] for r in report["turns"] + report["controls"])
    assert "Y-9-" not in json.dumps(report)
    assert [x[0] for x in loaded] == ["light", "deep"] * 2
    assert loaded[0][2] != loaded[1][2]
    assert loaded[1][1:] == (wm.ATHENA_SIZE, wm.ATHENA_SHA256)


def test_no_fallback_on_bad_weights(tmp_path):
    path = tmp_path / "wrong"
    path.write_bytes(b"invalid")
    trial = wm.Trial(path, path)
    for topic in ["both", "fee"]:
        with pytest.raises(ValueError):
            trial.answer(dict(number=2, topic=topic))
        assert not trial.sessions


def test_trial_rejects_remote_origin_text_and_non_assets(capsys):
    with wm.ThreadingHTTPServer(("127.0.0.1", 0), wm.Handler) as server:
        server.host = f"127.0.0.1:{server.server_port}"
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            for path, expected in [("/ai.html", 200), ("/backend/paradiso_backend.py", 404),
                                   ("/assets/../secret.js", 404)]:
                with_connection = HTTPConnection(server.host)
                with_connection.request("GET", path)
                response = with_connection.getresponse()
                assert response.status == expected
                if expected == 200:
                    assert b"data-waymaker-trial" in response.read()
                with_connection.close()
            for origin, expected in [("https://invalid.example", 403), ("http://" + server.host, 400)]:
                conn = HTTPConnection(server.host)
                conn.request("POST", "/trial", '{"question":"private-sentinel"}',
                             {"Content-Type": "application/json", "Origin": origin})
                assert conn.getresponse().status == expected
                conn.close()
        finally:
            server.shutdown()
            thread.join()
    assert "private-sentinel" not in str(capsys.readouterr())


@pytest.mark.parametrize("draft,accepted", [
    ([], 0), ([2, 3, 4], 3), ([2, 1, 4], 1), ([1, 1, 1], 0), ([2, 3, 4, 4], 3),
])
def test_every_token_requires_target_logits(draft, accepted):
    # The next token depends on the previous one. Reusing a rejected suffix
    # would give a different answer. Token 5 terminates, even mid-draft.
    import numpy as np

    class Model:
        input_ids = np.zeros(256, dtype=int)
        scores = np.zeros((256, 6))
        n_tokens = 0

        def n_ctx(self):
            return 256

        def eval(self, block):
            for token in block:
                self.input_ids[self.n_tokens] = token
                self.scores[self.n_tokens] = np.eye(6)[token + 1]
                self.n_tokens += 1

    output, steps, agreed = wm.runtime.greedy(Model(), [1], draft, lambda t: t == 5)
    assert output == [2, 3, 4] and agreed == accepted
    assert steps == 4 - accepted
    with pytest.raises(ValueError, match="overflow"):
        wm.runtime.greedy(Model(), [1] * 200, draft, lambda t: False)


@pytest.mark.parametrize("change", ["before", "during"])
def test_resident_weight_change_refuses_release(tmp_path, monkeypatch, change):
    path = tmp_path / "model"
    path.write_bytes(b"123")
    session = object.__new__(wm.runtime.Session)
    session.path, session.stamp = path, wm.runtime.identity(path)
    runner = wm.Trial(path, path)
    runner.sessions["artemis"] = session

    def replace():
        new = tmp_path / "replacement"
        new.write_bytes(b"456")
        new.replace(path)

    def generate(item, counters, **kwargs):
        assert change == "during"
        replace()
        doc, = item["evidence"]
        return json.dumps(dict(status="answered", answer=doc["text"], citations=[doc["id"]]))

    monkeypatch.setattr(session, "generate", generate)
    if change == "before":
        replace()
    with pytest.raises(ValueError, match="Weights changed"):
        runner.answer(dict(topic="fee", number=2))


def test_no_release_of_spoofed_result_and_timeout_poison(monkeypatch):
    from types import SimpleNamespace

    def forged(item, counters, **kwargs):
        doc, = item["evidence"]
        return json.dumps(dict(status="answered", answer=doc["text"], citations=["F3"]))

    runner = wm.Trial("light", "deep")
    runner.sessions["artemis"] = SimpleNamespace(generate=forged, check=lambda: None)
    payload = dict(number=2, topic="fee")
    result = runner.answer(payload)
    assert result["reply"]["status"] == "hold" and "F3" not in json.dumps(result)
    monkeypatch.setattr(wm.reader, "exercise",
                        lambda *args, **kwargs: ({"reason": "timeout"}, {"calls": 1}))
    runner.answer(payload)
    with pytest.raises(RuntimeError, match="unavailable"):
        runner.answer(dict(number=2, topic="both"))


def test_t4_requires_confirmation_and_adequate_device(monkeypatch):
    from artemis_research import bridge_smoke

    with pytest.raises(ValueError, match="free"):
        wm.Trial("a", "b", gpu=True)
    for gpu, free in [("A100", 15), ("Tesla T4", 8)]:
        monkeypatch.setattr(wm.runtime, "gpu_info", lambda: (gpu, 15*2**30, free*2**30))
        with pytest.raises(bridge_smoke.trainer.Refused):
            wm.Trial("a", "b", gpu=True, free_t4_confirmed=True)


def test_incomplete_or_multi_row_prompt_refused():
    session = object.__new__(wm.runtime.Session)
    for item in ({"system": {}, "evidence": [{}]},
                 {"system": {"reply_language": "ko", "uncovered_items": []}, "evidence": [{}, {}]}):
        with pytest.raises(ValueError, match="single-claim"):
            session.generate(item, {})


@pytest.mark.parametrize("gpu,used,reported,ok", [
    (True, 2500, b"43/43", True),
    (True, 2500, b"41/43", False),
    (False, 2500, b"43/43", False),
    (True, 0, b"43/43", False),
    (True, 2500, None, False),
])
def test_t4_requires_all_offloadable_layers_and_vram(monkeypatch, gpu, used, reported, ok):
    import ctypes
    from types import SimpleNamespace

    callback = ctypes.CFUNCTYPE(None, ctypes.c_int, ctypes.c_char_p, ctypes.c_void_p)
    memory = iter([15000, 15000 - used])
    monkeypatch.setattr(wm.runtime, "gpu_info", lambda: ("Tesla T4", 15000*2**20, next(memory)*2**20))
    callbacks, closed = [], []

    def load(**kwargs):
        if reported:
            callbacks[0](1, b"load_tensors: offloaded " + reported + b" layers to GPU", None)
        return SimpleNamespace(close=lambda: closed.append(True))

    binding = SimpleNamespace(llama_log_callback=callback, llama_log_get=lambda *a: None,
                              llama_log_set=lambda fn, data: callbacks.append(fn),
                              Llama=load, llama_supports_gpu_offload=lambda: gpu)
    setup = {}
    if ok:
        wm.runtime.load_t4(binding, {}, setup)
        assert setup == {"gpu_layers": 43, "gpu_allocated_mib": used}
        assert not closed
    else:
        with pytest.raises(RuntimeError, match="offload"):
            wm.runtime.load_t4(binding, {}, setup)
        assert closed and not setup
    assert len(callbacks) == 2 and not callbacks[-1]


def test_selective_projection_keeps_prompt_and_drops_unneeded_logits(monkeypatch):
    import ctypes
    import sys
    from types import SimpleNamespace

    import numpy as np

    scores = (ctypes.c_float * 4)(0, 0, 1, 0)
    positions = []
    flags = [False] * 5

    def decode(batch):
        assert flags == [False, False, True, True, True]
        assert batch is model._batch

    def populate(batch, n_past, logits_all):
        assert not logits_all and n_past == 3 and batch == [2, 1, 2, 1, 1]
        flags[-1] = True

    def read(ctx, i):
        positions.append(i)
        return ctypes.cast(scores, ctypes.POINTER(ctypes.c_float))

    binding = SimpleNamespace(llama_get_logits_ith=read)
    monkeypatch.setitem(sys.modules, "llama_cpp", binding)
    model = SimpleNamespace(n_batch=5, n_tokens=3, input_ids=np.zeros(8), n_vocab=lambda: 4,
                            _ctx=SimpleNamespace(kv_cache_seq_rm=lambda *a: True, decode=decode, ctx=None),
                            _batch=SimpleNamespace(set_batch=populate, batch=SimpleNamespace(logits=flags)))
    rows = wm.runtime.prediction_rows(model, [2, 1, 2, 1, 1], 2, True)
    assert [r.argmax() for r in rows] == [2, 2, 2]
    assert positions == [2, 3, 4] and model.n_tokens == 8
    assert list(model.input_ids[3:]) == [2, 1, 2, 1, 1]
    binding.llama_get_logits_ith = lambda *a: None
    model.n_tokens = 3
    with pytest.raises(RuntimeError, match="prediction"):
        list(wm.runtime.prediction_rows(model, [2, 1, 2, 1, 1], 2, True))


def test_profile_rejects_compatible_but_different_text(monkeypatch):
    class SameFacts:
        setup = {}
        selective = False

        def __init__(self, *a, **kw):
            pass

        def check(self):
            pass

        def generate(self, item, counters, **kwargs):
            counters["logit_rows"] += 1 if self.selective else 2
            counters["model_steps"] += 1
            counters["generated_tokens"] += 1
            doc, = item["evidence"]
            answer = doc["text"].removesuffix(".") if self.selective else doc["text"]
            return json.dumps(dict(status="answered", answer=answer, citations=[doc["id"]]))

    monkeypatch.setattr(wm.runtime, "Session", SameFacts)
    runner = wm.Trial("light", "deep")
    with pytest.raises(RuntimeError, match="changed"):
        bench.profile(runner)
    assert not runner.serial and all(not model.selective for model in runner.sessions.values())


@pytest.mark.parametrize("new,expected", [
    ([8, 9, 11, 13], True),   # all faster
    ([8, 9, 11, 51], False),  # slower tail
    ([8, 10, 12, 15], False), # only two wins
    ([9, 10, 12, 14], False), # equal
])
def test_paired_choice_requires_consistent_gain(new, expected):
    def rows(times):
        return [dict(number=i, topic="fee", agent="artemis", total_ms=t) for i, t in enumerate(times)]
    baseline = rows([9, 10, 12, 14])
    assert bench.paired_choice(baseline, rows(new), "artemis")["improved"] is expected
    with pytest.raises(ValueError, match="Unpaired"):
        bench.paired_choice(baseline, rows(new)[::-1], "artemis")


def test_tuning_reverses_order_and_reverts_if_second_pass_loses():
    from types import SimpleNamespace
    sessions = {role: SimpleNamespace(selective=False) for role in ("artemis", "athena")}
    runner = SimpleNamespace(sessions=sessions)
    def row(number, case, time):
        return dict(agent=case[1], topic=case[0], number=number, total_ms=time,
                    route_us=1, session_us=2, inference_ms=time)
    initial = {mode: [row(n, case, ms) for n in bench.NUMBERS for case in bench.CASES]
               for mode, ms in (("full", 100), ("selective", 80))}
    calls = []
    def run(number, case):
        role = case[1]
        selective = sessions[role].selective
        calls.append((role, selective))
        return row(number, case, (75 if role == "artemis" else 110) if selective else 100)
    tuned = bench.recheck(runner, run, initial)
    assert calls[:4] == [("artemis", True)] * 2 + [("artemis", False)] * 2
    assert tuned["decisions"]["athena"]["selected"] == "full"
    assert tuned["decisions"]["artemis"]["selected"] == "selective"
    assert tuned["identical"] == 18
    assert calls[-3:] == [("artemis", True), ("athena", False), ("artemis", True)]
