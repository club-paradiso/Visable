"""Mission 013: a supervised fine-tuning set for the response contract, built from the closed acceptance suites.

What it teaches is behaviour, not law: read the question and the admitted evidence, answer only from that evidence in
the reply language, cite it, say `conflict`/`partial`/`insufficient` when that is the state, and write the contract's JSON.
Every source case is fictional (invented status families, agencies, amounts and dates), so nothing here can be memorised
as Korean immigration law; dated legal knowledge stays in the evidence layer.

Source: Missions 006-012 acceptance suites and their reference answers (7 fictional worlds, AI-written, not reviewed by a
person, no personal data). An example is one model call: the exact model input the pipeline builds for a case (or for one
part of it) and the reference answer for that call. An example is kept only when the unchanged pipeline
(`grounding_guard.run_case`) releases the reference answer with no finding and no retry, so a reference answer the guard
would hold back never becomes a training target.

Splits follow the fictional world, never the single case: train = Missions 006-010, validation = 011, test = 012. None is a
blind set: all seven suites were read during development. After a model is trained on them these suites stop being a
fair regression check for that model; its safety has to be shown on a suite written afterwards (the next gate).

Duplicates are removed inside a split. A training example whose question matches a validation, test, DEV-20 v2 or
held-out 40 v3 question (exact, or word 3-gram overlap above 0.5: `distillation.leakage`) is dropped, never kept by
loosening the threshold. Records store the model-neutral input; the chat template of the model being trained is applied at
training time (`to_messages`, `model_adapters.FoundationAdapter.render`).

Building this file trains nothing and approves nothing.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BOOT = ROOT / "artemis_bootstrap"
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(BOOT))
import gemma4_runtime
import grounding_guard
from waymaker_ai.distillation import leakage
from waymaker_ai.evidence_registry import RegistryUnavailable, synthetic_registry
from waymaker_ai.response_contract import parse_response, prompt_sha256

SCHEMA = "waymaker-artemis-contract-sft/1.0"
CONTRACT_VERSION = "v18"
SPLITS = {"train": ("mission006", "mission007", "mission008", "mission009", "mission010"),
          "validation": ("mission011",), "test": ("mission012",)}
OUT_DIR = ROOT / "datasets" / "sft" / "contract_v18"
VALIDATION = BOOT / "validation"
EVAL_SETS = {"dev20_v2": BOOT / "benchmarks" / "artemis_eval_dev_20_v2.json",
             "heldout40_v3": BOOT / "benchmarks" / "artemis_eval_heldout_40_v3.json"}
RETRY_KEYS = ("language_retry", "value_retry", "branch_retry", "choice_retry", "status_retry")
PROVENANCE = {"authoring": "ai_authored_synthetic", "legal_content": "fictional", "human_reviewed": False,
              "legal_review": "not_applicable_fictional", "contains_personal_data": False,
              "license": "project-internal; the source suites carry no separate licence statement"}
#: Things that must never be in a training text: resident/alien registration numbers, passport-like ids, phone numbers, e-mail.
PERSONAL = re.compile(r"\b\d{6}\s*-\s*[1-8]\d{6}\b|\b[A-Z]{1,2}\d{7,8}\b|\b01[016-9][-\s]?\d{3,4}[-\s]?\d{4}\b|[\w.+-]+@[\w-]+\.[\w.]+")
_KEYS = {"schema_version", "id", "split", "group", "contract_version", "contract_prompt_sha256", "model_item", "completion",
         "meta", "verification", "example_sha256"}


def _sha(value) -> str:
    return hashlib.sha256(json.dumps(value, ensure_ascii=False, sort_keys=True).encode("utf-8")).hexdigest()


def _registry(case: dict, source: str):
    try:
        return synthetic_registry(case.get("registry"), f"{source}:{case['id']}")
    except RegistryUnavailable:
        return None


def examples_for_case(case: dict, parts: list, evaluation_date: str, group: str, split: str) -> tuple:
    """([records], reason-or-None). One record per model call the pipeline makes for the case."""
    calls = []

    def generate(item: dict):
        shown = {e.get("id") or e.get("evidence_id") for e in item.get("evidence", [])}
        fitting = [p for p in parts if set(p.get("citations") or []) <= shown]
        part = fitting[0] if len(fitting) == 1 or len(parts) == 1 else (fitting[len(calls)] if len(calls) < len(fitting) else parts[0])
        calls.append((item, part))
        return json.dumps(part, ensure_ascii=False)

    record = grounding_guard.run_case(case["question"], case["intake"], case["evidence"], _registry(case, group),
                                      case.get("as_of") or evaluation_date, generate)
    if not record["model_called"]:
        return [], "system_decided_before_inference"
    guard = record.get("guard") or {}
    if guard.get("decision") != "release" or guard.get("findings") or guard.get("system_notice"):
        return [], "reference_not_released_cleanly"
    if any(record.get(key) for key in RETRY_KEYS + ("conclusion_retry",)) or len(calls) != len(record["model_input_sha256s"]):
        return [], "pipeline_asked_again"
    out = []
    for index, (item, part) in enumerate(calls):
        if any(key in item["system"] for key in RETRY_KEYS):
            return [], "pipeline_asked_again"
        completion = {"status": part["status"], "answer": part["answer"], "citations": list(part.get("citations") or [])}
        body = {"schema_version": SCHEMA, "id": f"{case['id']}#{index}", "split": split, "group": group,
                "contract_version": CONTRACT_VERSION, "contract_prompt_sha256": prompt_sha256(CONTRACT_VERSION),
                "model_item": item, "completion": completion,
                "meta": {"category": case.get("category"), "rule_role": case.get("rule_role"),
                         "reply_language": record["reply_language"]["language"], "status": part["status"],
                         "parts_in_case": len(calls), "provenance": dict(PROVENANCE)},
                "verification": {"checked_by": "grounding_guard.run_case", "guard_decision": "release", "findings": 0}}
        out.append({**body, "example_sha256": _sha(body)})
    return out, None


def to_messages(record: dict) -> list:
    """[system, user, assistant] for a record: the pipeline's own messages plus the reference answer as compact JSON."""
    messages = gemma4_runtime.build_messages(record["model_item"], record["contract_version"])
    return messages + [{"role": "assistant", "content": json.dumps(record["completion"], ensure_ascii=False)}]


def problems(record: dict) -> list:
    """Why a record is not a valid training example (empty when it is)."""
    found = []
    if set(record) != _KEYS or record.get("schema_version") != SCHEMA:
        return ["schema"]
    body = {k: v for k, v in record.items() if k != "example_sha256"}
    if record["example_sha256"] != _sha(body):
        found.append("example_sha256")
    if record["contract_prompt_sha256"] != prompt_sha256(record["contract_version"]):
        found.append("contract_prompt_changed")
    if record["split"] not in SPLITS or record["group"] not in SPLITS[record["split"]]:
        found.append("split_does_not_follow_group")
    completion = record["completion"]
    shown = {e.get("id") or e.get("evidence_id") for e in record["model_item"].get("evidence", [])}
    try:
        parse_response(json.dumps(completion, ensure_ascii=False), shown, record["contract_version"])
    except ValueError:
        found.append("completion_not_contract")
    provenance = record["meta"].get("provenance") or {}
    if provenance.get("contains_personal_data") is not False or provenance.get("legal_content") != "fictional":
        found.append("provenance")
    if PERSONAL.search(json.dumps([record["model_item"], completion], ensure_ascii=False)):
        found.append("personal_data_pattern")
    try:
        to_messages(record)
    except Exception:
        found.append("messages_not_buildable")
    return found


def _question(record: dict) -> str:
    return record["model_item"]["question"]


def _eval_items() -> list:
    items = []
    for name, path in EVAL_SETS.items():
        for item in json.loads(path.read_text(encoding="utf-8"))["items"]:
            items.append(leakage.TextItem(str(item["id"]), name, item["question"]))
    return items


def build() -> tuple:
    """(records by split, report). Deterministic: the same repository state gives the same bytes."""
    kept = {name: [] for name in SPLITS}
    skipped, sources = Counter(), {}
    for split, groups in SPLITS.items():
        for group in groups:
            suite_path = VALIDATION / f"{group}_synthetic_acceptance.json"
            reference_path = VALIDATION / f"{group}_acceptance_reference_answers.json"
            suite = json.loads(suite_path.read_text(encoding="utf-8"))
            reference = json.loads(reference_path.read_text(encoding="utf-8"))
            sources[group] = {"suite_sha256": hashlib.sha256(suite_path.read_bytes()).hexdigest(),
                              "reference_sha256": hashlib.sha256(reference_path.read_bytes()).hexdigest(),
                              "cases": len(suite["cases"]), "reference_answers": len(reference["answers"])}
            for case in suite["cases"]:
                answer = reference["answers"].get(case["id"])
                if not answer:
                    skipped["no_reference_answer"] += 1
                    continue
                records, reason = examples_for_case(case, answer["parts"], suite["evaluation_date"], group, split)
                if reason:
                    skipped[reason] += 1
                kept[split].extend(records)
    invalid = [(r["id"], p) for records in kept.values() for r in records for p in [problems(r)] if p]
    if invalid:
        raise ValueError(f"Invalid examples: {invalid[:5]}")
    removed = {"duplicate_in_split": [], "train_overlaps_evaluation": []}
    for split, records in kept.items():
        seen, unique = set(), []
        for r in records:
            key = _sha([r["model_item"], r["completion"]])
            if key in seen:
                removed["duplicate_in_split"].append(r["id"])
            else:
                seen.add(key)
                unique.append(r)
        kept[split] = unique
    evaluation = _eval_items() + [leakage.TextItem(r["id"], split, _question(r))
                                  for split in ("validation", "test") for r in kept[split]]
    train_items = [leakage.TextItem(r["id"], "train", _question(r)) for r in kept["train"]]
    overlaps = leakage.find_overlaps(train_items, evaluation)
    leaking = {o.train_id for o in overlaps}
    removed["train_overlaps_evaluation"] = sorted(leaking)
    kept["train"] = [r for r in kept["train"] if r["id"] not in leaking]
    cross = leakage.find_overlaps([leakage.TextItem(r["id"], "validation", _question(r)) for r in kept["validation"]],
                                  _eval_items() + [leakage.TextItem(r["id"], "test", _question(r)) for r in kept["test"]])
    report = {
        "schema_version": "waymaker-artemis-contract-sft-report/1.0", "contract_version": CONTRACT_VERSION,
        "contract_prompt_sha256": prompt_sha256(CONTRACT_VERSION), "sources": sources,
        "splits": {split: {"groups": list(SPLITS[split]), "examples": len(records),
                           "cases": len({r["id"].split("#")[0] for r in records}),
                           "by_status": dict(sorted(Counter(r["meta"]["status"] for r in records).items())),
                           "by_reply_language": dict(sorted(Counter(r["meta"]["reply_language"] for r in records).items())),
                           "by_category": dict(sorted(Counter(r["meta"]["category"] for r in records).items())),
                           "sha256": hashlib.sha256(_jsonl(records).encode("utf-8")).hexdigest()}
                   for split, records in kept.items()},
        "skipped_cases": dict(sorted(skipped.items())), "removed": removed,
        "leakage": {"ngram": leakage.DEFAULT_NGRAM, "max_overlap": leakage.DEFAULT_MAX_OVERLAP,
                    "train_pairs_found_and_removed": len(overlaps),
                    "validation_overlaps_test_or_eval_sets": [
                        f"validation {o.train_id} ~ {o.eval_split} {o.eval_id}: " + ("exact" if o.exact else f"{o.score:.2f}") for o in cross],
                    "compared_against": sorted(EVAL_SETS) + ["validation", "test"]},
        "provenance": dict(PROVENANCE), "blind": False,
        "official_gold_accuracy": None, "independent_legal_review": "not_verified",
        "training_authorised": False,
        "note": "Development material. Training on it needs the owner's go-ahead and a safety gate on a suite written afterwards."}
    return kept, report


def _jsonl(records: list) -> str:
    return "".join(json.dumps(r, ensure_ascii=False, sort_keys=True) + "\n" for r in records)


def card(report: dict) -> str:
    rows = "\n".join(f"| {split} | {', '.join(s['groups'])} | {s['cases']} | {s['examples']} | "
                     f"{', '.join(f'{k} {v}' for k, v in s['by_reply_language'].items())} | "
                     f"{', '.join(f'{k} {v}' for k, v in s['by_status'].items())} |"
                     for split, s in report["splits"].items())
    skipped = ", ".join(f"{k} {v}" for k, v in report["skipped_cases"].items()) or "none"
    return f"""# Dataset card: Artemis response-contract SFT set (contract {report['contract_version']})

Generated by `training/contract_sft.py`; do not edit by hand. Rebuild with `python3 training/contract_sft.py build`.

## What it is

Chat-format examples for supervised fine-tuning of the Artemis response contract: one model call each, made of the exact
model input the pipeline builds (question, reply language, admitted evidence) and a reference answer in the contract's
JSON. It trains behaviour (grounded answering, citing, reply language, saying when evidence conflicts or is not enough).
It does not teach Korean immigration law: every case is fictional.

| Split | Source suites | Cases | Examples | Reply language | Status |
|---|---|---|---|---|---|
{rows}

## Provenance and limits

- Written by AI for the Mission 006-012 synthetic acceptance suites. **No person has reviewed it.** No legal review applies,
  because the content is invented; it is not evidence of legal accuracy and no Official Gold Accuracy can come from it.
- No personal data: the cases use invented people, agencies, status codes, amounts and dates, and the builder refuses
  registration-number, passport-number, phone and e-mail patterns.
- Licence: project-internal. The source suites carry no separate licence statement.
- **Not blind.** All seven suites were read during development. The test split (Mission 012) is an in-distribution check.
- After training on this set, the Mission 006-012 suites are no longer a fair regression check for the trained model.

## How it was checked

- Each reference answer was run through the unchanged pipeline (`grounding_guard.run_case`) and kept only when it was
  released with no finding and no retry. Cases not kept: {skipped}.
- Splits follow the fictional world (suite), so no world is in two splits.
- Duplicates removed inside a split: {len(report['removed']['duplicate_in_split'])}. Training examples dropped because the
  question matched a validation, test, DEV-20 v2 or held-out 40 v3 question (exact or word 3-gram overlap above
  {report['leakage']['max_overlap']}): {len(report['removed']['train_overlaps_evaluation'])}.
- Validation questions that resemble a test question above the same threshold: {len(report['leakage']['validation_overlaps_test_or_eval_sets'])}.
  They are kept and listed in `report.json`: the suites of consecutive missions reuse question shapes, so the validation and
  test splits are siblings of each other and neither measures generalisation to new question shapes.

## Use

Records hold the model-neutral input. `contract_sft.to_messages(record)` gives the system, user and assistant turns; the
chat template of the model being trained is applied at training time. Training is not authorised by this file.
"""


def write(out_dir: Path = OUT_DIR) -> dict:
    kept, report = build()
    out_dir.mkdir(parents=True, exist_ok=True)
    for split, records in kept.items():
        (out_dir / f"{split}.jsonl").write_text(_jsonl(records), encoding="utf-8")
    (out_dir / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    (out_dir / "DATASET_CARD.md").write_text(card(report), encoding="utf-8")
    return report


def check(out_dir: Path = OUT_DIR) -> list:
    """Differences between the files on disk and a fresh build (empty when they are the same bytes)."""
    kept, report = build()
    wanted = {f"{split}.jsonl": _jsonl(records) for split, records in kept.items()}
    wanted["report.json"] = json.dumps(report, ensure_ascii=False, indent=1) + "\n"
    wanted["DATASET_CARD.md"] = card(report)
    return [name for name, text in wanted.items()
            if not (out_dir / name).exists() or (out_dir / name).read_text(encoding="utf-8") != text]


def load(split: str, out_dir: Path = OUT_DIR) -> list:
    records = [json.loads(line) for line in (out_dir / f"{split}.jsonl").read_text(encoding="utf-8").splitlines() if line]
    bad = [(r.get("id"), p) for r in records for p in [problems(r)] if p]
    if bad:
        raise ValueError(f"Invalid examples in {split}: {bad[:5]}")
    return records


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("command", choices=("build", "check"))
    parser.add_argument("--out-dir", default=str(OUT_DIR))
    args = parser.parse_args(argv)
    if args.command == "build":
        report = write(Path(args.out_dir))
        print(json.dumps({"splits": {k: v["examples"] for k, v in report["splits"].items()},
                          "skipped_cases": report["skipped_cases"],
                          "removed": {k: len(v) for k, v in report["removed"].items()}}, ensure_ascii=False, indent=1))
        return 0
    different = check(Path(args.out_dir))
    print(json.dumps({"different_from_fresh_build": different}))
    return 1 if different else 0


if __name__ == "__main__":
    sys.exit(main())
