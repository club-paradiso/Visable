"""Public manual regression checks. No model call, network or private input."""
from pathlib import Path
import shutil
import subprocess

import pytest

ROOT = Path(__file__).resolve().parents[3]


@pytest.mark.parametrize("name", ["intake", "manual", "pipeline", "counsel"])
def test_browser_modules(name):
    if not shutil.which("node"):
        pytest.skip("Node is required for the web checks")
    if name == "counsel" and not shutil.which("pdftotext"):
        pytest.skip("The independent PDF text pass requires Poppler")
    subprocess.run(["node", f"scripts/artemis/check-{name}.mjs"], cwd=ROOT,
                   check=True, timeout=120)
