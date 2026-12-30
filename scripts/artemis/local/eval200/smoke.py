"""Infer from shuffled questions only, then exercise exact sentence reproduction."""
from pathlib import Path
import json, sys, time, os
from runtime import Worker, WEIGHTS

role, binary, tmp = sys.argv[1:]
folder = Path(tmp)
worker = Worker(binary, {role:folder/'model.gguf'}, threads=min(os.cpu_count() or 2, 6))
try:
    choices = ['연두 창구는 종이 지도를 배부합니다.', '보라 창구는 파란 우산을 배부합니다.']
    other = ['햇빛관은 빨간 수건을 제공합니다.', '달빛관은 흰 모자를 제공합니다.']
    tests = [('연두 창구에서 받는 물건은 무엇인가요?',choices,0),
             ('보라 창구의 배부 물품이 궁금합니다.',choices,1),
             ('달빛관에서 무엇을 받을 수 있나요?',other,1),
             ('햇빛관 물품은 뭔가요?',other,0)]
    ok = 0
    for i,(q,claims,expected) in enumerate(tests):
        result=worker.extract(role,q,claims)
        print('MATCH',role,i,expected,result['index'],result['tokens'],flush=True)
        ok += result['index']==expected
    print('MATCHES',role,ok,len(tests),flush=True)
    print('RESET',role,worker.classify(role,['D-2 시간제취업 허가 서류'])[0]['label'])
finally:
    worker.close()
