"""Optional Linux integration test. Synthetic audio only, no PBX or PSTN.

Use one PJSIP endpoint with two call legs on its ephemeral loopback UDP
transport. Drive the demo HTTP handler through AGI's own audio client.
Nothing in this script registers with a service or takes a dial target.
"""
import gc
from http.server import ThreadingHTTPServer
import json
import os
from pathlib import Path
import secrets
import tempfile
import threading
import time
from unittest.mock import patch
import wave

import numpy as np
import pjsua2 as pj

import agi
import voice

HOST = "127.0.0.1"


class Leg(pj.Call):
    digit = ""

    def onDtmfDigit(self, prm):
        self.digit += prm.digit


class LocalAccount(pj.Account):
    incoming = None
    expected = None

    def onIncomingCall(self, prm):
        leg = Leg(self, prm.callId)
        op = pj.CallOpParam()
        info = leg.getInfo()
        if (not self.expected or info.callIdString != self.expected or self.incoming is not None or
                "<sip:7000@127.0.0.1>" != info.localUri or
                "<sip:7000@127.0.0.1>" != info.remoteUri):
            op.statusCode = 486
        else:
            self.incoming = leg
            op.statusCode = 200
        leg.answer(op)


def pump(endpoint, seconds, condition=None):
    deadline = time.monotonic() + seconds
    while time.monotonic() < deadline:
        endpoint.libHandleEvents(10)
        if condition and condition():
            return
    if condition:
        raise TimeoutError("Loopback condition timed out")


def samples(path):
    voice.validate_wav(path.read_bytes())
    with wave.open(str(path), "rb") as stream:
        return np.frombuffer(stream.readframes(stream.getnframes()), "<i2").astype(float)


def exchange(ep, src, dst, original, path):
    """Check waveform similarity at the strongest lag. Silence is a failure."""
    signal = samples(original)
    player = pj.AudioMediaPlayer()
    recorder = pj.AudioMediaRecorder()
    recorder.createRecorder(str(path))
    player.createPlayer(str(original), pj.PJMEDIA_FILE_NO_LOOP)
    dst.startTransmit(recorder)
    player.startTransmit(src)
    pump(ep, signal.size / 8000 + .4)
    player.stopTransmit(src)
    dst.stopTransmit(recorder)
    del recorder, player
    pump(ep, .12)
    received = samples(path)
    size = signal.size + received.size
    a = np.fft.rfft(signal, size)
    b = np.fft.rfft(received, size)
    dot = np.fft.irfft(a.conj() * b, size).max()
    score = float(dot / max(1, np.linalg.norm(signal) * np.linalg.norm(received)))
    if not score >= .70:
        raise ValueError(f"Low loopback correlation {score:.3f}")
    return round(score, 3)


def call(ep, account, uri, root, digit, lang):
    question, inbound, reply, outbound = [root / (s + ".wav") for s in ("test", "in", "reply", "out")]
    agi.fetch("/prompt/" + lang + "/menu", question)
    agi.fetch("/prompt/" + lang + "/demo", reply)
    expected = reply.read_bytes()
    caller = Leg(account)
    op = pj.CallOpParam(True)
    op.opt.videoCount = 0
    caller.makeCall(uri, op)
    try:
        account.expected = caller.getInfo().callIdString
        pump(ep, 5, lambda: account.incoming and caller.hasMedia() and account.incoming.hasMedia()
             and caller.getInfo().state == pj.PJSIP_INV_STATE_CONFIRMED)
        receiver = account.incoming
        caller.dialDtmf(digit)
        pump(ep, 3, lambda: receiver.digit == digit)
        source, sink = caller.getAudioMedia(-1), receiver.getAudioMedia(-1)
        up = exchange(ep, source, sink, question, inbound)
        agi.fetch("/turn/" + agi.LANGS[receiver.digit], reply, inbound.read_bytes())
        if reply.read_bytes() != expected:
            raise ValueError("Wrong demo response")
        down = exchange(ep, sink, source, reply, outbound)
        return dict(lang=lang, dtmf=receiver.digit, codec=caller.getStreamInfo(0).codecName,
                    input_correlation=up, reply_correlation=down)
    finally:
        account.expected = None
        if caller.isActive():
            caller.hangup(pj.CallOpParam())
            pump(ep, 3, lambda: not caller.isActive() and
                 (not account.incoming or not account.incoming.isActive()))
        account.incoming = None


def run(root):
    ep = pj.Endpoint()
    ep.libCreate()
    cfg = pj.EpConfig()
    # pjsua2-python 2.15 exposes jbDiscardAlgo as an opaque enum.
    # Use its supported config reader for PJMEDIA_JB_DISCARD_NONE (0).
    # Do this before setting properties omitted by serialization.
    doc = pj.JsonDocument()
    doc.writeObject(cfg)
    settings = json.loads(doc.saveString())
    settings["EpConfig"]["MediaConfig"]["jbDiscardAlgo"] = 0
    local = pj.JsonDocument()
    local.loadString(json.dumps(settings))
    local.readObject(cfg)
    # JsonDocument owns PJ pools. Release them before ep.libDestroy().
    del local, doc
    cfg.uaConfig.threadCnt = 0
    cfg.uaConfig.mainThreadOnly = True
    cfg.logConfig.level = cfg.logConfig.consoleLevel = 0
    cfg.medConfig.clockRate = cfg.medConfig.sndClockRate = 8000
    cfg.medConfig.noVad = True
    # The two media legs share a clock on localhost. Adaptive frame discards
    # can splice out speech mid-prompt, shifting the lag of the remaining
    # waveform. Use a fixed six-frame prefetch only for this synthetic link.
    cfg.medConfig.jbInit = cfg.medConfig.jbMinPre = cfg.medConfig.jbMaxPre = 120
    cfg.medConfig.jbMax = 300
    ep.libInit(cfg)
    account = LocalAccount()
    try:
        transport = pj.TransportConfig()
        transport.boundAddress = transport.publicAddress = HOST
        transport.port = 0
        tid = ep.transportCreate(pj.PJSIP_TRANSPORT_UDP, transport)
        address = ep.transportGetInfo(tid).localName
        if not address.startswith(HOST + ":"):
            raise ValueError("Local SIP transport required")
        uri = "sip:7000@" + address
        ep.libStart()
        ep.audDevManager().setNullDev()
        config = pj.AccountConfig()
        config.idUri = uri
        config.mediaConfig.transportConfig.boundAddress = HOST
        config.mediaConfig.transportConfig.publicAddress = HOST
        config.mediaConfig.transportConfig.port = 0
        account.create(config)
        try:
            results = []
            for target in ("PCMU", "PCMA"):
                for codec in ep.codecEnum2():
                    enabled = codec.codecId.startswith(target + "/")
                    ep.codecSetPriority(codec.codecId, 200 if enabled else 0)
                for digit, lang in agi.LANGS.items():
                    result = call(ep, account, uri, root, digit, lang)
                    if result["codec"] != target:
                        raise ValueError("Unexpected codec")
                    results.append(result)
            return results
        except Exception as exc:
            # Release SWIG call objects in exception frames before destroying the endpoint.
            message = f"{type(exc).__name__} {exc}"
        raise RuntimeError(message)
    finally:
        ep.hangupAllCalls()
        pump(ep, .2)
        account.shutdown()
        del account
        gc.collect()
        ep.libDestroy()


if __name__ == "__main__":
    token = secrets.token_hex(32)
    with ThreadingHTTPServer((HOST, 0), voice.handler(voice.Pilot(), token)) as http:
        worker = threading.Thread(target=http.serve_forever, daemon=True)
        worker.start()
        try:
            with tempfile.TemporaryDirectory(dir="/dev/shm") as tmp, \
                 patch.dict(os.environ, ARTEMIS_VOICE_TOKEN=token, no_proxy=HOST), \
                 patch.object(agi, "SERVER", f"http://{HOST}:{http.server_port}"):
                print(json.dumps(run(Path(tmp))), flush=True)
        finally:
            http.shutdown()
            worker.join()
