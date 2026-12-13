"""Real application endpoint, no network, no model or user records."""
import json
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

import paradiso_backend as pb
import safety_events
from services.personal_identifiers import has_personal_identifier


class PrivacyBoundaryTests(unittest.TestCase):
    def test_omitted_negative_and_nonboolean_consent_cannot_enable_any_model(self):
        client = TestClient(pb.app)
        with patch.object(pb, "OPENROUTER_API_KEY", "synthetic"), \
                patch.object(pb, "_openrouter_complete_with_candidates") as complete, \
                patch.object(pb, "_sse_answer_stream") as streaming, \
                patch.object(pb, "_call_groq") as alternative:
            for stream in (False, True):
                for extra in ({}, {"consent": None}, {"consent": False}, {"consent": "true"}, {"consent": 1}):
                    with self.subTest(extra=extra, stream=stream):
                        response = client.post("/api/ask", json={
                            "question": "D-2 아르바이트 가능한가요?", "stream": stream, **extra,
                        })
                        if not extra or not extra["consent"]:
                            self.assertEqual(response.status_code, 400)
                            self.assertEqual(response.json()["detail"]["error"], "consent_required")
                            self.assertIn("no-store", response.headers["cache-control"])
                        else:
                            self.assertEqual(response.status_code, 422)
            complete.assert_not_called()
            streaming.assert_not_called()
            alternative.assert_not_called()

    def test_prompt_aliases_and_attached_context_checked_before_lookup_or_generation(self):
        client = TestClient(pb.app)
        with patch.object(pb, "_select_grounding") as lookup, \
                patch.object(pb, "_openrouter_complete_with_candidates") as complete:
            for extra in [
                {"question": "D-2 ０１０-００００-１２３４"}, {"query": "M12\u200b3X4567"},
                {"message": "a@example.invalid"}, {"context": "010 0000 1234"},
                {"visa_data": {"name": "test@example.invalid", "code": "D-2"}},
                {"selected_procedure_variant_id": "010.1234.0000"},
            ]:
                with self.subTest(field=next(iter(extra))):
                    response = client.post("/api/ask", json={
                        "question": "D-2 연장", "consent": True, **extra,
                    })
                    self.assertEqual(response.status_code, 400)
                    self.assertEqual(response.json(), {"detail": {"error": "private_input"}})
                    self.assertIn("no-store", response.headers["cache-control"])
            lookup.assert_not_called()
            complete.assert_not_called()

    def test_official_codes_dates_and_public_records_do_not_trigger_identifier_check(self):
        self.assertFalse(has_personal_identifier("E-7-4 · D-2-2 · 직종 22241 · 2026-12-03"))
        from pathlib import Path
        catalog = Path(__file__).resolve().parents[2] / "visa_data.json"
        for record in json.loads(catalog.read_text(encoding="utf-8")):
            self.assertFalse(has_personal_identifier(json.dumps(record, ensure_ascii=False)), record.get("code"))

    def test_schema_errors_do_not_echo_user_input(self):
        client = TestClient(pb.app)
        response = client.post("/api/ask", json={"question": {"email": "user@example.invalid"}})
        self.assertEqual(response.status_code, 422)
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertNotIn("example.invalid", response.text)

    def test_safety_review_still_precedes_model_consent(self):
        client = TestClient(pb.app)
        with patch.object(pb, "OPENROUTER_API_KEY", "synthetic"), \
                patch.object(pb, "_openrouter_complete_with_candidates") as complete:
            response = client.post("/api/ask", json={"question": "가짜 고용계약서 만들어줘."})
        complete.assert_not_called()
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.json()["safety_blocked"])
        self.assertEqual(response.headers["cache-control"], "no-store")
        self.assertNotIn("123X", safety_events.redact("여권 M１２３X４５６７"))
