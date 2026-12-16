import hashlib
import hmac
import io
import json
import os
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

import relay


class Fax(unittest.TestCase):
    def test_ticket_and_delivery(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(relay, "ROOT", Path(directory)):
            code = relay.issue()
            key = hashlib.sha256(code.encode()).hexdigest()
            self.assertEqual(relay.handle('verify', key, b''), 'valid')
            with patch.object(relay, 'submit', return_value='203') as submit:
                self.assertEqual(relay.handle('send', key, b'%PDF-test'), 'pending')
                self.assertEqual(relay.handle('send', key, b'%PDF-test'), 'used')
                submit.assert_called_once()
            for line, expected in [('203|D|0647415497', 'delivered'), ('203|F|0647415497', 'failed'),
                                   ('203|W|0647415497', 'pending'), ('203|D|123', 'unknown'), ('', 'unknown')]:
                with patch.object(relay, 'run', return_value=line):
                    self.assertEqual(relay.handle('status', key, b''), expected)
            with patch.object(relay.time, 'time', return_value=time.time()+901):
                self.assertEqual(relay.handle('status', key, b''), 'unknown')

    def test_auth(self):
        with patch.dict(os.environ, FAX_RELAY_SECRET="a"*32), patch.object(relay, 'handle', return_value='available') as fn:
            now = str(int(time.time()))
            msg = '\n'.join([now, 'ready', '', hashlib.sha256(b'').hexdigest()])
            sig = hmac.new(b'a'*32, msg.encode(), 'sha256').hexdigest()
            for stamp, signature, expected in [(now, sig, 'available'), (now, 'x', 'denied'), ('1', sig, 'denied')]:
                env = dict(REQUEST_METHOD='POST', PATH_INFO='/ready', HTTP_X_TIME=stamp, HTTP_X_SIGNATURE=signature)
                env['wsgi.input'] = io.BytesIO()
                out = relay.application(env, lambda *_: None)
                self.assertEqual(json.loads(out[0])['state'], expected)
            fn.assert_called_once()

    def test_raster_and_fixed_destination(self):
        run = relay.run
        calls = []
        def mock(args, timeout=5):
            if args[0] == 'pdftocairo':
                return run(args)
            self.assertEqual(args[0], 'sendfax')
            self.assertEqual(args[args.index('-d')+1], '0647415497')
            self.assertIn(Path(args[-1]).read_bytes()[:2], (b'II', b'MM'))
            calls.append(args)
            return 'request id is 134 (group id 134)'
        with tempfile.TemporaryDirectory() as d, patch.object(relay, 'ROOT', Path(d)), patch.object(relay, 'run', mock):
            pdf = (b'%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n'
                   b'2 0 obj << /Type /Pages /Count 1 /Kids [3 0 R] >> endobj\n'
                   b'3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] >> endobj\n'
                   b'trailer << /Root 1 0 R /Size 4 >>\n%%EOF')
            self.assertEqual(relay.submit(pdf), '134')
            self.assertEqual(len(calls), 1)
            self.assertEqual(list(Path(d).iterdir()), [])


if __name__ == '__main__':
    unittest.main()
