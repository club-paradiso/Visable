"""Optional cross-branch PCMU/PCMA replay. No hardware, PBX or live LLM.

Use a disposable Linux host. The Voice checkout is trusted executable code.
By default a ScriptedASR returns a fixed synthetic question, regardless of the waveform.
With --keypad and --asr-model, transcribe the received RTP audio locally,
then start over via explicit DTMF regardless of recognition or language.
Media integrity, confirmation and actual TTS are checked independently.
"""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import sys
import tempfile
import threading
from unittest.mock import patch

from . import voice_replay as vr


# Short, disclosed development examples with an identifier confirmation step.
EXAMPLES = {"ko": "A12-38", "en": "A12-01", "vi": "A12-71"}


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def media_request(ep, sip, fn, *args, **kwargs):
    # PJSIP has no worker thread in this local test. Keep processing packets
    # during HTTP and TTS, or the next clip can start with a backlog.
    with ThreadPoolExecutor(max_workers=1) as pool:
        job = pool.submit(fn, *args, **kwargs)
        sip.pump(ep, 65, job.done)
        return job.result()


def keypad_call(ep, sip, caller, peer, source, dest, reply, outgoing, lang, pilot, fixture):
    """Transmit each prompt via RTP, use only received DTMF as input."""
    import time
    calls, expected, topic = fixture
    path = "/keypad/" + lang
    scores = {}

    def hear(label):
        try:
            scores[label] = sip.exchange(ep, dest, source, reply, outgoing)
        except ValueError as exc:
            raise ValueError(f"{lang} {caller.getStreamInfo(0).codecName} {label}: {exc}") from exc

    def press(digit):
        before = peer.digit
        caller.dialDtmf(digit)
        sip.pump(ep, 3, lambda: peer.digit == before + digit)
        # Let the telephone-event end before playing the next prompt.
        sip.pump(ep, .25)
        return peer.digit[-1]

    require(press("0") == "0", "No keypad entry")
    _, ticket = media_request(ep, sip, sip.agi.fetch, path, reply)
    require(ticket, "No menu")
    hear("menu")
    choice = press("1")
    media_request(ep, sip, sip.agi.fetch, "/prompt/" + lang + "/extension_menu", reply)
    hear("topic")
    choice += press("1" if topic == "fee" else "2")
    body = choice.encode("ascii")
    proof, _ = media_request(ep, sip, sip.agi.fetch, path, reply, body, menu_token=ticket)
    require(proof and not calls, "Missing readback or early answer")
    hear("readback")
    require(press("1") == "1", "Not confirmed")
    started = time.monotonic()
    again, _ = media_request(ep, sip, sip.agi.fetch, path, reply, body, menu_token=ticket, proof=proof)
    elapsed = round(1000 * (time.monotonic() - started))
    require(not again and len(calls) == 1 and pilot.health()["counters"].get("released") == 1,
            "Missing release")
    require(media_request(ep, sip, sip.voice.synth, lang, expected["answer"]) == reply.read_bytes(), "Unexpected speech")
    hear("answer")
    return dict(lang=lang, codec=caller.getStreamInfo(0).codecName,
                keypad=peer.digit, confirmed_to_wav_ms=elapsed, **scores)


def call(ep, account, uri, root, digit, lang, *, cases, calls, sip, topic=None, asr=None, fixture_factory=None):
    voice, agi = sip.voice, sip.agi
    question, inbound, reply, outgoing = [root / (n + ".wav") for n in ("q", "in", "r", "out")]
    if cases is None:
        from .keypad_fixture import service_for
        price = {"en": "23,000 won", "ko": "23,000원", "vi": "23.000 won"}[lang]
        factory = service_for if fixture_factory is None else fixture_factory
        core, requests, expected = factory(price, lang=lang, documents=topic == "documents")
        pilot = voice.Pilot(asr=asr if asr is not None else object(), core=core, detect=asr is not None)
        if asr is not None:
            from artemis_research.recovery_call import QUESTIONS
            question.write_bytes(voice.synth(lang, QUESTIONS[lang][int(topic == "documents")]))
    else:
        case = cases[EXAMPLES[lang]]
        require(case["expected"]["expected_language"] == lang, "Fixture language")
        metrics = Counter()
        core = vr.recorded_engine(case, calls, metrics)
        pilot = voice.Pilot(asr=vr.ScriptedASR(case["question"]), core=core)
        question.write_bytes(voice.synth(lang, case["question"]))
    key = secrets.token_hex(32)
    host = sip.HOST
    with ThreadingHTTPServer((host, 0), voice.handler(pilot, key)) as server, \
         patch.dict(os.environ, ARTEMIS_VOICE_TOKEN=key, no_proxy=host), \
         patch.object(agi, "SERVER", f"http://{host}:{server.server_port}"):
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        caller = sip.Leg(account)
        try:
            params = sip.pj.CallOpParam(True)
            params.opt.videoCount = 0
            caller.makeCall(uri, params)
            account.expected = caller.getInfo().callIdString
            sip.pump(ep, 5, lambda: account.incoming and account.incoming.hasMedia()
                     and caller.hasMedia() and caller.getInfo().state == sip.pj.PJSIP_INV_STATE_CONFIRMED)
            peer = account.incoming
            caller.dialDtmf(digit)
            sip.pump(ep, 3, lambda: peer.digit == digit)
            source, dest = caller.getAudioMedia(-1), peer.getAudioMedia(-1)
            # Keep jitter buffers draining while the HTTP client is busy.
            # sip.run explicitly sets a null audio device, never a physical speaker.
            discard = ep.audDevManager().getPlaybackDevMedia()
            source.startTransmit(discard)
            dest.startTransmit(discard)
            # Keep the media clock active during gaps between prompts. The
            # synthetic caller and AGI client have no continuous microphone.
            quiet = root / "silence.wav"
            quiet.write_bytes(voice.wav_bytes(bytes(16000)))
            silence = sip.pj.AudioMediaPlayer()
            silence.createPlayer(str(quiet))
            silence.startTransmit(source)
            silence.startTransmit(dest)
            sip.pump(ep, 1)
            if cases is None:
                first = {}
                if asr is not None:
                    up = sip.exchange(ep, source, dest, question, inbound)
                    media_request(ep, sip, agi.fetch, "/turn/" + lang, reply, inbound.read_bytes())
                    counters = pilot.health()["counters"]
                    require(not requests and not counters.get("released") and not counters.get("errors")
                            and counters.get("requests") == 1, "ASR bypassed confirmation or failed")
                    first = dict(input_correlation=up, prompt_correlation=sip.exchange(
                        ep, dest, source, reply, outgoing),
                        language_uncertain=counters.get("language_uncertain", 0),
                        keypad_offered=counters.get("keypad_offered", 0))
                result = keypad_call(ep, sip, caller, peer, source, dest, reply, outgoing,
                                     agi.LANGS[peer.digit], pilot, (requests, expected, topic))
                return {**first, **result}
            up = sip.exchange(ep, source, dest, question, inbound)
            path = "/turn/" + agi.LANGS[peer.digit]
            blob = inbound.read_bytes()
            proof, _ = media_request(ep, sip, agi.fetch, path, reply, blob)
            require(proof and core.delivered is None, "Missing readback or early answer")
            back = sip.exchange(ep, dest, source, reply, outgoing)
            caller.dialDtmf("1")
            sip.pump(ep, 3, lambda: peer.digit == digit + "1")
            again, _ = media_request(ep, sip, agi.fetch, path, reply, blob, proof=proof)
            require(not metrics["unmatched_calls"] and metrics["matched_calls"], "Unmatched archive")
            require(not again and pilot.health()["counters"].get("released") == 1, "Missing release")
            result = core.delivered
            require(vr.check_delivery(case, result, result["answer"])["outcome"] == "pass", "Delivery grade")
            require(media_request(ep, sip, voice.synth, lang, result["answer"]) == reply.read_bytes(), "Unexpected speech")
            down = sip.exchange(ep, dest, source, reply, outgoing)
            return dict(lang=lang, codec=caller.getStreamInfo(0).codecName,
                        keypad=peer.digit, question=up, readback=back, answer=down)
        finally:
            account.expected = None
            if caller.isActive():
                caller.hangup(sip.pj.CallOpParam())
                sip.pump(ep, 3, lambda: not caller.isActive() and
                         (not account.incoming or not account.incoming.isActive()))
            account.incoming = None
            server.shutdown()
            thread.join()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--voice-dir", type=Path, required=True)
    parser.add_argument("--keypad", choices=("fee", "documents"), help="Fixed menu answer, no answer model")
    parser.add_argument("--asr-model", type=Path, help="Optional local first-turn ASR before keypad reset")
    args = parser.parse_args()
    if args.asr_model and not args.keypad:
        parser.error("local ASR requires explicit keypad restart")
    folder = args.voice_dir.resolve(strict=True)
    if not all((folder / f).is_file() for f in ("voice.py", "agi.py", "sip_loopback.py")):
        parser.error("Provide the trusted Voice source directory")
    sys.path.insert(0, str(folder))
    import sip_loopback as sip
    if args.keypad:
        asr = sip.voice.local_recognizer(args.asr_model) if args.asr_model else None
        exercise = partial(call, cases=None, calls=None, sip=sip, topic=args.keypad, asr=asr)
    else:
        cases, calls = vr.archived("m015_seed42")
        exercise = partial(call, cases={c["id"]: c for c in cases}, calls=calls, sip=sip)
    # Keep the SIP helper's original local-only addressing, codec and audio checks.
    with tempfile.TemporaryDirectory(dir="/dev/shm") as scratch, patch.object(sip, "call", exercise):
        results = sip.run(Path(scratch))
    expected = {(lang, codec) for lang in EXAMPLES for codec in ("PCMU", "PCMA")}
    require(len(results) == 6 and {(r["lang"], r["codec"]) for r in results} == expected,
            "Incomplete SIP matrix")
    print(json.dumps({"local_asr": bool(args.asr_model), "live_generation": False, "scope": "synthetic_keypad_" + args.keypad if args.keypad else "synthetic_sip_replay", "results": results}))


if __name__ == "__main__":
    main()
