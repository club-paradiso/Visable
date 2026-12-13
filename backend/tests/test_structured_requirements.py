"""Tests for the source-confirmed structured requirements runtime integration.

Covers the source-confirmed structured-requirements runtime contract:

  - the structured_requirements helper loads and filters correctly
  - only HIGH / STRUCTURED_EVIDENCE_READY entries are exposed by default
  - needs-review entries are excluded unless an explicit internal option is set
  - /api/visas exposes sourceConfirmedStructuredRequirements only for READY
    statuses and stays backward-compatible
  - the dedicated endpoint returns source-confirmed entries (and gated internal
    candidate evidence only with include_needs_review)
  - the AI prompt includes the source-confirmed block for a READY status and
    NEVER for high-risk needs-review statuses (E-7 docs aside: the E-7 READY
    extension entry is allowed; the high-risk needs-review ones are not)

Run:
    python3 -m pytest backend/tests/test_structured_requirements.py -q
"""
from __future__ import annotations

import asyncio
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = REPO_ROOT / "backend"

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Statuses that are known to be candidate-evidence-only (no source-confirmed
# entry) and must therefore NEVER reach user-facing answers.
HIGH_RISK_NEEDS_REVIEW = ["E-9", "F-5", "F-6", "G-1", "H-2", "C-3", "F-1", "F-2"]
READY_STATUSES = ["D-2", "D-4", "E-7"]

# Full set of statuses with at least one source-confirmed entry after the
# structured procedure-coverage expansion (sorted as the helper returns them).
SOURCE_CONFIRMED_CODES = [
    "D-1", "D-2", "D-4", "D-5", "D-6", "D-7", "D-8",
    "E-10", "E-2", "E-3", "E-4", "E-5", "E-6", "E-7",
]
SOURCE_CONFIRMED_TOTAL = 18


def _client():
    for key in ("OPENROUTER_API_KEY", "GROQ_API_KEY"):
        os.environ.pop(key, None)
    from fastapi.testclient import TestClient  # type: ignore

    import paradiso_backend  # noqa: WPS433

    paradiso_backend._reset_visas_cache_for_tests()
    paradiso_backend._reset_grounding_cache_for_tests()
    return TestClient(paradiso_backend.app), paradiso_backend


class StructuredRequirementsHelperTests(unittest.TestCase):
    def setUp(self):
        import structured_requirements as sr  # noqa: WPS433
        sr.reset_cache_for_tests()
        self.sr = sr

    def test_index_keeps_order_and_rechecks_readiness_after_cache_reset(self):
        import json
        from tempfile import TemporaryDirectory
        ready = {"statusCode": "D-2", "confidence": "HIGH",
                 "readinessLabel": "STRUCTURED_EVIDENCE_READY", "procedureType": "extension"}
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "entries.json"
            entries = [None, {**ready, "statusCode": []}, {**ready, "id": 1},
                       {**ready, "confidence": "LOW", "id": 2}, {**ready, "id": 3}]
            path.write_text(json.dumps({"entries": entries}), encoding="utf8")
            with patch.dict(os.environ, {"STRUCTURED_REQUIREMENTS_PATH": str(path)}):
                confirmed = self.sr.get_source_confirmed_structured_requirements
                rows = confirmed("D-2", {"includeNeedsReview": True})
                self.assertEqual([r["id"] for r in rows], [1, 3])
                path.write_text(json.dumps({"entries": [entries[3]]}), encoding="utf8")
                self.sr.reset_cache_for_tests()
                self.assertEqual(confirmed("D-2"), [])
                self.assertEqual(self.sr.source_confirmed_status_codes(), [])
        self.sr.reset_cache_for_tests()

    def test_helper_loads_successfully(self):
        # Test 1: helper loads every source-confirmed status (post-expansion).
        codes = self.sr.source_confirmed_status_codes()
        self.assertEqual(codes, SOURCE_CONFIRMED_CODES)

    def test_known_ready_status_returns_entries(self):
        # Test 2: a known READY status returns entries.
        for code in READY_STATUSES:
            entries = self.sr.get_source_confirmed_structured_requirements(code)
            self.assertTrue(entries, f"{code} should have source-confirmed entries")
            for e in entries:
                self.assertEqual(e["confidence"], "HIGH")
                self.assertEqual(e["readinessLabel"], "STRUCTURED_EVIDENCE_READY")

    def test_needs_review_excluded_by_default(self):
        # Test 3: needs-review entries excluded by default.
        for code in HIGH_RISK_NEEDS_REVIEW:
            self.assertEqual(
                self.sr.get_structured_requirements(code), [],
                f"{code} must yield no entries by default (all needs-review)",
            )
            self.assertFalse(self.sr.has_source_confirmed_structured_requirements(code))
        # E-7 default returns ONLY its source-confirmed entries (extension +
        # registration), not the 30+ candidate rows.
        e7_default = self.sr.get_structured_requirements("E-7")
        self.assertEqual(len(e7_default), 2)
        self.assertTrue(all(self.sr.is_source_confirmed(e) for e in e7_default))

    def test_needs_review_only_with_internal_option(self):
        # Test 4: needs-review entries only returned with explicit internal flag.
        internal = self.sr.get_structured_requirements(
            "F-5", {"includeNeedsReview": True}
        )
        self.assertTrue(internal, "F-5 should have candidate entries internally")
        self.assertTrue(any(not self.sr.is_source_confirmed(e) for e in internal))
        # The source-confirmed accessor still returns nothing for F-5.
        self.assertEqual(self.sr.get_source_confirmed_structured_requirements("F-5"), [])

    def test_subcode_filter_respects_covered_scope(self):
        covered = self.sr.get_source_confirmed_structured_requirements(
            "D-4", {"subCode": "D-4-1"}
        )
        self.assertTrue(covered)
        not_covered = self.sr.get_source_confirmed_structured_requirements(
            "D-4", {"subCode": "D-4-9"}
        )
        self.assertEqual(not_covered, [])

    def test_public_summary_omits_internal_fields(self):
        e = self.sr.get_source_confirmed_structured_requirements("D-2")[0]
        summary = self.sr.public_summary(e)
        self.assertEqual(summary["confidence"], "HIGH")
        self.assertIn("documents", summary)
        self.assertNotIn("reviewStatus", summary)
        self.assertNotIn("doNotFlatten", summary)
        self.assertNotIn("fieldEvidenceRowCount", summary)


class StructuredRequirementsApiTests(unittest.TestCase):
    def test_api_visas_exposes_only_ready_statuses(self):
        # Test 5 + Test 8: field present only for READY statuses; backward compat.
        client, _ = _client()
        resp = client.get("/api/visas")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        # Backward-compatible shape + count unchanged.
        self.assertIn("data", body)
        self.assertIn("visas", body)
        self.assertEqual(body["count"], len(body["data"]))
        by_code = {r.get("code"): r for r in body["data"]}
        for code in READY_STATUSES:
            self.assertIn("sourceConfirmedStructuredRequirements", by_code[code],
                          f"{code} should expose source-confirmed requirements")
            entries = by_code[code]["sourceConfirmedStructuredRequirements"]
            self.assertTrue(entries)
            for e in entries:
                self.assertEqual(e["confidence"], "HIGH")
                self.assertEqual(e["readinessLabel"], "STRUCTURED_EVIDENCE_READY")
        for code in HIGH_RISK_NEEDS_REVIEW:
            rec = by_code.get(code)
            if rec is not None:
                self.assertNotIn(
                    "sourceConfirmedStructuredRequirements", rec,
                    f"{code} must NOT expose structured requirements (needs review)",
                )

    def test_endpoint_returns_source_confirmed_only_by_default(self):
        client, _ = _client()
        resp = client.get("/api/visas/D-4/structured-requirements")
        self.assertEqual(resp.status_code, 200)
        body = resp.json()
        self.assertTrue(body["available"])
        self.assertEqual(body["sourceConfirmedCount"], len(body["sourceConfirmed"]))
        self.assertTrue(body["sourceConfirmed"])
        self.assertNotIn("internalNeedsReview", body)

    def test_endpoint_high_risk_status_has_no_source_confirmed(self):
        client, _ = _client()
        for code in HIGH_RISK_NEEDS_REVIEW:
            body = client.get(f"/api/visas/{code}/structured-requirements").json()
            self.assertEqual(body["sourceConfirmedCount"], 0)
            self.assertEqual(body["sourceConfirmed"], [])

    def test_endpoint_internal_flag_gates_candidate_evidence(self):
        client, _ = _client()
        body = client.get(
            "/api/visas/F-5/structured-requirements?include_needs_review=true"
        ).json()
        self.assertEqual(body["sourceConfirmedCount"], 0)
        self.assertGreater(body["internalNeedsReviewCount"], 0)
        self.assertIn("internalWarning", body)


class StructuredRequirementsGroundingTests(unittest.TestCase):
    """Verify the AI prompt includes the source-confirmed block for READY
    statuses and excludes needs-review evidence for high-risk statuses."""

    def _captured_prompt(self, mod, payload):
        captured = {}

        async def _capture(prompt, model=None, max_tokens=None):
            captured["prompt"] = prompt
            return "ok"

        os.environ["OPENROUTER_API_KEY"] = "test-key"
        try:
            with patch.object(mod, "OPENROUTER_API_KEY", "test-key"), \
                 patch.object(mod, "_call_openrouter", _capture):
                from fastapi.testclient import TestClient  # type: ignore
                client = TestClient(mod.app)
                resp = client.post("/api/ask", json={"consent": True, **payload})
                self.assertEqual(resp.status_code, 200)
        finally:
            os.environ.pop("OPENROUTER_API_KEY", None)
        return captured["prompt"]

    def test_block_builder_includes_ready_excludes_needs_review(self):
        # Test 6 + 7 at the builder level (deterministic, no network).
        _, mod = _client()
        for code in READY_STATUSES:
            blk = mod._build_source_confirmed_structured_requirements_block(code, None)
            self.assertTrue(blk, f"{code} should produce a source-confirmed block")
            self.assertIn(
                "Source-confirmed structured requirements from current official manuals",
                blk,
            )
        for code in HIGH_RISK_NEEDS_REVIEW:
            self.assertEqual(
                mod._build_source_confirmed_structured_requirements_block(code, None),
                "",
                f"{code} must not produce a source-confirmed block",
            )

    def test_d4_block_marks_subcode_scope(self):
        _, mod = _client()
        blk = mod._build_source_confirmed_structured_requirements_block("D-4", None)
        self.assertIn("D-4-1", blk)
        self.assertIn("D-4-7", blk)

    def test_ask_prompt_includes_source_confirmed_for_ready_status(self):
        # Test 6: AI prompt includes the block for a READY status.
        _, mod = _client()
        prompt = self._captured_prompt(
            mod, {"message": "D-4 연장 제출서류 알려줘", "visa_code": "D-4"}
        )
        self.assertIn(
            "Source-confirmed structured requirements from current official manuals",
            prompt,
        )

    def test_ask_prompt_excludes_for_high_risk_status(self):
        # Test 7: AI prompt excludes structured block for needs-review statuses.
        _, mod = _client()
        for code in ("F-5", "F-6", "G-1", "H-2", "C-3"):
            prompt = self._captured_prompt(
                mod, {"message": f"{code} 관련 질문", "visa_code": code}
            )
            self.assertNotIn(
                "Source-confirmed structured requirements from current official manuals",
                prompt,
                f"{code} prompt must not carry the source-confirmed block",
            )


class StructuredRequirementsPromotionTests(unittest.TestCase):
    """PR: data/promote-and-apply-source-confirmed-requirements-2026-05.

    Proves the D-2 registration (외국인등록, p.44) promotion is exposed and that
    the source-confirmed count increased while needs-review evidence stays
    hidden.
    """

    def setUp(self):
        import structured_requirements as sr  # noqa: WPS433
        sr.reset_cache_for_tests()
        self.sr = sr

    def test_total_source_confirmed_count(self):
        # 4 prior (D-2 ext+reg, D-4 ext, E-7 ext) + 14 promoted in the
        # procedure-coverage expansion = 18.
        total = 0
        for code in self.sr.source_confirmed_status_codes():
            total += len(self.sr.get_source_confirmed_structured_requirements(code))
        self.assertEqual(total, SOURCE_CONFIRMED_TOTAL)

    def test_d2_now_exposes_registration_and_extension(self):
        procs = sorted(
            e["procedureType"]
            for e in self.sr.get_source_confirmed_structured_requirements("D-2")
        )
        self.assertEqual(procs, ["extension", "registration"])

    def test_d2_registration_is_parent_level_pages_44_45(self):
        reg = self.sr.get_source_confirmed_structured_requirements(
            "D-2", {"procedureType": "registration"}
        )
        self.assertEqual(len(reg), 1)
        e = reg[0]
        self.assertEqual(e["boundaryType"], "parent_code_level")
        # 2026.10 PDF: the registration list now runs over a page break (44-45).
        self.assertEqual(e["manualSource"]["pageStart"], 44)
        self.assertEqual(e["manualSource"]["pageEnd"], 45)
        self.assertEqual(e["confidence"], "HIGH")
        self.assertEqual(e["readinessLabel"], "STRUCTURED_EVIDENCE_READY")
        # 4 parent-level documents; conditional alternatives captured in conditionKo,
        # never flattened into separate universal requirements.
        self.assertEqual(len(e["documents"]), 4)
        for d in e["documents"]:
            self.assertEqual(d["boundary"], "parent_code_level")

    def test_api_visas_d2_exposes_registration(self):
        client, _ = _client()
        body = client.get("/api/visas").json()
        d2 = next(r for r in body["data"] if r.get("code") == "D-2")
        procs = sorted(
            e["procedureType"] for e in d2["sourceConfirmedStructuredRequirements"]
        )
        self.assertIn("registration", procs)
        self.assertIn("extension", procs)

    def test_endpoint_d2_registration_present(self):
        client, _ = _client()
        body = client.get("/api/visas/D-2/structured-requirements").json()
        self.assertEqual(body["sourceConfirmedCount"], 2)
        procs = sorted(e["procedureType"] for e in body["sourceConfirmed"])
        self.assertEqual(procs, ["extension", "registration"])

    def test_ai_block_d2_includes_registration(self):
        _, mod = _client()
        blk = mod._build_source_confirmed_structured_requirements_block("D-2", None)
        self.assertTrue(blk)
        self.assertIn("외국인등록", blk)

    def test_high_risk_statuses_still_hidden_after_promotion(self):
        # Promotion must not leak any candidate evidence for high-risk statuses.
        for code in HIGH_RISK_NEEDS_REVIEW:
            self.assertEqual(
                self.sr.get_source_confirmed_structured_requirements(code), []
            )


class SourceConfirmedProcedureCoverageExpansionTests(unittest.TestCase):
    """PR: data/expand-source-confirmed-procedure-coverage-2026-05.

    Proves the 14 newly promoted parent-level procedure lists are exposed,
    keep their conditions at document level (never flattened), cite the
    verified stay-manual pages, and that blocked statuses stay hidden.
    """

    # (statusCode, procedureType, (pageStart, pageEnd), expected document count)
    # Pages in the 2026-10-19 stay PDF (owner edition decision 2026-10-23; each
    # excerpt re-matched word for word, see audits/manual-refresh-20261019/
    # grounding_excerpt_check.json).
    PROMOTED = [
        ("D-1", "registration", (34, 34), 3),
        ("D-5", "registration", (105, 105), 3),
        ("D-5", "extension", (104, 104), 3),
        ("D-6", "registration", (108, 108), 3),
        ("D-6", "extension", (108, 108), 3),
        ("D-7", "registration", (114, 114), 3),
        ("D-8", "registration", (127, 127), 3),
        ("E-2", "registration", (175, 175), 3),
        ("E-3", "registration", (196, 196), 3),
        ("E-4", "registration", (201, 201), 3),
        ("E-5", "registration", (205, 206), 3),
        ("E-6", "registration", (213, 213), 4),
        ("E-7", "registration", (230, 230), 4),
        ("E-10", "registration", (342, 342), 6),
    ]
    # Statuses inspected but deliberately NOT promoted this pass.
    STILL_BLOCKED = ["E-9", "F-1", "F-6", "G-1", "H-2", "C-3", "D-10"]

    def setUp(self):
        import structured_requirements as sr  # noqa: WPS433
        sr.reset_cache_for_tests()
        self.sr = sr

    def test_each_promoted_record_is_parent_level_and_cited(self):
        for code, proc, page, ndocs in self.PROMOTED:
            ents = self.sr.get_source_confirmed_structured_requirements(
                code, {"procedureType": proc}
            )
            self.assertEqual(len(ents), 1, f"{code}/{proc} should expose 1 entry")
            e = ents[0]
            self.assertEqual(e["boundaryType"], "parent_code_level")
            self.assertEqual(e["confidence"], "HIGH")
            self.assertEqual(e["readinessLabel"], "STRUCTURED_EVIDENCE_READY")
            self.assertEqual(e["manualSource"]["pageStart"], page[0])
            self.assertEqual(e["manualSource"]["pageEnd"], page[1])
            self.assertEqual(e["evidenceSource"], "pdf_verified")
            self.assertTrue(
                e["manualSource"]["file"].endswith("stay_manual_261102.pdf")
            )
            self.assertEqual(len(e["documents"]), ndocs)
            # Conditions stay at document level; no doc carries a non-parent
            # boundary (which the validator would also reject).
            for d in e["documents"]:
                self.assertEqual(d["boundary"], "parent_code_level")

    def test_conditions_are_preserved_not_flattened(self):
        # E-6 채용신체검사서 is E-6-2-only: kept as a conditional doc, never a
        # separate universal requirement.
        e6 = self.sr.get_source_confirmed_structured_requirements(
            "E-6", {"procedureType": "registration"}
        )[0]
        med = [d for d in e6["documents"] if "채용신체검사서" in d["textKo"]]
        self.assertEqual(len(med), 1)
        self.assertEqual(med[0]["requiredness"], "conditional")
        self.assertIn("E-6-2", med[0]["conditionKo"])
        # D-5 substitute-document (협조공문 갈음) preserved as a condition.
        d5 = self.sr.get_source_confirmed_structured_requirements(
            "D-5", {"procedureType": "registration"}
        )[0]
        self.assertTrue(
            any(d.get("conditionKo") and "갈음" in d["conditionKo"]
                for d in d5["documents"])
        )

    def test_promoted_statuses_exposed_on_api(self):
        client, _ = _client()
        body = client.get("/api/visas").json()
        by_code = {r.get("code"): r for r in body["data"]}
        for code, proc, _page, _n in self.PROMOTED:
            rec = by_code.get(code)
            self.assertIsNotNone(rec, f"{code} missing from /api/visas")
            procs = {
                e["procedureType"]
                for e in rec.get("sourceConfirmedStructuredRequirements", [])
            }
            self.assertIn(proc, procs, f"{code} should expose {proc} via /api/visas")

    def test_ai_block_present_for_new_statuses(self):
        _, mod = _client()
        for code in ("D-6", "E-3", "E-10"):
            blk = mod._build_source_confirmed_structured_requirements_block(code, None)
            self.assertTrue(blk, f"{code} should produce a source-confirmed block")
            self.assertIn("외국인등록", blk)

    def test_blocked_statuses_remain_hidden(self):
        for code in self.STILL_BLOCKED:
            self.assertEqual(
                self.sr.get_source_confirmed_structured_requirements(code), [],
                f"{code} must remain hidden (blocked, not promoted)",
            )


if __name__ == "__main__":
    unittest.main(verbosity=2)
