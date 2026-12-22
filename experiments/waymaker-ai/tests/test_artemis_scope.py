import unittest

from artemis_service import legal_claims, references


class ScopeTests(unittest.TestCase):
    def test_no_actor_or_object_swap(self):
        for source, change in [
            ("Adults must report an address.", "Children must report an address."),
            ("Students must report an address.", "Students must report a workplace."),
            ("Employees must submit the form.", "Employers must submit the form."),
            ("Applicants must report their address.", "Applicants must report their address regardless of age."),
            ("미성년자는 주소를 신고하여야 한다.", "성년자는 주소를 신고하여야 한다."),
            ("고용주는 주소를 신고하여야 한다.", "보호자는 주소를 신고하여야 한다."),
            ("Sinh viên phải khai báo địa chỉ.", "Sinh viên phải khai báo nơi làm việc."),
            ("Sinh viên phải khai báo địa chỉ.", "Cha mẹ phải khai báo địa chỉ."),
        ]:
            with self.subTest(answer=change):
                self.assertFalse(legal_claims.compatible(change, [dict(text=source)]))

    def test_exchanging_two_participants_keeps_the_words_but_changes_the_duty(self):
        for source, swapped in [
            ("Employers must notify students.", "Students must notify employers."),
            ("Students must notify siblings.", "Siblings must notify students."),
            ("Applicants must report their address.", "Employees must report their address."),
            ("고용주는 학생에게 신고하여야 한다.", "학생은 고용주에게 신고하여야 한다."),
            ("Sinh viên phải khai báo cho nhân viên.", "Nhân viên phải khai báo cho sinh viên."),
        ]:
            with self.subTest(source=source):
                self.assertTrue(legal_claims.compatible(source, [dict(text=source)]))
                self.assertFalse(legal_claims.compatible(swapped, [dict(text=source)]))

    def test_qualifier_and_location_preserved(self):
        doc = dict(text="기간과 관계없이 근로를 할 수 없다.")
        self.assertTrue(legal_claims.compatible("기간과 관계없이 근로를 할 수 없습니다.", [doc]))
        self.assertTrue(legal_claims.compatible("아니요, 기간과 관계없이 근로를 할 수 없습니다.", [doc]))
        self.assertFalse(legal_claims.compatible("아니요, 기간과 관계없이 근로를 할 수 있습니다.",
                                                 [dict(text="기간과 관계없이 근로를 할 수 있다.")]))
        for altered in ("기간과 관계없이 근로를 할 수 있습니다.", "근로를 할 수 없습니다.",
                        "국적과 관계없이 근로를 할 수 없습니다."):
            self.assertFalse(legal_claims.compatible(altered, [doc]))
        self.assertTrue(legal_claims.compatible("Applicants must report their address.",
                                               [dict(text="신청인은 주소를 신고하여야 한다.")]))

    def test_bracketed_title_cannot_hide_another_status(self):
        ref = references.Reference("src", "X-8 handbook", "X-8", "X-8-3")
        def render(text, q="Where to apply?"):
            return references.format_release(dict(answer=text, citations=["src"]), "en",
                                             q, {"X-8-3"}, set(), [ref])
        text = "According to [X-8 handbook], X-8-3 holders apply here."
        self.assertEqual(render(text)["answer"], "According to the cited guide, X-8-3 holders apply here.")
        self.assertIsNone(render(text, "Which handbook covers this?"))
        for altered in (text.replace("]", "」"), text + " See X-8.", text.replace("X-8-3", "X-8-1"),
                        text.replace("handbook", "manual"), text.replace("handbook", "handbook only")):
            self.assertIsNone(render(altered))


class ScopedValuesTests(unittest.TestCase):
    def test_cannot_swap_charges_or_durations_across_statuses(self):
        for lang, a, b in [("ko", "수수료는 5,000원", "수수료는 9,000원"),
                           ("en", "fee is 5,000 won", "fee is 9,000 won"),
                           ("vi", "lệ phí 5.000 won", "lệ phí 9.000 won"),
                           ("en", "processing takes 3 days", "processing takes 9 days")]:
            body = f"D-2-1 {a}. D-2-2 {b}."
            self.assertTrue(legal_claims.scoped_values("D-2-1 " + a, [body], lang))
            self.assertFalse(legal_claims.scoped_values("D-2-1 " + b, [body], lang))
            self.assertFalse(legal_claims.scoped_values("D-2 " + a, [body], lang))

    def test_legal_locator_requires_support(self):
        for cited in ["Article 27", "제27조", "Điều 27", "대법원 2024두1234"]:
            self.assertFalse(legal_claims.scoped_values(cited, ["27 days, 2024, 1234"], "en"))
            self.assertTrue(legal_claims.scoped_values(cited, [cited], "en"))

    def test_registry_title_and_explicit_exception(self):
        source = "[D-2 manual] D-2-1 pays 5,000 won, except for D-2-2 which pays 9,000 won."
        prefix = "According to the D-2 manual, D-2-1 pays "
        self.assertTrue(legal_claims.scoped_values(prefix+"5,000 won.", [source], "en", ["D-2 manual"]))
        self.assertFalse(legal_claims.scoped_values(prefix+"9,000 won.", [source], "en", ["D-2 manual"]))
