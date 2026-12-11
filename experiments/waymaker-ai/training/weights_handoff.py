"""Mission 014: a localhost receiver and sender for weights, between a Colab page in the browser and this machine.

    python3 training/weights_handoff.py --incoming <dir> [--outgoing <dir>] [--port 8765]

It listens on 127.0.0.1 only. A page in the browser (the Colab tab, driven by Claude in Chrome) streams a tar to
`POST /put?name=<file>&offset=<n>` in chunks; this process writes them at the offset and `GET /sha?name=<file>` returns the
sha256 of what arrived, which the caller compares with the manifest before anything is registered. For the way back,
`GET /get?name=<file>&offset=<n>&length=<n>` serves bytes from `--outgoing`. File names are letters, digits, dot, dash and
underscore only. No credentials, no Drive, no token: the bytes go from one browser tab to one local directory.
"""
from __future__ import annotations

import argparse
import hashlib
import re
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

NAME = re.compile(r"[A-Za-z0-9._-]{1,120}")
MAX_CHUNK = 64 << 20
COLAB_ORIGIN = "https://colab.research.google.com"

#: The page the Colab tab opens (`window.open`) to hand bytes to this process. It runs on 127.0.0.1, so its requests to this
#: server are same-origin; it accepts messages only from the Colab page and answers only that origin.
RX_PAGE = """<!doctype html><meta charset="utf-8"><title>artemis weights handoff</title>
<body style="font:14px sans-serif"><pre id="log">waiting for the Colab page…</pre><script>
const COLAB = %(colab)r, log = (t) => { document.getElementById('log').textContent = t; };
const b64ToBytes = (b) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const bytesToB64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
window.addEventListener('message', async (e) => {
  if (e.origin !== COLAB || !e.data) return;
  const m = e.data;
  try {
    if (m.t === 'put') {
      const body = b64ToBytes(m.b64);
      const r = await fetch('/put?name=' + encodeURIComponent(m.name) + '&offset=' + m.offset, {method: 'POST', body});
      log('put ' + m.name + ' @' + m.offset + ' ' + body.length + ' bytes -> ' + r.status);
      e.source.postMessage({t: 'ack', name: m.name, offset: m.offset, len: body.length, ok: r.ok}, e.origin);
    } else if (m.t === 'get') {
      const r = await fetch('/get?name=' + encodeURIComponent(m.name) + '&offset=' + m.offset + '&length=' + m.length);
      const buf = new Uint8Array(await r.arrayBuffer());
      log('get ' + m.name + ' @' + m.offset + ' ' + buf.length + ' bytes -> ' + r.status);
      e.source.postMessage({t: 'chunk', name: m.name, offset: m.offset, len: buf.length, ok: r.ok, b64: bytesToB64(buf)}, e.origin);
    } else if (m.t === 'sha') {
      const j = await (await fetch('/sha?name=' + encodeURIComponent(m.name))).json();
      e.source.postMessage({t: 'sha', name: m.name, ...j}, e.origin);
    }
  } catch (err) { e.source.postMessage({t: 'error', error: String(err)}, e.origin); }
});
if (window.opener) window.opener.postMessage({t: 'ready'}, COLAB);
</script>""" % {"colab": COLAB_ORIGIN}


def make_handler(incoming: Path, outgoing: Path | None):
    class Handler(BaseHTTPRequestHandler):
        def _cors(self):
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "*")
            self.send_header("Access-Control-Allow-Private-Network", "true")

        def _reply(self, code: int, body: bytes = b"", kind: str = "application/json"):
            self.send_response(code)
            self._cors()
            self.send_header("Content-Type", kind)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _query(self):
            url = urlparse(self.path)
            q = {k: v[0] for k, v in parse_qs(url.query).items()}
            name = q.get("name", "")
            if url.path != "/ping" and not NAME.fullmatch(name):
                return url.path, None
            return url.path, q

        def do_OPTIONS(self):
            self._reply(204)

        def do_GET(self):
            path, q = self._query()
            if path == "/ping":
                return self._reply(200, b'{"ok": true}')
            if path == "/rx.html":
                return self._reply(200, RX_PAGE.encode("utf-8"), "text/html; charset=utf-8")
            if q is None:
                return self._reply(400, b'{"error": "bad name"}')
            if path == "/sha":
                f = incoming / q["name"]
                if not f.is_file():
                    return self._reply(404, b'{"error": "no such file"}')
                h = hashlib.sha256()
                with f.open("rb") as handle:
                    while chunk := handle.read(1 << 20):
                        h.update(chunk)
                return self._reply(200, ('{"size": %d, "sha256": "%s"}' % (f.stat().st_size, h.hexdigest())).encode())
            if path == "/get" and outgoing is not None:
                f = outgoing / q["name"]
                if not f.is_file():
                    return self._reply(404, b'{"error": "no such file"}')
                offset, length = int(q.get("offset", 0)), min(int(q.get("length", MAX_CHUNK)), MAX_CHUNK)
                with f.open("rb") as handle:
                    handle.seek(offset)
                    return self._reply(200, handle.read(length), "application/octet-stream")
            self._reply(404, b'{"error": "unknown"}')

        def do_POST(self):
            path, q = self._query()
            if path != "/put" or q is None:
                return self._reply(400, b'{"error": "bad request"}')
            size = int(self.headers.get("Content-Length", 0))
            if size > MAX_CHUNK:
                return self._reply(413, b'{"error": "chunk too large"}')
            body = self.rfile.read(size)
            f = incoming / q["name"]
            f.parent.mkdir(parents=True, exist_ok=True)
            mode = "r+b" if f.exists() else "wb"
            with f.open(mode) as handle:
                handle.seek(int(q.get("offset", 0)))
                handle.write(body)
            self._reply(200, ('{"written": %d}' % len(body)).encode())

        def log_message(self, *args):
            pass

    return Handler


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--incoming", required=True)
    parser.add_argument("--outgoing")
    parser.add_argument("--port", type=int, default=8765)
    a = parser.parse_args(argv)
    incoming = Path(a.incoming)
    incoming.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer(("127.0.0.1", a.port), make_handler(incoming, Path(a.outgoing) if a.outgoing else None))
    print(f"listening on 127.0.0.1:{a.port}", flush=True)
    server.serve_forever()
    return 0


if __name__ == "__main__":
    sys.exit(main())
