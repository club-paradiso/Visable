"""CI guard for active Waymaker Artemis executable/configuration paths.

Historical documents, archived run data, policy research and negative test
fixtures are classified separately. This is not a scan of other Visable apps.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from waymaker_ai import candidates, foundation
from waymaker_ai.distillation import experiment_config

FORBIDDEN = re.compile(r"gemma[-_ ]?3|gemma3|270m|gemma[-_ ]?2|qwen", re.I)
SUFFIXES = {".py", ".sh", ".json", ".jsonl", ".yaml", ".yml", ".toml", ".cfg", ".env"}
EXCEPTIONS = {
    "configs/teacher_policy.json": "External teacher licensing/policy catalogue, not an inference selector",
    "tests/test_teacher_policy.py": "Teacher policy fixtures",
    "tests/test_artemis_foundation.py": "Explicit rejection tests",
    "tests/test_cuda_provenance_hardening.py": "Explicit rejection tests (CUDA run-record forgeries)",
    "artemis_bootstrap/check_model_identity.py": "Guard pattern itself",
    "artemis_bootstrap/WAYMAKER-ARTEMIS-LOCAL-CLEANUP-MANIFEST.json": "Recovery inventory and historical paths",
    "configs/artemis_candidates.json": "Mission 013 research-candidate register; selects nothing (guarded below)",
    "tests/test_model_candidates.py": "Mission 013 candidate-register and no-fallback tests",
    "tests/test_candidate_eval_and_aib.py": "Mission 013 candidate harness tests (stand-in model, register keys)",
    "tests/test_contract_sft.py": "Mission 013 training-gate tests (register keys)",
    "artemis_bootstrap/runs/mission013/chat_template_probe.json": "Mission 013 template probe record (no weights loaded)",
    "artemis_bootstrap/runs/mission013/training_plumbing_test/run_record.json": "Mission 013 training plumbing record (random stand-in, no published weights)",
    "artemis_bootstrap/runs/mission013b/qwen35_2b/2026-12-11-colab-t4-before__generations.jsonl": "Mission 013-B measured candidate-comparison record (unmodified export; names the candidate repository; selects nothing)",
    "artemis_bootstrap/runs/mission013b/qwen35_2b/2026-12-11-colab-t4-before__results.json": "Mission 013-B measured candidate-comparison record (unmodified export; names the candidate repository; selects nothing)",
    "artemis_bootstrap/runs/mission013b/qwen35_2b/run_record.json": "Mission 013-B measured candidate-comparison record (unmodified export; names the candidate repository; selects nothing)",
    "artemis_bootstrap/runs/mission013b/qwen35_2b/summary.json": "Mission 013-B measured candidate-comparison record (unmodified export; names the candidate repository; selects nothing)",
    "artemis_bootstrap/runs/mission013b/qwen35_4b/2026-12-10-colab-t4-before__generations.jsonl": "Mission 013-B measured candidate-comparison record (unmodified export; names the candidate repository; selects nothing)",
    "artemis_bootstrap/runs/mission013b/qwen35_4b/2026-12-10-colab-t4-before__results.json": "Mission 013-B measured candidate-comparison record (unmodified export; names the candidate repository; selects nothing)",
    "artemis_bootstrap/runs/mission013b/qwen35_4b/run_record.json": "Mission 013-B measured candidate-comparison record (unmodified export; names the candidate repository; selects nothing)",
    "artemis_bootstrap/runs/mission013b/qwen35_4b/summary.json": "Mission 013-B measured candidate-comparison record (unmodified export; names the candidate repository; selects nothing)",
    "artemis_bootstrap/runs/mission014/rescore_v28_qwen35_2b_2026-12-11-colab-t4-before.json": "Mission 014 offline re-score of a 013-B candidate record under the stated gate (names the candidate; selects nothing)",
    "artemis_bootstrap/runs/mission014/after_train2/summary.json": "Mission 014 train2 Colab summary embedding the preflight record that names the refused held candidates (selects nothing)",
    "artemis_bootstrap/runs/mission014/after_train_m015/summary.json": "Mission 014 m015 Colab summary embedding the preflight record that names the refused held candidates (selects nothing)",
    "artemis_bootstrap/runs/mission014/after_train_m016/summary.json": "Mission 014 m016 Colab summary embedding the preflight record that names the refused held candidates (selects nothing)",
    "artemis_bootstrap/runs/mission014/seed42_m015/summary.json": "Mission 014 seed-repeat m015 seed 42 Colab summary embedding the preflight record that names the refused held candidates (selects nothing)",
    "artemis_bootstrap/runs/mission014/fresh_m015/fresh-base/session.json": "Mission 014 fresh-check session record embedding the preflight that names the refused held candidates (selects nothing)",
    "artemis_bootstrap/runs/mission014/fresh_m015/fresh-m014/session.json": "Mission 014 fresh-check session record embedding the preflight that names the refused held candidates (selects nothing)",
    "artemis_bootstrap/runs/mission014/fresh_m015/fresh-m015/session.json": "Mission 014 fresh-check session record embedding the preflight that names the refused held candidates (selects nothing)",
    "artemis_bootstrap/runs/mission014/fresh_m015/fresh-m016/session.json": "Mission 014 fresh-check session record embedding the preflight that names the refused held candidates (selects nothing)",
    "artemis_bootstrap/runs/mission014/preflight_train1.json": "Mission 014 Colab preflight record naming the held candidates that the run refused (selects nothing)",
    "artemis_bootstrap/runs/mission014/rescore_v28_qwen35_4b_2026-12-10-colab-t4-before.json": "Mission 014 offline re-score of a 013-B candidate record under the stated gate (names the candidate; selects nothing)",
    "artemis_bootstrap/runs/mission014/rescore_v29_qwen35_2b_2026-12-11-colab-t4-before.json": "Mission 014 offline re-score of a 013-B candidate record under the stated gate (names the candidate; selects nothing)",
    "artemis_bootstrap/runs/mission014/rescore_v29_qwen35_4b_2026-12-10-colab-t4-before.json": "Mission 014 offline re-score of a 013-B candidate record under the stated gate (names the candidate; selects nothing)",
    "artemis_bootstrap/runs/mission014/rescore_v31_vs_v30_acceptance.json": "Mission 014 offline v30/v31 re-score comparison over recorded runs, 013-B candidate records included (names them; selects nothing)",
    "artemis_bootstrap/PR-726-REVIEW-COVERAGE.json": "Post-audit review inventory of the exact 78 baseline PR paths",
}


def audit(root: Path = ROOT) -> dict:
    violations, permitted, checked = [], [], 0
    for path in sorted(root.rglob("*")):
        if not path.is_file() or (path.suffix not in SUFFIXES and not path.name.startswith(".env")):
            continue
        relative = path.relative_to(root)
        if any(p in {".git", ".venv", "node_modules", "__pycache__"} for p in relative.parts):
            continue
        text = path.read_text(encoding="utf-8", errors="replace")
        if not FORBIDDEN.search(text):
            checked += 1
            continue
        name = relative.as_posix()
        reason = EXCEPTIONS.get(name)
        if name.startswith("artemis_bootstrap/history/"):
            reason = "Historical record outside active run discovery"
        if reason:
            permitted.append({"path": name, "classification": reason})
        else:
            violations.append(name)
    foundation.configuration()
    for name in ("gemma4_e4b", "gemma4_e2b"):
        foundation.profile(name)
    # Mission 013: the candidate register may list other models for comparison, but it must keep the canonical
    # foundation as its only baseline, forbid fallback, and keep Athena's foundation undecided.
    try:
        register = candidates.configuration()
        if [k for k, c in register["candidates"].items() if c["role"] == "canonical_baseline"] != ["gemma4_e4b"]:
            violations.append("configs/artemis_candidates.json: baseline is not the canonical foundation")
    except ValueError as exc:
        violations.append(f"configs/artemis_candidates.json: {exc}")
    for path in experiment_config.config_paths():
        experiment_config.load_config(path)
    # The same policy must protect both inference entry points.
    for name in ("artemis_runner.py", "run_smoke.py"):
        text = (root / "artemis_bootstrap" / name).read_text()
        if "foundation.select_profile" not in text:
            violations.append(f"{name}: missing canonical profile selection")
        if "from mlx_lm import" in text:
            violations.append(f"{name}: legacy runtime selection")
    judge = (root / "artemis_bootstrap" / "flip_judge.py")
    if judge.exists():
        text = judge.read_text()
        if "LocalModelAdapter" not in text or "project_inference_item" not in text:
            violations.append("flip_judge.py: missing shared model/input preflight")
        if "snapshot_download" in text or "from mlx_lm import" in text:
            violations.append("flip_judge.py: unguarded legacy loader")
    return {"status": "FAIL" if violations else "PASS", "checked_files": checked,
            "violations": violations, "permitted_mentions": permitted}


if __name__ == "__main__":
    result = audit()
    print(json.dumps(result, indent=2))
    raise SystemExit(bool(result["violations"]))
