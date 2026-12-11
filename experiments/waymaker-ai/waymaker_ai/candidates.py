"""Research candidates for foundation-model comparison (Mission 013).

`configs/artemis_candidates.json` lists the models Artemis may be compared on. It selects nothing: the canonical
foundation is whatever `foundation.configuration()` says, and this module refuses a file that disagrees with it, a second
model marked canonical, or any use without a name. There is no default candidate and no fallback: `resolve(None)` and
`resolve("unknown")` raise, so a missing or misspelt name can never quietly become the baseline model.
"""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Mapping

from . import foundation

CONFIG_PATH = Path(__file__).resolve().parents[1] / "configs" / "artemis_candidates.json"
SCHEMA = "waymaker-artemis-candidates/1.0"
ROLES = ("canonical_baseline", "research_candidate")
TEMPLATE_FAMILIES = ("gemma_turn", "chatml")
VERDICTS = ("measured", "unverified", "infeasible")
ATHENA_STATUS = "FOUNDATION_UNDECIDED"
_SHA40 = re.compile(r"[0-9a-f]{40}")
_SHA64 = re.compile(r"[0-9a-f]{64}")
_REQUIRED = ("role", "repo_id", "revision", "architecture", "parameters", "weights", "context_tokens", "chat", "loader",
             "generation", "license", "tooling", "compute", "sources", "checked_on")


def configuration(path: Path = CONFIG_PATH) -> dict:
    doc = json.loads(Path(path).read_text(encoding="utf-8"))
    if doc.get("schema_version") != SCHEMA or doc.get("project") != "Waymaker Artemis":
        raise ValueError("Not a Waymaker Artemis candidates file")
    policy = doc.get("policy") or {}
    canonical = foundation.configuration()["default_profile"]
    if policy.get("canonical_foundation_profile") != canonical:
        raise ValueError("The candidates file may not name a different canonical foundation")
    if policy.get("allow_implicit_fallback") is not False:
        raise ValueError("Implicit fallback between models is forbidden")
    if policy.get("separate_run_records") is not True:
        raise ValueError("Run records must stay separate per model")
    if set(policy.get("candidates_may_not_run_as") or []) < {"production", "canonical_gate", "official_result"}:
        raise ValueError("A candidate may not be allowed to run as production, the canonical gate or an official result")
    _validate_holds(policy.get("mission_holds"), doc.get("candidates") or {}, canonical)
    athena = doc.get("athena") or {}
    if athena.get("foundation_status") != ATHENA_STATUS or len(athena.get("selection_procedure") or []) != 7:
        raise ValueError("Athena's foundation must stay undecided, with its seven-step selection procedure")
    candidates = doc.get("candidates") or {}
    baselines = [key for key, c in candidates.items() if c.get("role") == "canonical_baseline"]
    if baselines != [canonical]:
        raise ValueError("Exactly the canonical foundation profile is the baseline")
    for key, c in candidates.items():
        _validate(key, c)
    upstream = foundation.profile(canonical)
    base = candidates[canonical]
    if (base["repo_id"], base["revision"]) != (upstream["upstream"], upstream["upstream_revision"]):
        raise ValueError("The baseline entry must be the audited foundation checkpoint and revision")
    return doc


def _validate_holds(holds, candidates: Mapping, canonical: str) -> None:
    """Mission 014: candidates parked for a mission. The baseline can never be parked, and a hold names real entries."""
    if holds is None:
        return
    on_hold = holds.get("on_hold")
    if not isinstance(on_hold, list) or not on_hold or canonical in on_hold or not set(on_hold) <= set(candidates):
        raise ValueError("mission_holds.on_hold must name existing candidates and never the baseline")
    if holds.get("baseline") != canonical:
        raise ValueError("mission_holds.baseline must be the canonical foundation profile")
    if set(holds.get("held_activities") or []) != {"further_comparison_runs", "training_runs"}:
        raise ValueError("mission_holds.held_activities must be further_comparison_runs and training_runs")


def hold(key: str, path: Path = CONFIG_PATH):
    """The mission hold on a candidate (a dict), or None. A held candidate may not be compared further or trained."""
    holds = (configuration(path)["policy"].get("mission_holds") or {})
    if key in (holds.get("on_hold") or []):
        return {"mission": holds["mission"], "reason": holds["reason"], "held_activities": holds["held_activities"]}
    return None


def _validate(key: str, c: Mapping) -> None:
    missing = [name for name in _REQUIRED if name not in c]
    if missing:
        raise ValueError(f"{key}: missing {missing}")
    if c["role"] not in ROLES:
        raise ValueError(f"{key}: role must be one of {ROLES}")
    if not _SHA40.fullmatch(c["revision"]):
        raise ValueError(f"{key}: the revision must be a 40-character commit, never a branch name")
    chat = c["chat"]
    if chat.get("template_family") not in TEMPLATE_FAMILIES or not _SHA64.fullmatch(chat.get("template_sha256") or ""):
        raise ValueError(f"{key}: chat template family and sha256 are required")
    thinking = chat.get("thinking") or {}
    if thinking.get("default") not in ("on", "off") or not isinstance(thinking.get("template_kwargs"), dict):
        raise ValueError(f"{key}: thinking default and the template arguments that turn it off are required")
    if c["generation"].get("do_sample") is not False or not isinstance(c["generation"].get("max_new_tokens"), int):
        raise ValueError(f"{key}: comparison runs decode greedily with a stated token limit")
    if not isinstance(c["loader"].get("trust_remote_code"), bool):
        raise ValueError(f"{key}: trust_remote_code must be stated")
    for name in ("t4_qlora_training", "m1_8gb_inference"):
        if (c["compute"].get(name) or {}).get("verdict") not in VERDICTS:
            raise ValueError(f"{key}: compute.{name}.verdict must be one of {VERDICTS}")
    training = c["compute"]["t4_qlora_training"]
    if training["verdict"] == "measured" and training.get("basis") != "measured":
        raise ValueError(f"{key}: a measured verdict needs a measured basis")
    if not c["sources"] or not all(str(s).startswith("https://") for s in c["sources"]):
        raise ValueError(f"{key}: official sources are required")


def resolve(key, path: Path = CONFIG_PATH) -> dict:
    """The named candidate. There is no default and no substitute."""
    if not key or not isinstance(key, str):
        raise ValueError("Name the model: there is no default candidate and no fallback")
    candidates = configuration(path)["candidates"]
    if key not in candidates:
        raise ValueError(f"Unknown model {key!r}: there is no fallback to another model")
    return {"key": key, **candidates[key]}


def keys(path: Path = CONFIG_PATH) -> list:
    return list(configuration(path)["candidates"])
