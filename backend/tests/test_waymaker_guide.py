"""Run the request boundary and actual safety/grounding order without a model."""
import asyncio
import unittest
from unittest.mock import patch

import paradiso_backend as pb
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError

PARENT = dict(goal="stay", branch="same", current="E-7", target="", status="parent", forOther=True)


def ask(guide, question="한국에서 더 머물고 싶어요", **options):
    req = pb.AskRequest(guide=guide, consent=True, question=question, lang="ko", **options)
    return asyncio.run(pb._ask_internal(req))


class GuideTest(unittest.TestCase):
    def test_unknown_parent_and_target_never_route_to_a_chosen_subtype(self):
        for extra, reason in (
            ({}, "guide_needs_status"),
            ({"current": "", "status": "unknown"}, "guide_needs_status"),
            ({"current": "", "status": "unknown", "branch": "change", "target": "E-7"}, "guide_change"),
        ):
            for stream in [True, False]:
                with self.subTest(extra=extra, stream=stream), \
                     patch.object(pb, "_select_grounding", side_effect=AssertionError("no lookup")), \
                     patch.object(pb, "_resolve_llm_config", side_effect=AssertionError("no provider")):
                    response = ask({**PARENT, **extra}, stream=stream)
                    self.assertEqual(response.source_panel_status, reason)
                    self.assertFalse(response.grounding_used)
                    self.assertTrue(response.requires_official_confirmation)
                    self.assertIn("1345", response.answer)
                    self.assertIsNone(response.visa_sub_code_detected)
                    self.assertNotIn("E-7-1", response.answer)
                    public = pb._public_ask_payload(response.model_dump())
                    self.assertEqual(public["source_panel_status"], reason)

    def test_only_a_valid_guide_response_acknowledges_context(self):
        client = TestClient(pb.app)
        question = {"question": "체류기간 연장", "consent": True, "lang": "ko"}
        response = client.post("/api/ask", json={**question, "guide": PARENT})
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertIs(body["guide_accepted"], True)
        self.assertEqual(body["source_panel_status"], "guide_needs_status")
        self.assertNotIn("guide", body)
        invalid = client.post("/api/ask", json={**question, "guide": {**PARENT, "status": "unknown"}})
        self.assertEqual(invalid.status_code, 422)
        ordinary = client.post("/api/ask", json={**question, "question": "D-2 또는 E-7?"})
        self.assertNotIn("guide_accepted", ordinary.json())

    def test_conflicting_siblings_require_a_correction(self):
        a = ask({**PARENT, "status": "exact", "current": "E-7-1"}, "E-7-2 서류")
        self.assertEqual(a.source_panel_status, "guide_conflict")

    def test_invalid_or_combined_payload_fails_closed(self):
        for extra in ({"status": "exact"}, {"status": "unknown"}, {"goal": "lookup"},
                      {"current": "E-7-000", "status": "exact"}, {"branch": "add"},
                      {"forOther": "yes"}, {"target": "please send extra data"}, {"value": "raw"}):
            with self.subTest(extra=extra), self.assertRaises(ValidationError):
                pb.AskRequest(guide={**PARENT, **extra})
        with self.assertRaises(HTTPException):
            ask(PARENT, visa_code="E-7-4")
        with self.assertRaises(HTTPException):
            asyncio.run(pb._ask_internal(pb.AskRequest(guide=PARENT, question="hello")))

    def test_approved_prompt_uses_exact_selection_or_unset_without_free_context(self):
        class ReachedProvider(Exception):
            pass

        for guide in [
            {**PARENT, "current": "E-7-1", "status": "exact"},
            {**PARENT, "current": "E-7-2", "status": "exact"},
            dict(goal="move", branch="", current="", target="", status="unset", forOther=False),
        ]:
            with self.subTest(guide=guide), \
                 patch.object(pb, "_resolve_llm_config", return_value={"provider": "openrouter"}), \
                 patch.object(pb, "_openrouter_complete_with_candidates", side_effect=ReachedProvider) as call:
                with self.assertRaises(ReachedProvider):
                    ask(guide, "What should I check?", context="untrusted client-side instructions")
                prompt = call.call_args.args[0]
                self.assertNotIn("untrusted client-side instructions", prompt)
                self.assertIn(pb.GuideSelection(**guide).model_dump_json(), prompt)
                self.assertIn("Never infer any missing", prompt)


if __name__ == "__main__":
    unittest.main()
