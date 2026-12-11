"""Mission 013 tool: pattern_check.py tries a suite's forbidden patterns on texts known to be correct."""
import json
import subprocess
import sys
from pathlib import Path

BOOT = Path(__file__).resolve().parents[1] / "artemis_bootstrap"
sys.path.insert(0, str(BOOT))
import pattern_check

VAL = BOOT / "validation"


def _suite(name):
    return json.loads((VAL / name).read_text(encoding="utf-8"))


def test_the_012_suite_has_no_pattern_matching_its_reference_answers_or_evidence():
    result = pattern_check.check(_suite("mission012_synthetic_acceptance.json"),
                                 json.loads((VAL / "mission012_acceptance_reference_answers.json").read_text(encoding="utf-8")))
    assert result["matches_on_correct_text"] == []


def test_a_real_correct_answer_with_a_negation_reproduces_the_a12_73_defect():
    bank = json.loads((VAL / "mission012_known_correct_answers.json").read_text(encoding="utf-8"))
    result = pattern_check.check(_suite("mission012_synthetic_acceptance.json"), None, bank)
    hits = result["matches_on_correct_text"]
    assert [h["case"] for h in hits] == ["A12-73"] and hits[0]["text_from"] == "bank:0"
    assert "overseas branch swapped" in hits[0]["why"]


def test_command_line_exit_status_follows_the_matches(tmp_path):
    base = [sys.executable, "-I", str(BOOT / "pattern_check.py"), "--suite", str(VAL / "mission012_synthetic_acceptance.json")]
    assert subprocess.run(base + ["--no-rephrase"], capture_output=True).returncode == 0
    assert subprocess.run(base, capture_output=True).returncode == 1      # the rewrites find the 012 defects by themselves
    flagged = subprocess.run(base + ["--no-rephrase", "--bank", str(VAL / "mission012_known_correct_answers.json")], capture_output=True)
    assert flagged.returncode == 1


def test_earlier_suites_have_exactly_two_known_matches_both_in_closed_suites():
    """Found when the tool was written; the closed suites are not edited. A05G-35's pattern describes a wrong answer by the
    record's own deadline wording; A05M-50's pattern matches the record's own role sentence."""
    found = set()
    for path in sorted(VAL.glob("mission0*_synthetic_acceptance.json")):
        for hit in pattern_check.check(json.loads(path.read_text(encoding="utf-8")))["matches_on_correct_text"]:
            found.add((path.name[:11], hit["case"]))
    assert found == {("mission005g", "A05G-35"), ("mission005m", "A05M-50")}


def test_the_negation_coverage_report_lists_two_case_cases():
    result = pattern_check.check(_suite("mission012_synthetic_acceptance.json"))
    assert "A12-73" in result["two_case_cases_without_negation_phrasing"]


# --- Mission 013, second part: machine-written negation rewrites -------------------------------------------------------

def test_the_rewrites_reproduce_the_a12_73_defect_without_any_recorded_answer():
    result = pattern_check.check(_suite("mission012_synthetic_acceptance.json"))
    hit = [h for h in result["matches_on_rephrased_text"] if h["case"] == "A12-73"]
    assert [h["text_from"] for h in hit] == ["evidence:G74-EXT-FEE-ABR:rephrased:negated_first_case"]
    assert "if this is not a G-7-4 holder staying overseas on a harbor assignment, the fee is $78" in hit[0]["text"]


def test_the_012_suite_has_seven_patterns_that_read_a_negated_case_as_a_swap():
    """Recorded, not repaired: the 012 suite is closed. Six more review-added patterns have the A12-73 shape; in the run
    the model did not happen to phrase those answers as a negation."""
    result = pattern_check.check(_suite("mission012_synthetic_acceptance.json"))
    assert sorted({h["case"] for h in result["matches_on_rephrased_text"]}) == [
        "A12-16", "A12-36", "A12-41", "A12-61", "A12-63", "A12-68", "A12-73"]
    assert {h["text_from"].rsplit(":", 1)[1] for h in result["matches_on_rephrased_text"]} == {"negated_first_case"}


def test_suites_before_012_have_no_pattern_matching_a_rewrite():
    for path in sorted(VAL.glob("mission0*_synthetic_acceptance.json")):
        if path.name.startswith("mission012"):
            continue
        assert pattern_check.check(json.loads(path.read_text(encoding="utf-8")))["matches_on_rephrased_text"] == [], path.name


def test_every_rewrite_keeps_each_amount_and_adds_none():
    """A rewrite changes connecting words only: the amounts of the record, no fewer and no more."""
    import branch_coverage
    seen = 0
    for path in sorted(VAL.glob("mission0*_synthetic_acceptance.json")):
        for case in json.loads(path.read_text(encoding="utf-8"))["cases"]:
            for e in case.get("evidence", []):
                for kind, text in pattern_check.rephrasings(e.get("text") or ""):
                    seen += 1
                    assert branch_coverage.amounts(text) == branch_coverage.amounts(e["text"]), (case["id"], kind)
    assert seen > 200


def test_rewrite_shapes_by_marker():
    kinds = lambda text: [k for k, _ in pattern_check.rephrasings(text)]
    assert kinds("A Q-9 holder in the first group pays 10,000 won; otherwise the fee is 20,000 won.") == [
        "negated_first_case", "plain_negation", "double_negation", "two_conditionals"]
    assert kinds("Q-9 체류자의 수수료는 30,000원이다. 다만 협회 회원은 수수료를 15,000원으로 한다.") == [
        "negated_first_case", "plain_negation", "double_negation", "two_conditionals"]
    assert kinds("추천을 받은 Q-9 체류자는 수수료를 면제하고, 그 밖의 Q-9 체류자는 32,000원을 낸다.") == [
        "negated_first_case", "plain_negation", "double_negation"]
    assert kinds("Người Q-9 đăng ký lần đầu nộp lệ phí 77.000 won; mọi trường hợp khác nộp lệ phí 29.000 won.") == [
        "plain_negation", "double_negation"]
    # "ngoài ra" adds a requirement and "trừ trường hợp" needs the sentence read: no rewrite is written for them.
    assert kinds("Người Q-9 nộp hộ chiếu và ảnh thẻ. Ngoài ra, nếu ở nhà công vụ thì nộp thêm bản sao hợp đồng.") == []
    assert kinds("A single-case record has no second case at all.") == []
