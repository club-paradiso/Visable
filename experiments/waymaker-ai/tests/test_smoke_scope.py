import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "training"))
import train_contract_lora as training


def test_smoke_approval_ceiling_and_path():
    config = training.load_config()
    args = SimpleNamespace(model="gemma4_e4b", run_id="smoke-r", max_steps=21)
    with pytest.raises(training.Refused, match="at most 20"):
        training.gates(args, config)
    args.run_id, args.max_steps = "smoke-r/../other", 20
    with pytest.raises(training.Refused, match="directory"):
        training.gates(args, config)
    training.check_smoke_scope(args.model, 20, config)
    approvals = config["authorisation"]["smoke_approvals"]
    for value in (True, 0, 10, "20", 30):
        approvals[0]["max_steps"] = value
        with pytest.raises(training.Refused):
            training.check_smoke_scope(args.model, 21 if value == 30 else 20, config)
    approvals.clear()
    with pytest.raises(training.Refused):
        training.check_smoke_scope(args.model, 1, config)


def test_custom_config_cannot_enable_full_training(tmp_path, capsys):
    config = training.load_config()
    config["authorisation"].update(owner_approved=True, approved_by="example",
                                   approved_on="2026-12-21", approved_models=["gemma4_e4b"])
    path = tmp_path / "custom.json"
    path.write_text(json.dumps(config))
    assert training.main(["--model", "gemma4_e4b", "--config", str(path),
                          "--run-id", "full-test", "--check-only"]) == 1
    assert "cannot grant" in capsys.readouterr().err
