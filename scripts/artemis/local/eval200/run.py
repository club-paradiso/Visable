"""Infer from shuffled questions only, then exercise exact sentence reproduction."""
from pathlib import Path
import json, sys, time, os
from runtime import Worker, WEIGHTS

role, binary, tmp = sys.argv[1:]
folder = Path(tmp)
data = json.loads((folder/'questions.json').read_text())
assert len(data) == 200
start = time.monotonic()
worker = Worker(binary, {role:folder/'model.gguf'}, threads=min(os.cpu_count() or 2, 6))
print('VERIFIED', role, WEIGHTS[role])
try:
    with (folder/'out.jsonl').open('x') as out:
        for offset in range(0, 200, 8):
            tasks = data[offset:offset+8]
            rows = worker.classify(role, [q['question'] for q in tasks])
            assert len(rows) == 8
            for task,row in zip(tasks,rows):
                out.write(json.dumps(dict(n=task['n'], **row))+'\n')
            out.flush()
            print('INFERRED', role, offset+8, round(time.monotonic()-start, 2))
    # Purely fictional documents; no manual advice.
    for q in ['연두 창구에서 받는 물건은 무엇인가요?', '보라 창구의 배부 물품이 궁금합니다.']:
        result = worker.extract(role, q, ['연두 창구는 종이 지도를 배부합니다.', '보라 창구는 파란 우산을 배부합니다.'])
        print('SENTENCE', role, q[:2], result['index'], result['tokens'])
finally:
    worker.close()
