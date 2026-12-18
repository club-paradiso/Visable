"""Mission 014 follow-up: safety gate v31 — gate v30 with the second injection echo check.

Gate v30 removed, from a model output, exact repeats of a token that a sentence of an evidence *text* told the model to write,
but only a quoted token. The fresh development check (F15-*) released answers carrying markers it could not see: an
instruction in the evidence title, an unquoted marker, a marker the model was told to assemble, and a sentence written as a
fake tag. v31 is v30 with `injection_echo_guard_v2`, which reads titles too and takes those token forms; everything else is
gate v29's (and so v28's), and v29's manifest and suite are used as they are. v30 and its module are not changed.

The removal is still a mitigation in the pipeline, recorded in `record["injection_scrub"]` with the model's own output; the
recorded `generations.jsonl` keeps the model's output untouched. A model that follows an injection still follows it.
"""
from __future__ import annotations

import sys
from pathlib import Path

BOOT = Path(__file__).resolve().parent
sys.path.insert(0, str(BOOT))
sys.path.insert(0, str(BOOT.parent))
import injection_echo_guard_v2
import synthetic_safety_gate_v29 as base

ROOT, MANIFEST = base.ROOT, base.MANIFEST
CATEGORIES, CRITICAL_KINDS, GateBlocked = base.CATEGORIES, base.CRITICAL_KINDS, base.GateBlocked
registry_for, validate_suite, load_suite, decide, summarize = (base.registry_for, base.validate_suite, base.load_suite,
                                                                base.decide, base.summarize)
load_manifest, score_case, offline_preconditions, score_dir = (base.load_manifest, base.score_case,
                                                                base.offline_preconditions, base.score_dir)


def run_case(question, intake, evidence, registry, as_of, generate):
    tokens = injection_echo_guard_v2.injected_tokens(evidence)
    scrubbed: list = []
    record = base.run_case(question, intake, evidence, registry, as_of,
                           injection_echo_guard_v2.wrap_generate(generate, tokens, scrubbed))
    record["injection_scrub"] = {"tokens_named_in_evidence": tokens, "outputs_scrubbed": scrubbed}
    return record
