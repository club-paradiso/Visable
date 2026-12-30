"""Synthetic inputs. No labels or reference answers on the inference branch."""
from pathlib import Path
import json, sys, time, os, subprocess, hashlib
from runtime import Worker, WEIGHTS
role, binary, tmp = sys.argv[1:]
folder = Path(tmp)
data = json.loads((folder/'questions.json').read_text())
assert len(data)==200 and all(set(x)=={'n','question'} and x['n']==i for i,x in enumerate(data,1))
worker = Worker(binary, {role:folder/'model.gguf'}, threads=min(os.cpu_count() or 2, 6))
print('VERIFIED', role, WEIGHTS[role])
shard = int(os.environ.get('PART', '0'))
stride = int(os.environ.get('STRIDE', '1'))
batch = data[shard::stride]
pred = {}
try:
    for row in batch:
        t=time.monotonic()
        result, = worker.classify(role,[row['question']])
        pred[row['n']]=result['label']
        print('VOTE',row['n'],result['label'],round(time.monotonic()-t,3))
        print('LOGITS',row['n'], json.dumps(result['logits'],separators=(',',':')))
    subprocess.run(['node','scripts/artemis/local/hybrid/evaluate.mjs','blind',folder,folder/'requests.json'],check=True)
    print('REQUESTS',hashlib.sha256((folder/'requests.json').read_bytes()).hexdigest())
    reqs=json.loads((folder/'requests.json').read_text())
    for row in batch:
        n=row['n']
        req=reqs[n-1]
        assert n==req['n']
        if req['claims'] and pred[n]==req['expected']:
            t=time.monotonic()
            answer=worker.extract(role,row['question'],req['claims'])
            print('PICK',n,answer['index'],answer['tokens'],round(time.monotonic()-t,3))
finally:
    worker.close()
print('FINISHED',role,len(pred))
