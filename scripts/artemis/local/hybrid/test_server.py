"""Check the loopback boundary without model downloads or remote requests."""
import http.client
import json
from pathlib import Path
import sys
import threading
import unittest
from unittest.mock import Mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from serve import Handler, ThreadingHTTPServer


class ServerTest(unittest.TestCase):
    def test_local(self):
        with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
            server.authority = f'127.0.0.1:{server.server_port}'
            server.worker = Mock()
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()

            def request(path, payload=None, origin=None):
                c = http.client.HTTPConnection('127.0.0.1',server.server_port,timeout=5)
                try:
                    if payload:
                        c.request('POST', path, json.dumps(payload), {'Content-Type':'application/json',
                                  'Origin':origin or 'http://'+server.authority})
                    else:
                        c.request('GET',path)
                    r = c.getresponse()
                    return r.status, r.read()
                finally:
                    c.close()
            try:
                for on in (True, False):
                    server.hybrid = on
                    status, body = request('/')
                    self.assertEqual(status,200)
                    self.assertIn(b'data-local-models="1"',body)
                    self.assertEqual(b'data-hybrid="1"' in body,on)
                self.assertEqual(request('/scripts/artemis/local/hybrid/stages.tsv')[0],404)
                data = dict(role='artemis',question='D-2 연장 제출 서류')
                self.assertEqual(request('/local/intent',data,'https://example.invalid')[0],403)
                self.assertEqual(request('/local/intent',data | {'label':'A'})[0],400)
                server.worker.classify.assert_not_called()
                server.worker.classify.return_value=[dict(role='artemis',label='A',logits=[])]
                status, body=request('/local/intent',data)
                self.assertEqual(status,200)
                self.assertEqual(json.loads(body),dict(role='artemis',label='A'))
            finally:
                server.shutdown()
                thread.join()


if __name__=='__main__':
    unittest.main()
