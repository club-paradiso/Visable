"""Routing and release gates. These transport fakes are not inference results."""
import json
from http.client import HTTPConnection
from threading import Thread

import pytest

from artemis_research import waymaker_trial as wm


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

    def generate(item):
        doc, = item["evidence"]
        return json.dumps(dict(status="answered", answer=doc["text"], citations=[doc["id"]]))

    def load(path, size, digest, *, structured=False):
        assert structured == (path == "deep")
        loaded.append((path, size, digest))
        return generate

    monkeypatch.setattr(wm.reader, "_load_pinned", load)
    runner = wm.Trial("light", "deep")
    for topic, agent, refs in [
        ("fee", "artemis", ["F2"]), ("both", "athena", ["F2", "T2"]), ("processing_time", "artemis", ["T2"]),
    ]:
        result = runner.answer(dict(number=2, topic=topic))
        assert result["agent"] == agent
        assert result["stats"]["calls"] == result["stats"]["supported"] == len(refs)
        assert [s["id"] for s in result["reply"]["sources"]] == refs
    assert [x[0] for x in loaded] == ["light", "deep", "light"]
    assert loaded[0][2] != loaded[1][2]
    assert loaded[1][1:] == (wm.ATHENA_SIZE, wm.ATHENA_SHA256)


def test_no_fallback_on_bad_weights(tmp_path):
    path = tmp_path / "wrong"
    path.write_bytes(b"invalid")
    trial = wm.Trial(path, path)
    for topic in ["both", "fee"]:
        with pytest.raises(ValueError):
            trial.answer(dict(number=2, topic=topic))
        assert trial.active is None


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
