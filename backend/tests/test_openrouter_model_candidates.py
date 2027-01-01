"""Deterministic coverage for OpenRouter model-candidate fallback + provider
error classification + provider error UX (2026-05).

Backend tests use the FastAPI TestClient with OPENROUTER_API_KEY patched to a
non-secret sentinel and `_call_openrouter` patched to simulate per-model
provider failures — no real network calls, no secrets. Frontend/i18n checks are
static against index.html; smoke checks are static against the harness source.
"""
from __future__ import annotations

import asyncio
import json
import os
import subprocess
import sys
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx
from fastapi import HTTPException

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"
INDEX = REPO_ROOT / "index.html"
CHECK_I18N = REPO_ROOT / "scripts" / "check_i18n.js"
SMOKE = REPO_ROOT / "scripts" / "smoke_ai_live_quality.py"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _i18n_pack_support import SUPPORTED_LOCALES, frontend_source, load_packs, localized  # noqa: E402

# Localized UI copy now lives in external per-locale JSON packs (data/i18n/*.json);
# supported display locales are ko, en, zh-CN (zh-Hant aliases to zh-CN).

# Synthetic 4-model fixture used purely to exercise the candidate-fallback
# machinery (every test below patches it in via OPENROUTER_MODEL_CANDIDATES). It
# is intentionally DECOUPLED from the production default chain (Gemma 4 only);
# the real default is asserted in
# test_default_candidate_list_matches_approved_policy. The ids are neutral on
# purpose: nvidia/* and thinkingmachines/* are policy-blocked and would be
# stripped from env overrides (see test_model_policy.PolicyBlockedModelTests).
CANDS = [
    "test-vendor/primary-model:free",
    "test-vendor/secondary-model:free",
    "openai/gpt-oss-120b:free",
    "google/gemma-4-31b-it:free",
]
H1_Q = "H-1 비자인데 한국 대학에서 계절학기를 수강할 수 있을까요?"



# /api/ask returns a public projection without provider/model routing
# fields; these tests assert internal routing/grounding metadata, so they
# use the explicit developer-diagnostics opt-in.
DIAGNOSTICS_HEADERS = {"X-Paradiso-Diagnostics": "1"}

def _pb():
    import paradiso_backend
    return paradiso_backend


def _client(pb):
    from fastapi.testclient import TestClient  # type: ignore
    pb._reset_visas_cache_for_tests()
    pb._reset_grounding_cache_for_tests()
    if hasattr(pb, "_reset_openrouter_model_cooldowns_for_tests"):
        pb._reset_openrouter_model_cooldowns_for_tests()
    return TestClient(pb.app, headers=DIAGNOSTICS_HEADERS)


def _fake_openrouter(behaviors):
    """Return (fake_call, calls). behaviors: model -> "ok" | (status, message)."""
    calls = []

    async def fake(prompt, model=None, max_tokens=None):
        calls.append(model)
        b = behaviors.get(model, "ok")
        if b in ("ok", "safe"):
            return "검토가 필요한 항목입니다. 관할 기관에 확인하세요." if b == "safe" else "ANSWER from %s" % model
        status, message = b
        raise HTTPException(
            status_code=502,
            detail={"error": "openrouter_upstream_error", "status": status, "message": message},
        )

    return fake, calls


def _node_available():
    try:
        subprocess.run(["node", "--version"], stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL, check=True)
        return True
    except Exception:
        return False


# ---------------------------------------------------------------------------
# Candidate list parsing + policy
# ---------------------------------------------------------------------------

class CandidateListParsingTests(unittest.TestCase):
    def setUp(self):
        os.environ.pop("OPENROUTER_MODEL_CANDIDATES", None)
        os.environ["OPENROUTER_ALLOW_MODEL_ENV_OVERRIDES"] = "true"

    def tearDown(self):
        os.environ.pop("OPENROUTER_MODEL_CANDIDATES", None)
        os.environ.pop("OPENROUTER_ALLOW_MODEL_ENV_OVERRIDES", None)

    def test_parses_comma_separated_list_primary_first(self):
        pb = _pb()
        os.environ["OPENROUTER_MODEL_CANDIDATES"] = "a/b:free, c/d:free , e/f:free"
        with patch.object(pb, "OPENROUTER_MODEL", "a/b:free"):
            cands = pb._resolve_openrouter_candidates()
        self.assertEqual(cands[0], "a/b:free")
        self.assertEqual(cands, ["a/b:free", "c/d:free", "e/f:free"])

    def test_dedupes_preserving_order(self):
        pb = _pb()
        os.environ["OPENROUTER_MODEL_CANDIDATES"] = "a/b:free,c/d:free,a/b:free,c/d:free"
        with patch.object(pb, "OPENROUTER_MODEL", "a/b:free"):
            cands = pb._resolve_openrouter_candidates()
        self.assertEqual(cands, ["a/b:free", "c/d:free"])

    def test_primary_model_is_first_even_if_not_in_candidates(self):
        pb = _pb()
        os.environ["OPENROUTER_MODEL_CANDIDATES"] = "c/d:free,e/f:free"
        with patch.object(pb, "OPENROUTER_MODEL", "google/gemma-4-31b-it:free"):
            cands = pb._resolve_openrouter_candidates()
        self.assertEqual(cands[0], "google/gemma-4-31b-it:free")
        self.assertIn("c/d:free", cands)

    def test_default_candidate_list_matches_approved_policy(self):
        pb = _pb()
        os.environ.pop("OPENROUTER_MODEL_CANDIDATES", None)
        with patch.object(pb, "OPENROUTER_MODEL", "google/gemma-4-31b-it:free"):
            cands = pb._resolve_openrouter_candidates()
        self.assertEqual(cands, ["google/gemma-4-31b-it:free", "google/gemma-4-26b-a4b-it:free"])

    def test_default_candidate_list_excludes_random_routing(self):
        pb = _pb()
        with patch.object(pb, "OPENROUTER_MODEL", CANDS[0]):
            cands = pb._resolve_openrouter_candidates()
        for c in cands:
            self.assertNotIn("auto", c.lower())
        self.assertEqual(pb._validate_model_candidates(cands), [])


# ---------------------------------------------------------------------------
# Provider error classification
# ---------------------------------------------------------------------------

class ProviderErrorClassifierTests(unittest.TestCase):
    def test_observed_503_no_healthy_upstream_is_retryable(self):
        pb = _pb()
        etype, retryable = pb._classify_openrouter_error(503, "No healthy upstream")
        self.assertEqual(etype, "upstream_unavailable")
        self.assertTrue(retryable)

    def test_google_ai_studio_429_is_retryable_rate_limit(self):
        pb = _pb()
        etype, retryable = pb._classify_openrouter_error(429, "Google AI Studio rate limit (429)")
        self.assertEqual(etype, "rate_limited")
        self.assertTrue(retryable)

    def test_invalid_api_key_not_retryable(self):
        pb = _pb()
        etype, retryable = pb._classify_openrouter_error(401, "Invalid API key")
        self.assertEqual(etype, "invalid_provider_config")
        self.assertFalse(retryable)

    def test_bad_request_not_retryable(self):
        pb = _pb()
        etype, retryable = pb._classify_openrouter_error(400, "Bad request: invalid payload")
        self.assertEqual(etype, "invalid_request")
        self.assertFalse(retryable)

    def test_model_not_found_not_retryable(self):
        pb = _pb()
        etype, retryable = pb._classify_openrouter_error(404, "Model not found")
        self.assertFalse(retryable)

    def test_safety_rejection_not_retryable(self):
        pb = _pb()
        etype, retryable = pb._classify_openrouter_error(451, "flagged by content policy")
        self.assertEqual(etype, "policy_or_safety_rejection")
        self.assertFalse(retryable)


# ---------------------------------------------------------------------------
# Provider timeout / network error -> retryable upstream (no uncaught 500)
# ---------------------------------------------------------------------------


def _raising_async_client(exc):
    """Factory mimicking httpx.AsyncClient(...) whose .post() raises ``exc``."""

    class _C:
        def __init__(self, *a, **k):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def post(self, *a, **k):
            raise exc

    return _C


class ProviderTimeoutBecomesRetryableTests(unittest.TestCase):
    """A hung/slow OpenRouter call must surface as a *retryable* upstream error
    so the candidate fallback chain + deterministic preparation note engage —
    never as an uncaught 500 that strands the frontend and skips cooldown."""

    def test_openrouter_timeout_raises_retryable_504(self):
        pb = _pb()
        with patch.object(pb, "OPENROUTER_API_KEY", "or-sentinel-key"), \
                patch.object(pb.httpx, "AsyncClient",
                             _raising_async_client(httpx.ReadTimeout("slow upstream"))):
            with self.assertRaises(HTTPException) as ctx:
                asyncio.run(pb._call_openrouter("q", model="x/y:free"))
        detail = ctx.exception.detail
        self.assertEqual(ctx.exception.status_code, 504)
        self.assertEqual(detail.get("error"), "openrouter_timeout")
        etype, retryable = pb._classify_openrouter_error(
            detail.get("status"), detail.get("message"), detail.get("error")
        )
        self.assertEqual(etype, "upstream_unavailable")
        self.assertTrue(retryable)

    def test_openrouter_network_error_raises_retryable_503(self):
        pb = _pb()
        with patch.object(pb, "OPENROUTER_API_KEY", "or-sentinel-key"), \
                patch.object(pb.httpx, "AsyncClient",
                             _raising_async_client(httpx.ConnectError("connection refused"))):
            with self.assertRaises(HTTPException) as ctx:
                asyncio.run(pb._call_openrouter("q", model="x/y:free"))
        detail = ctx.exception.detail
        self.assertEqual(ctx.exception.status_code, 503)
        self.assertEqual(detail.get("error"), "openrouter_network_error")
        _etype, retryable = pb._classify_openrouter_error(
            detail.get("status"), detail.get("message"), detail.get("error")
        )
        self.assertTrue(retryable)

    def test_candidate_loop_falls_through_on_timeout_and_cools_down(self):
        pb = _pb()
        if hasattr(pb, "_reset_openrouter_model_cooldowns_for_tests"):
            pb._reset_openrouter_model_cooldowns_for_tests()
        first, second = CANDS[0], CANDS[1]

        async def fake(prompt, model=None, max_tokens=None):
            if model == first:
                # The *converted* timeout HTTPException from _call_openrouter.
                raise HTTPException(
                    status_code=504,
                    detail={"error": "openrouter_timeout", "status": 504,
                            "message": "OpenRouter request timed out after 60s"},
                )
            return "ANSWER from %s" % model

        with patch.object(pb, "OPENROUTER_MODEL", first), \
                patch.object(pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)), \
                patch.object(pb, "_call_openrouter", fake):
            result = asyncio.run(pb._openrouter_complete_with_candidates("q"))

        self.assertTrue(result["ok"])
        self.assertEqual(result["final_model"], second)
        self.assertTrue(result["model_fallback_used"])
        self.assertIn(first, pb._cooling_down_models())
        if hasattr(pb, "_reset_openrouter_model_cooldowns_for_tests"):
            pb._reset_openrouter_model_cooldowns_for_tests()


# ---------------------------------------------------------------------------
# Candidate fallback behavior via /api/ask
# ---------------------------------------------------------------------------

class CandidateFallbackBehaviorTests(unittest.TestCase):
    def setUp(self):
        for k in ("GROQ_API_KEY", "OPENROUTER_MODEL_CANDIDATES"):
            os.environ.pop(k, None)
        os.environ["LAW_GROUNDING_MODE"] = "audit"

    def tearDown(self):
        os.environ.pop("LAW_GROUNDING_MODE", None)

    def _ask(self, pb, behaviors, question="D-2 연장 서류", **extra):
        fake, calls = _fake_openrouter(behaviors)
        # Drive the Basic answer chain via env so resolve_answer_mode_models()
        # (which reads os.environ, not the module globals) uses the synthetic
        # CANDS fixture rather than the production Hermes/Gemma default.
        with patch.dict(os.environ, {"OPENROUTER_MODEL": CANDS[0],
                                     "OPENROUTER_MODEL_CANDIDATES": ",".join(CANDS),
                                     "OPENROUTER_ALLOW_MODEL_ENV_OVERRIDES": "true"}, clear=False), \
                patch.object(pb, "OPENROUTER_API_KEY", "or-sentinel-key"), \
                patch.object(pb, "GROQ_API_KEY", None), \
                patch.object(pb, "ALLOW_GROQ_FALLBACK", False), \
                patch.object(pb, "OPENROUTER_MODEL", CANDS[0]), \
                patch.object(pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)), \
                patch.object(pb, "_call_openrouter", fake):
            client = _client(pb)
            payload = {"question": question}
            payload.update(extra)
            resp = client.post("/api/ask", json=payload)
        return resp, calls

    def test_primary_nemotron_ultra_used_first(self):
        pb = _pb()
        resp, calls = self._ask(pb, {})  # all ok
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["final_model"], CANDS[0])
        self.assertFalse(body["model_fallback_used"])
        self.assertEqual(calls, [CANDS[0]])

    def test_fast_answer_mode_uses_fast_chain_and_reports_mode(self):
        pb = _pb()
        resp, calls = self._ask(pb, {}, answer_mode="fast")
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        # Fast tier answers on the small low-latency model first, NOT the 550B
        # ultra basic primary, and the used tier is reported honestly.
        self.assertEqual(calls[0], "google/gemma-4-26b-a4b-it:free")
        self.assertEqual(body["answer_mode"], "fast")
        self.assertEqual(body["answer_mode_requested"], "fast")

    def test_complex_fast_question_uses_basic_chain_and_reports_auto_escalation(self):
        pb = _pb()
        resp, calls = self._ask(
            pb,
            {},
            question="E-7 근무처 변경허가 전 새 회사에서 일할 위험과 관련 판례를 근거로 설명해 주세요.",
            answer_mode="fast",
        )
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(calls[0], CANDS[0])
        self.assertEqual(body["answer_mode_requested"], "fast")
        self.assertEqual(body["answer_mode"], "basic")
        self.assertTrue(body["answer_mode_auto_escalated"])
        self.assertIn("source_heavy_question", body["answer_mode_escalation_reasons"])

    def test_fast_mode_falls_through_dead_primary_to_fast_fallback(self):
        # Regression for the reported bug: Fast mode showed only the
        # "all online model candidates failed" preparation note when the fast
        # models were unavailable. A dead light primary must now fall THROUGH to
        # the next catalog-listed fast fallback and return a real answer.
        pb = _pb()
        resp, calls = self._ask(
            pb,
            {"google/gemma-4-26b-a4b-it:free": (404, "No endpoints found for this model")},
            answer_mode="fast",
        )
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        # Walked past the dead light primary and answered on the fast fallback.
        self.assertEqual(calls, ["google/gemma-4-26b-a4b-it:free", "google/gemma-4-31b-it:free"])
        self.assertEqual(body["final_model"], "google/gemma-4-31b-it:free")
        self.assertTrue(body["model_fallback_used"])
        self.assertEqual(body["answer_mode"], "fast")
        # The deterministic "all candidates failed" note must NOT be used.
        self.assertFalse(body.get("deterministic_fallback_answer_used", False))
        self.assertFalse(body.get("all_candidates_failed", False))

    def test_pro_answer_mode_falls_back_to_basic_chain_marked_unavailable(self):
        pb = _pb()
        resp, calls = self._ask(pb, {}, answer_mode="pro")
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(calls[0], CANDS[0])  # basic ultra primary
        self.assertEqual(body["answer_mode"], "basic")
        self.assertEqual(body["answer_mode_requested"], "pro")
        self.assertFalse(body["answer_mode_available"])

    def test_waymaker_auto_pins_actual_transport_and_reconsiders_every_turn(self):
        pb = _pb()
        fast = "google/gemma-4-26b-a4b-it:free"
        deep = "google/gemma-4-31b-it:free"
        for question, model, role in (
            ("F-6 연장 기본 수수료가 얼마인가요?", fast, "artemis"),
            ("D-2에서 D-10으로 변경하려면?", deep, "athena"),
            ("D-2 연장 서류", fast, "artemis"),
            ("Can I appeal a denial?", deep, "athena"),
            ("Lệ phí gia hạn F-6 bao nhiêu?", fast, "artemis"),
            ("D-2 연장 수수료와 처리 기간", deep, "athena"),
        ):
            with self.subTest(question=question):
                response, calls = self._ask(pb, {model: "safe"}, question, answer_mode="auto", consent=True,
                                             model=fast if model == deep else deep, stream=True)
                self.assertEqual(response.status_code, 200)
                self.assertEqual(calls, [model], response.json().get("answer_mode_escalation_reasons"))
                self.assertEqual(response.json()["answer_agent"], role)
                self.assertEqual(response.json()["answer_mode_auto_escalated"], model == deep)

    def test_auto_does_not_bypass_ambiguity_or_release_a_blocked_answer(self):
        pb = _pb()
        response, calls = self._ask(pb, {}, "D-2와 D-10 차이", answer_mode="auto", consent=True)
        self.assertEqual(calls, [])
        self.assertEqual(response.json()["source_panel_status"], "needs_clarification")
        # The default fake deliberately leaks provider identity.
        response, calls = self._ask(pb, {}, "F-6 연장 기본 수수료가 얼마인가요?", answer_mode="auto", consent=True)
        self.assertEqual(len(calls), 1)
        self.assertTrue(response.json()["deterministic_fallback_answer_used"])
        self.assertIsNone(response.json().get("answer_agent"))

    def test_auto_requires_consent_and_rejects_identifiers_before_transport(self):
        for q, consent in [("D-2 연장 서류", False), ("여권번호 M12345678", True)]:
            response, calls = self._ask(_pb(), {}, q, answer_mode="auto", consent=consent)
            self.assertEqual(response.status_code, 400)
            self.assertNotIn("12345678", response.text)
            self.assertEqual(calls, [])

    def test_auto_unavailable_is_not_a_different_role(self):
        pb = _pb()
        for q, model in (("D-2 연장 서류", "google/gemma-4-26b-a4b-it:free"),
                         ("D-2에서 D-10으로 변경하려면?", "google/gemma-4-31b-it:free")):
            response, calls = self._ask(pb, {model: (503, "unavailable")}, q, answer_mode="auto", consent=True)
            self.assertEqual(calls, [model])
            self.assertIsNone(response.json().get("answer_agent"))

    def test_default_answer_mode_is_basic(self):
        pb = _pb()
        resp, calls = self._ask(pb, {})
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertEqual(resp.json()["answer_mode"], "basic")
        self.assertEqual(calls[0], CANDS[0])

    def test_model_not_found_skips_to_next_candidate(self):
        # A bad/unknown primary model id (404) must SKIP to the next candidate,
        # not abort the request. This is the Basic-mode "fallback note only" bug:
        # an invalid primary killed the whole request before reaching a good model.
        pb = _pb()
        resp, calls = self._ask(pb, {CANDS[0]: (404, "model not found")})
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["final_model"], CANDS[1])
        self.assertEqual(calls, [CANDS[0], CANDS[1]])
        self.assertTrue(body["model_fallback_used"])

    def test_no_endpoints_for_model_skips_to_next_candidate(self):
        pb = _pb()
        resp, calls = self._ask(pb, {CANDS[0]: (404, "No endpoints found for this model")})
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertEqual(resp.json()["final_model"], CANDS[1])

    def test_chain_reaches_working_model_past_several_bad_ids(self):
        # First three candidates have invalid ids / no endpoints; the last one
        # works. The loop must walk all the way to it and answer.
        pb = _pb()
        resp, calls = self._ask(pb, {
            CANDS[0]: (404, "model not found"),
            CANDS[1]: (404, "unknown model"),
            CANDS[2]: (404, "No endpoints found"),
        })
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertEqual(resp.json()["final_model"], CANDS[3])
        self.assertEqual(calls, list(CANDS))

    def test_ultra_429_triggers_super(self):
        pb = _pb()
        resp, calls = self._ask(pb, {CANDS[0]: (429, "rate limit")})
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["final_model"], CANDS[1])
        self.assertTrue(body["model_fallback_used"])
        self.assertEqual(calls, [CANDS[0], CANDS[1]])
        self.assertEqual(body["upstream_statuses"], [429])

    def test_super_failure_triggers_gpt_oss(self):
        pb = _pb()
        resp, calls = self._ask(pb, {CANDS[0]: (429, "rate limit"), CANDS[1]: (503, "No healthy upstream")})
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["final_model"], CANDS[2])
        self.assertEqual(calls, [CANDS[0], CANDS[1], CANDS[2]])

    def test_gpt_oss_failure_triggers_gemma(self):
        pb = _pb()
        resp, calls = self._ask(pb, {
            CANDS[0]: (429, "rate limit"),
            CANDS[1]: (503, "No healthy upstream"),
            CANDS[2]: (503, "overloaded"),
        })
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["final_model"], CANDS[3])
        self.assertEqual(calls, CANDS)

    def test_all_candidates_fail_returns_safe_provider_unavailable(self):
        pb = _pb()
        resp, calls = self._ask(pb, {c: (503, "No healthy upstream") for c in CANDS})
        self.assertEqual(resp.status_code, 200, resp.text)
        detail = resp.json()
        self.assertTrue(detail["deterministic_fallback_answer_used"])
        # "D-2 연장 서류" is a source-confirmed document lookup: the fallback is
        # the canonical checklist itself, not a generic preparation memo.
        self.assertEqual(detail["fallback_answer_kind"], "structured_document_checklist")
        self.assertIn("신청서", detail["copy_safe_answer"])
        self.assertTrue(detail["structured_answer"]["required_documents"]["common"])
        self.assertTrue(detail["all_candidates_failed"])
        self.assertTrue(detail["retryable_provider_error"])
        self.assertEqual(detail["attempted_models"], CANDS)
        self.assertFalse(detail["provider_family_fallback_used"])
        self.assertIn("copy_safe_answer", detail)
        # No raw provider JSON keys leak through.
        self.assertNotIn("choices", resp.text)

    def test_403_after_the_key_worked_skips_only_that_model(self):
        # Production (run 70, Fast chain): upstream statuses [429, 504, 403]
        # ended in HTTP 503 "invalid_provider_config" and never tried the last
        # candidate. The key had just produced a 429 and a 504, so the 403 was
        # a per-model refusal and must not sink the request.
        pb = _pb()
        resp, calls = self._ask(pb, {
            CANDS[0]: (429, "Rate limit exceeded"),
            CANDS[1]: (504, "Gateway timeout"),
            CANDS[2]: (403, "Forbidden"),
        })
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(calls, CANDS)
        self.assertEqual(body["final_model"], CANDS[3])
        self.assertEqual(body["upstream_statuses"], [429, 504, 403])
        self.assertFalse(body["deterministic_fallback_answer_used"])

    def test_403_after_the_key_worked_ends_in_fallback_not_503(self):
        pb = _pb()
        resp, calls = self._ask(pb, {
            CANDS[0]: (429, "Rate limit exceeded"),
            CANDS[1]: (504, "Gateway timeout"),
            CANDS[2]: (403, "Forbidden"),
            CANDS[3]: (403, "Forbidden"),
        })
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(calls, CANDS)
        self.assertTrue(body["deterministic_fallback_answer_used"])
        self.assertEqual(body["provider_error_type"], "model_access_denied")
        self.assertTrue(body["retryable_provider_error"])

    def test_403_on_the_first_candidate_still_stops_the_chain(self):
        # The broken-account guard is unchanged: with no proof the key works,
        # a 403 stops immediately instead of burning every candidate.
        pb = _pb()
        # Model-dependent question: a structured document lookup would
        # survive this with its deterministic checklist.
        resp, calls = self._ask(pb, {c: (403, "Forbidden") for c in CANDS}, question=H1_Q, visa_code="H-1")
        self.assertEqual(resp.status_code, 503, resp.text)
        self.assertEqual(calls, [CANDS[0]])
        self.assertEqual(resp.json()["detail"]["provider_error_type"], "invalid_provider_config")

    def test_non_retryable_invalid_key_returns_safe_503_without_retry(self):
        pb = _pb()
        # Model-dependent question: a source-confirmed structured document
        # lookup survives this (see test_structured_answer_survives_...).
        resp, calls = self._ask(pb, {c: (401, "Invalid API key") for c in CANDS}, question=H1_Q, visa_code="H-1")
        self.assertEqual(resp.status_code, 503, resp.text)
        detail = resp.json()["detail"]
        self.assertEqual(detail["provider_error_type"], "invalid_provider_config")
        self.assertEqual(detail["error"], "openrouter_provider_error")
        self.assertEqual(calls, [CANDS[0]], "must stop after first non-retryable error")
        self.assertFalse(detail["all_candidates_failed"])
        self.assertFalse(detail["deterministic_fallback_answer_used"])
        self.assertEqual(detail["attempted_models"], [CANDS[0]])
        self.assertNotIn("fallback_answer", detail)
        self.assertNotIn("copy_safe_answer", detail)
        self.assertNotIn("Invalid API key", resp.text)
        self.assertNotIn("or-sentinel-key", resp.text)

    def test_bad_request_returns_safe_503_without_retry(self):
        pb = _pb()
        resp, calls = self._ask(pb, {c: (400, "Bad request") for c in CANDS}, question=H1_Q, visa_code="H-1")
        self.assertEqual(resp.status_code, 503, resp.text)
        detail = resp.json()["detail"]
        self.assertEqual(calls, [CANDS[0]])
        self.assertEqual(detail["provider_error_type"], "invalid_request")
        self.assertEqual(detail["error"], "openrouter_provider_error")
        self.assertFalse(detail["deterministic_fallback_answer_used"])
        self.assertEqual(detail["attempted_models"], [CANDS[0]])
        self.assertNotIn("fallback_answer", detail)
        self.assertNotIn("copy_safe_answer", detail)
        self.assertNotIn("Bad request", resp.text)

    def test_structured_answer_survives_non_retryable_provider_error(self):
        # D-2 document lookup: the canonical checklist needs no model, so an
        # account-wide non-retryable error must not turn it into a 503.
        pb = _pb()
        for status, message, error_type in ((401, "Invalid API key", "invalid_provider_config"),
                                            (400, "Bad request", "invalid_request")):
            with self.subTest(status=status):
                resp, calls = self._ask(pb, {c: (status, message) for c in CANDS})
                self.assertEqual(resp.status_code, 200, resp.text)
                self.assertEqual(calls, [CANDS[0]], "must still stop after the first non-retryable error")
                body = resp.json()
                self.assertTrue(body["structured_answer"])
                self.assertEqual(body["structured_answer"]["short_answer_source"], "deterministic")
                self.assertTrue(body["deterministic_fallback_answer_used"])
                self.assertEqual(body["provider_error_type"], error_type)
                self.assertEqual(body["summary_generation_status"], "failed")
                self.assertNotIn(message, resp.text)
                self.assertNotIn("or-sentinel-key", resp.text)

    def test_capacity_failure_then_model_not_found_is_an_outage_not_config(self):
        # The chain used to judge retryability by its LAST error only: a 429 on
        # the first model followed by "no endpoints" on the rest was reported
        # as a configuration error and a model-dependent question got a 503.
        # A capacity failure anywhere in an exhausted chain is an outage.
        pb = _pb()
        behaviors = {CANDS[0]: (429, "rate limit")}
        behaviors.update({c: (404, "No endpoints found for this model") for c in CANDS[1:]})
        resp, calls = self._ask(pb, behaviors, question=H1_Q, visa_code="H-1")
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertEqual(calls, CANDS)
        body = resp.json()
        self.assertTrue(body["retryable_provider_error"])
        self.assertTrue(body["deterministic_fallback_answer_used"])

    def test_every_model_not_found_is_still_a_configuration_error(self):
        # No capacity signal at all: genuinely broken model ids keep the safe
        # 503 so operators repair the configuration.
        pb = _pb()
        resp, calls = self._ask(pb, {c: (404, "No endpoints found for this model") for c in CANDS},
                                question=H1_Q, visa_code="H-1")
        self.assertEqual(resp.status_code, 503, resp.text)
        self.assertEqual(calls, CANDS)
        self.assertFalse(resp.json()["detail"]["retryable_provider_error"])

    def test_capacity_then_fatal_auth_error_stays_fatal(self):
        # An account-wide fatal stop is never softened by an earlier 429.
        pb = _pb()
        resp, calls = self._ask(pb, {CANDS[0]: (429, "rate limit"), CANDS[1]: (401, "Invalid API key")},
                                question=H1_Q, visa_code="H-1")
        self.assertEqual(resp.status_code, 503, resp.text)
        self.assertEqual(calls, CANDS[:2])
        self.assertEqual(resp.json()["detail"]["provider_error_type"], "invalid_provider_config")

    def test_grounding_metadata_survives_model_retries(self):
        pb = _pb()
        resp, calls = self._ask(pb, {CANDS[0]: (429, "rate limit")}, question=H1_Q, visa_code="H-1")
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["final_model"], CANDS[1])
        self.assertTrue(body["law_grounding_attempted"])
        self.assertTrue(body["manual_to_law_fallback_used"])
        self.assertEqual(body["manual_grounding_status"], "absent")

    def test_no_api_key_appears_in_response_metadata(self):
        pb = _pb()
        resp, calls = self._ask(pb, {c: (503, "No healthy upstream") for c in CANDS})
        self.assertNotIn("or-sentinel-key", resp.text)


class ProviderFamilyFallbackTests(unittest.TestCase):
    def setUp(self):
        os.environ.pop("OPENROUTER_MODEL_CANDIDATES", None)

    def _ask_all_fail(self, pb, allow_groq, groq_key="groq-key"):
        fake, _ = _fake_openrouter({c: (503, "No healthy upstream") for c in CANDS})

        async def groq_ok(prompt, model=None, max_tokens=None):
            return "GROQ ANSWER"

        with patch.dict(os.environ, {"OPENROUTER_MODEL": CANDS[0],
                                     "OPENROUTER_MODEL_CANDIDATES": ",".join(CANDS),
                                     "OPENROUTER_ALLOW_MODEL_ENV_OVERRIDES": "true"}, clear=False), \
                patch.object(pb, "OPENROUTER_API_KEY", "or-key"), \
                patch.object(pb, "GROQ_API_KEY", groq_key), \
                patch.object(pb, "ALLOW_GROQ_FALLBACK", allow_groq), \
                patch.object(pb, "OPENROUTER_MODEL", CANDS[0]), \
                patch.object(pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)), \
                patch.object(pb, "_call_openrouter", fake), \
                patch.object(pb, "_call_groq", groq_ok):
            client = _client(pb)
            return client.post("/api/ask", json={"question": "D-2 연장 서류"})

    def test_provider_family_fallback_not_used_when_disabled(self):
        pb = _pb()
        resp = self._ask_all_fail(pb, allow_groq=False)
        self.assertEqual(resp.status_code, 200, resp.text)
        detail = resp.json()
        self.assertFalse(detail["provider_family_fallback_used"])
        self.assertTrue(detail["deterministic_fallback_answer_used"])

    def test_provider_family_fallback_explicit_when_enabled(self):
        pb = _pb()
        resp = self._ask_all_fail(pb, allow_groq=True)
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["provider"], "groq")
        self.assertTrue(body["provider_family_fallback_used"])
        # The question builds a structured answer, so the Groq text goes
        # through structured finalization: the public answer is the composed
        # checklist text, not the raw model text. ("GROQ ANSWER" also trips
        # the Answer Guard's provider-leak check, so the summary itself
        # stays deterministic here — see the model-summary test below.)
        self.assertIn("신청서", body["answer"])
        self.assertEqual(
            body["structured_answer"]["short_answer_source"], "deterministic"
        )
        # Candidate attempt metadata is preserved for audit.
        self.assertEqual(body["attempted_models"], CANDS)

    def test_groq_fallback_answer_becomes_the_structured_summary(self):
        # Regression (2026-10-23): the Groq family-fallback branch returned
        # base_meta untouched, so a structured answer kept its deterministic
        # short summary even though a live model had answered — the reason
        # Fast summaries stayed deterministic in production. With realistic
        # model prose, the finalized structured answer must carry it as a
        # model summary, exactly like the OpenRouter success path.
        pb = _pb()
        fake, _ = _fake_openrouter({c: (503, "No healthy upstream") for c in CANDS})

        async def groq_prose(prompt, model=None, max_tokens=None):
            return (
                "D-2 체류기간 연장을 위해서는 신청서, 여권, 외국인등록증과 "
                "수수료를 준비해야 하며, 재학증명서와 성적증명서 같은 학업 "
                "관련 서류도 필요합니다."
            )

        with patch.dict(os.environ, {"OPENROUTER_MODEL": CANDS[0],
                                     "OPENROUTER_MODEL_CANDIDATES": ",".join(CANDS),
                                     "OPENROUTER_ALLOW_MODEL_ENV_OVERRIDES": "true"}, clear=False), \
                patch.object(pb, "OPENROUTER_API_KEY", "or-key"), \
                patch.object(pb, "GROQ_API_KEY", "groq-key"), \
                patch.object(pb, "ALLOW_GROQ_FALLBACK", True), \
                patch.object(pb, "OPENROUTER_MODEL", CANDS[0]), \
                patch.object(pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)), \
                patch.object(pb, "_call_openrouter", fake), \
                patch.object(pb, "_call_groq", groq_prose):
            client = _client(pb)
            resp = client.post("/api/ask", json={"question": "D-2 연장 서류"})
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["provider"], "groq")
        self.assertTrue(body["provider_family_fallback_used"])
        structured = body["structured_answer"]
        self.assertEqual(structured["short_answer_source"], "model_summary")
        self.assertTrue(structured["short_answer"].startswith("D-2 체류기간 연장"))

class CooldownAndFallbackBehaviorTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.pb = _pb()
        self.pb._reset_openrouter_model_cooldowns_for_tests()

    async def asyncTearDown(self):
        self.pb._reset_openrouter_model_cooldowns_for_tests()

    async def test_429_marks_model_cooling_down(self):
        fake, calls = _fake_openrouter({CANDS[0]: (429, "rate limit"), CANDS[1]: "ok"})
        with patch.object(self.pb, "OPENROUTER_MODEL", CANDS[0]), \
                patch.object(self.pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)), \
                patch.object(self.pb, "OPENROUTER_MODEL_COOLDOWN_SECONDS", 300), \
                patch.object(self.pb, "_call_openrouter", fake):
            result = await self.pb._openrouter_complete_with_candidates("x")
        self.assertEqual(calls, [CANDS[0], CANDS[1]])
        self.assertIn(CANDS[0], result["cooling_down_models"])

    async def test_503_marks_model_cooling_down_and_skips_next_request(self):
        fake, calls = _fake_openrouter({CANDS[0]: (503, "No healthy upstream"), CANDS[1]: "ok"})
        with patch.object(self.pb, "OPENROUTER_MODEL", CANDS[0]), \
                patch.object(self.pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)), \
                patch.object(self.pb, "OPENROUTER_MODEL_COOLDOWN_SECONDS", 300), \
                patch.object(self.pb, "_call_openrouter", fake):
            first = await self.pb._openrouter_complete_with_candidates("x")
            second = await self.pb._openrouter_complete_with_candidates("x")
        self.assertIn(CANDS[0], first["cooling_down_models"])
        self.assertEqual(second["skipped_models_due_to_cooldown"], [CANDS[0]])
        self.assertEqual(calls, [CANDS[0], CANDS[1], CANDS[1]])

    async def test_all_cooling_down_probes_one_model_then_holds_off(self):
        # Waymaker QA 2026-10-16: one failed chain used to send every user to
        # the fallback for the full cooldown. Now the next request probes the
        # model whose cooldown ends soonest (half-open), and only requests
        # inside the probe interval skip straight to the deterministic path.
        fake, calls = _fake_openrouter({c: (503, "No healthy upstream") for c in CANDS})
        with patch.object(self.pb, "OPENROUTER_MODEL", CANDS[0]), \
                patch.object(self.pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)), \
                patch.object(self.pb, "_call_openrouter", fake):
            await self.pb._openrouter_complete_with_candidates("x")
            probed = await self.pb._openrouter_complete_with_candidates("x")
            held = await self.pb._openrouter_complete_with_candidates("x")
        self.assertEqual(calls, [*CANDS, CANDS[0]])
        self.assertEqual(probed["half_open_probe"], CANDS[0])
        self.assertEqual(probed["attempted_models"], [CANDS[0]])
        self.assertEqual(probed["skipped_models_due_to_cooldown"], CANDS[1:])
        self.assertFalse(probed["ok"])
        self.assertTrue(probed["retryable_provider_error"])
        self.assertEqual(held["attempted_models"], [])
        self.assertEqual(held["skipped_models_due_to_cooldown"], CANDS)
        self.assertEqual(held["provider_error_type"], "all_candidates_cooling_down")

    async def test_half_open_probe_that_succeeds_returns_the_answer(self):
        fake, _ = _fake_openrouter({c: (503, "No healthy upstream") for c in CANDS})
        healed, calls = _fake_openrouter({})
        with patch.object(self.pb, "OPENROUTER_MODEL", CANDS[0]), \
                patch.object(self.pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)):
            with patch.object(self.pb, "_call_openrouter", fake):
                await self.pb._openrouter_complete_with_candidates("x")
            with patch.object(self.pb, "_call_openrouter", healed):
                result = await self.pb._openrouter_complete_with_candidates("x")
        self.assertTrue(result["ok"])
        self.assertEqual(result["answer"], "ANSWER from %s" % CANDS[0])
        self.assertEqual(calls, [CANDS[0]])

    async def test_transient_502_gets_the_short_cooldown(self):
        fake, _ = _fake_openrouter({CANDS[0]: (502, "Bad gateway"), CANDS[1]: (429, "rate limit"), CANDS[2]: "ok"})
        reg = self.pb._MODEL_COOLDOWNS
        with patch.object(self.pb, "OPENROUTER_MODEL", CANDS[0]), \
                patch.object(self.pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)), \
                patch.object(self.pb, "_call_openrouter", fake):
            result = await self.pb._openrouter_complete_with_candidates("x")
        self.assertTrue(result["ok"])
        now = time.time()
        self.assertLessEqual(reg._until[CANDS[0]] - now, reg.transient_seconds)
        self.assertGreater(reg._until[CANDS[1]] - now, reg.transient_seconds)


class DeterministicFallbackAndOllamaTests(unittest.TestCase):
    # These cases assert that law/manual grounding metadata survives the
    # deterministic-fallback path. ``law_grounding_attempted`` is only True when
    # law grounding is active, so make that precondition explicit (audit mode,
    # no credential -> attempted but unavailable, no external call).
    def setUp(self):
        self._saved_mode = os.environ.get("LAW_GROUNDING_MODE")
        os.environ["LAW_GROUNDING_MODE"] = "audit"
        for key in ("LAW_API_OC", "LAW_API_KEY"):
            os.environ.pop(key, None)

    def tearDown(self):
        if self._saved_mode is None:
            os.environ.pop("LAW_GROUNDING_MODE", None)
        else:
            os.environ["LAW_GROUNDING_MODE"] = self._saved_mode

    def _ask(self, *, enable_ollama=False, ollama=None, question="Can I take summer semester course in Korean universities even though I have a H-1 visa?", lang="en"):
        pb = _pb()
        fake, calls = _fake_openrouter({c: (503, '{"error":"No healthy upstream"}') for c in CANDS})
        patches = [
            patch.dict(os.environ, {"OPENROUTER_MODEL": CANDS[0],
                                    "OPENROUTER_MODEL_CANDIDATES": ",".join(CANDS),
                                    "OPENROUTER_ALLOW_MODEL_ENV_OVERRIDES": "true"}, clear=False),
            patch.object(pb, "OPENROUTER_API_KEY", "or-key"),
            patch.object(pb, "GROQ_API_KEY", None),
            patch.object(pb, "ALLOW_GROQ_FALLBACK", False),
            patch.object(pb, "OPENROUTER_MODEL", CANDS[0]),
            patch.object(pb, "OPENROUTER_MODEL_CANDIDATES", list(CANDS)),
            patch.object(pb, "OPENROUTER_MODEL_COOLDOWN_SECONDS", 0),
            patch.object(pb, "ENABLE_OLLAMA_FALLBACK", enable_ollama),
            patch.object(pb, "OLLAMA_MODEL", "qwen3:8b"),
            patch.object(pb, "_call_openrouter", fake),
        ]
        if ollama is not None:
            patches.append(patch.object(pb, "_call_ollama", ollama))
        exits = [p.__enter__() for p in patches]
        try:
            client = _client(pb)
            resp = client.post("/api/ask", json={"question": question, "lang": lang})
        finally:
            for p in reversed(patches):
                p.__exit__(None, None, None)
        return resp, calls

    def test_openrouter_all_fail_ollama_disabled_returns_fallback_answer(self):
        resp, calls = self._ask()
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertTrue(body["deterministic_fallback_answer_used"])
        self.assertTrue(body["llm_unavailable"])
        self.assertEqual(body["visa_code_detected"], "H-1")
        self.assertEqual(body["question_type_detected"], "activity_on_status")
        self.assertIn("H-1", body["fallback_answer"])
        self.assertTrue("credit" in body["fallback_answer"].lower() or "study" in body["fallback_answer"].lower())
        self.assertEqual(body["copy_safe_answer"], body["fallback_answer"])
        self.assertNotIn("No healthy upstream", body["fallback_answer"])
        self.assertNotIn("documents", body["fallback_answer"].lower())
        self.assertNotIn("you may", body["fallback_answer"].lower())
        self.assertEqual(calls, CANDS)

    def test_h1_korean_all_fail_preserves_status_and_confirmation_questions(self):
        resp, _ = self._ask(question=H1_Q, lang="ko")
        body = resp.json()
        self.assertEqual(body["visa_code_detected"], "H-1")
        self.assertTrue(body["official_confirmation_questions"])
        self.assertIn("AI 모델이 일시적으로 응답하지", body["answer"])

    def test_ollama_enabled_mocked_success_returns_ollama_answer(self):
        async def ollama_ok(prompt, model=None, max_tokens=None):
            return "OLLAMA ANSWER"
        resp, _ = self._ask(enable_ollama=True, ollama=ollama_ok)
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.json()
        self.assertEqual(body["provider"], "ollama")
        self.assertTrue(body["ollama_fallback_used"])
        self.assertFalse(body["deterministic_fallback_answer_used"])
        self.assertEqual(body["answer"], "OLLAMA ANSWER")
        self.assertEqual(body["copy_safe_answer"], "OLLAMA ANSWER")

    def test_ollama_enabled_timeout_returns_deterministic_fallback(self):
        async def ollama_timeout(prompt, model=None, max_tokens=None):
            raise HTTPException(status_code=503, detail={"error": "ollama_timeout"})
        resp, _ = self._ask(enable_ollama=True, ollama=ollama_timeout)
        body = resp.json()
        self.assertTrue(body["deterministic_fallback_answer_used"])
        self.assertEqual(body["ollama_error_type"], "ollama_timeout")
        self.assertNotIn("or-key", resp.text)

    def test_law_manual_metadata_survives_fallback(self):
        resp, _ = self._ask(question=H1_Q, lang="ko")
        body = resp.json()
        self.assertTrue(body["law_grounding_attempted"])
        self.assertIn(body["manual_grounding_status"], {"absent", "present"})


# ---------------------------------------------------------------------------
# /health candidate exposure
# ---------------------------------------------------------------------------

class HealthCandidateExposureTests(unittest.TestCase):
    def test_health_exposes_candidates_and_posture_without_secrets(self):
        os.environ["OPENROUTER_API_KEY"] = "or-health-secret"
        try:
            pb = _pb()
            client = _client(pb)
            data = client.get("/health").json()
            llm = data["llm"]
            self.assertIn("model_candidates", llm)
            self.assertIn("primary_model", llm)
            self.assertIn("provider_family_fallback_allowed", llm)
            self.assertIn("candidate_warnings", llm)
            self.assertIsInstance(llm["model_candidates"], list)
            self.assertNotIn("or-health-secret", client.get("/health").text)
        finally:
            os.environ.pop("OPENROUTER_API_KEY", None)

    def test_health_flags_random_routing_and_family_fallback(self):
        pb = _pb()
        with patch.object(pb, "OPENROUTER_MODEL_CANDIDATES", ["openrouter/auto"]), \
                patch.object(pb, "ALLOW_GROQ_FALLBACK", True):
            client = _client(pb)
            llm = client.get("/health").json()["llm"]
        self.assertIn("MODEL_CANDIDATES_RANDOM_ROUTING", llm["candidate_warnings"])
        self.assertIn("PROVIDER_FAMILY_FALLBACK_ENABLED", llm["candidate_warnings"])

    def test_health_surfaces_env_override_of_answer_model(self):
        # A deploy env var pinning an old model (the "answer model didn't update
        # after merge" case) is made visible: code_default_model differs from the
        # active primary_model and an override warning is flagged.
        pb = _pb()
        with patch.dict(os.environ, {"OPENROUTER_MODEL": "stale/example-model:free"}, clear=False), \
                patch.object(pb, "OPENROUTER_MODEL_ENV_OVERRIDES_ALLOWED", True), \
                patch.object(pb, "OPENROUTER_MODEL", "stale/example-model:free"):
            client = _client(pb)
            llm = client.get("/health").json()["llm"]
        self.assertEqual(llm["primary_model"], "stale/example-model:free")
        self.assertEqual(llm["code_default_model"], "google/gemma-4-31b-it:free")
        self.assertTrue(llm["model_env_override"])
        self.assertIn("OPENROUTER_MODEL_ENV_OVERRIDE", llm["candidate_warnings"])

    def test_health_ignores_env_override_without_opt_in(self):
        pb = _pb()
        with patch.dict(os.environ, {"OPENROUTER_MODEL": "stale/example-model:free"}, clear=False), \
                patch.object(pb, "OPENROUTER_MODEL_ENV_OVERRIDES_ALLOWED", False), \
                patch.object(pb, "OPENROUTER_MODEL", pb._DEFAULT_OPENROUTER_MODEL), \
                patch.object(pb, "OPENROUTER_MODEL_CANDIDATES", list(pb._DEFAULT_OPENROUTER_MODEL_CANDIDATES)):
            llm = _client(pb).get("/health").json()["llm"]
        self.assertFalse(llm["model_env_override"])
        self.assertTrue(llm["model_env_override_present"])
        self.assertTrue(llm["model_env_override_ignored"])
        self.assertIn("OPENROUTER_MODEL_ENV_OVERRIDE_IGNORED", llm["candidate_warnings"])

    def test_health_no_override_warning_when_env_unset(self):
        pb = _pb()
        with patch.dict(os.environ, {}, clear=False):
            os.environ.pop("OPENROUTER_MODEL", None)
            os.environ.pop("OPENROUTER_MODEL_CANDIDATES", None)
            with patch.object(pb, "OPENROUTER_MODEL", pb._DEFAULT_OPENROUTER_MODEL):
                client = _client(pb)
                llm = client.get("/health").json()["llm"]
        self.assertFalse(llm["model_env_override"])
        self.assertNotIn("OPENROUTER_MODEL_ENV_OVERRIDE", llm["candidate_warnings"])
        self.assertEqual(llm["code_default_model"], "google/gemma-4-31b-it:free")


# ---------------------------------------------------------------------------
# Frontend / i18n provider error UX
# ---------------------------------------------------------------------------

class ProviderErrorUxFrontendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = frontend_source()  # index.html + the modules Phase 3 moved code into (modules first)
        cls.packs = load_packs()

    def test_provider_error_helper_does_not_render_raw_json(self):
        fn = self.html.split("function buildProviderErrorHtml", 1)[1].split("\nfunction ", 1)[0]
        # Friendly copy + collapsed disclosure; sanitized hints only.
        self.assertIn("tx('aiProviderBusy')", fn)
        self.assertIn("tx('aiAllCandidatesFailed')", fn)
        self.assertIn("tx('aiShowTechnicalDetails')", fn)
        self.assertIn("<details", fn)
        # Must NOT dump the whole response body / raw provider JSON.
        self.assertNotIn("JSON.stringify(detail)", fn)
        self.assertNotIn("JSON.stringify(body)", fn)

    def test_submit_uses_provider_error_helper_for_503(self):
        submit = self.html.split("async function submitAiAnalysis", 1)[1].split("\nfunction ", 1)[0]
        self.assertIn("buildProviderErrorHtml(detail)", submit)
        self.assertIn("response.status === 503", submit)
        # Which model answered (incl. a candidate fallback) is infrastructure
        # detail: the public modal never renders it (server telemetry and the
        # explicit developer diagnostics keep it).
        self.assertNotIn("tx('aiFallbackSucceeded')", submit)
        self.assertNotIn("model_fallback_used", submit)
        self.assertNotIn("ollama_model", submit)

    def test_provider_busy_message_in_supported_languages(self):
        self.assertEqual(localized(self.packs, "ko", "aiProviderBusy"), "AI 모델이 일시적으로 혼잡합니다.")
        self.assertEqual(localized(self.packs, "en", "aiProviderBusy"), "The AI model is temporarily busy.")
        self.assertEqual(localized(self.packs, "zh-CN", "aiProviderBusy"), "AI 模型暂时繁忙。")

    def test_all_candidates_failed_message_in_supported_languages(self):
        self.assertEqual(
            localized(self.packs, "ko", "aiAllCandidatesFailed"),
            "다른 모델 후보로 재시도했지만 현재 응답을 생성하지 못했습니다. 잠시 후 다시 시도하세요.",
        )
        self.assertEqual(
            localized(self.packs, "en", "aiAllCandidatesFailed"),
            "Visable retried the configured model candidates but could not generate a response. Please try again shortly.",
        )
        for locale in SUPPORTED_LOCALES:
            self.assertIn("aiAllCandidatesFailed", self.packs[locale])

    def test_fallback_success_and_response_model_labels_in_supported_languages(self):
        self.assertEqual(localized(self.packs, "ko", "aiFallbackSucceeded"), "다른 모델 후보로 재시도하여 응답했습니다.")
        self.assertEqual(
            localized(self.packs, "en", "aiFallbackSucceeded"),
            "Visable retried with another configured model candidate and generated a response.",
        )
        self.assertEqual(localized(self.packs, "ko", "aiResponseModel"), "응답 모델")
        self.assertEqual(localized(self.packs, "en", "aiResponseModel"), "Response model")
        for key in ("aiFallbackSucceeded", "aiResponseModel", "aiShowTechnicalDetails"):
            for locale in SUPPORTED_LOCALES:
                self.assertIn(key, self.packs[locale], f"{key} missing from {locale} pack")

    def test_no_public_response_model_badge(self):
        # The former "응답 모델: OpenRouter · <model id>" badge exposed the
        # provider and exact model to every user; it must not come back.
        self.assertNotIn("function buildModelBadgeHtml", self.html)
        self.assertNotIn("tx('aiResponseModel')", self.html)
        self.assertNotIn("`OpenRouter · ${", self.html)

    @unittest.skipUnless(_node_available(), "node not available")
    def test_i18n_leak_guard_still_passes(self):
        rc = subprocess.call(["node", str(CHECK_I18N)],
                             stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.assertEqual(rc, 0)


# ---------------------------------------------------------------------------
# Smoke harness
# ---------------------------------------------------------------------------

class SmokeCandidateReportingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.src = SMOKE.read_text(encoding="utf-8")

    def test_smoke_reports_candidate_list_and_fallback_fields(self):
        self.assertIn("model_candidates", self.src)
        self.assertIn("attempted_models", self.src)
        self.assertIn("final_model", self.src)
        self.assertIn("provider_error_type", self.src)
        self.assertIn("model_fallback_used", self.src)
        self.assertIn("provider_family_fallback_used", self.src)

    def test_smoke_supports_no_provider_skip(self):
        self.assertIn("no_llm_provider_configured", self.src)
        self.assertIn("--require-live", self.src)
        self.assertIn("live answer skipped", self.src)

    def test_smoke_never_prints_secrets(self):
        self.assertNotIn("OPENROUTER_API_KEY", self.src)
        self.assertNotIn("GROQ_API_KEY", self.src)
        self.assertIn("never prints api keys", self.src.lower())

    def test_smoke_no_provider_exits_zero(self):
        proc = subprocess.run(
            [sys.executable, str(SMOKE)],
            env={**os.environ, "BACKEND_URL": "http://127.0.0.1:59997"},
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True,
        )
        self.assertEqual(proc.returncode, 0)


def _fake_stream(behaviors):
    """Return (fake_async_gen, calls). behaviors: model -> "ok" | (status, msg)."""
    calls = []

    async def fake(prompt, model=None, max_tokens=None):
        calls.append(model)
        b = behaviors.get(model, "ok")
        if b != "ok":
            status, message = b
            raise HTTPException(
                status_code=502,
                detail={"error": "openrouter_upstream_error", "status": status, "message": message},
            )
        for chunk in ["Hello ", "from ", str(model)]:
            yield chunk

    return fake, calls


class StreamingAnswerTests(unittest.TestCase):
    def setUp(self):
        for k in ("GROQ_API_KEY", "OPENROUTER_MODEL", "OPENROUTER_MODEL_CANDIDATES"):
            os.environ.pop(k, None)
        os.environ["LAW_GROUNDING_MODE"] = "disabled"

    def tearDown(self):
        os.environ.pop("LAW_GROUNDING_MODE", None)

    def _stream(self, pb, behaviors, question="D-2 연장 서류", **extra):
        fake, calls = _fake_stream(behaviors)
        # Drive the Basic answer chain via env (resolve_answer_mode_models reads
        # os.environ) so the streamed candidates are the synthetic CANDS fixture.
        with patch.dict(os.environ, {"OPENROUTER_MODEL": CANDS[0],
                                     "OPENROUTER_MODEL_CANDIDATES": ",".join(CANDS),
                                     "OPENROUTER_ALLOW_MODEL_ENV_OVERRIDES": "true"}, clear=False), \
                patch.object(pb, "OPENROUTER_API_KEY", "or-sentinel-key"), \
                patch.object(pb, "GROQ_API_KEY", None), \
                patch.object(pb, "ALLOW_GROQ_FALLBACK", False), \
                patch.object(pb, "_stream_openrouter_text", fake):
            client = _client(pb)
            payload = {"question": question, "stream": True}
            payload.update(extra)
            resp = client.post("/api/ask", json=payload)
        return resp, calls

    def test_streaming_returns_sse_with_deltas_and_done(self):
        pb = _pb()
        resp, calls = self._stream(pb, {})
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertIn("text/event-stream", resp.headers.get("content-type", ""))
        body = resp.text
        self.assertIn("event: meta", body)
        self.assertIn("event: model", body)
        self.assertIn("event: delta", body)
        self.assertIn("event: done", body)
        self.assertIn("Hello ", body)
        # Committed to the first (primary) candidate.
        self.assertEqual(calls[0], CANDS[0])

    def test_streaming_stops_the_free_chain_after_a_shared_quota_429(self):
        pb = _pb()
        quota = '{"error":{"message":"Rate limit exceeded: free-models-per-day.","code":429}}'
        resp, calls = self._stream(pb, {model: (429, quota) for model in CANDS})
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertEqual(calls, [CANDS[0]])
        self.assertIn("event: fallback", resp.text)
        pb._reset_openrouter_model_cooldowns_for_tests()

    def test_streaming_skips_bad_primary_model(self):
        # The Basic-mode bug, on the streaming path: a 404 primary must skip to
        # the next candidate rather than emitting only a fallback.
        pb = _pb()
        resp, calls = self._stream(pb, {CANDS[0]: (404, "model not found")})
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.text
        self.assertIn("event: delta", body)
        self.assertIn(f'"final_model": "{CANDS[1]}"', body)
        self.assertEqual(calls[:2], [CANDS[0], CANDS[1]])

    def test_streaming_403_after_the_key_worked_skips_that_model(self):
        pb = _pb()
        resp, calls = self._stream(pb, {
            CANDS[0]: (429, "Rate limit exceeded"),
            CANDS[1]: (403, "Forbidden"),
        })
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertIn(f'"final_model": "{CANDS[2]}"', resp.text)
        self.assertEqual(calls[:3], CANDS[:3])

    def test_streaming_all_fail_emits_fallback_event(self):
        pb = _pb()
        resp, calls = self._stream(pb, {c: (404, "model not found") for c in CANDS})
        self.assertEqual(resp.status_code, 200, resp.text)
        body = resp.text
        self.assertIn("event: fallback", body)
        self.assertNotIn("event: done", body)

    def test_streaming_fast_mode_uses_fast_chain(self):
        pb = _pb()
        resp, calls = self._stream(pb, {}, answer_mode="fast")
        self.assertEqual(resp.status_code, 200, resp.text)
        self.assertEqual(calls[0], "google/gemma-4-26b-a4b-it:free")
        self.assertIn("\"answer_mode\": \"fast\"", resp.text)



class FreeTierQuotaChainTests(unittest.TestCase):
    """A shared free-models-per-day 429 must not walk the rest of a :free chain."""

    QUOTA = '{"error":{"message":"Rate limit exceeded: free-models-per-day. Add 10 credits","code":429}}'

    def setUp(self):
        self.pb = _pb()
        self.pb._reset_openrouter_model_cooldowns_for_tests()

    def tearDown(self):
        self.pb._reset_openrouter_model_cooldowns_for_tests()

    def _chain(self, behaviors, candidates):
        import asyncio
        fake, calls = _fake_openrouter(behaviors)
        with patch.object(self.pb, "_call_openrouter", fake):
            result = asyncio.run(self.pb._openrouter_complete_with_candidates("q", candidate_models=candidates))
        return result, calls

    def test_quota_429_skips_remaining_free_models_and_reaches_a_paid_one(self):
        result, calls = self._chain({"a/one:free": (429, self.QUOTA), "b/two:free": (429, self.QUOTA)},
                                    ["a/one:free", "b/two:free", "c/paid"])
        self.assertTrue(result["ok"])
        self.assertEqual(calls, ["a/one:free", "c/paid"])
        self.assertEqual(result["skipped_models_due_to_cooldown"], ["b/two:free"])

    def test_quota_429_sends_later_free_requests_straight_to_the_fallback(self):
        result, calls = self._chain({"a/one:free": (429, self.QUOTA)}, ["a/one:free", "b/two:free"])
        self.assertFalse(result["ok"])
        self.assertEqual(calls, ["a/one:free"])
        self.assertTrue(result["all_candidates_failed"])
        self.assertTrue(result["retryable_provider_error"])
        again, calls_again = self._chain({}, ["d/three:free"])
        self.assertEqual(calls_again, [])
        self.assertEqual(again["provider_error_type"], "all_candidates_cooling_down")
        meta = self.pb._openrouter_cooldown_metadata()
        self.assertEqual(meta["free_tier_quota_window"], "day")
        self.assertGreater(meta["free_tier_quota_retry_after_seconds"], 0)

    def test_per_model_upstream_429_still_tries_the_next_free_model(self):
        result, calls = self._chain({"a/one:free": (429, "a/one:free is temporarily rate-limited upstream")},
                                    ["a/one:free", "b/two:free"])
        self.assertTrue(result["ok"])
        self.assertEqual(calls, ["a/one:free", "b/two:free"])
        self.assertEqual(self.pb._openrouter_cooldown_metadata()["free_tier_quota_window"], "")


class AnswerTransportReuseTests(unittest.TestCase):
    def test_switch_reuses_pool_without_cookie_or_message_carryover(self):
        pb = _pb()
        real_client = pb.httpx.AsyncClient
        seen = []
        pools = []

        def upstream(request):
            seen.append(request)
            return pb.httpx.Response(200, headers={"Set-Cookie": "trial=sentinel; Path=/"},
                                     json={"choices": [{"message": {"content": "ok"}}]})

        def create(**kwargs):
            pools.append(real_client(transport=pb.httpx.MockTransport(upstream), **kwargs))
            return pools[-1]

        async def run():
            async with pb._lifespan(pb.app):
                for mode in ("fast", "basic", "fast"):
                    model = pb.automatic_plan(mode)["primary"]
                    self.assertEqual(await pb._call_openrouter(mode, model=model), "ok")
            self.assertIsNone(pb.app.state.answer_pool)

        with patch.object(pb, "OPENROUTER_API_KEY", "test-sentinel"), \
                patch.object(pb.httpx, "AsyncClient", create):
            asyncio.run(run())
        self.assertEqual(len(pools), 1)
        self.assertTrue(pools[0].is_closed)
        self.assertEqual(len(seen), 3)
        for r, mode in zip(seen, ["fast", "basic", "fast"]):
            payload = json.loads(r.content)
            self.assertEqual(payload["model"], pb.automatic_plan(mode)["primary"])
            self.assertEqual(payload["messages"][-1]["content"], mode)
            self.assertNotIn("cookie", r.headers)


if __name__ == "__main__":
    unittest.main()
