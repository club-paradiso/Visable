"""Optional Linux PBX test. Use trusted local builds on an isolated test host.

Starts a disposable Asterisk with only the sample inbound context. The client
cannot take an external dial target. No real ASR, caller data or live model.
"""
import argparse
from contextlib import ExitStack
import gc
from http.server import ThreadingHTTPServer
import json
import math
import os
from pathlib import Path
import secrets
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time

import numpy as np
import pjsua2 as pj

import sip_loopback as sip
import voice

HERE = Path(__file__).resolve().parent
HOST = "127.0.0.1"
MODULES = """
res_timing_timerfd res_sorcery_memory res_sorcery_astdb res_sorcery_config
res_sorcery_memory_cache res_pjproject res_pjsip res_pjsip_authenticator_digest
res_pjsip_outbound_authenticator_digest res_pjsip_endpoint_identifier_user
res_pjsip_registrar res_pjsip_session res_pjsip_sdp_rtp res_pjsip_nat
res_pjsip_caller_id res_pjsip_dtmf_info res_pjsip_pubsub res_rtp_asterisk
res_speech res_agi codec_ulaw codec_alaw codec_resample format_wav bridge_simple
bridge_native_rtp func_timeout chan_pjsip pbx_config
""".split()


def configure(root, ram, prefix, lib, port, password):
    for name in ("stasis", "ccss", "features", "indications", "acl", "udptl", "pjproject"):
        (root / (name + ".conf")).write_text("; local defaults\n")
    for name in ("documentation", "keys"):
        (root / name).symlink_to(prefix / "share/asterisk" / name)
    (root / "sounds/en").mkdir(parents=True)
    pcm = b"".join(struct.pack("<h", int(7000 * math.sin(2 * math.pi * 650 * i / 8000))) for i in range(1600))
    (root / "sounds/en/beep.wav").write_bytes(voice.wav_bytes(pcm))
    paths = dict(astmoddir=lib / "asterisk/modules", astsbindir=prefix / "sbin", astdbdir=ram,
                 astlogdir=ram, astspooldir=ram, astrundir=ram, astcachedir=ram, astagidir=root,
                 astkeydir=root / "keys", astdatadir=root, astvarlibdir=root, astetcdir=root)
    dirs = "".join(f"{key} => {path}\n" for key, path in paths.items())
    (root / "asterisk.conf").write_text("[directories]\n" + dirs + "[options]\nnofork=yes\nnocolor=yes\n")
    (root / "logger.conf").write_text("[general]\n[logfiles]\nconsole => error\n")
    for name in ("manager", "http", "cdr", "cel"):
        flag = "enabled" if name in ("manager", "http") else "enable"
        (root / (name + ".conf")).write_text(f"[general]\n{flag}=no\n")
    (root / "rtp.conf").write_text("[general]\nrtpstart=23100\nrtpend=23200\nicesupport=no\nstrictrtp=yes\n")
    (root / "extensions.conf").write_bytes((HERE / "extensions.conf.example").read_bytes())
    (root / "modules.conf").write_text("[modules]\nautoload=no\n" + "".join(f"load => {m}.so\n" for m in MODULES))
    auth = (HERE / "pjsip.conf.example").read_text().split("; Provider")[0]
    if auth.count("REPLACE_WITH_LONG_RANDOM_PASSWORD") != 1 or auth.count("type=endpoint\n") != 1:
        raise RuntimeError("Review the changed sample endpoint")
    auth = auth.replace("REPLACE_WITH_LONG_RANDOM_PASSWORD", password).replace(
        "type=endpoint\n", "type=endpoint\nmedia_address=127.0.0.1\nbind_rtp_to_media_address=yes\ntransport=pilot\n")
    (root / "pjsip.conf").write_text(f"[pilot]\ntype=transport\nprotocol=udp\nbind={HOST}:{port}\n" + auth)


def write_wrapper(root, ram, port):
    # Synchronize the synthetic caller with AGI commands. No digits, response
    # bodies, media or AGI arguments go to the temporary event file.
    script = root / "artemis_voice.py"
    script.write_text(f'''#!{sys.executable}
import os
import sys
sys.path.insert(0, {str(HERE)!r})
import agi
agi.SERVER = "http://127.0.0.1:{port}"
send = agi.command

def track(line):
    name = line.split()[0]
    if name == "STREAM":
        name += " " + os.path.basename(line.split()[2])
    with open({str(ram / "progress")!r}, "a") as f:
        print(name, file=f)
    return send(line)

agi.command = track
try:
    agi.run(work_dir={str(ram)!r})
except agi.Hangup:
    pass
''')
    script.chmod(0o700)


def converse(ep, client, ram, lang, pilot, calls, expected):
    audio = client.getAudioMedia(-1)
    audio.startTransmit(ep.audDevManager().getPlaybackDevMedia())
    events = ram / "progress"

    def stage(label, digit, occurrence=1, timeout=15, delay=.8):
        def seen():
            return not client.isActive() or (
                events.exists() and events.read_text().splitlines().count(label) >= occurrence)
        sip.pump(ep, timeout, seen)
        if not client.isActive():
            raise RuntimeError("Disconnected while waiting for " + label)
        sip.pump(ep, delay)
        if digit:
            client.dialDtmf(digit)

    stage("GET", {"ko": "1", "en": "2", "vi": "3"}[lang])
    stage("RECORD", "0", timeout=55, delay=1.3)
    stage("STREAM prompt", "1")
    stage("STREAM prompt", "1", occurrence=2)
    stage("STREAM prompt", None, occurrence=3)
    if calls:
        raise RuntimeError("Early inference")
    stage("WAIT", "1", timeout=24, delay=.4)
    confirmed = time.monotonic()
    stage("STREAM prompt", None, occurrence=4, timeout=30, delay=0)
    elapsed = time.monotonic() - confirmed
    received = ram / "received.wav"
    recorder = pj.AudioMediaRecorder()
    recorder.createRecorder(str(received))
    audio.startTransmit(recorder)
    try:
        stage("RECORD", "*", occurrence=2, timeout=35)
    finally:
        audio.stopTransmit(recorder)
        del recorder
    sip.pump(ep, .2)
    source = ram / "expected.wav"
    source.write_bytes(voice.synth(lang, expected["answer"]))
    a, b = sip.samples(source), sip.samples(received)
    size = len(a) + len(b)
    dot = np.fft.irfft(np.fft.rfft(a, size).conj() * np.fft.rfft(b, size), size).max()
    similarity = float(dot / max(np.linalg.norm(a) * np.linalg.norm(b), 1))
    counters = pilot.health()["counters"]
    if len(calls) != 1 or not similarity >= .70 or counters.get("released") != 1 or counters.get("errors"):
        raise ValueError(f"PBX response check failed, correlation {similarity:.3f}")
    sip.pump(ep, 10, lambda: not client.isActive())
    return dict(correlation=round(similarity, 3), confirm_to_agi_play_ms=round(elapsed * 1000))


def call(port, password, codec, lang, ram, pilot, calls, expected):
    ep = pj.Endpoint()
    ep.libCreate()
    cfg = pj.EpConfig()
    cfg.uaConfig.threadCnt = 0
    cfg.uaConfig.mainThreadOnly = True
    cfg.logConfig.level = cfg.logConfig.consoleLevel = 0
    cfg.medConfig.clockRate = cfg.medConfig.sndClockRate = 8000
    cfg.medConfig.noVad = True
    ep.libInit(cfg)
    account = pj.Account()
    client = None
    try:
        transport = pj.TransportConfig()
        transport.boundAddress = transport.publicAddress = HOST
        transport.port = 0
        ep.transportCreate(pj.PJSIP_TRANSPORT_UDP, transport)
        ep.libStart()
        ep.audDevManager().setNullDev()
        config = pj.AccountConfig()
        user = "artemis-local-test"
        config.idUri = f"sip:{user}@{HOST}"
        config.mediaConfig.transportConfig.boundAddress = config.mediaConfig.transportConfig.publicAddress = HOST
        config.mediaConfig.transportConfig.port = 0
        config.sipConfig.authCreds.append(pj.AuthCredInfo("digest", "*", user, 0, password))
        account.create(config)
        for entry in ep.codecEnum2():
            ep.codecSetPriority(entry.codecId, 200 if entry.codecId.startswith(codec + "/") else 0)
        client = pj.Call(account)
        params = pj.CallOpParam(True)
        params.opt.videoCount = 0
        client.makeCall(f"sip:7000@{HOST}:{port}", params)
        sip.pump(ep, 7, lambda: not client.isActive() or (
            client.hasMedia() and client.getInfo().state == pj.PJSIP_INV_STATE_CONFIRMED))
        if not client.isActive() or client.getStreamInfo(0).codecName != codec:
            raise RuntimeError("Call or codec negotiation failed")
        return converse(ep, client, ram, lang, pilot, calls, expected)
    except Exception as exc:
        # Do not keep SWIG media references alive past ep.libDestroy().
        error = f"{type(exc).__name__} {exc}"
    finally:
        if client is not None and client.isActive():
            client.hangup(pj.CallOpParam())
            sip.pump(ep, .65)
        client = None
        account.shutdown()
        del account
        gc.collect()
        ep.libDestroy()
    raise RuntimeError(error)


def run(prefix, lang, codec, service_for):
    lib = prefix / "lib/x86_64-linux-gnu"
    binary = prefix / "sbin/asterisk"
    if not binary.is_file() or not (lib / "asterisk/modules/chan_pjsip.so").is_file():
        raise ValueError("Expected a trusted Debian amd64 Asterisk prefix")
    with ExitStack() as stack:
        root = Path(stack.enter_context(tempfile.TemporaryDirectory(dir="/tmp")))
        ram = Path(stack.enter_context(tempfile.TemporaryDirectory(dir="/dev/shm")))
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.bind((HOST, 0))
            port = probe.getsockname()[1]
        password, token = secrets.token_hex(24), secrets.token_hex(32)
        configure(root, ram, prefix, lib, port, password)
        price = {"en": "23,000 won", "ko": "23,000원", "vi": "23.000 won"}[lang]
        core, calls, expected = service_for(price, lang=lang)
        pilot = voice.Pilot(asr=object(), core=core)
        server = stack.enter_context(ThreadingHTTPServer((HOST, 0), voice.handler(pilot, token)))
        worker = threading.Thread(target=server.serve_forever, daemon=True)
        worker.start()
        stack.callback(server.shutdown)
        write_wrapper(root, ram, server.server_port)
        env = dict(PATH=os.environ["PATH"], HOME=str(root), LD_LIBRARY_PATH=str(lib),
                   ARTEMIS_VOICE_TOKEN=token, no_proxy=HOST, LANG="C.UTF-8")
        proc = subprocess.Popen([str(binary), "-C", str(root / "asterisk.conf"), "-fn"],
                                cwd=root, env=env, stdin=subprocess.DEVNULL,
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            time.sleep(1.7)
            if proc.poll() is not None:
                raise RuntimeError("Local Asterisk stopped")
            result = call(port, password, codec, lang, ram, pilot, calls, expected)
            if list(ram.glob("call-*")):
                raise RuntimeError("AGI recording directory still present")
            return dict(scope="synthetic_asterisk_7000", lang=lang, codec=codec, **result)
        finally:
            proc.terminate()
            try:
                proc.wait(5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prefix", type=Path, required=True, help="Asterisk /usr tree")
    parser.add_argument("--core-dir", type=Path, required=True, help="Trusted checkout containing artemis_service")
    parser.add_argument("--lang", choices=voice.LANGS, required=True)
    parser.add_argument("--codec", choices=("PCMU", "PCMA"), required=True)
    args = parser.parse_args()
    if os.geteuid() == 0:
        parser.error("Use a disposable unprivileged test account")
    sys.path.insert(0, str(args.core_dir.resolve(strict=True)))
    from artemis_service.keypad_fixture import service_for
    print(json.dumps(run(args.prefix.resolve(strict=True), args.lang, args.codec, service_for)), flush=True)
