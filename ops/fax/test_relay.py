import hashlib
import hmac
import io
import json
import os
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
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

    def test_limits_and_restart(self):
        with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as state, \
                patch.object(relay, 'ROOT', Path(d)), \
                patch.dict(os.environ, STATE_DIRECTORY=state, FAX_DAY_LIMIT='2', FAX_MONTH_LIMIT='2'), \
                patch.object(relay, 'submit', return_value='1') as send, patch.object(relay.time, 'time') as clock:
            clock.return_value = 1800000000
            def attempt():
                key = hashlib.sha256(relay.issue().encode()).hexdigest()
                return relay.handle('send', key, b'%PDF-test')
            self.assertEqual(attempt(), 'pending')
            self.assertEqual(attempt(), 'limited')
            clock.return_value += 60
            self.assertEqual(attempt(), 'pending')
            clock.return_value += 60
            self.assertEqual(attempt(), 'limited')
            (Path(d) / 'jobs.sqlite').unlink()
            clock.return_value += 86400
            self.assertEqual(attempt(), 'limited')
            self.assertEqual(send.call_count, 2)
            with relay.connect() as db:
                self.assertEqual(db.execute('SELECT count(*) FROM tickets WHERE job IS NOT NULL').fetchone()[0], 0)
            db.close()

    def test_race_and_ambiguous_failure(self):
        with tempfile.TemporaryDirectory() as d, patch.object(relay, 'ROOT', Path(d)), \
                patch.object(relay, 'submit', side_effect=TimeoutError) as send:
            key = hashlib.sha256(relay.issue().encode()).hexdigest()
            def attempt(_):
                try:
                    return relay.handle('send', key, b'%PDF-test')
                except TimeoutError:
                    return 'timeout'
            with ThreadPoolExecutor(max_workers=4) as pool:
                self.assertCountEqual(pool.map(attempt, range(4)), ['timeout', 'used', 'used', 'used'])
            send.assert_called_once()
            self.assertEqual(relay.handle('status', key, b''), 'unknown')

    def test_temporary_cleanup_on_failure(self):
        with tempfile.TemporaryDirectory() as d, patch.object(relay, 'ROOT', Path(d)), \
                patch.object(relay, 'run', side_effect=TimeoutError):
            with self.assertRaises(TimeoutError):
                relay.submit(b'%PDF-test')
            self.assertEqual(list(Path(d).iterdir()), [])

    def test_modem_status(self):
        with tempfile.TemporaryDirectory() as d, patch.object(relay, 'ROOT', Path(d)):
            for mode, result in [('Running and idle', 'available'), ('Waiting for modem', 'not_configured')]:
                with patch.object(relay, 'run', return_value='Modem ttyS0 (+82): '+mode):
                    self.assertEqual(relay.handle('ready', '', b''), result)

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
            for flag in ('-T', '-t'):
                self.assertEqual(args[args.index(flag)+1], '1')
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
