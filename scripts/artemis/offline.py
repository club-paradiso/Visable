"""Package the public static reader only. Never bundle model files or private responses."""
import base64
import gzip
import json
from pathlib import Path
import re
import sys

from catalog import ROOT, build


def pack():
    index = build()
    cat = json.loads(index.split("window.ArtemisCatalog = ")[1].strip().removesuffix(";"))
    archive = {}
    for path in list(cat["checks"]) + [ed["file"] for ed in cat["editions"].values()]:
        archive[path] = base64.b64encode(gzip.compress((ROOT / path).read_bytes(), mtime=0)).decode()
    html = (ROOT / "artemis.html").read_text(encoding="utf-8")
    css = (ROOT / "assets/css/artemis.css").read_text(encoding="utf-8")
    scene = base64.b64encode((ROOT / "assets/brand/artemis-seoul.svg").read_bytes()).decode()
    html = html.replace("assets/brand/artemis-seoul.svg", "data:image/svg+xml;base64," + scene)
    logo = base64.b64encode((ROOT / "assets/brand/visable-wordmark.svg").read_bytes()).decode()
    html = html.replace("assets/brand/visable-wordmark.svg", "data:image/svg+xml;base64," + logo)
    html = html.replace('<link rel="stylesheet" href="assets/css/artemis.css">', f"<style>{css}</style>")
    html = html.replace('<script src="assets/js/artemis-catalog.js"></script>',
                        '<script>window.ArtemisArchive=' + json.dumps(archive) + ';\n' + index + '</script>')
    return re.sub(r'<script src="(assets/js/artemis[-a-z]*\.js)"></script>',
                  lambda m: '<script>' + (ROOT / m[1]).read_text(encoding="utf-8") + '</script>', html)


if __name__ == "__main__":
    with Path(sys.argv[1]).open("x", encoding="utf-8") as f:
        f.write(pack())
