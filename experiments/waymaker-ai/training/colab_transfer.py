"""Mission 014: move a file between a Colab runtime and this project's machine through the browser, in verified chunks.

Why not Drive or `files.download`: no account permission is granted and nothing is downloaded by the browser. The bytes go
from the runtime to a local directory through a page on 127.0.0.1 (`weights_handoff.py`) that the Colab tab opens, and the
receiver checks the sha256 afterwards.

Colab cell (the runtime's side):
    import colab_transfer as X
    X.export_file('/content/handoff/run.tar', 'run.tar')      # runtime -> machine, finishes by itself
    X.import_file('run.tar', 123456789, '/content/restore/run.tar')   # machine -> runtime

The browser side is driven from outside (`window.__colabXfer`, installed by the driver script, relays messages between the cell's
output frame and the receiver window). This module only holds what runs in the runtime and the JavaScript of the cell.
"""
from __future__ import annotations

import base64
import hashlib
import json
from pathlib import Path

CHUNK = 3 << 20           # raw bytes per message (about 4 MB as text)


def read_chunk(path: str, index: int, chunk: int = CHUNK) -> dict:
    with open(path, "rb") as handle:
        handle.seek(index * chunk)
        data = handle.read(chunk)
    return {"index": index, "offset": index * chunk, "len": len(data), "b64": base64.b64encode(data).decode("ascii")}


def write_chunk(path: str, offset: int, b64: str) -> int:
    data = base64.b64decode(b64)
    target = Path(path)
    target.parent.mkdir(parents=True, exist_ok=True)
    with open(target, "r+b" if target.exists() else "wb") as handle:
        handle.seek(offset)
        handle.write(data)
    return len(data)


def sha256_of(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as handle:
        while block := handle.read(1 << 20):
            h.update(block)
    return h.hexdigest()


_EXPORT_JS = """
(async () => {
  const NAME = %(name)s, N = %(n)d, CH = %(chunk)d, KEY = %(key)s;
  const pending = new Map();
  window.addEventListener('message', (e) => { const d = e.data; if (d && d.t === 'ack') { const f = pending.get(d.offset); if (f) f(d); } });
  const send = (msg) => window.top.postMessage({xfer: 3, msg}, '*');
  window.top.postMessage({xfer: 3, t: 'hello', op: 'export', name: NAME}, '*');
  for (let i = 0; i < N; i++) {
    const r = await google.colab.kernel.invokeFunction('xfer_read_' + KEY, [i], {});
    // The kernel returns the base64 text as a Python repr in text/plain ('...'); strip the quotes.
    const c = {offset: i * CH, b64: r.data['text/plain'].slice(1, -1)};
    const ack = new Promise((res) => pending.set(c.offset, res));
    send({t: 'put', name: NAME, offset: c.offset, b64: c.b64});
    const a = await ack;
    if (!a.ok) { window.top.postMessage({xfer: 3, t: 'failed', at: i}, '*'); return; }
    window.top.postMessage({xfer: 3, t: 'progress', done: i + 1, of: N}, '*');
  }
  window.top.postMessage({xfer: 3, t: 'done', name: NAME}, '*');
})();
"""

_IMPORT_JS = """
(async () => {
  const NAME = %(name)s, SIZE = %(size)d, CH = %(chunk)d, KEY = %(key)s;
  const waiting = new Map();
  window.addEventListener('message', (e) => { const d = e.data; if (d && d.t === 'chunk') { const f = waiting.get(d.offset); if (f) f(d); } });
  window.top.postMessage({xfer: 3, t: 'hello', op: 'import', name: NAME}, '*');
  for (let off = 0; off < SIZE; off += CH) {
    const got = new Promise((res) => waiting.set(off, res));
    window.top.postMessage({xfer: 3, msg: {t: 'get', name: NAME, offset: off, length: Math.min(CH, SIZE - off)}}, '*');
    const d = await got;
    if (!d.ok) { window.top.postMessage({xfer: 3, t: 'failed', at: off}, '*'); return; }
    await google.colab.kernel.invokeFunction('xfer_write_' + KEY, [off, d.b64], {});
    window.top.postMessage({xfer: 3, t: 'progress', done: Math.min(off + CH, SIZE), of: SIZE}, '*');
  }
  window.top.postMessage({xfer: 3, t: 'done', name: NAME}, '*');
})();
"""


def _key(name: str) -> str:
    return hashlib.sha256(name.encode()).hexdigest()[:8]


def export_file(path: str, name: str, chunk: int = CHUNK):
    """Start sending `path` as `name`. Returns at once; the browser side drives the loop and the cell must not be waited on."""
    from google.colab import output
    from IPython.display import Javascript, display
    size = Path(path).stat().st_size
    n = max(1, -(-size // chunk))
    key = _key(name)
    output.register_callback("xfer_read_" + key, lambda i: read_chunk(path, i, chunk)["b64"])
    print(json.dumps({"export": name, "bytes": size, "chunks": n, "sha256": sha256_of(path)}))
    display(Javascript(_EXPORT_JS % {"name": json.dumps(name), "n": n, "chunk": chunk, "key": json.dumps(key)}))


def import_file(name: str, size: int, dest: str, chunk: int = CHUNK):
    """Start receiving `name` (`size` bytes) into `dest`. Check the sha256 afterwards with `sha256_of`."""
    from google.colab import output
    from IPython.display import Javascript, display
    Path(dest).parent.mkdir(parents=True, exist_ok=True)
    Path(dest).write_bytes(b"")
    key = _key(name)
    output.register_callback("xfer_write_" + key, lambda off, b64: write_chunk(dest, off, b64))
    display(Javascript(_IMPORT_JS % {"name": json.dumps(name), "size": size, "chunk": chunk, "key": json.dumps(key)}))
