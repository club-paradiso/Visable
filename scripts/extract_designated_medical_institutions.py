#!/usr/bin/env python3
"""Extract the MOJ designated medical institution list from the official PDF.

Usage:
  python3 scripts/extract_designated_medical_institutions.py <official.pdf> <YYYY-MM-DD>

The PDF is the HiKorea attachment
"법무부지정_건강검진가능_의료기관현황(YYYY.M.D.).pdf". Extraction uses
pdftotext -bbox word coordinates: columns are split by x position and each
word is assigned to the serial-number row whose vertical centre is nearest,
which keeps wrapped institution names/addresses with their row. The script
refuses to write output unless serials are continuous from 1 and every row
has a name, address and phone; a blank region cell is filled from the
address province and reported, never silently invented.
"""
import json
import os
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET

REGIONS = ['강원', '경기', '경남', '경북', '광주', '대구', '대전', '부산', '서울',
           '세종', '울산', '인천', '전남', '전북', '제주', '충남', '충북']
HEADER_WORDS = {'연번', '지역', '의료기관명', '의료기관주소', '전화번호',
                '(광역시', '도별', '의료기관', '주소의', '․', '법무부지정',
                '채용신체검사', '및', '건강진단', '현황'}
PROVINCE_TO_REGION = {
    '강원특별자치도': '강원', '경기도': '경기', '경상남도': '경남', '경상북도': '경북',
    '광주광역시': '광주', '전남광주통합특별시': '광주', '대구광역시': '대구',
    '대전광역시': '대전', '부산광역시': '부산', '서울특별시': '서울',
    '세종특별자치시': '세종', '울산광역시': '울산', '인천광역시': '인천',
    '전라남도': '전남', '전북특별자치도': '전북', '제주특별자치도': '제주',
    '충청남도': '충남', '충청북도': '충북',
}


def normalize(text):
    text = re.sub(r'\s+', ' ', text or '').strip()
    # pdftotext splits digit+suffix tokens ("419 번길", "4 층", "( 의 )").
    text = re.sub(r'(\d)\s+(번길|길|로|층|호|동|가)(?=\s|$|,)', r'\1\2', text)
    text = re.sub(r'([가-힣])\s+(\d+(?:길|로))(?=\s|$)', r'\1\2', text)
    text = re.sub(r'\(\s+', '(', text)
    text = re.sub(r'\s+\)', ')', text)
    text = re.sub(r'\s+,', ',', text)
    text = text.rstrip(' .)')
    return text.strip()


def page_words(page):
    out = []
    for w in page.iter():
        if w.tag.endswith('word'):
            out.append((float(w.get('xMin')), float(w.get('yMin')),
                        float(w.get('xMax')), float(w.get('yMax')), w.text or ''))
    return out


def column(words, x0, x1):
    sel = [w for w in words if x0 <= w[0] < x1]
    lines = {}
    for w in sel:
        centre = (w[1] + w[3]) / 2
        key = next((k for k in lines if abs(k - centre) < 6), None)
        if key is None:
            key = centre
            lines[key] = []
        lines[key].append(w)
    parts = [' '.join(w[4] for w in sorted(lines[k], key=lambda w: w[0]))
             for k in sorted(lines)]
    return normalize(' '.join(parts))


def extract(pdf_path):
    with tempfile.NamedTemporaryFile(suffix='.xml', delete=False) as tmp:
        bbox_path = tmp.name
    try:
        subprocess.run(['pdftotext', '-bbox', pdf_path, bbox_path], check=True)
        root = ET.parse(bbox_path).getroot()
    finally:
        os.unlink(bbox_path)
    records = []
    for page in root.iter():
        if not page.tag.endswith('page'):
            continue
        words = page_words(page)
        serials = sorted(
            (w for w in words if w[0] < 45 and w[1] > 40
             and re.fullmatch(r'\d{1,4}', w[4])),
            key=lambda w: w[1])
        for idx, serial in enumerate(serials):
            cy = (serial[1] + serial[3]) / 2
            prev_cy = (serials[idx - 1][1] + serials[idx - 1][3]) / 2 if idx else 40
            next_cy = ((serials[idx + 1][1] + serials[idx + 1][3]) / 2
                       if idx + 1 < len(serials) else 830)
            lo = (prev_cy + cy) / 2 if idx else 40
            hi = (cy + next_cy) / 2 if idx + 1 < len(serials) else 830
            mine = [w for w in words
                    if lo <= (w[1] + w[3]) / 2 < hi and w is not serial
                    and w[4] not in HEADER_WORDS
                    and '가나다순' not in w[4]
                    and not re.fullmatch(r'\(\d{4}\.|11\.|30\.\)|\d{1,2}\.\)', w[4])]
            records.append({
                'serial_no': int(serial[4]),
                'region': column(mine, 45, 70),
                'institution_name': column(mine, 70, 215),
                'address': column(mine, 215, 470),
                'phone': column(mine, 470, 600),
            })
    records.sort(key=lambda r: r['serial_no'])
    return records


def main():
    if len(sys.argv) != 3:
        print(__doc__)
        return 2
    pdf_path, source_date = sys.argv[1], sys.argv[2]
    records = extract(pdf_path)
    serials = [r['serial_no'] for r in records]
    if serials != list(range(1, len(records) + 1)):
        print(f'FAIL: serials not continuous: {len(records)} rows, '
              f'max {max(serials) if serials else 0}', file=sys.stderr)
        return 1
    notes = []
    for rec in records:
        if not rec['region']:
            province = rec['address'].split(' ')[0]
            rec['region'] = PROVINCE_TO_REGION.get(province, '')
            notes.append(f"serial {rec['serial_no']}: blank region cell in the "
                         f"official PDF; assigned {rec['region']} from its address.")
        if rec['region'] not in REGIONS or not rec['institution_name'] \
                or not rec['address'] or not re.search(r'\d', rec['phone']):
            print(f'FAIL: incomplete record {rec}', file=sys.stderr)
            return 1
    institutions = [{
        'id': f"med-{i + 1:04d}",
        'serial_no': r['serial_no'],
        'region': r['region'],
        'institution_name': r['institution_name'],
        'address': r['address'],
        'phone': r['phone'],
        'source_title': '법무부지정 채용신체검사 및 건강진단 의료기관 현황',
        'source_date': source_date,
        'source_file': os.path.basename(pdf_path),
        'verification_status': 'source_pdf_table_extracted',
    } for i, r in enumerate(records)]
    data = {
        '_meta': {
            'source_title': '법무부지정 채용신체검사 및 건강진단 의료기관 현황',
            'source_date': source_date,
            'source_file': os.path.basename(pdf_path),
            'source_url': 'https://www.hikorea.go.kr/board/BoardNtcDetailR.pt'
                          '?BBS_SEQ=1&BBS_GB_CD=BS10&NTCCTT_SEQ=365&page=1',
            'schema_version': 1,
            'record_count': len(institutions),
            'verification_status': 'source_pdf_table_extracted',
            'notes': notes + [
                'Extracted with scripts/extract_designated_medical_institutions.py '
                '(pdftotext -bbox column assignment); serials verified continuous.',
                'Designated institutions do not all offer every test; the official '
                'notice requires calling the institution to confirm the needed '
                'document can be issued before visiting, and submitting the issued '
                'document sealed.',
            ],
        },
        'regions': REGIONS,
        'institutions': institutions,
    }
    out = os.path.join(os.path.dirname(__file__), '..', 'data',
                       f"designated_medical_institutions_{source_date.replace('-', '_')}.json")
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'OK: wrote {len(institutions)} records to {os.path.normpath(out)}')
    for note in notes:
        print('NOTE:', note)
    return 0


if __name__ == '__main__':
    sys.exit(main())
