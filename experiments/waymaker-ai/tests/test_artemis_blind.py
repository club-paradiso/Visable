import json
import unittest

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
