"""Offline tests for the one-shot launcher. No login, allocation or inference."""
import json
from types import SimpleNamespace as Obj
from unittest.mock import Mock

import pytest

from artemis_research import colab_latency as cli


def test_confirmation_and_source_before_auth(monkeypatch, tmp_path):
    with pytest.raises(cli.Refused, match="무료"):
        cli.execute(False, tmp_path / "report")
    code = cli.notebook_program(True)
    assert "nvidia-smi" in code and '"--tune"' in code and cli.REVISION in code
    assert "files.download" not in code and "runtime.unassign" not in code
    assert cli.MARKER in code and "require_free()" in code
    with pytest.raises(cli.Refused, match="파일"):
        cli.execute(True, tmp_path)
    changed = tmp_path / "modified"
    changed.write_bytes(cli.NOTEBOOK.read_bytes() + b" ")
    monkeypatch.setattr(cli, "NOTEBOOK", changed)
    with pytest.raises(cli.Refused, match="일치"):
        cli.notebook_program(True)


def usage(balance=0, rate=0):
    return Obj(paid_compute_units_balance=balance, consumption_rate_hourly=rate)


def fixture(*readings):
    client = Mock()
    client.get_consumption_user_info.side_effect = readings
    client.list_assignments.return_value = [Obj(endpoint="existing")]
    vm = Obj(endpoint="new", accelerator="T4", runtime_proxy_info=Obj(url="unused", token=None))
    return client, dict(allocate=Mock(return_value=vm), connect=Mock(), accelerator="T4")


@pytest.mark.parametrize("reading", [usage(1), usage(rate=2), usage(float("nan"))])
def test_no_paid_request(reading):
    client, deps = fixture(reading)
    with pytest.raises(cli.Refused):
        cli.run(client, "", **deps)
    deps["allocate"].assert_not_called()


def test_existing_session_untouched():
    client, deps = fixture(usage())
    deps["allocate"].return_value.endpoint = "existing"
    with pytest.raises(cli.Refused):
        cli.run(client, "", **deps)
    deps["connect"].assert_not_called()
    client.unassign.assert_not_called()


def test_check_again_and_release_after_assignment():
    client, deps = fixture(usage(), usage(rate=1))
    with pytest.raises(cli.Refused):
        cli.run(client, "", **deps)
    deps["connect"].assert_not_called()
    client.unassign.assert_called_once_with("new")


@pytest.mark.parametrize("outputs", [[], [dict(output_type="error")], [
    dict(output_type="stream", name="stdout",
         text=cli.MARKER + json.dumps(dict(version="waymaker.latency.v2",
                                          revision=cli.REVISION, device="CPU")))]])
def test_missing_failed_or_cpu_run_never_released_as_t4(outputs):
    client, deps = fixture(usage(), usage())
    kernel = deps["connect"].return_value
    kernel.execute_code.return_value = outputs
    with pytest.raises(cli.Refused):
        cli.run(client, "", **deps)
    kernel.stop.assert_called_once_with(shutdown_kernel=True)
    client.unassign.assert_called_once_with("new")


def test_cleanup_after_interrupt():
    client, deps = fixture(usage(), usage())
    deps["connect"].return_value.execute_code.side_effect = KeyboardInterrupt
    with pytest.raises(KeyboardInterrupt):
        cli.run(client, "", **deps)
    client.unassign.assert_called_once_with("new")

def test_reject_invalid_timing_or_repeated_case(tmp_path, monkeypatch, capsys):
    def row(n, agent, count):
        return dict(number=n, agent=agent, calls=count, supported=count, strict_json=count,
                    resident=True, status="answer", inference_ms=1, total_ms=2)
    rows = [row(n, a, c) for n in (2, 1, 6, 3, 4, 5)
            for a, c in (("artemis", 1), ("athena", 2), ("artemis", 1))]
    report = dict(version="waymaker.latency.v2", revision=cli.REVISION, device="Tesla T4",
                  quality=dict(unique_answers=18, same_as_full=18, same_as_serial=3,
                               calls=24, strict_json=24, supported=24),
                  setup={a: dict(gpu_layers=10, gpu_allocated_mib=1024) for a in ("artemis", "athena")},
                  turns=rows, full=rows, serial=rows[:3], controls=[r for i, r in enumerate(rows) if i % 3],
                  tuning=dict(identical=18, turns=rows))

    def parse(value):
        return cli.checked_metrics([dict(output_type="stream", name="stdout",
                                         text=cli.MARKER + json.dumps(value))])

    assert parse(report) == report
    path = tmp_path / "waymaker-t4.json"
    path.write_text(json.dumps(report), encoding="utf-8")
    monkeypatch.setattr(cli.sys, "argv", ["colab_latency", "--check-report", str(path)])
    monkeypatch.setattr(cli, "execute", Mock(side_effect=AssertionError("no allocation")))
    cli.main()
    printed = capsys.readouterr().out
    assert "artemis n=12" in printed and "athena n=6" in printed
    assert json.loads(path.read_text()) == report
    for bad in ('{"device":"Tesla T4",' + json.dumps(report)[1:],
                json.dumps(dict(report, invalid=float("nan"))), "[]", "{}"):
        path.write_text(bad, encoding="utf-8")
        with pytest.raises(cli.Refused):
            cli.check_download(path)
    for change in (dict(total_ms=float("nan")), dict(inference_ms=float("inf")),
                   dict(resident="false"), dict(calls=True), dict(number=1), dict(agent="athena")):
        with pytest.raises(cli.Refused):
            parse(dict(report, turns=[dict(rows[0], **change), *rows[1:]]))
    with pytest.raises(cli.Refused):
        parse(dict(report, setup={}))
