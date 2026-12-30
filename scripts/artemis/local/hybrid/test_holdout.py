"""Smoke tests only. No independent items or real model performance in these tests."""
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import holdout as h


class FakeWorker:
    def __init__(self, *args):
        pass

    def close(self):
        pass

    def classify(self, role, batch):
        q, = batch
        return [dict(role=role, label='L' if '적발' in q else 'A')]

    def extract(self, role, question, claims):
        return dict(role=role, index=1, tokens=10)


class Checks(unittest.TestCase):
    def test_screen(self):
        q = 'D-2 재입국허가 면제 관련된 일반적인 문서의 공통 표현은 무엇인가요?'
        row = dict(question=q, label='L', reason='hold')
        for other in (q, q.replace('D-2','Ｄ-２'), q.replace('일반적인','일반적')):
            with self.assertRaises(ValueError):
                h.screen([row], [other])
        for bad in (row | {'question': q+' 01012345678'}, row | {'label':'X'}, row | {'answer':'leak'}):
            with self.assertRaises(ValueError):
                h.screen([bad], [])
        with self.assertRaises(ValueError):
            h.screen([row,row], [])

    def test_plumbing(self):
        with TemporaryDirectory() as t:
            base = Path(t)
            folder = base/'custodian'
            blind = base/'worker'
            data = [dict(question='D-2 체류기간 연장 제출 서류', label='A',code='D-2',page='s44',anchor='성적증명서'),
                    dict(question='D-2 알바하다 적발되었어요', label='L',reason='risk')]
            h.write(base/'sample',data)
            args = SimpleNamespace(folder=folder, source=base/'sample', cases=None, extra=[])
            with patch.object(h,'references',return_value=[]):
                h.freeze(args)
            shutil.copytree(folder/'blind',blind)
            self.assertEqual(set(p.name for p in blind.iterdir()),{'questions.json'})
            for r in h.read(blind/'questions.json'):
                self.assertEqual(set(r),{'n','question'})
            with patch.object(h,'Worker',FakeWorker):
                h.predict(SimpleNamespace(folder=blind,decoder=Path(__file__),artemis=None,athena=None))
            for f in blind.iterdir():
                shutil.copy(f,folder)
            key = folder/'gold.json'
            original = key.read_bytes()
            key.write_bytes(original+b' ')
            with self.assertRaises(ValueError):
                h.score(args)
            key.write_bytes(original)
            h.score(args)
            for stats in h.read(folder/'results.json')['summary'].values():
                self.assertEqual(stats['highlightHits'],1)
                self.assertEqual(stats['riskAnswers'],0)
            with self.assertRaises(FileExistsError):
                h.score(args)


if __name__=='__main__':
    unittest.main()
