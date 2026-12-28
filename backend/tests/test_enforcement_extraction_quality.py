from __future__ import annotations

import json
import sys
import unittest
from datetime import date
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from services.enforcement_service import build_extraction_prompt, extract_structured_case  # noqa: E402


PARITY_FIXTURE = json.loads(
    (Path(__file__).resolve().parent / "fixtures" / "enforcement_extraction_parity.json")
    .read_text(encoding="utf-8")
)

_CAMEL_TO_SNAKE = {
    "registrationImageSubmission": "registration_image_submission",
    "falseRepresentation": "false_representation",
    "statusOfStay": "status_of_stay",
    "investigationStarted": "investigation_started",
    "violationCode": "violation_code",
    "violationCandidates": "violation_candidates",
    "durationDays": "duration_days",
    "violationStartDate": "violation_start_date",
    "violationEndDate": "violation_end_date",
    "priorViolations": "prior_violations",
    "voluntaryDisclosure": "voluntary_disclosure",
    "workplaceChangeAuthorized": "workplace_change_authorized",
}


class EnforcementExtractionParityTests(unittest.IsolatedAsyncioTestCase):
    """Runs the fixture shared with scripts/check_enforcement_extraction_quality.mjs.

    The Python service is the primary extractor and the JS module is the
    same-origin fallback. Driving both from one fixture keeps them from
    drifting, so a user never gets a different provision depending on which
    path served the request.
    """

    async def test_image_submission_never_delegates_classification(self):
        calls = []
        result = await extract_structured_case(
            "D-2 외국인등록증 사진을 AI로 조작해 제출했어요.", provider=calls.append
        )
        self.assertEqual(calls, [])
        self.assertEqual(result.registration_image_submission, "AI_EDITED")
        self.assertNotIn("위반기간", result.unknown_facts)

    async def test_shared_parity_fixture(self):
        assessment_date = date.fromisoformat(PARITY_FIXTURE["assessmentDate"])
        ambiguous = PARITY_FIXTURE["ambiguousWorkCodes"]
        overlap = PARITY_FIXTURE["workplaceOverlapCodes"]
        for case in PARITY_FIXTURE["cases"]:
            with self.subTest(case=case["name"]):
                result = await extract_structured_case(
                    case["text"], assessment_date=assessment_date
                )
                for key, expected in case["expect"].items():
                    actual = getattr(result, _CAMEL_TO_SNAKE[key])
                    if expected == "AMBIGUOUS":
                        expected = ambiguous
                    elif expected == "WORKPLACE_OVERLAP":
                        expected = overlap
                    elif key in ("violationStartDate", "violationEndDate") and expected:
                        expected = date.fromisoformat(expected)
                    self.assertEqual(actual, expected, f"{case['name']}: {key}")
                if "confirmInvestigation" in case:
                    self.assertEqual(
                        "사범조사 시작 여부" in result.unknown_facts, case["confirmInvestigation"]
                    )
                self.assertEqual(result.assessment_date, assessment_date)


class EnforcementExtractionQualityTests(unittest.IsolatedAsyncioTestCase):
    async def test_colloquial_overstay_extracts_status_duration_first_offense_and_voluntary_visit(self):
        result = await extract_structured_case(
            "D10인데 체류기간 만료 후 엿새 지났어요. 첫 위반이고 오늘 바로 출입국에 자진 방문했습니다.",
            assessment_date=date(2026, 8, 27),
        )
        self.assertEqual(result.status_of_stay, "D-10")
        self.assertEqual(result.violation_code, "OVERSTAY_ART25")
        self.assertEqual(result.duration_days, 6)
        self.assertEqual(result.prior_violations, 0)
        self.assertTrue(result.voluntary_disclosure)
        self.assertEqual(result.assessment_date, date(2026, 8, 27))

    async def test_compound_duration_and_status_subtype_are_normalized(self):
        result = await extract_structured_case(
            "E7-4 비자인데 다른 회사로 옮긴 뒤 변경허가 안 받고 2개월 3일 근무했습니다.",
            assessment_date=date(2026, 8, 27),
        )
        self.assertEqual(result.status_of_stay, "E-7-4")
        self.assertEqual(result.violation_code, "UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1")
        self.assertEqual(result.duration_days, 63)
        self.assertFalse(result.authorization_obtained)
        self.assertFalse(result.workplace_change_authorized)

    async def test_designated_workplace_wording_maps_to_article_18_2(self):
        result = await extract_structured_case(
            "E-7인데 지정된 근무처가 아닌 다른 사업장에서 허가 없이 20일 근무했습니다.",
            assessment_date=date(2026, 8, 27),
        )
        self.assertEqual(result.violation_code, "UNAUTHORIZED_EMPLOYMENT_ART18_2")
        self.assertEqual(result.duration_days, 20)

    async def test_bare_other_workplace_wording_stays_unresolved(self):
        result = await extract_structured_case(
            "F-2인데 다른 곳에서 허가 없이 10일 일했습니다.",
            assessment_date=date(2026, 8, 27),
        )
        self.assertIsNone(result.violation_code)
        self.assertGreaterEqual(len(result.violation_candidates), 2)

    async def test_ai_extraction_accepts_extra_commentary_keys_and_preserves_assessment_date(self):
        async def provider(_prompt: str):
            return {
                "ok": True,
                "answer": json.dumps({
                    "schemaVersion": "1",
                    "statusOfStay": "F-2",
                    "violationCode": None,
                    "violationCandidates": [],
                    "durationDays": 10,
                    "priorViolations": 0,
                    "voluntaryDisclosure": True,
                    "unknownFacts": [],
                    "extractionWarnings": [],
                    "explanation": "this key must be ignored",
                }, ensure_ascii=False),
            }

        result = await extract_structured_case(
            "F-2이고 열흘 정도 일했어요. 처음이고 자진 신고했습니다.",
            provider=provider,
            assessment_date=date(2026, 8, 27),
        )
        self.assertEqual(result.status_of_stay, "F-2")
        self.assertEqual(result.duration_days, 10)
        self.assertEqual(result.assessment_date, date(2026, 8, 27))
        self.assertEqual(result.prior_violations, 0)
        self.assertTrue(result.voluntary_disclosure)

    async def test_ai_cannot_supply_an_unconfirmed_investigation(self):
        for text, expected in (
            ("조사는 아직 시작된 게 전혀 없어요", False),
            ("출입국에서 연락이 왔어요. 무슨 일인지는 몰라요.", None),
            ("사범 조사가 시작됐습니다\n사범 조사는 아직 시작된 바가 전혀 없어요", None),
        ):
            with self.subTest(text=text):
                calls = []
                def provider(prompt: str):
                    calls.append(prompt)
                    return {"ok": True, "answer": '{"investigationStarted": true}'}

                case = await extract_structured_case(text, provider=provider, assessment_date=date(2026, 12, 16))
                self.assertEqual(len(calls), 1)
                self.assertFalse(case.extraction_warnings)
                self.assertIs(case.investigation_started, expected)
                self.assertEqual("사범조사 시작 여부" in case.unknown_facts, expected is None)

    async def test_ai_cannot_supply_missing_optional_answers(self):
        def provider(_prompt: str):
            return {"ok": True, "answer": '{"priorViolations": 0, "voluntaryDisclosure": true}'}

        case = await extract_structured_case("초범인지 몰라요. 자진신고는 내일 할 생각입니다.", provider=provider)
        self.assertFalse(case.extraction_warnings)
        self.assertIsNone(case.prior_violations)
        self.assertIsNone(case.voluntary_disclosure)
        self.assertIn("과거 위반 전력", case.unknown_facts)
        self.assertIn("자진신고 여부", case.unknown_facts)

    async def test_ai_failure_falls_back_with_visible_confirmation_warning(self):
        async def broken(_prompt: str):
            raise RuntimeError("provider unavailable")

        # Keep this case materially ambiguous so the extractor genuinely needs
        # the AI provider. Complete local parses now intentionally skip AI for
        # latency, and therefore must not pretend that an unattempted provider
        # "failed" or force a fake confirmation warning on the user.
        result = await extract_structured_case(
            "F-2인데 다른 곳에서 허가 없이 10일 일했습니다.",
            provider=broken,
            assessment_date=date(2026, 8, 27),
        )
        self.assertEqual(result.status_of_stay, "F-2")
        self.assertIsNone(result.violation_code)
        self.assertGreaterEqual(len(result.violation_candidates), 2)
        self.assertTrue(any("로컬 추출 결과" in item for item in result.extraction_warnings))

    def test_prompt_defines_schema_codes_and_reference_date(self):
        prompt = build_extraction_prompt("D-2 허가 없이 알바", assessment_date=date(2026, 8, 27))
        self.assertIn('"statusOfStay"', prompt)
        self.assertIn("OVERSTAY_ART25", prompt)
        self.assertIn("UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1", prompt)
        self.assertIn("assessmentDate=2026-08-27", prompt)
        self.assertIn("2개월 3일", prompt)


if __name__ == "__main__":
    unittest.main()


class WorkplaceOverlapBaselineTests(unittest.IsolatedAsyncioTestCase):
    """E-1~E-7 permit/report ambiguity must not leak a criminal fine."""

    async def test_unresolved_overlap_is_not_priced(self):
        from services.enforcement_rules import calculate_legal_baseline

        case = await extract_structured_case(
            "E-7인데 지정된 근무처가 아닌 다른 회사로 옮겨서 변경허가 없이 30일 일했습니다.",
            assessment_date=date(2026, 8, 28),
        )
        self.assertIsNone(case.violation_code)
        baseline = calculate_legal_baseline(case)
        self.assertEqual(baseline.status, "MISSING_FACTS")
        self.assertIsNone(baseline.baseline_amount_krw)
        self.assertTrue(any("사전허가 대상인지 사후신고 대상인지" in fact for fact in baseline.missing_facts))

    async def test_no_proviso_for_e9_and_e7_needs_confirmation(self):
        from services.enforcement_rules import calculate_legal_baseline

        e9 = await extract_structured_case(
            "E-9인데 사업장 변경 허가 없이 다른 공장에서 40일 일했습니다.",
            assessment_date=date(2026, 8, 28),
        )
        self.assertEqual(e9.violation_code, "UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1")
        self.assertEqual(calculate_legal_baseline(e9).status, "AVAILABLE")
        e7 = await extract_structured_case(
            "E-7인데 근무처를 변경하고 변경허가 없이 2개월 근무했습니다.",
            assessment_date=date(2026, 8, 28),
        )
        self.assertEqual(calculate_legal_baseline(e7).status, "MISSING_FACTS")

    async def test_e2_63_days_needs_provision_and_regime(self):
        from services.enforcement_rules import calculate_legal_baseline
        case = await extract_structured_case(
            "E-2 체류자격으로 필요한 허가 없이 63일 동안 일한 상황이에요. 이번이 첫 위반이에요. "
            "본인이 먼저 신고하거나 출입국관서에 자진 방문했어요.",
            assessment_date=date(2026, 11, 4),
        )
        self.assertEqual(case.status_of_stay, "E-2")
        self.assertEqual(case.duration_days, 63)
        self.assertIsNone(calculate_legal_baseline(case).baseline_amount_krw)
        case.violation_code = "UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1"
        case.violation_candidates = [case.violation_code]
        self.assertEqual(calculate_legal_baseline(case).status, "MISSING_FACTS")
        self.assertIsNone(calculate_legal_baseline(case).baseline_amount_krw)

        case.workplace_regime = "REPORT"
        reported = calculate_legal_baseline(case)
        # Since the workplace-determination upgrade, a confirmed REPORT case
        # gets its own administrative-fine track instead of UNSUPPORTED: still
        # no criminal-fine amount, only the verified statutory maximum.
        self.assertEqual(reported.status, "ADMINISTRATIVE_FINE_TRACK")
        self.assertIsNone(reported.baseline_amount_krw)
        self.assertEqual(reported.statutory_maximum_krw, 2_000_000)

        case.workplace_regime = "PERMIT"
        permitted = calculate_legal_baseline(case)
        self.assertEqual(permitted.status, "AVAILABLE")
        self.assertEqual(permitted.baseline_amount_krw, 1_000_000)
        self.assertTrue(any("조건부 계산" in note for note in permitted.assumptions))

    async def test_candidates_with_different_tables_stay_missing_facts(self):
        from services.enforcement_rules import calculate_legal_baseline

        case = await extract_structured_case(
            "F-2인데 다른 곳에서 허가 없이 10일 일했습니다.", assessment_date=date(2026, 8, 28)
        )
        self.assertEqual(calculate_legal_baseline(case).status, "MISSING_FACTS")
