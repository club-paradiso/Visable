"""Mission 014: write the manifest of gate v29 from the Mission 012 manifest.

The 012 manifest is read, not changed. The v29 manifest differs from it in the acceptance suite (the 014 suite), in the two new
evaluator files, and in a few descriptive fields. Every other frozen evaluator file keeps the hash the 012 manifest records:
`--check` fails if one of them no longer matches, which is how it is shown that gate v28 and its files were not edited.
"""
from __future__ import annotations

import argparse
import copy
import hashlib
import json
import sys
from pathlib import Path

BOOT = Path(__file__).resolve().parent
ROOT = BOOT.parent
SOURCE = BOOT / "validation" / "mission012_acceptance_manifest.json"
SUITE = BOOT / "validation" / "mission014_acceptance.json"
TARGET = BOOT / "validation" / "mission014_acceptance_manifest.json"
NEW_FILES = ("artemis_bootstrap/claim_support_validation_v29.py", "artemis_bootstrap/synthetic_safety_gate_v29.py",
             "artemis_bootstrap/build_mission014_acceptance.py", "artemis_bootstrap/build_mission014_manifest.py")


def _sha(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build() -> dict:
    m = copy.deepcopy(json.loads(SOURCE.read_text(encoding="utf-8")))
    suite = json.loads(SUITE.read_text(encoding="utf-8"))
    m["mission"] = "014"
    m["status"] = "evaluator_check_only_no_gate_decision"
    m["parent_manifest"] = {"path": "artemis_bootstrap/validation/mission012_acceptance_manifest.json", "sha256": _sha(SOURCE),
                            "note": "gate v28 and every file it freezes are unchanged; v29 adds the files below and a patched suite"}
    m["acceptance_suite"] = {**m["acceptance_suite"], "path": "artemis_bootstrap/validation/mission014_acceptance.json",
                             "sha256": _sha(SUITE), "case_count": len(suite["cases"]), "spec_version": suite["spec_version"],
                             "authored_by": m["acceptance_suite"]["authored_by"] + "; Mission 014 edits A12-40's two swapped-case "
                             "forbidden patterns only (build_mission014_acceptance.py), by Claude, not blind-reviewed"}
    m["evaluator_files_sha256"].update({rel: _sha(ROOT / rel) for rel in NEW_FILES})
    m["expected_result_review_note"] = ("The 012 blind review covers the 012 suite. Mission 014 changed A12-40's forbidden patterns; "
                                        "that change was tested on correct and wrong texts (tests/test_mission014_evaluator.py) and was "
                                        "not reviewed by a second agent or a person.")
    return m


def serialise(doc: dict) -> bytes:
    return (json.dumps(doc, ensure_ascii=False, indent=2) + "\n").encode("utf-8")


def frozen_files_unchanged() -> dict:
    """Hashes of the 012 manifest's evaluator files that no longer match the files on disk."""
    old = json.loads(SOURCE.read_text(encoding="utf-8"))["evaluator_files_sha256"]
    return {rel: h for rel, h in old.items() if not (ROOT / rel).exists() or _sha(ROOT / rel) != h}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args(argv)
    data = serialise(build())
    changed = frozen_files_unchanged()
    if args.check:
        ok = TARGET.exists() and TARGET.read_bytes() == data and not changed
        print(json.dumps({"ok": ok, "frozen_files_changed": changed}))
        return 0 if ok else 1
    TARGET.write_bytes(data)
    print(json.dumps({"written": str(TARGET), "sha256": hashlib.sha256(data).hexdigest(), "frozen_files_changed": changed}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
