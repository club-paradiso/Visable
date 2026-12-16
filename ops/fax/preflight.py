"""Non-dialing checks for a dedicated Visable fax host.

Run locally as the relay account, or with --url to check a signed readiness
endpoint from another network. Does not read or send any applicant documents.
"""
import argparse
import hashlib
import hmac
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time
from urllib.error import URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener


def report(label, healthy):
    print(f"{'OK' if healthy else 'NEEDS SETUP'}  {label}")
    return healthy


def local_checks():
    ok = True
    for name in ("faxstat", "sendfax", "pdftocairo", "gunicorn"):
        ok = report(name, bool(shutil.which(name))) and ok
    if shutil.which("faxstat"):
        try:
            result = subprocess.run(
                ["faxstat"], check=True, timeout=8, capture_output=True,
                stdin=subprocess.DEVNULL,
                env={"PATH": os.environ["PATH"], "HOME": os.getenv("HOME", "/var/lib/visable-fax"),
                     "FAXSERVER": "localhost", "LC_ALL": "C"},
            )
            modem = bool(re.search(rb"(?m)^Modem .+:", result.stdout))
        except (OSError, subprocess.SubprocessError):
            modem = False
        ok = report("Local HylaFAX reports a modem", modem) and ok
    root = Path(os.getenv("VISABLE_RUN", "/run/visable-fax"))
    try:
        usable = root.is_dir() and root.stat().st_uid == os.geteuid() and root.stat().st_mode & 0o777 == 0o700 and os.access(root, os.W_OK)
    except OSError:
        usable = False
    ok = report("Private relay runtime directory", usable) and ok
    ok = report("Relay secret present", len(os.getenv("FAX_RELAY_SECRET", "")) >= 32) and ok
    print("A detected modem does not establish that a phone line can deliver a fax.")
    return ok


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def remote_check(url):
    address = urlsplit(url)
    # Mirrors the production relay's HTTPS-origin restriction; never forward
    # authentication to another origin through a redirect.
    if not re.fullmatch(r"https://[a-z0-9.-]+(?::\d{1,5})?", url) or not address.hostname:
        return report("HTTPS origin only, without a path", False)
    secret = os.getenv("FAX_RELAY_SECRET", "")
    if len(secret) < 32:
        return report("Relay secret present", False)
    stamp = str(int(time.time()))
    message = "\n".join((stamp, "ready", "", hashlib.sha256(b"").hexdigest()))
    signature = hmac.new(secret.encode(), message.encode(), "sha256").hexdigest()
    request = Request(url + "/ready", data=b"", method="POST", headers={
        "Content-Type": "application/octet-stream", "X-Key": "",
        "X-Time": stamp, "X-Signature": signature,
    })
    try:
        with build_opener(NoRedirect()).open(request, timeout=8) as response:
            result = json.loads(response.read(4096))
        ready = isinstance(result, dict) and result.get("state") == "available"
    except (OSError, URLError, ValueError):
        ready = False
    return report("Signed HTTPS readiness (no fax sent)", ready)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--url", help="Actual relay HTTPS origin")
    args = parser.parse_args()
    return 0 if (remote_check(args.url) if args.url else local_checks()) else 1


if __name__ == "__main__":
    sys.exit(main())
