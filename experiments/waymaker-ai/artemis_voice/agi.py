#!/usr/bin/env python3
"""Asterisk AGI: bounded inbound call, DTMF language menu, transient WAVs."""
import os
from pathlib import Path
import re
import signal
import sys
import tempfile
from urllib.request import Request, urlopen

LANGS = {"1": "ko", "2": "en", "3": "vi"}
SERVER = "http://127.0.0.1:8765"
MAX_RESPONSE = 2_000_000

class Hangup(Exception):
    pass

def hangup(*_):
    raise Hangup()

def command(line):
    print(line, flush=True)
    result = sys.stdin.readline()
    match = re.match(r"200 result=(-?\d+)", result)
    if not match or int(match[1]) == -1:
        raise Hangup()
    return match[1]

def fetch(path, target, body=None, *, proof='', continuation='', menu_token=''):
    token = os.environ["ARTEMIS_VOICE_TOKEN"]
    headers = {"Authorization": "Bearer " + token}
    if path.startswith("/turn/"):
        headers["X-Artemis-Phone"] = "agi"
    if proof:
        headers["X-Confirm"] = proof
    if continuation:
        headers["X-Continue"] = continuation
    if menu_token:
        headers["X-Menu"] = menu_token
    if body is not None:
        headers["Content-Type"] = "application/octet-stream" if menu_token else "audio/wav"
    with urlopen(Request(SERVER + path, data=body, headers=headers), timeout=60) as response:
        if response.headers.get_content_type() != "audio/wav":
            raise ValueError("unexpected voice response")
        blob = response.read(MAX_RESPONSE + 1)
        challenge = response.headers.get("X-Confirm", "")
        follow = response.headers.get("X-Menu" if path.startswith("/keypad/") else "X-Continue", "")
    if not 44 < len(blob) <= MAX_RESPONSE or blob[:4] != b"RIFF" or blob[8:12] != b"WAVE":
        raise ValueError("invalid voice response")
    target.write_bytes(blob)
    return challenge, follow

def base(path):
    return str(path.with_suffix(""))

def stream(path):
    return command('STREAM FILE ' + base(path) + ' "*"')

def playback(path):
    # ASCII 57 = 9, 35 = #, 42 = *. Never play a stale answer on retry.
    for _ in range(3):
        digit = command('STREAM FILE ' + base(path) + ' "*#9"')
        if digit != "57":
            return digit
    return "0"


def confirm(path):
    digit = command('STREAM FILE ' + base(path) + ' "*12"')
    return command("WAIT FOR DIGIT 6000") if digit == "0" else digit


def choose(path, allowed):
    digit = command('STREAM FILE ' + base(path) + ' "*' + allowed + '"')
    if digit == "0":
        digit = command("WAIT FOR DIGIT 8000")
    if digit == "42":
        raise Hangup()
    return next((c for c in allowed if digit == str(ord(c))), None)


def extension_menu(lang, prompt, root):
    # Start over with a fixed question. No recorded speech or previous topic.
    path = "/keypad/" + lang
    _, ticket = fetch(path, prompt)
    if not ticket:
        return playback(prompt)
    code = choose(prompt, "12345678")
    if not code:
        return stream(root / "repeat.wav")
    fetch("/prompt/" + lang + "/extension_menu", prompt)
    topic = choose(prompt, "12")
    if not topic:
        return stream(root / "repeat.wav")
    selection = (code + topic).encode("ascii")
    proof, _ = fetch(path, prompt, selection, menu_token=ticket)
    if not proof:
        return playback(prompt)
    digit = confirm(prompt)
    if digit == "42":
        return digit
    if digit != "49":
        return stream(root / "repeat.wav")
    if stream(root / "wait.wav") == "42":
        return "42"
    proof, _ = fetch(path, prompt, selection, menu_token=ticket, proof=proof)
    if proof:
        raise ValueError("Repeated challenge")
    return playback(prompt)


def run(work_dir="/run/artemis-voice"):
    # Asterisk sends an AGI environment terminated by a blank line.
    while True:
        line = sys.stdin.readline()
        if not line:
            return
        if not line.strip():
            break
    signal.signal(signal.SIGHUP, hangup)
    # Must be private, tmpfs-backed, Asterisk-writable; never use caller-supplied path.
    with tempfile.TemporaryDirectory(prefix="call-", dir=work_dir) as directory:
        root = Path(directory)
        menu, prompt, recorded = [root / (name + ".wav") for name in ("menu", "prompt", "recorded")]
        fetch("/menu", menu)
        selection = command("GET DATA " + base(menu) + " 8000 1")
        lang = LANGS.get(selection)
        if lang is None:
            # No implicit language fallback.
            return
        for kind in ("greeting", "wait", "goodbye", "repeat", "withhold"):
            fetch("/prompt/" + lang + "/" + kind, root / (kind + ".wav"))
        if stream(root / "greeting.wav") == "42":
            return
        continuation = ""
        for _ in range(8):
            recorded.unlink(missing_ok=True)
            # 15 seconds maximum, two seconds of silence, # submit and * end.
            digit = command('RECORD FILE ' + base(recorded) + ' wav "*#0" 15000 0 BEEP s=2')
            if digit == "42":
                break
            if digit == "48":
                continuation = ""
                recorded.unlink(missing_ok=True)
                try:
                    if extension_menu(lang, prompt, root) == "42":
                        break
                except (OSError, ValueError):
                    if stream(root / "withhold.wav") == "42":
                        break
                finally:
                    prompt.unlink(missing_ok=True)
                continue
            if stream(root / "wait.wav") == "42":
                break
            try:
                with recorded.open("rb") as audio:
                    blob = audio.read(512001)
                challenge, follow = fetch("/turn/" + lang, prompt, blob, continuation=continuation)
                if challenge:
                    digit = confirm(prompt)
                    if digit == "42":
                        break
                    if digit != "49":
                        continuation = ""
                        if stream(root / "repeat.wav") == "42":
                            break
                        continue
                    challenge, follow = fetch("/turn/" + lang, prompt, blob, proof=challenge,
                                              continuation=continuation)
                    if challenge:
                        raise ValueError("Repeated challenge")
                continuation = follow
            except (OSError, ValueError):
                continuation = ""
                if stream(root / "withhold.wav") == "42":
                    break
                continue
            finally:
                recorded.unlink(missing_ok=True)
                blob = None
            if playback(prompt) == "42":
                break
            prompt.unlink(missing_ok=True)
        stream(root / "goodbye.wav")

if __name__ == "__main__":
    try:
        run()
    except Hangup:
        pass
    except Exception:
        # No caller content, identifiers or exception trace in logs.
        try:
            command('STREAM FILE vm-goodbye ""')
        except Exception:
            pass
