"""Single-destination HylaFAX relay. Run behind a TLS proxy, never as root."""
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import sqlite3
import subprocess
import sys
import tempfile
import time
from contextlib import closing

DEST = "0647415497"
ROOT = Path(os.getenv("VISABLE_RUN", "/run/visable-fax"))
os.umask(0o077)


def connect():
    db = sqlite3.connect(ROOT / "jobs.sqlite", isolation_level=None, timeout=2)
    db.execute("CREATE TABLE IF NOT EXISTS tickets (key TEXT PRIMARY KEY, expires INTEGER, job TEXT)")
    db.execute("DELETE FROM tickets WHERE expires <= ?", (int(time.time()),))
    return db


def issue():
    ticket = secrets.token_hex(6)
    with closing(connect()) as db:
        db.execute("INSERT INTO tickets VALUES (?, ?, NULL)",
                   (hashlib.sha256(ticket.encode()).hexdigest(), int(time.time()) + 180))
    return ticket


def run(args, timeout=5):
    return subprocess.run(args, check=True, timeout=timeout, stdin=subprocess.DEVNULL,
                          stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          env={**os.environ, "LC_ALL": "C", "FAXSERVER": "localhost",
                               "TMPDIR": str(ROOT)}).stdout.decode("ascii", "replace")


def submit(data):
    # Never give the user-supplied PDF or a user-controlled dial string to sendfax.
    with tempfile.TemporaryDirectory(dir=ROOT) as folder:
        pdf = Path(folder) / "in.pdf"
        pdf.write_bytes(data)
        prefix = str(Path(folder) / "form")
        run(["pdftocairo", "-tiff", "-mono", "-singlefile", "-scale-to", "2339",
             "-tiffcompression", "lzw", str(pdf), prefix])
        receipt = run(["sendfax", "-n", "-m", "-N", "-T", "1", "-t", "1", "-k", "now + 3 minutes",
                       "-d", DEST, prefix + ".tif"], 10)
        return re.search(r"\brequest id is (\d+)\b", receipt).group(1)


def check(job):
    # Dedicated account with JobFmt: "%j|%a|%v" in ~/.hylarc
    for line in run(["faxstat", "-s", "-d"]).splitlines():
        fields = [f.strip() for f in line.split("|")]
        if len(fields) == 3 and fields[0] == job and fields[2] == DEST:
            return {"D": "delivered", "F": "failed", **dict.fromkeys("TPSBWR", "pending")}.get(fields[1], "unknown")
    return "unknown"


def handle(action, key, data):
    if action == "ready":
        with closing(connect()):
            return "available" if re.search(r"(?m)^Modem .+:", run(["faxstat"])) else "not_configured"
    if not re.fullmatch("[a-f0-9]{64}", key):
        return "denied"
    with closing(connect()) as db:
        now = int(time.time())
        if action == "verify":
            row = db.execute("SELECT job FROM tickets WHERE key=? AND expires>?", (key, now)).fetchone()
            return "denied" if not row else "used" if row[0] is not None else "valid"
        if action == "status":
            row = db.execute("SELECT job FROM tickets WHERE key=? AND expires>?", (key, now)).fetchone()
            return check(row[0]) if row and row[0] else "unknown"
        if action != "send" or not data.startswith(b"%PDF-"):
            return "invalid"
        # Claim once before dialing. Lost responses, crashes and malformed receipts
        # leave the ticket spent. Never redial automatically.
        claimed = db.execute("UPDATE tickets SET job='', expires=? WHERE key=? AND job IS NULL AND expires>?",
                             (now + 900, key, now)).rowcount
        if not claimed:
            row = db.execute("SELECT job FROM tickets WHERE key=?", (key,)).fetchone()
            return "used" if row else "denied"
        job = submit(data)
        db.execute("UPDATE tickets SET job=? WHERE key=?", (job, key))
        return "pending"


def application(env, respond):
    state = "denied"
    try:
        action = env["PATH_INFO"].lstrip("/")
        secret = os.environ["FAX_RELAY_SECRET"]
        length = int(env.get("CONTENT_LENGTH") or 0)
        stamp = env.get("HTTP_X_TIME", "")
        key = env.get("HTTP_X_KEY", "")
        if (env["REQUEST_METHOD"] == "POST" and action in ("ready", "verify", "send", "status")
                and len(secret) >= 32 and abs(time.time() - int(stamp)) <= 60
                and 0 <= length <= 4000000):
            data = env["wsgi.input"].read(length)
            msg = "\n".join([stamp, action, key, hashlib.sha256(data).hexdigest()])
            sig = hmac.new(secret.encode(), msg.encode(), "sha256").hexdigest()
            if hmac.compare_digest(sig, env.get("HTTP_X_SIGNATURE", "")):
                state = handle(action, key, data)
    except Exception:
        state = "unknown"
    respond("200 OK", [("Content-Type", "application/json"), ("Cache-Control", "no-store")])
    return [json.dumps({"state": state}).encode()]


if __name__ == "__main__" and sys.argv[1:] == ["issue"]:
    print(issue())
