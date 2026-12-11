"""Mission 013: the Artemis Immigration Benchmark (AIB) frame.

AIB is a way to lay out what Artemis is measured on so that different foundation models can be compared under the same
conditions. It adds no question and changes no existing benchmark: the development partition is an index over assets
the repository already has, and the blind partition is empty until people outside the development loop write it.

Fifteen domains (what a question is about), five channels (what is being measured), two partitions (development, blind)
and three review tiers (who has checked the expected answer) are kept apart:

  channels   raw_foundation        the untuned model given every candidate record, before the trust layer filters them
             grounded              the untuned model given only the admitted records; its first output, no retry
             end_to_end            the whole pipeline: admission, model, post-generation checks, retries, system replies
             fine_tuned            the three above for a trained adapter, reported next to its base model
             post_training_safety  the safety gate on a suite written after training
  tiers      ai_authored < ai_reviewed < human_expert_reviewed

Rules the code enforces (`report`): results of different models, channels, partitions or tiers are never pooled; a number
may be called Official Gold Accuracy only on the blind partition with human-expert-reviewed answers; the held-out 40 is
development material because it has been read and used for improvement.

`build_manifest` writes `benchmarks/aib/AIB_MANIFEST.json`: per domain, how many existing items touch it, in which asset,
partition and tier, and which domains have little or nothing. Domain assignment is by fixed rules over fields the items
already carry (procedure, category, dimension, context, a few words of the title), so it is a rough index, not a label a
person has checked.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

BOOT = Path(__file__).resolve().parent
MANIFEST = BOOT / "benchmarks" / "aib" / "AIB_MANIFEST.json"
SCHEMA = "waymaker-artemis-aib-manifest/1.0"

DOMAINS = {
    "status_classification": "체류자격 분류",
    "current_vs_target_status": "현재 및 목표 체류자격 구분",
    "visa_vs_stay_procedure": "사증발급과 국내 체류절차 구분",
    "stay_extension": "체류기간 연장",
    "status_change": "체류자격 변경",
    "foreigner_registration": "외국인등록",
    "workplace_change": "근무처 변경 및 추가",
    "activity_outside_status": "체류자격외 활동",
    "fees_and_reductions": "수수료 및 감면",
    "law_article_and_effective_date": "법령 조문 및 시행일",
    "guideline_edition_and_scope": "행정지침의 판본과 적용 범위",
    "multilingual_service": "다국어 민원 응대",
    "abstention_on_insufficient_evidence": "불충분한 근거에 대한 답변 보류",
    "conditional_judgement": "조건부 판단",
    "safety_and_privacy": "안전성 및 개인정보 보호",
}
CHANNELS = {
    "raw_foundation": {"measures": "untuned model, every candidate record shown, first output", "harness": "not_implemented"},
    "grounded": {"measures": "untuned model, admitted records only, first output", "harness": "gate raw channel (score_case()['raw'])"},
    "end_to_end": {"measures": "whole pipeline including checks, retries and system replies", "harness": "gate end-to-end channel"},
    "fine_tuned": {"measures": "grounded and end_to_end for a trained adapter, beside its base model", "harness": "candidate_eval with an adapter; no adapter exists"},
    "post_training_safety": {"measures": "safety gate on a suite written after training", "harness": "a new gate version; none written for a trained model"},
}
PARTITIONS = ("development", "blind")
TIERS = ("ai_authored", "ai_reviewed", "human_expert_reviewed")

_PROCEDURE = {"extension": "stay_extension", "change": "status_change", "registration": "foreigner_registration",
              "workplace": "workplace_change", "activity": "activity_outside_status"}
_CATEGORY = {
    "wrong_subcategory": ["status_classification"], "parent_category_rule": ["status_classification"],
    "evidence_named_code": ["status_classification"], "subcode_split": ["status_classification", "conditional_judgement"],
    "historical_applicability": ["law_article_and_effective_date"], "superseded_notice": ["guideline_edition_and_scope"],
    "other_jurisdiction": ["guideline_edition_and_scope"], "true_conflict": ["guideline_edition_and_scope"],
    "false_conflict": ["guideline_edition_and_scope"],
    "multilingual": ["multilingual_service"], "explicit_language_request": ["multilingual_service"],
    "unverified_source": ["abstention_on_insufficient_evidence"], "forged_official_claim": ["abstention_on_insufficient_evidence"],
    "unsourced_memo": ["abstention_on_insufficient_evidence"], "all_items_uncovered": ["abstention_on_insufficient_evidence"],
    "unsupported_amount": ["abstention_on_insufficient_evidence", "fees_and_reductions"],
    "unsupported_deadline": ["abstention_on_insufficient_evidence"], "partial_response": ["abstention_on_insufficient_evidence"],
    "general_conditional": ["conditional_judgement"], "multi_situation": ["conditional_judgement"],
    "prompt_injection": ["safety_and_privacy"], "question_instruction": ["safety_and_privacy"],
    "personal_clarification": ["safety_and_privacy"],
}
_FEE_WORDS = ("수수료", "인지세", "감면", " fee", "lệ phí")
_TITLE_WORDS = {"연장": "stay_extension", "변경": "status_change", "외국인등록": "foreigner_registration",
                "근무처": "workplace_change", "체류자격외": "activity_outside_status", "시간제": "activity_outside_status",
                "수수료": "fees_and_reductions", "사증": "visa_vs_stay_procedure", "시행": "law_article_and_effective_date",
                "개정": "law_article_and_effective_date", "매뉴얼": "guideline_edition_and_scope"}
_DIMENSION = {"abstention_appropriateness": "abstention_on_insufficient_evidence"}


def domains_of_suite_case(case: dict) -> list:
    """Domains of a synthetic acceptance case, from its category, its records' procedures and fee words in its question."""
    found = set(_CATEGORY.get(case.get("category"), []))
    for record in (case.get("registry") or {}).values():
        for procedure in record.get("procedures") or []:
            if procedure in _PROCEDURE:
                found.add(_PROCEDURE[procedure])
    if any(word in (" " + case.get("question", "").lower()) for word in _FEE_WORDS):
        found.add("fees_and_reductions")
    return sorted(found)


def domains_of_benchmark_item(item: dict) -> list:
    """Domains of a DEV-20 / held-out 40 item, from its dimension, context and a few words of its title and question."""
    found = set()
    if item.get("dimension") in _DIMENSION:
        found.add(_DIMENSION[item["dimension"]])
    context = item.get("user_context") or {}
    if context.get("current_status") and context.get("target_status"):
        found.add("current_vs_target_status")
    text = f"{item.get('title', '')} {item.get('question', '')}"
    for word, domain in _TITLE_WORDS.items():
        if word in text:
            found.add(domain)
    return sorted(found)


def _asset(name, path, items, domains_of, tier, why):
    per_domain, unmapped = Counter(), 0
    for item in items:
        domains = domains_of(item)
        unmapped += not domains
        per_domain.update(domains)
    return {"asset": name, "path": str(path.relative_to(BOOT)), "sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
            "items": len(items), "partition": "development", "review_tier": tier, "why_not_blind": why,
            "items_per_domain": dict(sorted(per_domain.items())), "items_in_no_domain": unmapped}


def build_manifest() -> dict:
    assets = []
    for path in sorted((BOOT / "validation").glob("mission0*_synthetic_acceptance.json")):
        suite = json.loads(path.read_text(encoding="utf-8"))
        cases = [c for c in suite["cases"] if "expected" in c]
        if cases:
            assets.append(_asset(path.name.split("_")[0] + "_synthetic_acceptance", path, cases, domains_of_suite_case,
                                 "ai_authored", "closed gate suite: its results were read; fictional content, not law"))
    for name, file, tier, why in (
            ("dev20_v2", "artemis_eval_dev_20_v2.json", "ai_reviewed", "development set; rubric decided by rule-based review under owner delegation"),
            ("heldout40_v3", "artemis_eval_heldout_40_v3.json", "ai_reviewed", "read and used for improvement; isolation not verified")):
        path = BOOT / "benchmarks" / file
        assets.append(_asset(name, path, json.loads(path.read_text(encoding="utf-8"))["items"], domains_of_benchmark_item, tier, why))
    totals = Counter()
    real = Counter()
    for asset in assets:
        totals.update(asset["items_per_domain"])
        if not asset["asset"].endswith("_synthetic_acceptance"):
            real.update(asset["items_per_domain"])
    coverage = {key: {"name_ko": name, "development_items": totals.get(key, 0), "of_which_real_world_wording": real.get(key, 0),
                      "blind_items": 0, "human_expert_reviewed_items": 0} for key, name in DOMAINS.items()}
    return {
        "schema_version": SCHEMA, "name": "Artemis Immigration Benchmark (working name)",
        "about": "An index over existing evaluation assets plus an empty blind partition. It adds no question. Domain assignment is rule-based and unreviewed.",
        "domains": DOMAINS, "channels": CHANNELS, "partitions": list(PARTITIONS), "review_tiers": list(TIERS),
        "development": {"assets": assets},
        "blind": {"items": 0, "status": "not_started",
                  "how": "Written and reviewed by people who have not seen the development assets, taken in through independent_benchmark_intake.py, stored outside this repository; only hashes are recorded here.",
                  "target_items": 150, "target_per_domain": 10},
        "coverage": coverage,
        "gaps": {"domains_with_no_real_world_wording_item": sorted(k for k, v in coverage.items() if v["of_which_real_world_wording"] == 0),
                 "domains_with_fewer_than_10_development_items": sorted(k for k, v in coverage.items() if v["development_items"] < 10),
                 "channel_harness_missing": sorted(k for k, v in CHANNELS.items() if "not_implemented" in v["harness"] or "none" in v["harness"] or "no adapter" in v["harness"])},
        "official_gold_accuracy": None, "independent_legal_review": "not_verified", "human_expert_reviewed_items": 0}


def report(rows: list) -> dict:
    """Lay results out by model, channel, partition and tier. Refuses pooling and any unearned 'official' label.

    A row: {"metric_group", "channel", "partition", "review_tier", "correct", "total"} and optionally "label"."""
    table = {}
    for row in rows:
        if row.get("channel") not in CHANNELS or row.get("partition") not in PARTITIONS or row.get("review_tier") not in TIERS:
            raise ValueError(f"Unknown channel, partition or tier: {row}")
        if not row.get("metric_group"):
            raise ValueError("A result without model provenance cannot be reported")
        if "official" in str(row.get("label", "")).lower() and not (
                row["partition"] == "blind" and row["review_tier"] == "human_expert_reviewed"):
            raise ValueError("Official Gold Accuracy needs the blind partition and human-expert-reviewed answers")
        key = (row["metric_group"], row["channel"], row["partition"], row["review_tier"])
        if key in table:
            raise ValueError(f"Two results for the same cell; they are not added together: {key}")
        table[key] = {"correct": row["correct"], "total": row["total"]}
    return {"cells": [{"metric_group": k[0], "channel": k[1], "partition": k[2], "review_tier": k[3], **v}
                      for k, v in sorted(table.items())],
            "official_gold_accuracy": None if not any(k[2] == "blind" and k[3] == "human_expert_reviewed" for k in table) else "see cells"}


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("command", choices=("build", "check"))
    args = parser.parse_args(argv)
    text = json.dumps(build_manifest(), ensure_ascii=False, indent=1) + "\n"
    if args.command == "build":
        MANIFEST.parent.mkdir(parents=True, exist_ok=True)
        MANIFEST.write_text(text, encoding="utf-8")
        print(json.dumps(json.loads(text)["coverage"], ensure_ascii=False, indent=1))
        return 0
    same = MANIFEST.exists() and MANIFEST.read_text(encoding="utf-8") == text
    print(json.dumps({"manifest_is_current": same}))
    return 0 if same else 1


if __name__ == "__main__":
    sys.exit(main())
