"""No GPU, network or downloads. Verify the isolated T4 runner's pins and guard."""
import ast
import json
from pathlib import Path
import re
import subprocess

import pytest

ROOT = Path(__file__).resolve().parents[3]
AI = ROOT / "experiments/waymaker-ai"
NOTEBOOK = AI / "artemis_research/free_t4_latency.ipynb"


def test_latency_notebook_stops_before_install_and_uses_matching_runtime(monkeypatch):
    notebook = json.loads(NOTEBOOK.read_text())
    code = []
    for cell in notebook["cells"]:
        if cell["cell_type"] == "code":
            assert cell["outputs"] == [] and cell["execution_count"] is None
            source = "".join(cell["source"])
            compile(source, str(NOTEBOOK), "exec")
            code.append(source)
    scope = {}
    with pytest.raises(RuntimeError, match="무료"):
        exec(code[0], scope)
    scope["FREE_T4_CONFIRMED"] = True
    monkeypatch.setattr(subprocess, "check_output", lambda *a, **kw: "A100, 40000, 38000")
    with pytest.raises(RuntimeError, match="T4"):
        scope["require_free"]()
    assert all(cell.startswith("require_free()") for cell in code[1:-1])
    assignments = {stmt.targets[0].id: ast.literal_eval(stmt.value)
                   for stmt in ast.parse(code[1]).body if isinstance(stmt, ast.Assign)
                   and stmt.targets[0].id in ("REVISION", "FILES")}
    assert re.fullmatch("[a-f0-9]{40}", assignments["REVISION"])
    files = assignments["FILES"]
    for key in ("waymaker_benchmark", "waymaker_trial", "trial_inference"):
        assert f"experiments/waymaker-ai/artemis_research/{key}.py" in files
    for path, digest in files.items():
        target = (ROOT / path).resolve()
        assert target.suffix == ".py" and target.is_relative_to(ROOT)
        assert re.fullmatch("[a-f0-9]{64}", digest)
    assert '"--device", "t4", "--free-t4-confirmed"' in code[-2]
    assert '"--profile"' in code[-2]
    assert "files.download(str(target))" in code[-2]
    assert 'report["quality"]' in code[-2]
    assert "runtime.unassign()" in code[-1]
