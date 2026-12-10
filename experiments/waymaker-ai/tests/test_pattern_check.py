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
    assert subprocess.run(base, capture_output=True).returncode == 0
    flagged = subprocess.run(base + ["--bank", str(VAL / "mission012_known_correct_answers.json")], capture_output=True)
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
