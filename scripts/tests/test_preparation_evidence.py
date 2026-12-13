"""Offline tests for pinned, review-only source impacts."""
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts import preparation_evidence as ev


class PreparationEvidenceTest(unittest.TestCase):
    def test_unapproved_and_superseded_are_blocked(self):
        doc = ev.verify()
        with patch.object(ev.manual_registry, 'load_manual_versions', return_value=[doc]):
            doc.approval_state = 'needs_review'
            with self.assertRaisesRegex(ValueError, 'active and approved'):
                ev.snapshot()
            doc.approval_state = 'approved'
            doc.registry_status = 'deprecated'
            with self.assertRaisesRegex(ValueError, 'active and approved'):
                ev.snapshot()

    def test_edition_and_mapping(self):
        snapshot = ev.snapshot()
        self.assertEqual(snapshot['edition'], '2026-11-02')
        self.assertEqual(snapshot['reader']['date'], '2026-12-04')
        self.assertEqual(snapshot['reader']['state'], 'needs_review')
        self.assertNotIn('E-7-T', snapshot['scopes']['E-7'])
        items = [item for entries in snapshot['rows'].values() for item in entries]
        self.assertEqual(len({i['id'] for i in items}), len(items))
        for row in items:
            self.assertRegex(row['revision'], r'^[a-f0-9]{12}$')
            self.assertEqual(all(row['condition']), row['kind'] == 'conditional')
        self.assertTrue(all(r['kind'] == 'conditional' for r in snapshot['rows']['COMMON.address']))

    def test_pending_revision_never_adds_a_requirement(self):
        notices = ev.pending_impacts({'revisions': [
            {'role': 'stay', 'state': 'pending_review', 'id': 'fixture',
             'procedures': ['registration'], 'codes':['D-2-3'], 'title_ko':'변경 검토',
             'title_en': 'Review', 'manual_line_no':10},
            {'role': 'visa', 'state': 'pending_review'},
            {'role': 'stay', 'state': 'pending_review', 'procedures':['part_time_work']},
        ]})
        self.assertEqual(len(notices), 1)
        self.assertTrue(notices[0]['requirements'])
        self.assertTrue(all(k.startswith('registration.') for k in notices[0]['requirements']))

    def test_page_diff_is_scoped_and_never_writes(self):
        before = ev.SCRIPT.read_bytes()
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'candidate.json'
            pages = ev.read(ev.CORPUS)
            pages[42]['text'] += '\nSYNTHETIC REVISION'
            path.write_text(json.dumps(pages, ensure_ascii=False), encoding='utf8')
            report = ev.impact(candidate=path)
            self.assertEqual(report['mode'], 'review_only')
            self.assertEqual(len(report['pageDiffs']), 1)
            self.assertEqual(report['pageDiffs'][0]['page'], 43)
            self.assertEqual(report['possibleImpact'], [
                {'procedure':'extension', 'scope':ev.SCOPES['D-2'],
                 'requirements':['extension.finance_proof']}])
            path.write_text(json.dumps([{'domain':'visa','page':43,'text':'test'}]))
            with self.assertRaisesRegex(ValueError, 'non-stay'):
                ev.impact(candidate=path)
        self.assertEqual(before, ev.SCRIPT.read_bytes())

    def test_monitor_with_gaps_and_unrelated_sources(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / 'monitor.json'
            path.write_text(json.dumps({'results':[
                {'id':'stay_manual_old', 'state':'no_baseline'},
                {'id':'visa_manual_new', 'state':'changed'},
                {'source_id':'act_36','state':'changed'}]}))
            report = ev.impact(monitor=path)
            self.assertEqual(report['baselineGaps'], ['stay_manual_old'])
            self.assertEqual(report['unmappedAlerts'], ['visa_manual_new'])
            self.assertEqual(report['possibleImpact'][0]['requirements'], ['address.arc'])

    def test_translation_does_not_invalidate_progress_but_condition_does(self):
        item = ev.snapshot()['rows']['D-2.extension'][0]
        current = ev.revision_for(item, {})
        item['label'][1] = 'Updated translation'
        self.assertEqual(current, ev.revision_for(item, {}))
        item['condition'][0] = '적용 조건 변경 예시'
        self.assertNotEqual(current, ev.revision_for(item, {}))


if __name__ == '__main__':
    unittest.main()
