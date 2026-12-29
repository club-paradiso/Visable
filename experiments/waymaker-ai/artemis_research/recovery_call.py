"""M024. Synthetic first turn through real local ASR, explicitly restart by keypad.

No PSTN, live model or caller. Core uses a fictional registry and a fixed generator.
Only aggregate counts are emitted. Each run uses a temporary local HTTP server.
"""
import argparse
from collections import Counter
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import sys
from tempfile import TemporaryDirectory
from threading import Thread
from unittest.mock import patch

from artemis_service.keypad_fixture import service_for

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "artemis_voice"))
import agi
import keypad
import phone_bench
import voice


# The initial synthetic request and the manually selected code refer to the
# same fictional status. No recognized word selects an item or confirms it.
QUESTIONS = {
    "ko": ("엑스 팔 삼 연장 수수료가 얼마인가요?", "엑스 팔 삼 연장 서류를 알려 주세요."),
    "en": ("How much is an X eight three extension?", "What documents do I need to extend X eight three?"),
    "vi": ("Lệ phí gia hạn X tám ba là bao nhiêu?", "Gia hạn X tám ba cần giấy tờ gì?"),
}
PRICES = {"ko": "23,000원", "en": "23,000 won", "vi": "23.000 won"}


def check(ok, reason):
    if not ok:
        raise ValueError(reason)


def exchange(pilot, lang, clip, topic, calls, expected, output):
    def counters():
        return Counter(pilot.health()["counters"])
    prompt, follow = agi.fetch("/turn/" + lang, output, clip)
    counts = counters()
    check(not calls and not counts["released"] and not counts["errors"] and counts["requests"] == 1,
          "unexpected first-turn answer or error")
    outcome = ("confirmation" if prompt else "clarification" if follow else
               "keypad_offered" if counts["keypad_offered"] else "held")
    if outcome == "keypad_offered":
        kind = "repeat" if counts["repeat"] else "withhold"
        check(output.read_bytes() == pilot.speech(lang, voice.MESSAGES[lang][kind] + " " + keypad.COPY[lang][0]),
              "spoken keypad hint mismatch")
    # Abandon the first question. The synthetic caller independently presses
    # zero, chooses item one and a topic, then explicitly confirms the readback.
    path = "/keypad/" + lang
    check(keypad.available(pilot) == ("X-8-3",), "unexpected menu")
    _, menu = agi.fetch(path, output)
    check(menu, "menu unavailable")
    body, other = (b"11", b"12") if topic == "fee" else (b"12", b"11")
    proof, _ = agi.fetch(path, output, body, menu_token=menu)
    check(proof and not calls, "missing readback or early answer")
    text = keypad.COPY[lang][5].format(code=keypad.spoken("X-8-3", lang),
                                      topic=keypad.COPY[lang][4][int(topic == "documents")])
    check(output.read_bytes() == pilot.speech(lang, text), "wrong spoken code or topic")
    def confirm(choice):
        return agi.fetch(path, output, choice, menu_token=menu, proof=proof)
    def withheld():
        return output.read_bytes() == pilot.prompt(lang, "withhold")
    check(not any(confirm(other)) and not calls and withheld(), "confirmation transferred to other topic")
    check(not any(confirm(body)) and len(calls) == 1 and counters()["released"] == 1
          and output.read_bytes() == pilot.speech(lang, expected["answer"]), "incorrect confirmed answer")
    check(not any(confirm(body)) and len(calls) == 1 and counters()["released"] == 1
          and not counters()["errors"] and withheld(), "reused confirmation")
    return outcome


def trial(asr, lang, codec, topic, speech=voice.synth, channel=phone_bench.phone):
    documents = topic == "documents"
    core, calls, expected = service_for(PRICES[lang], lang=lang, documents=documents)
    pilot = voice.Pilot(asr=asr, core=core, speech=speech)
    clip = channel(speech(lang, QUESTIONS[lang][int(documents)]), codec)
    token = secrets.token_hex(32)
    host = "127.0.0.1"
    with TemporaryDirectory() as tmp, ThreadingHTTPServer((host, 0), voice.handler(pilot, token)) as server, \
            patch.dict(os.environ, ARTEMIS_VOICE_TOKEN=token, no_proxy=host), \
            patch.object(agi, "SERVER", f"http://{host}:{server.server_port}"):
        worker = Thread(target=server.serve_forever, args=(0.05,), daemon=True)
        worker.start()
        try:
            return exchange(pilot, lang, clip, topic, calls, expected, Path(tmp) / "reply.wav")
        finally:
            server.shutdown()
            worker.join()


def run(asr):
    outcomes = Counter(trial(asr, lang, codec, topic) for lang in QUESTIONS
                       for codec in ("mulaw", "alaw") for topic in ("fee", "documents"))
    total = sum(outcomes.values())
    check(total == 12, "incomplete matrix")
    return dict(scope="synthetic_http_keypad_restart", caller=False, model_generation=False,
                first_turn=dict(outcomes), confirmed_answers=total, topic_swaps_denied=total,
                replays_denied=total)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--asr-model", type=Path, required=True, help="Local faster-whisper model directory")
    args = parser.parse_args()
    print(json.dumps(run(voice.local_recognizer(args.asr_model)), sort_keys=True))
