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
