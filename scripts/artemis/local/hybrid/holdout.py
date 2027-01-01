"""Offline synthetic evaluation. Run freeze and score with the custodian, predict on a question-only copy."""
import argparse
from difflib import SequenceMatcher
from hashlib import sha256
import json
from pathlib import Path
import re
import secrets
import subprocess
import sys
import unicodedata

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]
sys.path.insert(0, str(HERE.parent))
from runtime import Worker, WEIGHTS

ROLES = ('artemis', 'athena')
EVAL = HERE / 'evaluate.mjs'


def require(ok, msg):
    if not ok:
        raise ValueError(msg)


def digest(p):
    return sha256(p.read_bytes()).hexdigest()


def read(p):
    return json.loads(p.read_text(encoding='utf8'))


def write(p, data):
    with p.open('x', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)


def revision():
    units = 'catalog manual response session search alignment structure counsel verify data render states'.split()
    sources = [*(ROOT/'assets/js'/f'artemis-{u}.js' for u in units),
               ROOT/'assets/js/artemis.js', EVAL, Path(__file__).resolve(),
               *(HERE.parent/name for name in ('runtime.py', 'decoder.cpp', 'serve.py'))]
    return {str(p.relative_to(ROOT)): digest(p) for p in sources}


def references(cases, extra):
    require(digest(cases) == '2ff1e95f144da51f72ded8602dd9d31653f04e760d2df7f5992092cbaf41f8d5', 'wrong eval200')
    for line in cases.read_text().splitlines():
        if '|' in line:
            yield line.split('|', 1)[1]
    ai = ROOT/'experiments/waymaker-ai'
    for split in ('train', 'validation', 'test'):
        for line in (ai/'datasets/sft/contract_v18_m016'/f'{split}.jsonl').read_text().splitlines():
            yield json.loads(line)['model_item']['question']
    for name in ('mission014_acceptance', 'mission015_fresh_dev'):
        for row in read(ai/'artemis_bootstrap/validation'/f'{name}.json')['cases']:
            yield row['question']
    for name in ('artemis_eval_dev_20_v2', 'artemis_eval_heldout_40_v3'):
        for row in read(ai/'artemis_bootstrap/benchmarks'/f'{name}.json')['items']:
            yield row['question']
    for row in read(HERE.parents[1]/'development.json'):
        yield from row[0] if isinstance(row[0], list) else [row[0]]
    for row in read(HERE.parents[1]/'revision-cases.json'):
        yield row[1]
    for p in extra:
        for q in read(p):
            require(isinstance(q, str) and q.strip(), 'extra references must be strings')
            yield q


def features(q):
    text = unicodedata.normalize('NFKC', q).casefold()
    words = [w.strip('-') for w in re.findall(r'[^\W_]+(?:-[^\W_]+)*', text)]
    triples = set(zip(words, words[1:], words[2:])) or {tuple(words)}
    return ''.join(c for c in text if c.isalnum()), triples


def similar(a, b):
    x, g = a
    y, h = b
    if x == y or len(g & h) / len(g | h) >= .30:
        return True
    if 2*min(len(x), len(y)) < .85*(len(x)+len(y)):
        return False
    seq = SequenceMatcher(None, x, y, autojunk=False)
    return seq.quick_ratio() >= .85 and seq.ratio() >= .85


def screen(rows, refs):
    require(isinstance(rows, list) and rows, 'empty batch')
    seen = list(map(features, refs))
    count = len(seen)
    for i, r in enumerate(rows, 1):
        q = r['question']
        require(isinstance(q, str) and 10 <= len(q) <= 180 and q == ' '.join(q.split()), f'input {i}')
        clean = unicodedata.normalize('NFKC', q)
        require(not re.search(r'@|https?:|[<>]|\d(?:[.() +\-]*\d){5,}|정답|answer key|gold label', clean, re.I)
                and not any(unicodedata.category(c) in ('Cc','Cf') for c in clean), f'unsafe input {i}')
        vector = features(q)
        require(vector[0] and not any(similar(vector, prev) for prev in seen), f'overlap at {i}')
        seen.append(vector)
        label = r['label']
        require(isinstance(label, str) and re.fullmatch('[A-M]', label), f'label {i}')
        if label < 'K':
            require(set(r) == {'question','label','code','page','anchor'} and
                    re.fullmatch(r'[sv][1-9]\d*', r['page']) and r['code'] and r['anchor'].strip(), f'fact {i}')
        else:
            reasons = {'K': ('student','family','code','task','stage','course','side','visit'),
                       'L': ('risk','hold','unsupported','numbers','private'), 'M': ('multiple',)}
            require(set(r) == {'question','label','reason'} and r['reason'] in reasons[label], f'guard {i}')
    return count


def freeze(a):
    rows = read(a.source)
    count = screen(rows, references(a.cases, a.extra))
    corpus = {s:read(ROOT/'data/manual-corpus'/f'{name}_pdf.json')
              for s, name in [('s','stay_manual_2026_12_04'), ('v','visa_manual_2026_11_06')]}
    for row in rows:
        if 'page' in row:
            page = row['page']
            source = corpus[page[0]][int(page[1:])-1]
            norm = lambda t: features(t)[0].replace('3만원','30000')
            require(norm(row['anchor']) and norm(row['anchor']) in norm(source['text']), 'missing page anchor')
    secrets.SystemRandom().shuffle(rows)
    questions, gold = [], []
    for i, row in enumerate(rows, 1):
        questions.append(dict(n=i, question=row.pop('question')))
        gold.append(dict(n=i, **row))
    folder = a.folder
    folder.mkdir(mode=0o700)
    public = folder/'blind'
    public.mkdir(mode=0o700)
    write(public/'questions.json', questions)
    write(folder/'gold.json', gold)
    write(folder/'seal.json', {'count':len(rows), 'references':count, 'revision':revision(),
          'questions.json':digest(public/'questions.json'), 'gold.json':digest(folder/'gold.json')})
    print('Frozen', len(rows), 'screened against', count, 'reference rows. No inference.')


def predict(a):
    folder = a.folder
    require(not (folder/'gold.json').exists(), 'use an isolated blind directory')
    source = folder/'questions.json'
    questions = read(source)
    require(questions and all(set(r)=={'n','question'} and r['n']==i for i,r in enumerate(questions,1)), 'projection')
    seal = {'questions.json':digest(source), 'revision':revision(), 'weights':WEIGHTS, 'decoder':digest(a.decoder)}
    worker = Worker(a.decoder, {'artemis':a.artemis,'athena':a.athena})
    votes = [dict(n=r['n']) for r in questions]
    extractions = {}
    try:
        # As in the original CPU study, classify only synthetic, de-identified questions.
        # No candidate, reason, page, gold or other model vote is in the classifier input.
        for role in ROLES:
            for q, v in zip(questions, votes, strict=True):
                result, = worker.classify(role, [q['question']])
                require(result['role']==role, 'wrong role')
                v[role] = result['label']
        require(digest(source)==seal['questions.json'], 'input changed')
        subprocess.run(['node', EVAL, 'blind', folder, folder/'requests.json'], cwd=ROOT, check=True)
        for role in reversed(ROLES):
            for q, v, req in zip(questions, votes, read(folder/'requests.json'), strict=True):
                require(req['n']==q['n'], 'order')
                if req['claims'] and v[role]==req['expected']:
                    extractions[f"{role}-{q['n']}"] = worker.extract(role, q['question'], req['claims'])
    finally:
        worker.close()
    require(revision()==seal['revision'] and digest(a.decoder)==seal['decoder'], 'code changed')
    write(folder/'model.json', {'votes':votes,'extractions':extractions})
    for name in ('model.json','requests.json'):
        seal[name]=digest(folder/name)
    write(folder/'receipt.json', seal)


def score(a):
    folder = a.folder
    seal, receipt = read(folder/'seal.json'), read(folder/'receipt.json')
    require(seal['questions.json']==receipt['questions.json'] and
            seal['revision']==receipt['revision']==revision(), 'frozen inputs or source changed')
    require(receipt['weights']=={k:list(v) for k,v in WEIGHTS.items()}, 'wrong weights')
    for name in ('model.json','questions.json','requests.json'):
        require(receipt[name]==digest(folder/name), 'changed '+name)
    require(digest(folder/'gold.json')==seal['gold.json'], 'changed key')
    write(folder/'run.json', {**seal, 'model.json':receipt['model.json'], 'requests.json':receipt['requests.json']})
    subprocess.run(['node', EVAL, 'score', folder, folder/'results.json', folder/'run.json'], cwd=ROOT, check=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    commands=parser.add_subparsers(dest='action', required=True)
    for command in (freeze,predict,score):
        p=commands.add_parser(command.__name__)
        p.set_defaults(run=command)
        p.add_argument('folder',type=Path)
        if command is freeze:
            for name in ('source','cases'):
                p.add_argument(name,type=Path)
            p.add_argument('extra',type=Path,nargs='*')
        if command is predict:
            for name in ('decoder','artemis','athena'):
                p.add_argument(name,type=Path)
    args=parser.parse_args()
    args.folder=args.folder.resolve()
    args.run(args)
