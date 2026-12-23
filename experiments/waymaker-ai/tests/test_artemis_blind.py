import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from artemis_research import blind


class BlindTests(unittest.TestCase):
    item = dict(submission_id="TEST", target_visa_category="D-2",
                question="Synthetic alpha beta gamma delta?", user_context={"language": "en"})

    def test_leaked_keys_and_private_content_are_not_logged(self):
        for extra in [dict(expected="hidden"), dict(user_context={"language": "en", "nested": {"key": 1}}),
                      dict(question="private example ０１０-１１１１-２２２２"),
                      dict(question="placeholder\u200b text"), dict(submission_id="")]:
            with self.assertRaises(ValueError) as err:
                blind.projection([dict(self.item, **extra)])
            self.assertNotIn("hidden", str(err.exception))
        with self.assertRaises(ValueError):
            json.loads('{"question":"x","question":"y"}', object_pairs_hook=blind.unique_object)
        with self.assertRaises(ValueError):
            blind.projection([self.item, self.item])

    def test_answer_hint_delimiters(self):
        leaked = ["answer: x", "answer = x", "answer - x", "(answer) x", "answer is x",
                  "answer_key: x", "answer-key: x", "정답: x", "정답은 x", "정답 - x",
                  "모범 답안 - x", "đáp án: x", "đáp án là x", "gold_label: x",
                  "expected_answer = x", "answer\nx"]
        for text in leaked:
            self.assertTrue(blind.KEY_HINT.search(text), text)
        # A bare mention of an answer is not a leaked key.
        for text in ["What answer should I expect for D-2?", "Please answer my question",
                      "정답을 알려 주세요", "answers: several"]:
            self.assertFalse(blind.KEY_HINT.search(text), text)
        row = dict(self.item, question="Synthetic alpha beta gamma? answer - hidden")
        out = blind.screen([row], {"train": ["Synthetic unrelated material"]})
        self.assertEqual(out["overlaps"]["answer_key_hint"], 1)
        self.assertNotIn("hidden", json.dumps(out))

    def test_signature_parses_every_accepted_category_shape(self):
        # projection() accepts an alphanumeric suffix; signature() must see
        # the same code instead of dropping it from the same-code check.
        self.assertEqual(blind.signature("extend E-7-1K"), (("e-7-1k",), ("extension",)))
        self.assertEqual(blind.signature("extend D-02"), blind.signature("extend D-2"))
        self.assertEqual(blind.signature("extend D-2-01"), blind.signature("extend D-2-1"))
        self.assertNotEqual(blind.signature("extend D-2-1"), blind.signature("extend D-2-2"))

    def test_main_type_error_is_not_logged(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "projection.json"
            path.write_text(json.dumps([self.item]), encoding="utf-8")
            stderr = io.StringIO()
            with mock.patch.object(blind, "screen", side_effect=TypeError("hidden detail")), \
                    mock.patch("sys.argv", ["blind", str(path)]), \
                    contextlib.redirect_stderr(stderr), self.assertRaises(SystemExit) as err:
                blind.main()
        self.assertEqual(err.exception.code, 2)
        self.assertNotIn("hidden detail", stderr.getvalue())

    def test_detect_copies_and_near_matches(self):
        data = [self.item, dict(self.item, submission_id="NEXT", question="Synthetic alpha beta gamma epsilon")]
        out = blind.screen(data, {"train": ["Ｓynthetic ALPHA beta gamma delta."]})
        self.assertEqual(out["flagged"], 2)
        self.assertEqual(out["overlaps"]["within_batch_pairs"], 1)
        self.assertFalse(out["ready_for_external_review"])
        self.assertNotIn("beta", json.dumps(out))

    def test_real_corpus_and_fail_closed(self):
        ref = blind.corpus()
        for bad in ({}, {"empty": []}, {"blank": [""]}):
            with self.assertRaises(ValueError):
                blind.screen([self.item], bad)
        r = blind.screen([dict(self.item, question=ref["train"][0])], ref)
        self.assertEqual(r["overlaps"]["train"], 1)
        self.assertEqual(sum(r["coverage"].values()), 710)
        self.assertIsNone(r["official_accuracy"])

    def test_complete_disjoint_batch_is_never_independence(self):
        data = [dict(self.item, submission_id=f"FIX{i}", question=f"Alpha{i} beta{i} gamma{i} question")
                for i in range(100)]
        r = blind.screen(data, {"train": ["Synthetic unrelated material"]})
        self.assertTrue(r["ready_for_external_review"])
        self.assertFalse(r["clean_room_verified"])
        self.assertFalse(r["independent"])
