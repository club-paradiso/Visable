"""Run only on localhost. Expose the reader assets, never a directory or arbitrary path."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import mimetypes
from pathlib import Path
from urllib.parse import urlsplit
from runtime import Worker

ROOT = Path(__file__).resolve().parents[3]
CAT = json.loads((ROOT/'assets/js/artemis-catalog.js').read_text().split('window.ArtemisCatalog = ')[1].strip().rstrip(';'))
ALLOWED = {*CAT['checks'], *(ed['file'] for ed in CAT['editions'].values()),
           'artemis.html', 'assets/css/artemis.css', 'assets/brand/artemis-seoul.svg',
           'assets/brand/visable-wordmark.svg', 'assets/js/artemis.js',
           *(p.relative_to(ROOT).as_posix() for p in (ROOT/'assets/js').glob('artemis-*.js'))}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, code, body=b'', kind='application/json'):
        self.send_response(code)
        self.send_header('Content-Type', kind)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Content-Security-Policy', "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        name = urlsplit(self.path).path[1:] or 'artemis.html'
        if self.headers.get('Host') != self.server.authority or name not in ALLOWED:
            return self.reply(404)
        data = (ROOT/name).read_bytes()
        if name == 'artemis.html':
            flag = b' data-hybrid="1"' if self.server.hybrid else b''
            data = data.replace(b'<html lang="ko">', b'<html lang="ko" data-local-models="1"' + flag + b'>')
        self.reply(200, data, mimetypes.guess_type(name)[0] or 'application/octet-stream')

    def do_POST(self):
        host = self.server.authority
        extract = self.path == '/local/extract'
        if (self.path not in ('/local/intent', '/local/extract') or self.headers.get('Host') != host
                or self.headers.get('Origin') != 'http://'+host
                or self.headers.get('Content-Type') != 'application/json'
                or self.headers.get('Transfer-Encoding')):
            return self.reply(403)
        try:
            n = int(self.headers.get('Content-Length', '0'))
            if not 1 <= n <= (8192 if extract else 2048):
                return self.reply(413)
            data = json.loads(self.rfile.read(n))
            fields = {'role', 'question', 'claims'} if extract else {'role', 'question'}
            if type(data) is not dict or set(data) != fields or type(data['role']) is not str:
                return self.reply(400)
            if extract:
                result = self.server.worker.extract(data['role'], data['question'], data['claims'])
                return self.reply(200, json.dumps(result).encode())
            row, = self.server.worker.classify(data['role'], [data['question']])
        except (ValueError, TypeError):
            return self.reply(400)
        except (RuntimeError, OSError):
            return self.reply(503)
        self.reply(200, json.dumps(dict(role=row['role'], label=row['label'])).encode())


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    for key in ('decoder','artemis','athena'):
        parser.add_argument('--'+key, required=True)
    parser.add_argument('--port', type=int, default=8767)
    parser.add_argument('--hybrid', action='store_true',
                        help='Local rule reader with optional verified AI highlighting')
    args = parser.parse_args()
    worker = Worker(args.decoder, {'artemis':args.artemis, 'athena':args.athena})
    with ThreadingHTTPServer(('127.0.0.1', args.port), Handler) as server:
        server.authority = '127.0.0.1:'+str(server.server_port)
        server.worker = worker
        server.hybrid = args.hybrid
        print('http://'+server.authority+'/artemis.html', flush=True)
        try:
            server.serve_forever()
        finally:
            worker.close()
