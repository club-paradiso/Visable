"""Unit tests use no model, local audio, network or GPU."""
import json
from subprocess import TimeoutExpired

import pytest

from artemis_research import qat_core
from artemis_service.keypad_fixture import service_for


def test_inference_receives_projected_prompt_and_cannot_fall_back_to_fixture():
    prompts = []

    def malformed(prompt):
        prompts.append(prompt)
        return "not a response", {"ms": 5}

    cases = list(qat_core.text_cases(malformed))
    assert len(cases) == len(prompts) == 6
    assert all(c["route"] == "withhold" and not c["exact"] and not c["cited"] for c in cases)
    for case, prompt in zip(cases, prompts):
        assert prompt.startswith(qat_core.PREFIX) and prompt.endswith("<turn|>\n<|turn>model\n")
        item = json.loads(prompt.removeprefix(qat_core.PREFIX).split("<turn|>")[0])
        assert item["reply_language"] == case["lang"]
        assert not {"answer", "expected", "completion"} & item.keys()
        assert case["calls"] == [{"ms": 5, "strict_json": False}]


def test_generated_price_still_needs_a_supporting_source():
    _, _, bad = service_for("98,000 won", lang="en")
    core, calls, _ = qat_core.fixture(lambda _: (json.dumps(bad), {}), "23,000 won", lang="en")
    result = core.ask_extension("X-8-3", "fee", "en")
    assert result["route"] == "withhold" and not result["citations"]
    assert calls and all(c["strict_json"] and not c["matches_fixture"] for c in calls)


def test_timeout_cannot_release_an_answer_or_echo_a_prompt():
    def timeout(prompt):
        raise TimeoutExpired(prompt, 1)
    core, calls, _ = qat_core.fixture(timeout, "23,000 won", lang="en")
    assert core.ask_extension("X-8-3", "fee", "en")["route"] == "withhold"
    assert calls == [{"error": "TimeoutExpired"}]


def test_prefix_cache_excludes_conversation():
    with pytest.raises(ValueError, match="static system"):
        qat_core.predict(None, None, None, qat_core.PREFIX + "user", prefill=True)
