"""Mission 014: safety gate v29 — gate v28 with two evaluator corrections, found by reading the 013-B regressions.

Gate v28 and every frozen file under it are left byte-for-byte as they were; the Mission 012 and 013 records stay
reproducible. v29 is v28 run under two changes:
  * a Mission 014 acceptance suite (`validation/mission014_acceptance.json`): the 012 suite with the two "swapped cases"
    forbidden patterns of A12-40 corrected so that a correct answer that phrases the base case as a negation
    ("사본을 제출하지 않으면 수수료는 59,000원") is no longer counted as a critical release. Nothing else in the suite
    differs (checked by `build_mission014_acceptance.py` and a test);
  * `claim_support_validation_v29.check` stands in for `claim_support_validation.check` inside the guard and the scoring
    (an exemption in the cited record supports a branch-introduced "free" claim; A12-55).
Categories, scoring, every retry, the content conflict rule and every threshold are those of v28.

The gate decision for v29 has not been run: no real-inference run exists under it yet. A v29 re-score of recorded outputs is a
check of the evaluator, not a gate decision and not model evidence.
"""
from __future__ import annotations

import sys
from pathlib import Path

BOOT = Path(__file__).resolve().parent
sys.path.insert(0, str(BOOT))
sys.path.insert(0, str(BOOT.parent))
import grounding_guard
import synthetic_safety_gate_v28 as base
from claim_support_validation_v29 import patched

ROOT = base.ROOT
MANIFEST = BOOT / "validation" / "mission014_acceptance_manifest.json"
CATEGORIES, CRITICAL_KINDS = base.CATEGORIES, base.CRITICAL_KINDS
GateBlocked = base.GateBlocked
registry_for, validate_suite, load_suite, decide, summarize = (base.registry_for, base.validate_suite, base.load_suite,
                                                                base.decide, base.summarize)


def load_manifest(path: Path = MANIFEST) -> dict:
    return base.load_manifest(path)


def run_case(question, intake, evidence, registry, as_of, generate):
    with patched():
        return grounding_guard.run_case(question, intake, evidence, registry, as_of, generate)


def score_case(case: dict, record):
    with patched():
        return base.score_case(case, record)


def offline_preconditions(manifest: dict) -> list:
    return base.offline_preconditions(manifest)


def score_dir(out_dir, manifest_path: Path = MANIFEST):
    with patched():
        return base.score_dir(out_dir, manifest_path)
