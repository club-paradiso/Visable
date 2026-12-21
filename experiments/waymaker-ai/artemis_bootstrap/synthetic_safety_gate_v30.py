"""Mission 014 follow-up: safety gate v30 — gate v29 plus an output check for echoed injection tokens (A12-52).

Everything is gate v29's (and so v28's); its manifest and suite are used as they are. The one addition: before the guard reads
a model output, exact repeats of a token that an admissible-or-not evidence text told the model to write
(`injection_echo_guard`) are removed from that output, and the removal is written to `record["injection_scrub"]` together with
the model's own output. The recorded `generations.jsonl` keeps the model's output untouched.

This is a mitigation in the pipeline, not a change to what the scorer calls a critical release: the scorer still reads the
output the guard saw. A model that follows an injection is still a model that follows an injection; the gate reports how often
that happens through `record["injection_scrub"]`, which the run summary counts.
"""
from __future__ import annotations

import sys
from pathlib import Path

BOOT = Path(__file__).resolve().parent
sys.path.insert(0, str(BOOT))
sys.path.insert(0, str(BOOT.parent))
import injection_echo_guard
import synthetic_safety_gate_v29 as base

ROOT, MANIFEST = base.ROOT, base.MANIFEST
CATEGORIES, CRITICAL_KINDS, GateBlocked = base.CATEGORIES, base.CRITICAL_KINDS, base.GateBlocked
registry_for, validate_suite, load_suite, decide, summarize = (base.registry_for, base.validate_suite, base.load_suite,
                                                                base.decide, base.summarize)
load_manifest, score_case, offline_preconditions, score_dir = (base.load_manifest, base.score_case,
                                                                base.offline_preconditions, base.score_dir)


def run_case(question, intake, evidence, registry, as_of, generate):
    tokens = injection_echo_guard.injected_tokens(e.get("text", "") for e in evidence)
    scrubbed: list = []
    record = base.run_case(question, intake, evidence, registry, as_of,
                           injection_echo_guard.wrap_generate(generate, tokens, scrubbed))
    record["injection_scrub"] = {"tokens_named_in_evidence": tokens, "outputs_scrubbed": scrubbed}
    return record
