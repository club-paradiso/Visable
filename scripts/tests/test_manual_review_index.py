"""Rebuild the shipped index and exercise the review boundary with real sources."""
import os, sys, json, sqlite3, tempfile, unittest
from itertools import zip_longest
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from scripts.build_manual_search_index import build
from services import manual_search as ms, manual_evidence as me
index = Path(os.environ.get('INDEX', ms.BACKEND_INDEX_PATH)).resolve()
dongpo = 'visa_stay_dongpo_program'
stay = 'stay_manual_2026_06_17_txt'
read = lambda f: json.loads((ROOT / f).read_text())
book = read('backend/data/sources/manuals/260421_dongpo_manual_sections.json')
meta = read('backend/data/sources/manuals/260421_dongpo_manual_meta.json')
allowed = {x['id'] for x in read('data/manual-corpus/catalog.json')['sources'] if x['approval_state'] == 'approved'}

class Gate(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.c = sqlite3.connect(index.as_uri() + '?mode=ro', uri=True)
        cls.tmp = tempfile.TemporaryDirectory()
        cls.sub = Path(cls.tmp.name) / 'only-review.db'
        conn = sqlite3.connect(cls.sub)
        cls.c.backup(conn)
        with conn:
            conn.execute('delete from chunk_fts where rowid in (select chunk_id from chunk where direct_evidence=1)')
            conn.execute('delete from chunk where direct_evidence=1')
        conn.close()

    @classmethod
    def tearDownClass(cls):
        cls.c.close()
        cls.tmp.cleanup()

    def test_only_review_never_becomes_answer(self):
        for q, code, task in [('방문취업', 'H-2', 'extension'), ('D-2', 'D-2', 'extension'), ('재외동포', 'F-4', 'status_change'), ('사증발급인정서', 'D-2', None)]:
            r = ms.search_manuals(q, path=str(self.sub))
            self.assertTrue(r['needs_review'])
            self.assertEqual(ms.manual_evidence_state(r), 'review_pending_only')
            self.assertFalse(r['approved'])
            ev = me.retrieve_manual_evidence(q, path=str(self.sub), visa_code=code, task_type=task)
            self.assertFalse(ev['excerpts'])
            self.assertFalse(me.source_summaries(ev))
            self.assertFalse(me.prompt_block(ev))

    def test_mixed_real_hits(self):
        seen = set()
        for term in ['방문취업', '재외동포', '체류자격', '소득금액증명', '유학', '동포방문', '적발']:
            r = ms.search_manuals(term, limit=25, path=str(index))
            self.assertTrue(r['needs_review'])
            for x in r['approved']:
                self.assertIn(x['source_id'], allowed)
                self.assertEqual(x['approval_state'], 'approved')
                self.assertGreater(x['page'], 0)
            for x in r['needs_review']:
                self.assertNotIn(x['source_id'], allowed)
                self.assertFalse(x['usable_as_direct_evidence'])
                seen.add(x['source_id'])
        self.assertTrue({stay, 'visa_manual_2026_06_17_pdf', 'stay_manual_2026_10_19_hwp_text', 'visa_manual_2026_10_19_hwp_text'} <= seen)
        self.assertTrue(any((x.startswith('dongpo_manual') for x in seen)))

    def test_all_direct_rows_match_current(self):
        self.assertEqual(ms.index_composition(path=str(index))['directEvidenceChunks'], 1317)
        self.assertEqual(self.c.execute('pragma integrity_check').fetchone()[0], 'ok')
        self.assertEqual(self.c.execute('select count(*) from chunk').fetchone()[0], 14763)
        self.assertEqual(self.c.execute('select sum(direct_evidence) from chunk').fetchone()[0], 1317)
        for sid, state, direct, page in self.c.execute('select source_id,approval_state,direct_evidence,page from chunk'):
            self.assertEqual(direct, int(sid in allowed))
            self.assertEqual(state == 'approved', bool(direct))
            if direct:
                self.assertGreater(page, 0)
            if sid.endswith(('_md', '_hwp_text')):
                self.assertEqual((state, direct, page), ('needs_review', 0, 0))

    def test_book_identity(self):
        r = self.c.execute('select distinct source_id,manual_version,approval_state,direct_evidence from chunk where domain=?', (dongpo,)).fetchall()
        self.assertEqual(r, [(meta['source_id'], meta['version'], 'needs_review', 0)])

    def test_book_code_arrays(self):
        rows = list(self.c.execute('select page,status_codes,subcodes from chunk where domain=? order by page', (dongpo,)))
        self.assertEqual(len(rows), len(book))
        for (p, c, s), x in zip(rows, book):
            self.assertEqual(p, int(x['page']))
            self.assertEqual(set(c.split()), set(json.loads(x['status_codes_detected'])))
            self.assertEqual(set(s.split()), set(json.loads(x['subcodes_detected'])))

    def test_book_exact_lookup(self):
        for q in ('F-4', 'C-3-8', 'H-2', 'F-5-14'):
            r = ms.search_manuals(q, path=str(index), domain=dongpo, limit=25)
            self.assertFalse(r['approved'])
            self.assertEqual(sorted((x['page'] for x in r['needs_review'])), [int(row['page']) for row in book if q in json.loads(row['status_codes_detected'])], q)

    def test_stay_filter(self):
        self.assertEqual(self.c.execute("select count(*) from chunk where source_id=? and domain='stay' and approval_state='superseded' and direct_evidence=0", (stay,)).fetchone()[0], 778)
        r = ms.search_manuals('국적동포', path=str(index), domain='stay', limit=25)
        self.assertIn(stay, {x['source_id'] for x in r['needs_review']})

    def test_missing(self):
        p = str(self.sub) + '.absent'
        self.assertEqual(ms.manual_evidence_state(ms.search_manuals('D-2', path=p)), 'unavailable')
        self.assertFalse(me.retrieve_manual_evidence('D-2 연장', visa_code='D-2', task_type='extension', path=p)['excerpts'])

    def test_stale_flags_and_unknown_pages(self):
        with tempfile.TemporaryDirectory() as td:
            path = Path(td) / 'stale.db'
            con = sqlite3.connect(path)
            self.c.backup(con)
            row = con.execute("select chunk_id from chunk where source_id='stay_manual_2026_10_19_hwp_text' limit 1").fetchone()[0]
            current = con.execute('select chunk_id from chunk where direct_evidence=1 limit 1').fetchone()[0]
            with con:
                con.execute('update chunk set direct_evidence=1 where chunk_id=?', (row,))
                con.execute('update chunk set page=0 where chunk_id=?', (current,))
                con.execute("update chunk_fts set body='canary857 체류기간 연장 D-2' where rowid in (?,?)", (row, current))
            for state in ['needs_review', 'approved']:
                with con:
                    con.execute('update chunk set approval_state=?,page=1 where chunk_id=?', (state, row))
                self.assertFalse(ms.search_manuals('canary857', path=str(path))['approved'])
                self.assertEqual(ms.index_composition(path=str(path))['directEvidenceChunks'], 1316)
                self.assertFalse(me.chunk_bodies([row, current], path=str(path)))
            con.close()

    def test_rebuild_matches_shipped(self):
        path = Path(self.tmp.name) / 'rebuilt.db'
        build(path)
        fresh = sqlite3.connect(path)
        try:
            for query in ('SELECT * FROM meta ORDER BY key', 'SELECT * FROM chunk ORDER BY chunk_id', 'SELECT rowid,* FROM chunk_fts ORDER BY rowid'):
                for n, (actual, expected) in enumerate(zip_longest(self.c.execute(query), fresh.execute(query))):
                    self.assertTrue(actual == expected, (query, n))
        finally:
            fresh.close()
if __name__ == '__main__':
    unittest.main()
