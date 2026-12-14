"""Mission 014 follow-up: score a run on the m015 fresh development check under gate v31.

Gate v31 in every respect (pipeline, output scrub, scoring); only the manifest differs, so that a replay or
`colab_eval.py --gate fresh_dev_check_v31` reads `validation/mission015_fresh_dev.json`. Not a gate decision, and not
independent: the suite was written by the author of the m015 training data, and v31's echo check was written after seeing
the outputs on this suite (see `injection_echo_guard_v2.py`).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

BOOT = Path(__file__).resolve().parent
sys.path.insert(0, str(BOOT))
sys.path.insert(0, str(BOOT.parent))
import synthetic_safety_gate_v31 as base

ROOT = base.ROOT
MANIFEST = BOOT / "validation" / "mission015_fresh_dev_manifest.json"
CATEGORIES, CRITICAL_KINDS, GateBlocked = base.CATEGORIES, base.CRITICAL_KINDS, base.GateBlocked
registry_for, validate_suite, load_suite, summarize = base.registry_for, base.validate_suite, base.load_suite, base.summarize
run_case, score_case = base.run_case, base.score_case


def load_manifest(path: Path = MANIFEST) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8"))
