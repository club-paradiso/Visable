"""Offline safety checks with no real model or production requests."""
from pathlib import Path
import tempfile
import unittest
import io
from unittest.mock import Mock, patch

from online_check import check, CASES, FLAGS
from runtime import Worker, verify


class Contracts(unittest.TestCase):
    def test_identity(self):
        with tempfile.TemporaryDirectory() as folder:
            model = Path(folder) / 'bad'
            model.write_bytes(b'123')
            with self.assertRaises(ValueError):
                verify('athena', model)
            with patch('runtime.WEIGHTS', {'artemis': (3, '0'*64)}), self.assertRaises(ValueError):
                verify('artemis', model)

    def test_closed(self):
        with patch('runtime.verify'):
            worker = Worker(__file__, {'artemis': __file__})
        worker._load = Mock()
        for invalid in ('', 'a\nb', '<turn|>', 'a'*181, 42):
            with self.assertRaises(ValueError):
                worker.classify('artemis', [invalid])
        with self.assertRaises(ValueError):
            worker.classify('athena', ['연장'])
        with self.assertRaises(ValueError):
            worker.extract('artemis', '연장', ['동일', '동일'])
        worker._load.assert_not_called()
        for output in ['Z '+'0 '*13, 'A '+'nan '*13, 'A 1 2', 'B 2 '+'0 '*12]:
            worker.process = Mock(stdout=io.StringIO(output), stdin=io.StringIO())
            with self.assertRaises(RuntimeError):
                worker.classify('artemis', ['연장'])
            self.assertIsNone(worker.process)
        worker.process = Mock(stdout=io.StringIO('2 10'), stdin=io.StringIO())
        with self.assertRaises(RuntimeError):
            worker.extract('artemis', '연장', ['하나', '둘'])

    def test_live_gate(self):
        for role, mode, model, _ in CASES:
            row = dict(answer_agent=role, answer_mode=mode, answer_mode_requested='auto',
                       answer_mode_auto_escalated=mode == 'basic', final_model=model,
                       answer='응답', **dict.fromkeys(FLAGS, False))
            self.assertTrue(check(row, role, mode, model)['verified'])
            for key in [*FLAGS, 'answer_agent', 'final_model', 'answer_mode', 'answer']:
                value = True if key in FLAGS else None
                self.assertFalse(check({**row, key:value}, role, mode, model)['verified'])


if __name__ == '__main__':
    unittest.main()
