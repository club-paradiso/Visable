"""Render the regression JSON and original eval200 case text as one UTF-8 row per model and question."""
import csv
import json
from pathlib import Path
import sys

labels = dict(zip('ABCDEFGHIJKLM','기간 연장,등록·거소,시간제취업,재입국,공관 사증,발급인정,전자사증,F-6 수수료,서류 유효기간,여권 유효기간,되묻기,보류,업무 분리'.split(',')))
states={'answer':'답변','blocked':'차단','clarify':'되묻기','hold':'보류'}
reasons={'numbers':'금액·수치 규칙','private':'개인정보 규칙','unsupported':'지원 범위 밖',
         'reasoning':'복합 업무 분리','risk':'위험 보호','uncertain':'모델 불일치',
         'code':'자격','student':'학생 유형','family':'가족 유형','stage':'연장 단계',
         'course':'과정','visit':'방문 목적','side':'매뉴얼 구분','task':'업무','-':'—'}
kinds={'match':'일치','guarded':'모델 불일치 · 보호 동작 유지','abstain':'불필요한 보류 선택',
       'split':'불필요한 업무 분리 선택','clarify':'불필요한 되묻기 선택','wrong_task':'다른 업무 선택'}


def stage(s):
    label, status, ok, why = s.split(':')
    note = reasons[why]
    if ok=='0' and why=='unsupported':
        note = '관련 절 검색 후 근거 검증 미충족'
    if ok=='0' and status=='clarify':
        note = '검색 후 추가 조건 요구'
    return [labels[label], states[status], note, int(ok)]


def export(score, cases, dest):
    data=json.loads(score.read_text())
    questions=[line.split('|',1) for line in cases.read_text().splitlines() if '|' in line]
    rows=data['rows']
    if data['mode']!='regression' or len(rows)!=400 or len(questions)!=200:
        raise ValueError('expected eval200 results')
    with open(dest,'x',encoding='utf-8-sig',newline='') as stream:
        out=csv.writer(stream)
        out.writerow(['번호','모델','질문','기대 업무','지정 근거·사유'] +
                     [t+' '+k for t in ('최초','지시 수정','최종 기존 경로') for k in ('분류','동작','사유','통과')] +
                     ['최종 분류 진단','최초 대비 최종 동작','기존 경로 검색 단계','규칙 통과','하이브리드 동작',
                      '하이브리드 사유','하이브리드 통과','지정 문구·쪽 일치','첫 문장 일치','강조 후보 수','저장 분류상 추출 가능'])
        for r in rows:
            target,q=questions[r['n']-1]
            first,mid,final=map(stage,[*r['before'],r['strict']])
            change=('통과 유지' if final[3] else '실패 유지') if first[3]==final[3] else ('개선' if final[3] else '회귀')
            gate=('보호 동작' if r['gold']>='K' else '지정 근거 확인' if final[3] else '검색 전 보류')
            out.writerow([r['n'],r['role'],q,labels[r['gold']],target,*first,*mid,*final,kinds[r['classification']],
                          change,gate,int(r['rule']=='pass'),states[r['status']],reasons[r['reason']],int(r['hybrid']=='pass'),
                          *[int(r[key]) if r[key] is not None else '' for key in ('linked','first')],
                          r['candidates'],int(r['eligible'])])


if __name__=='__main__':
    export(*map(Path,sys.argv[1:]))
