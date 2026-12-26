import json
import unittest
from artemis_research import visable_live as demo


class LivePreviewTests(unittest.TestCase):
    def test_only_fixed_keys_reach_generation(self):
        for key in (None, {}, ["ko"], ["ko", "fee", "document"], ["ko", ["fee"]],
                    ["en", "place"], ["zh", "both"], ["ko", "D-2 extension fee"]):
            with self.subTest(key=key):
                self.assertIsNone(demo.answer(key, lambda _: self.fail()))

    def test_fee_mismatch_stays_private(self):
        def wrong(_):
            return json.dumps(dict(status="answered", answer="Y-9-1 체류기간 연장 수수료는 93,000원입니다.",
                                   citations=["F1"]), ensure_ascii=False)
        self.assertIsNone(demo.answer(["ko", "fee"], wrong))

    def test_verified_projection(self):
        seen = []
        def infer(item):
            seen.append([d["id"] for d in item["evidence"]])
            return json.dumps(dict(status="answered", answer="Y-9-1 체류기간 연장 수수료는 31,300원입니다.",
                                   citations=["F1"]), ensure_ascii=False)
        record = demo.answer(["ko", "fee"], infer)
        self.assertEqual(seen, [["F1"]])
        self.assertEqual(set(record), {"answer", "citations"})
        self.assertEqual(record["citations"], ["F1"])
