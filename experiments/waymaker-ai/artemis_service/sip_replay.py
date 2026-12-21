"""Optional cross-branch PCMU/PCMA replay. No hardware, PBX or live ASR/LLM.

Use a disposable Linux host. The Voice checkout is trusted executable code.
A ScriptedASR returns a fixed synthetic question, regardless of the waveform.
Media integrity, confirmation and actual TTS are checked independently.
"""
import argparse
from collections import Counter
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


def call(ep, account, uri, root, digit, lang, *, cases, calls, sip):
    voice, agi = sip.voice, sip.agi
    case = cases[EXAMPLES[lang]]
    require(case["expected"]["expected_language"] == lang, "Fixture language")
    metrics = Counter()
    core = vr.recorded_engine(case, calls, metrics)
    pilot = voice.Pilot(asr=vr.ScriptedASR(case["question"]), core=core)
    question, inbound, reply, outgoing = [root / (n + ".wav") for n in ("q", "in", "r", "out")]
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
            up = sip.exchange(ep, source, dest, question, inbound)
            path = "/turn/" + agi.LANGS[peer.digit]
            blob = inbound.read_bytes()
            proof, _ = agi.fetch(path, reply, blob)
            require(proof and core.delivered is None, "Missing readback or early answer")
            back = sip.exchange(ep, dest, source, reply, outgoing)
            caller.dialDtmf("1")
            sip.pump(ep, 3, lambda: peer.digit == digit + "1")
            again, _ = agi.fetch(path, reply, blob, proof=proof)
            require(not metrics["unmatched_calls"] and metrics["matched_calls"], "Unmatched archive")
            require(not again and pilot.health()["counters"].get("released") == 1, "Missing release")
            result = core.delivered
            require(vr.check_delivery(case, result, result["answer"])["outcome"] == "pass", "Delivery grade")
            require(voice.synth(lang, result["answer"]) == reply.read_bytes(), "Unexpected speech")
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
    args = parser.parse_args()
    folder = args.voice_dir.resolve(strict=True)
    if not all((folder / f).is_file() for f in ("voice.py", "agi.py", "sip_loopback.py")):
        parser.error("Provide the trusted Voice source directory")
    sys.path.insert(0, str(folder))
    import sip_loopback as sip
    cases, calls = vr.archived("m015_seed42")
    exercise = partial(call, cases={c["id"]: c for c in cases}, calls=calls, sip=sip)
    # Keep the SIP helper's original local-only addressing, codec and audio checks.
    with tempfile.TemporaryDirectory(dir="/dev/shm") as scratch, patch.object(sip, "call", exercise):
        results = sip.run(Path(scratch))
    expected = {(lang, codec) for lang in EXAMPLES for codec in ("PCMU", "PCMA")}
    require(len(results) == 6 and {(r["lang"], r["codec"]) for r in results} == expected,
            "Incomplete SIP matrix")
    print(json.dumps({"scope": "synthetic_sip_replay", "results": results}))


if __name__ == "__main__":
    main()
