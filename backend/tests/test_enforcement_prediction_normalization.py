from __future__ import annotations

import sys
import unittest
from datetime import date
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from services.enforcement_evidence import retrieve_enforcement_evidence  # noqa: E402
from services.enforcement_models import EvidenceItem, SimilarCaseReference, StructuredCase  # noqa: E402
from services.enforcement_prediction import PredictionValidationError, validate_ai_prediction  # noqa: E402
from services.enforcement_rules import calculate_legal_baseline  # noqa: E402


class NoPrecedents:
    @staticmethod
    def search_precedents(query, limit=3):
        return {"status": "no_results", "items": []}


def sample_case() -> StructuredCase:
    return StructuredCase(
        status_of_stay="D-2",
        violation_code="STATUS_OUTSIDE_ACTIVITY_ART20",
        authorization_obtained=False,
        duration_days=18,
        assessment_date=date(2026, 9, 8),
        prior_violations=0,
        unknown_facts=[],
    )


def base_payload() -> dict:
    return {
        "status": "LIMITED",
        "monetaryPrediction": {
            "predictedLikelyRange": {
                "minimumKrw": 1_500_000,
                "maximumKrw": 3_000_000,
            },
            "pointEstimateKrw": None,
            "predictedDirection": "UNCERTAIN",
            "confidence": {"level": "LOW"},
            "rationale": [{"code": "CASE", "label": "공개 처분 자료", "direction": "NEUTRAL", "basis": "SUPPORTED", "evidenceIds": ["admin-test"]}],
        },
        "primaryDisposition": None,
    }


class EnforcementPredictionNormalizationTests(unittest.TestCase):
    def setUp(self):
        self.case = sample_case()
        self.baseline = calculate_legal_baseline(self.case)
        self.evidence = retrieve_enforcement_evidence(
            self.case,
            self.baseline,
            precedent_adapter=NoPrecedents,
        )

        source = EvidenceItem(
            id="admin-test", source_type="ADMINISTRATIVE_DECISION", title="Test", authority="Test",
            source_url="https://www.law.go.kr/", citation_grade="DIRECT", result_kind="BODY_RESULT",
        )
        self.evidence.evidence.append(source)
        self.evidence.similar_cases.append(SimilarCaseReference(
            id="admin-test", source_type=source.source_type, matching_factors=["위반 유형"],
            outcome_summary="Test", monetary_outcome_krw=2_000_000, disposition_outcome="DEPARTURE_ORDER",
            source_url=source.source_url, evidence_id=source.id,
        ))

    def test_harmless_extra_fields_and_missing_empty_fields_are_normalized(self):
        payload = base_payload()
        payload["commentary"] = "This field is transport noise and must not reach the public model."

        result = validate_ai_prediction(payload, self.case, self.baseline, self.evidence)

        self.assertEqual(result.status, "LIMITED")
        self.assertIsNotNone(result.monetary_prediction)
        self.assertEqual(result.monetary_prediction.predicted_likely_range.minimum_krw, 1_500_000)
        self.assertEqual(result.monetary_prediction.predicted_likely_range.maximum_krw, 3_000_000)
        self.assertEqual(result.monetary_prediction.predicted_likely_range.currency, "KRW")
        self.assertIsNone(result.monetary_prediction.point_estimate_krw)
        self.assertEqual(result.monetary_prediction.confidence.level, "LOW")
        self.assertFalse(hasattr(result, "commentary"))

    def test_law_only_withholds_unsupported_amount_and_order(self):
        payload = base_payload()
        payload["monetaryPrediction"]["rationale"] = []
        payload["primaryDisposition"] = {
            "type": "DEPARTURE_ORDER", "likelihood": "MODERATE", "confidence": {"level": "LOW"},
        }
        self.evidence.similar_cases = []
        result = validate_ai_prediction(payload, self.case, self.baseline, self.evidence)
        self.assertEqual(result.failure_category, "insufficient_evidence")
        self.assertIsNone(result.monetary_prediction)
        self.assertIsNone(result.primary_disposition)

    def test_a_cited_full_legal_range_is_still_not_a_prediction(self):
        payload = base_payload()
        payload["monetaryPrediction"]["predictedLikelyRange"] = self.baseline.legally_adjustable_range.public_dict()
        result = validate_ai_prediction(payload, self.case, self.baseline, self.evidence)
        self.assertIsNone(result.monetary_prediction)

    def test_out_of_range_money_is_still_rejected(self):
        payload = base_payload()
        payload["monetaryPrediction"]["predictedLikelyRange"]["maximumKrw"] = 4_000_000
        with self.assertRaises(PredictionValidationError):
            validate_ai_prediction(payload, self.case, self.baseline, self.evidence)

    def test_numeric_probability_is_still_rejected_before_normalization(self):
        payload = base_payload()
        payload["probability"] = "72%"
        with self.assertRaises(PredictionValidationError):
            validate_ai_prediction(payload, self.case, self.baseline, self.evidence)

    def test_invented_evidence_id_is_still_rejected(self):
        payload = base_payload()
        payload["alternativeDispositions"] = [{
            "type": "STAY_PERMISSION_DISADVANTAGE",
            "likelihood": "LOW",
            "rank": 1,
            "supportingEvidence": ["invented-evidence-id"],
        }]
        with self.assertRaises(PredictionValidationError):
            validate_ai_prediction(payload, self.case, self.baseline, self.evidence)


if __name__ == "__main__":
    unittest.main()
