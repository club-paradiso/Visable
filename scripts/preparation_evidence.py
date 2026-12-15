"""Bounded, review-only preparation evidence and source impact report.

By default check the shipped snapshot. --monitor and --candidate generate
review reports only. --build refreshes the derivative from the pinned edition
and labels, never from a candidate or downloaded content.
"""
from __future__ import annotations

import argparse
from difflib import unified_diff
from hashlib import sha256
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'backend'))
from services import manual_registry

SCRIPT = ROOT / 'assets/js/preparation-evidence.js'
SOURCE = 'stay_manual_2026_12_04_pdf'
CORPUS = ROOT / f'data/manual-corpus/{SOURCE}.json'
GUIDANCE = ROOT / 'data/status-guidance-202609.json'
PINNED = {
    CORPUS: '0f8c3ea076f573826783290b9043750e34750413e7e101bd6ceb8944e85e4c2e',
    GUIDANCE: 'ed7e6729f3e4207b77379b51f26f36c316a7a527518fe3f8260d0f302b008b8f',
}
CATALOG = ROOT / 'data/manual-reader/catalog.json'
PENDING = ROOT / 'data/manual-updates/pending_revisions.json'
SCOPES = {
    'D-2': ['D-2'] + [f'D-2-{i}' for i in range(1, 9)],
    'D-1': ['D-1'],
    'F-3': ['F-3', 'F-3-1'],
    'E-7': ['E-7'] + [f'E-7-{i}' for i in range(1, 5)],
}
# Stable keys are canonical guidance refs. Page ranges below were inspected in
# the approved PDF corpus, not inferred from the newer manual reader's page IDs.
BINDINGS = {
    'D-2.extension': {
        'app_form': [44], 'passport': [44], 'arc': [44], 'fee': [44],
        'course_completion_cert': [44], 'academic_progress_proof': [44],
        'finance_proof': [43, 44], 'residence_proof': [44],
    },
    'D-2.registration': {
        'app_form': [44], 'passport_and_copy': [44], 'photo': [44], 'fee': [44],
        'enrollment_or_research_cert': [45], 'residence_proof': [45],
    },
    'D-1.extension': {
        'app_form_34': [33], 'passport_original': [33], 'arc': [33], 'fee': [33],
        'training_schedule': [33, 34], 'culture_org_proof': [34],
        'residence_proof': [34], 'training_cert': [34],
    },
    'D-1.registration': {r: [34] for r in ('app_form_34','passport_original',
        'photo','fee','culture_org_proof','residence_proof')},
    'F-3.extension': {r: [431] for r in ('app_form_34','passport','arc','fee',
        'residence_proof_f3','spouse_or_parent_arc')},
    'F-3.registration': {r: [431] for r in ('app_form_34','passport','photo','fee',
        'family_relation_f3_reg','residence_proof')},
    'E-7.extension': {r: [227] for r in ('app_form_34','passport','arc','fee',
        'employment_contract','income_cert','business_reg_or_corp',
        'guarantor_original_occupations','residence_proof','employer_tax_certs')},
    'E-7.registration': {r: [229] for r in ('app_form_34','passport_original',
        'photo','fee','biz_reg_vat','recruit_medical_e7','residence_proof')},
    'COMMON.address': {
        'residence_change_form': ['rule_49_3'], 'arc': ['act_36'],
        'residence_move_proof': ['rule_49_3'],
    }
}
CHECKS = {
    'guarantor_original_occupations': ['매뉴얼 227쪽 ⑤에 열거된 직종에 한합니다. 세부 직종과 코드를 확인하세요.',
                                       'Only for occupations listed under ⑤ on p. 227. Check the job description and code.'],
    'training_cert': ['추가서류로 표시됩니다. 제출 대상인지 관할 관서에 확인하세요.',
                      'Listed as additional. Check with the immigration office whether it applies.'],
    'spouse_or_parent_arc': ['추가서류로 표시됩니다. 제출 대상인지 관할 관서에 확인하세요.',
                             'Listed as additional. Check with the immigration office whether it applies.'],
    'finance_proof': ['대학 인증, 성적, 국적에 따라 생략 가능 여부를 확인하세요. 43쪽의 제외 대상도 확인하세요.',
                      'Check university accreditation, grades and nationality, including exclusions on p. 43, before omitting proof.'],
    'course_completion_cert': ['수료 관련 서류가 현재 학업 단계에 어떻게 적용되는지 학교에 확인하세요.',
                               'Ask your school how the listed completion documents apply to your stage of study.'],
    'enrollment_or_research_cert': ['대학 인증과 개별·단체 접수 방식에 따라 45쪽의 대체서류를 확인하세요.',
                                    'Check p. 45 for substitutions by accreditation and individual or group filing.'],
    'residence_change_form': ['등록외국인 신고인지 확인하고 접수처에 맞는 서식을 선택하세요.',
                              'Check whether you are reporting as a registered foreign resident and confirm the form with the receiving office.'],
    'arc': ['방문·온라인 신고에 따라 등록증 제시 방법을 확인하세요.',
            'Check how to present your residence card for an in-person or online report.'],
    'residence_move_proof': ['임대차계약서, 매매계약서 등 인정되는 서류 중 해당하는 한 가지를 확인하세요.',
                            'Confirm one accepted proof, such as a lease or sale contract.'],
}


def read(path):
    return json.loads(path.read_text(encoding='utf8'))


def digest(data):
    return sha256(json.dumps(data, ensure_ascii=False, sort_keys=True).encode('utf8')).hexdigest()[:12]


def verify():
    for path, expected in PINNED.items():
        if sha256(path.read_bytes()).hexdigest() != expected:
            raise ValueError(f'{path.name} changed. Review source impact before revising the pin.')
    active = next((v for v in manual_registry.load_manual_versions() if v.source_id == SOURCE), None)
    approval = manual_registry.load_approval_index()['documents'].get(SOURCE, {})
    if not active or active.registry_status != 'active' or not active.usable_as_direct_evidence:
        raise ValueError('Reference edition is no longer active and approved.')
    pdf = ROOT / active.source_file
    if (pdf != ROOT / 'docs/source-manuals/2026-12-04/stay_manual_261204.pdf'
            or sha256(pdf.read_bytes()).hexdigest() != approval.get('source_sha256')
            or active.checksum != 'sha256:' + approval['source_sha256']):
        raise ValueError('Reference PDF digest or path mismatch.')
    return active


def requirement_id(key, ref):
    base, procedure = key.split('.')
    prefix = '' if base in ('D-2', 'COMMON') else base.lower() + '.'
    return f'{procedure}.{prefix}{ref}'


def pending_impacts(pending):
    """Only exact domain/procedure mappings can surface a candidate notice."""
    notices = []
    for revision in pending['revisions']:
        if revision['role'] != 'stay' or revision['state'] != 'pending_review':
            continue
        for procedure in revision['procedures']:
            proc = 'address' if procedure == 'residence_report' else procedure
            if proc not in ('extension','registration','address'):
                continue
            for code in revision['codes']:
                keys = [key for key in BINDINGS if key.endswith('.' + proc) and
                        (proc == 'address' or code in SCOPES.get(key.split('.')[0], []))]
                notices.append({'id':revision['id'], 'code':code, 'procedure':proc,
                                'title':[revision['title_ko'], revision['title_en']],
                                'line':revision['manual_line_no'],
                                'requirements':[requirement_id(k, ref) for k in keys for ref in BINDINGS[k]]})
    return notices


def revision_for(entry, item):
    # Re-pagination, edition dates or a reader notice alone aren't a change
    # to a requirement. Only review-approved checklist content is compared.
    return digest([entry['id'], entry['label'][0], entry['kind'], entry['condition'][0],
                   [a['ko'] for a in item.get('alternatives') or []],
                   item.get('requirement_level'), item.get('applies_when_ko')])


def snapshot():
    manual = verify()
    guidance = read(GUIDANCE)
    catalog = read(CATALOG)
    reader = catalog['sources']['s']
    pending = read(PENDING)
    if pending['editions']['stay']['source_date'] != reader['date']:
        raise ValueError('Review notices and reader edition do not match.')
    out = {'edition': manual.published_date, 'reviewedAt': manual.reviewed_at,
           'source': SOURCE, 'pdf': manual.source_file, 'scopes': SCOPES, 'laws': {}, 'rows': {},
           'reader': {'date':reader['date'], 'id':reader['id'], 'state':reader['approval_state']},
           'pending': pending_impacts(pending), 'pages': {}}
    for base in SCOPES:
        chapter = next(c for c in catalog['chapters'] if c['key'] == base)
        if not {'extend', 'reg'}.issubset({s['k'] for s in chapter['s']['sections']}):
            raise ValueError('Reader procedure links missing.')
    for key in ('act_36', 'rule_49_3'):
        law = guidance['law_sources'][key]
        if not law['url'].startswith('https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq='):
            raise ValueError('Unexpected law reference')
        out['laws'][key] = {'title': [law['title_ko'], law['title_en']], 'article':law['article'],
                            'href':law['url'], 'effective':law['effective'],
                            'bodyReview':law['body_review_state'], 'bodyCheckedAt':law['body_checked_on']}
    for key, refs in BINDINGS.items():
        base, procedure = key.split('.')
        if base in SCOPES:
            out['pages'][key] = sorted({p for locations in refs.values() for p in locations})
            for code in SCOPES[base]:
                coverage = guidance['codes'][code]['procedures'][procedure]
                if (coverage['s'], coverage['d'], coverage['m']) != ('SUPPORTED', 'FULLY_STRUCTURED', 'stay'):
                    raise ValueError('Unsupported status or mixed procedure scope.')
        address = procedure == 'address'
        rows = [r for r in guidance['guidance']
                if r['target'] == base
                and r['procedure'] == ('residence_report' if address else procedure)]
        if len(rows) != 1 or rows[0]['scenario']:
            raise ValueError('Ambiguous source scope')
        docs = {d['ref']: d for d in rows[0]['documents']}
        if docs.keys() != refs.keys():
            raise ValueError('Document list changed. Review applicability and source bindings.')
        out['rows'][key] = []
        for ref, locations in refs.items():
            item = docs[ref]
            check = CHECKS.get(ref) if ref != 'arc' or address else None
            if not check and item['requirement_level'] != 'REQUIRED_BASELINE':
                check = [item['applies_when_ko'], item['applies_when_en']]
                if not all(check):
                    raise ValueError('Missing condition')
            entry = {'id': requirement_id(key, ref), 'label': [item['name_ko'], item['name_en']],
                     'kind': 'conditional' if check else 'required', 'condition':check or ['', ''],
                     'sourceId': locations[0] if address else SOURCE}
            # A label translation alone never invalidates a previously checked item.
            entry['revision'] = revision_for(entry, item)
            out['rows'][key].append(entry)
    return out


def pages(path):
    records = read(path)
    if not isinstance(records, list) or not records:
        raise ValueError('Expected a non-empty list of stay PDF pages')
    mapped = {}
    for row in records:
        if (not isinstance(row, dict) or row.get('domain') != 'stay'
                or type(row.get('page')) is not int or row['page'] < 1
                or not isinstance(row.get('text'), str) or row['page'] in mapped):
            raise ValueError('Unexpected, duplicate or non-stay page')
        mapped[row['page']] = row['text']
    return mapped


def impact(monitor=None, candidate=None):
    """Report possible impact, never infer a rule change from a document diff."""
    result = {'mode': 'review_only', 'reference': SOURCE, 'sourceAlerts': [],
              'pageDiffs': [], 'possibleImpact': [], 'unmappedAlerts': [],
              'baselineGaps': [], 'pendingReaderChanges':pending_impacts(read(PENDING))}
    affected = set()
    if monitor:
        report = read(monitor)
        if not isinstance(report, dict) or not isinstance(report.get('results'), list):
            raise ValueError('Expected a source monitor results array')
        for event in report['results']:
            if not isinstance(event, dict):
                raise ValueError('Bad source event')
            key = event.get('id') or event.get('source_id')
            if not isinstance(key, str) or event.get('state') not in ('changed', 'new', 'missing', 'no_baseline'):
                continue
            if event['state'] == 'no_baseline':
                result['baselineGaps'].append(key)
                continue
            if key.startswith('stay_manual_'):
                affected.update(p for refs in BINDINGS.values() for loc in refs.values()
                                for p in loc if isinstance(p, int))
            elif key in ('act_36','rule_49_3'):
                affected.add(key)
            else:
                result['unmappedAlerts'].append(key)
                continue
            result['sourceAlerts'].append({'id':key, 'state':event['state']})
    if candidate:
        old, new = pages(CORPUS), pages(candidate)
        for page in sorted(set(old) | set(new)):
            if old.get(page) == new.get(page):
                continue
            affected.add(page)
            diff = list(unified_diff(old.get(page, '').splitlines(), new.get(page, '').splitlines(),
                                     fromfile=SOURCE, tofile='candidate', n=1, lineterm=''))
            result['pageDiffs'].append({'page':page, 'diff':diff[:60], 'truncated':len(diff)>60})
    for key, refs in BINDINGS.items():
        base, proc = key.split('.')
        ids = [requirement_id(key, ref) for ref, loc in refs.items() if affected.intersection(loc)]
        if ids:
            result['possibleImpact'].append({'procedure':proc,
                'scope': SCOPES[base] if proc != 'address' else ['registered_foreign_resident'], 'requirements':ids})
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--monitor', type=Path, help='check_source_updates.py --local-only --json output')
    parser.add_argument('--candidate', type=Path, help='Public stay manual page corpus for page-level diff')
    parser.add_argument('--build', action='store_true')
    args = parser.parse_args()
    if args.monitor or args.candidate:
        if args.build:
            parser.error('Candidates and monitor reports are review-only.')
        print(json.dumps(impact(args.monitor, args.candidate), ensure_ascii=False, indent=2))
        return
    before = SCRIPT.read_text(encoding='utf8')
    start, end = '// BEGIN PINNED EVIDENCE', '// END PINNED EVIDENCE'
    if before.count(start) != 1 or before.count(end) != 1:
        raise ValueError('Evidence snapshot delimiters missing')
    data = snapshot()
    rows = data.pop('rows')
    generated = json.dumps(data, ensure_ascii=False, indent=2)[:-2] + ',\n  "rows": {\n'
    groups = []
    for key, items in rows.items():
        lines = ',\n'.join('      ' + json.dumps(item, ensure_ascii=False) for item in items)
        groups.append(f'    "{key}": [\n{lines}\n    ]')
    generated += ',\n'.join(groups) + '\n  }\n}'
    after = before.split(start)[0] + start + '\nconst data = ' + generated + ';\n' + end + before.split(end)[1]
    if args.build:
        SCRIPT.write_text(after, encoding='utf8')
    elif after != before:
        raise SystemExit('Stale evidence. Review then run python3 scripts/preparation_evidence.py --build')
    print('Preparation evidence verified against pinned guidance, active approved PDF and registry.')


if __name__ == '__main__':
    main()
