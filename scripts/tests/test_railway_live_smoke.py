#!/usr/bin/env python3
"""Execute the Railway live-smoke script against canned backend responses.

Why this exists
---------------
The smoke's readiness loop used to accept any healthy process as a ready one.
Railway deploys asynchronously, so for minutes after a merge the PREVIOUS
deploy is the healthy process, and the smoke exercised the code the merge had
just replaced — a backend fix could neither fail nor pass it. The loop now
waits for the commit under test, which only works if the loop actually gates on
it, so the loop is executed here rather than described.

Stdlib only and offline: ``urllib.request.urlopen`` is replaced with a canned
responder and ``time.sleep`` with a counter, so no network call and no real
waiting happen.
"""

from __future__ import annotations

import io
import json
import re
import sys
import time
import unittest
import urllib.error
import urllib.request
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

REPO_ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = REPO_ROOT / ".github/workflows/railway-live-smoke.yml"

OUR_COMMIT = "a" * 40
PREVIOUS_COMMIT = "b" * 40


def load_embedded_script() -> str:
    """Return the python heredoc the workflow step runs, de-indented."""
    text = WORKFLOW.read_text(encoding="utf-8")
    try:
        body = text.split("python3 -u - <<'PY'\n", 1)[1].rsplit("          PY\n", 1)[0]
    except IndexError:  # pragma: no cover - the workflow shape changed
        raise AssertionError("could not locate the embedded python heredoc")
    lines = [line[10:] if line.startswith(" " * 10) else line for line in body.splitlines()]
    return "\n".join(lines)


def health_payload(commit: str | None) -> dict:
    """A fully healthy /health body, optionally reporting a build commit."""
    build = (
        {"commit": commit, "commit_source": "RAILWAY_GIT_COMMIT_SHA", "commit_reported": True}
        if commit
        else {"commit": "", "commit_source": "", "commit_reported": False}
    )
    return {
        "status": "ok",
        "service": "paradiso-backend",
        "build": build,
        "providers": {"openrouter": True},
        "provider_status": {"legal_evidence": {"configured": True}},
        "law_api": {
            "law_api_configured": True,
            "law_api_oc_configured": True,
            "law_api_key_fallback_configured": True,
            "law_api_credential_source": "LAW_API_OC",
        },
        "law_grounding_mode": "enabled",
        "law_grounding_effective_mode": "enabled",
        "law_grounding_active": True,
    }


LAW_OK = {"ok": True, "count": 3}
WAYMAKER_LIVE = {
    "answer": "synthetic live model answer",
    "provider": "openrouter",
    "final_model": "vendor/model:free",
    "selected_model": "vendor/model:free",
    "attempted_models": ["vendor/model:free"],
    "upstream_statuses": [],
    "deterministic_fallback_answer_used": False,
    "visa_code_detected": "D-2",
    "task_type_detected": "extension",
    "manual_grounding_status": "present",
}
WAYMAKER_DETERMINISTIC_FALLBACK = {
    "answer": "synthetic deterministic preparation note",
    "provider": "deterministic_fallback",
    "final_model": None,
    "selected_model": None,
    "attempted_models": ["vendor/model:free"],
    "upstream_statuses": [504],
    "deterministic_fallback_answer_used": True,
    "provider_error_type": "openrouter_chain_budget_exhausted",
    "chain_budget_exhausted": True,
    "visa_code_detected": "D-2",
    "task_type_detected": "extension",
    "manual_grounding_status": "present",
}
# The ordinary (non-diagnostics) projection a browser receives.
WAYMAKER_PUBLIC = {
    "answer": "유학(D-2) 체류기간 연장허가\n\n기본 서류\n• 신청서",
    "answer_mode": "fast",
    "answer_mode_requested": "fast",
    "answer_mode_auto_escalated": False,
    "deterministic_fallback_answer_used": False,
    "visa_code_detected": "D-2",
    "structured_answer": {
        "kind": "documents",
        "required_documents": {
            "common": [{"label": "신청서"}, {"label": "여권"}, {"label": "외국인등록증"}, {"label": "수수료"}],
            "required": [{"label": "재정입증 서류"}],
            "conditional": [{"label": "수료증명서, 지도교수 및 유학담당자 확인서"}],
        },
        "short_answer_source": "model_summary",
        "source": {"title": "외국인체류 안내매뉴얼", "edition": "2026.6", "page_range": "43-44"},
    },
}
# Every Fast model failed but the structured answer was delivered (the fixed
# backend): still a passing public contract.
WAYMAKER_PUBLIC_DETERMINISTIC = {
    **WAYMAKER_PUBLIC,
    "deterministic_fallback_answer_used": True,
    "structured_answer": {**WAYMAKER_PUBLIC["structured_answer"], "short_answer_source": "deterministic"},
}
# The production incident (#641 on Railway): HTTP 503, no structured answer.
WAYMAKER_PUBLIC_503 = {
    "detail": {
        "error": "answer_generation_unavailable",
        "message": "The answer could not be generated right now. Please try again shortly.",
        "visa_code_detected": "D-2",
        "answer_mode": "fast",
        "answer_mode_requested": "fast",
    },
}
WAYMAKER_PUBLIC_LEAKY = {
    **WAYMAKER_PUBLIC,
    "provider": "openrouter",
    "answer": "### 필수 서류\n- 신청서 (외국인체류 안내매뉴얼 2026.6; source file 2026-06-23)",
}

ENFORCEMENT_LIVE = {
    "legalBaseline": {"status": "AVAILABLE", "baselineAmountKrw": 2_000_000},
    "prediction": {
        "status": "LIMITED",
        "modelId": "vendor/model:free",
        "monetaryPrediction": {"legalBaselineAmountKrw": 2_000_000},
    },
}
ENFORCEMENT_DEGRADED = {
    "legalBaseline": {"status": "AVAILABLE", "baselineAmountKrw": 2_000_000},
    "prediction": {"status": "UNAVAILABLE"},
}
ENFORCEMENT_EVIDENCE_HOLD = {
    "legalBaseline": {"status": "AVAILABLE", "baselineAmountKrw": 2_000_000},
    "prediction": {
        "status": "UNAVAILABLE",
        "failureCategory": "insufficient_evidence",
        "similarCases": [],
        "confidence": {"level": "INSUFFICIENT"},
        "alternativeDispositions": [],
        "stayImpact": [],
        "limitations": ["현재 확인 가능한 유사 공개사례가 충분하지 않습니다."],
    },
}


class _FakeResponse(io.BytesIO):
    status = 200

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
        return False


class SmokeRun:
    """One scripted execution of the embedded smoke script."""

    def __init__(self, health_sequence, enforcement=ENFORCEMENT_LIVE, waymaker=WAYMAKER_LIVE, public=WAYMAKER_PUBLIC,
                 public_status=200, waymaker_status=200, provider_probe=None, precedent_result=LAW_OK):
        # health_sequence: the commit each successive /health call reports.
        # The last entry repeats once exhausted.
        self.health_sequence = list(health_sequence)
        self.enforcement = enforcement
        self.waymaker = waymaker
        self.public = public
        self.public_status = public_status
        self.waymaker_status = waymaker_status
        self.provider_probe = provider_probe
        self.precedent_result = precedent_result
        self.ask_bodies = []
        self.health_calls = 0
        self.slept = 0.0
        self.stdout = ""
        self.stderr = ""
        self.exit_code = 0

    def _respond(self, request, timeout=None):
        url = request.full_url if hasattr(request, "full_url") else str(request)
        if "/health" in url:
            index = min(self.health_calls, len(self.health_sequence) - 1)
            self.health_calls += 1
            return _FakeResponse(json.dumps(health_payload(self.health_sequence[index])).encode())
        if "/api/legal/laws/search" in url:
            return _FakeResponse(json.dumps(LAW_OK).encode())
        if "/api/legal/precedents/search" in url:
            return _FakeResponse(json.dumps(self.precedent_result).encode())
        if "/api/ask" in url:
            body = json.loads((getattr(request, "data", None) or b"{}").decode("utf-8"))
            self.ask_bodies.append(body)
            if self.waymaker_status != 200 and body.get("diagnostics") and body.get("answer_mode") == "basic":
                raise urllib.error.HTTPError(url, self.waymaker_status, "error", {},
                                             io.BytesIO(json.dumps(self.waymaker).encode()))
            if body.get("diagnostics") and body.get("answer_mode") == "fast":
                payload = self.public if self.public_status == 200 else {"detail": {
                    **self.public.get("detail", {}), "provider_error_type": "model_not_found",
                    "retryable_provider_error": False, "attempted_models": ["vendor/fast:free"],
                }}
                status = self.public_status
            elif body.get("diagnostics"):
                payload, status = self.waymaker, 200
            else:
                payload, status = self.public, self.public_status
            if status != 200:
                raise urllib.error.HTTPError(url, status, "error", {}, io.BytesIO(json.dumps(payload).encode()))
            return _FakeResponse(json.dumps(payload).encode())
        if "/api/enforcement/analyze" in url:
            return _FakeResponse(json.dumps(self.enforcement).encode())
        if "/api/enforcement/provider-probe" in url:
            payload = self.provider_probe or {
                "configured": True,
                "ok": True,
                "jsonObjectReturned": True,
                "predictionContractOk": True,
                "finalModel": "vendor/model:free",
            }
            return _FakeResponse(json.dumps(payload).encode())
        raise AssertionError(f"unexpected request: {url}")

    def run(self):
        code = load_embedded_script()
        env = {"BACKEND_URL": "https://backend.example", "EXPECTED_COMMIT": OUR_COMMIT}
        out, err = io.StringIO(), io.StringIO()

        def fake_sleep(seconds):
            self.slept += seconds

        with patch.dict("os.environ", env, clear=False), \
                patch.object(urllib.request, "urlopen", self._respond), \
                patch.object(time, "sleep", fake_sleep), \
                redirect_stdout(out), redirect_stderr(err):
            try:
                exec(compile(code, "railway-live-smoke", "exec"), {"__name__": "__main__"})
            except SystemExit as exc:
                self.exit_code = int(exc.code or 0)
        self.stdout = out.getvalue()
        self.stderr = err.getvalue()
        return self


class RailwayLiveSmokeReadinessTests(unittest.TestCase):
    def test_waits_for_our_commit_instead_of_testing_the_previous_deploy(self):
        # The previous deploy answers healthily three times before ours lands.
        run = SmokeRun([PREVIOUS_COMMIT, PREVIOUS_COMMIT, PREVIOUS_COMMIT, OUR_COMMIT]).run()

        self.assertEqual(run.exit_code, 0, run.stderr)
        self.assertIn("waiting for " + OUR_COMMIT[:12], run.stdout)
        self.assertGreaterEqual(run.health_calls, 4)
        self.assertGreater(run.slept, 0)
        self.assertIn("matches this commit", run.stdout)
        self.assertIn('"deployed_commit_verified": true', run.stdout)
        # The law route must not be consulted while a stale deploy is serving:
        # that is what made a stale run look like a real one.
        self.assertEqual(run.stdout.count("law_ok=True"), 1)

    def test_a_backend_that_reports_no_commit_is_not_waited_on(self):
        run = SmokeRun([None]).run()

        self.assertEqual(run.exit_code, 0, run.stderr)
        self.assertEqual(run.slept, 0)
        self.assertIn("deploy verification: UNVERIFIED", run.stdout)
        self.assertIn("does not report a build commit", run.stdout)
        self.assertIn('"deployed_commit_verified": false', run.stdout)

    def test_a_verified_deploy_reports_no_caveat(self):
        run = SmokeRun([OUR_COMMIT]).run()

        self.assertEqual(run.exit_code, 0, run.stderr)
        self.assertEqual(run.slept, 0)
        self.assertNotIn("UNVERIFIED", run.stdout)
        self.assertIn("matches this commit", run.stdout)
        self.assertIn("WAYMAKER_BASIC_MODEL_HEALTH:", run.stdout)
        self.assertIn("WAYMAKER_FAST_PUBLIC_CONTRACT:", run.stdout)
        self.assertIn('"live_model_answer": true', run.stdout)

    def test_an_unverified_failure_says_the_result_may_be_a_previous_deploy(self):
        run = SmokeRun([None], enforcement=ENFORCEMENT_DEGRADED).run()

        self.assertEqual(run.exit_code, 1)
        self.assertIn("unavailable AI prediction", run.stderr)
        self.assertIn("may describe a previous deploy", run.stderr)

    def test_a_verified_failure_is_reported_without_the_caveat(self):
        run = SmokeRun([OUR_COMMIT], enforcement=ENFORCEMENT_DEGRADED).run()

        self.assertEqual(run.exit_code, 1)
        self.assertIn("unavailable AI prediction", run.stderr)
        self.assertNotIn("may describe a previous deploy", run.stderr)

    def test_explicit_no_case_hold_passes_when_the_provider_probe_is_healthy(self):
        run = SmokeRun([OUR_COMMIT], enforcement=ENFORCEMENT_EVIDENCE_HOLD).run()
        self.assertEqual(run.exit_code, 0, run.stdout + run.stderr)
        self.assertIn('"expected_evidence_hold": true', run.stdout)
        self.assertIn("ENFORCEMENT_EVIDENCE_HOLD", run.stdout)
        self.assertIn('ENFORCEMENT_PRECEDENT_SOURCE_HEALTH: {"http_status": 200, "ok": true}', run.stdout)
        self.assertIn('"structured_prediction_live": false', run.stdout)

    def test_evidence_hold_does_not_mask_official_search_failure(self):
        for precedent_result in ({"ok": False, "count": 0}, {"ok": True, "count": 0}):
            with self.subTest(precedent_result=precedent_result):
                run = SmokeRun([OUR_COMMIT], enforcement=ENFORCEMENT_EVIDENCE_HOLD,
                               precedent_result=precedent_result).run()
                self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
                self.assertIn("Official precedent search is unavailable", run.stderr)


    def test_invalid_or_ambiguous_hold_still_fails_with_healthy_provider(self):
        for overrides in (
            {"failureCategory": "source_unavailable"},
            {"similarCases": None},
            {"similarCases": [{"evidenceId": "verified-case"}]},
            {"confidence": {"level": "LOW"}},
            {"modelId": "vendor/model:free"},
            {"monetaryPrediction": {"pointEstimateKrw": 2_000_000}},
            {"primaryDisposition": {"type": "DEPARTURE_ORDER"}},
            {"limitations": ["일부 공식 유사사례 검색을 완료하지 못했습니다."]},
            {"limitations": ["일부 공식 유사사례 본문 조회를 완료하지 못했습니다."]},
        ):
            with self.subTest(overrides=overrides):
                response = {
                    **ENFORCEMENT_EVIDENCE_HOLD,
                    "prediction": {**ENFORCEMENT_EVIDENCE_HOLD["prediction"], **overrides},
                }
                run = SmokeRun([OUR_COMMIT], enforcement=response).run()
                self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
                self.assertIn('"expected_evidence_hold": false', run.stdout)

    def test_source_outage_and_invalid_hold_fail_even_during_provider_cooldown(self):
        cooldown = {"configured": True, "ok": False, "providerErrorType": "all_candidates_cooling_down"}
        for overrides in ({"failureCategory": "source_unavailable"}, {"similarCases": None}):
            response = {
                **ENFORCEMENT_EVIDENCE_HOLD,
                "prediction": {**ENFORCEMENT_EVIDENCE_HOLD["prediction"], **overrides},
            }
            run = SmokeRun([OUR_COMMIT], enforcement=response, provider_probe=cooldown).run()
            self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
            self.assertIn("Invalid or unavailable enforcement evidence hold", run.stderr)

    def test_evidence_hold_does_not_mask_permanent_provider_failure(self):
        probe = {
            "configured": True, "ok": False, "jsonObjectReturned": False,
            "predictionContractOk": False, "providerErrorType": "invalid_provider_config",
        }
        run = SmokeRun([OUR_COMMIT], enforcement=ENFORCEMENT_EVIDENCE_HOLD, provider_probe=probe).run()
        self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
        self.assertIn("did not produce a valid structured prediction contract", run.stderr)

    def test_evidence_hold_does_not_mask_wrong_baseline(self):
        response = {
            **ENFORCEMENT_EVIDENCE_HOLD,
            "legalBaseline": {"status": "AVAILABLE", "baselineAmountKrw": 1},
        }
        run = SmokeRun([OUR_COMMIT], enforcement=response).run()
        self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
        self.assertIn("deterministic baseline is incorrect", run.stderr)

    def test_basic_http_error_logs_the_detail_envelope(self):
        detail = {"detail": {"error": "openrouter_provider_error", "provider_error_type": "invalid_provider_config",
                             "attempted_models": ["vendor/basic:free"], "upstream_statuses": [403]}}
        run = SmokeRun([OUR_COMMIT], waymaker=detail, waymaker_status=503).run()
        self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
        self.assertIn('"provider_error_type": "invalid_provider_config"', run.stdout)
        self.assertIn('"upstream_statuses": [403]', run.stdout)

    def test_public_waymaker_response_must_not_leak_provider_or_markdown(self):
        run = SmokeRun([OUR_COMMIT], public=WAYMAKER_PUBLIC_LEAKY).run()
        self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
        self.assertIn("WAYMAKER_FAST_PUBLIC_CONTRACT:", run.stdout)
        self.assertIn("leaks internal routing/source metadata", run.stderr)

    def test_public_waymaker_response_must_carry_structured_checklist(self):
        no_structure = {k: v for k, v in WAYMAKER_PUBLIC.items() if k != "structured_answer"}
        run = SmokeRun([OUR_COMMIT], public=no_structure).run()
        self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
        self.assertIn("WAYMAKER_FAST_PUBLIC_CONTRACT", run.stderr)
        self.assertIn("no structured_answer", run.stderr)

    def test_fast_public_503_fails_even_when_basic_model_is_healthy(self):
        # Exactly the production incident: Basic diagnostics succeed live,
        # the ordinary Fast D-2 request returns 503.
        run = SmokeRun([OUR_COMMIT], public=WAYMAKER_PUBLIC_503, public_status=503).run()
        self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
        self.assertIn('"live_model_answer": true', run.stdout)
        self.assertIn("WAYMAKER_FAST_PUBLIC_CONTRACT", run.stderr)
        self.assertIn("HTTP 503 (expected 200)", run.stderr)
        self.assertNotIn("WAYMAKER_BASIC_MODEL_HEALTH", run.stderr)
        # The follow-up diagnostics probe makes the Fast failure legible.
        self.assertIn("WAYMAKER_FAST_DIAGNOSTICS:", run.stdout)
        self.assertIn('"provider_error_type": "model_not_found"', run.stdout)
        self.assertNotIn("enforcement:", run.stdout)

    def test_deterministic_structured_fast_answer_passes_the_public_contract(self):
        run = SmokeRun([OUR_COMMIT], public=WAYMAKER_PUBLIC_DETERMINISTIC).run()
        self.assertEqual(run.exit_code, 0, run.stdout + run.stderr)
        self.assertIn('"short_answer_source": "deterministic"', run.stdout)
        # The public contract passes, but a Fast summary model that did not
        # answer is still reported (non-gating) instead of going unseen.
        self.assertIn("WAYMAKER_FAST_DIAGNOSTICS:", run.stdout)
        self.assertIn('WAYMAKER_FAST_MODEL_HEALTH: {"diagnostic_final_model": null, "public_summary_from_model": false, "status": "degraded"}', run.stdout)
        self.assertIn("::warning::WAYMAKER_FAST_MODEL_HEALTH degraded", run.stdout)

    def test_fast_model_summary_reports_healthy(self):
        run = SmokeRun([OUR_COMMIT], public=WAYMAKER_PUBLIC).run()
        self.assertEqual(run.exit_code, 0, run.stdout + run.stderr)
        self.assertIn('"public_summary_from_model": true', run.stdout)
        self.assertIn('"status": "ok"', run.stdout)
        self.assertNotIn("::warning::WAYMAKER_FAST_MODEL_HEALTH", run.stdout)

    def test_fast_must_stay_fast_for_the_simple_document_lookup(self):
        escalated = {**WAYMAKER_PUBLIC, "answer_mode": "basic", "answer_mode_auto_escalated": True}
        run = SmokeRun([OUR_COMMIT], public=escalated).run()
        self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
        self.assertIn("did not stay on Fast", run.stderr)

    def test_fast_contract_requires_canonical_base_documents(self):
        partial = {**WAYMAKER_PUBLIC, "structured_answer": {
            **WAYMAKER_PUBLIC["structured_answer"],
            "required_documents": {**WAYMAKER_PUBLIC["structured_answer"]["required_documents"], "common": [{"label": "신청서"}]},
        }}
        run = SmokeRun([OUR_COMMIT], public=partial).run()
        self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
        self.assertIn("canonical base documents", run.stderr)

    def test_transient_basic_model_failure_does_not_fail_a_healthy_public_contract(self):
        transient = {
            **WAYMAKER_DETERMINISTIC_FALLBACK,
            "provider_error_type": "rate_limited",
            "upstream_statuses": [429],
        }
        run = SmokeRun([OUR_COMMIT], waymaker=transient).run()

        self.assertEqual(run.exit_code, 0, run.stdout + run.stderr)
        self.assertIn("WAYMAKER_BASIC_MODEL_HEALTH transient provider degradation", run.stdout)
        self.assertIn("WAYMAKER_FAST_PUBLIC_CONTRACT:", run.stdout)
        self.assertIn('"visa_code_detected": "D-2"', run.stdout)
        self.assertIn("enforcement:", run.stdout)

    def test_non_transient_basic_model_failure_still_fails(self):
        broken = {
            **WAYMAKER_DETERMINISTIC_FALLBACK,
            "provider_error_type": "invalid_provider_config",
            "upstream_statuses": [403],
        }
        run = SmokeRun([OUR_COMMIT], waymaker=broken).run()
        self.assertEqual(run.exit_code, 1, run.stdout + run.stderr)
        self.assertIn("WAYMAKER_BASIC_MODEL_HEALTH: no live model answer", run.stderr)

    def test_enforcement_provider_cooldown_is_warning_when_baseline_is_live(self):
        cooldown = {
            "configured": True,
            "ok": False,
            "jsonObjectReturned": False,
            "predictionContractOk": False,
            "finalModel": None,
            "providerErrorType": "all_candidates_cooling_down",
        }
        run = SmokeRun([OUR_COMMIT], enforcement=ENFORCEMENT_DEGRADED, provider_probe=cooldown).run()
        self.assertEqual(run.exit_code, 0, run.stdout + run.stderr)
        self.assertIn("ENFORCEMENT_MODEL_HEALTH transient provider degradation", run.stdout)
        self.assertIn("deterministic legal baseline remains live", run.stdout)


class RailwayLiveSmokeBudgetTests(unittest.TestCase):
    def test_the_deploy_wait_outlasts_a_real_build_and_fits_the_job_timeout(self):
        code = load_embedded_script()
        attempts = int(re.search(r"deploy_attempts = (\d+)", code).group(1))
        sleep_seconds = float(re.search(r"deploy_sleep_seconds = ([\d.]+)", code).group(1))
        timeout_minutes = int(
            re.search(r"timeout-minutes: (\d+)", WORKFLOW.read_text(encoding="utf-8")).group(1)
        )

        wait_budget = attempts * sleep_seconds
        # Keep enough buffer beyond the previous 7-minute ceiling so routine
        # Railway deploy lag does not immediately exhaust readiness waiting.
        self.assertGreater(wait_budget, 420)
        # A Railway build of this backend takes minutes; the deploy wait must
        # be long enough that a typical build can land before the smoke fails.
        self.assertGreaterEqual(wait_budget, 360)
        # The wait plus the probes it guards must still fit the job timeout.
        self.assertLess(wait_budget, timeout_minutes * 60 * 0.6)


if __name__ == "__main__":
    unittest.main()
