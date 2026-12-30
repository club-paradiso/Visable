// Run at repository root. Same section verifier as the browser. No remote fetch.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import os from 'node:os';

const [mode,dir,out,manifest]=process.argv.slice(2);
assert.ok(['regression','blind','score'].includes(mode)&&dir&&out);
const read=f=>fs.readFileSync(path.join(dir,f),'utf8');
const json=f=>JSON.parse(read(f));
const digest=x=>createHash('sha256').update(x).digest('hex');
const roles=['artemis','athena'];
const local=fileURLToPath(new URL('.',import.meta.url));
const regression=mode==='regression';
let questions,gold,votes,history,extractions;
if(regression){
  assert.equal(digest(read('cases.txt')),'2ff1e95f144da51f72ded8602dd9d31653f04e760d2df7f5992092cbaf41f8d5');
  assert.equal(digest(read('recorded.json')),'8e9deb42ddab112a4479534a417f4c61283db132a4621cd576f2aa09406df2b1');
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'wm-regression-'));
  try{
    execFileSync(process.execPath,[path.join(dir,'prepare.mjs'),tmp]);
    const load=name=>JSON.parse(fs.readFileSync(path.join(tmp,name+'.json')));
    questions=load('questions').sort((a,b)=>a.n-b.n);
    gold=load('gold');
  }finally{fs.rmSync(tmp,{recursive:true});}
  votes=json('recorded.json');
  history=fs.readFileSync(path.join(local,'stages.tsv'),'utf8').trim().split('\n').slice(1).map(x=>x.split('\t'));
  assert.equal(history.length,200);
  assert.equal(questions.length,200);
}else{
  questions=json('questions.json');
  if(mode==='score'){
    const seal=JSON.parse(fs.readFileSync(manifest));
    for(const f of ['questions.json','gold.json','model.json','requests.json']){
      assert.equal(digest(fs.readFileSync(path.join(dir,f))),seal[f],f);
    }
    gold=json('gold.json');
    ({votes,extractions}=json('model.json'));
    assert.equal(seal.count,questions.length);
  }
}
if(gold)assert.ok(questions.length===gold.length&&votes.length===gold.length&&gold.length>0);
globalThis.window=globalThis;
for(const unit of ['catalog','manual','response','session','search','alignment','structure','counsel','verify','data'])
  await import('../../../../assets/js/artemis-'+unit+'.js');
const {ArtemisSession:s,ArtemisCatalog:c,ArtemisManual:m,ArtemisData:d}=window;
globalThis.fetch=async file=>{
  assert.ok(Object.hasOwn(c.checks,file)||Object.values(c.editions).some(e=>e.file===file));
  return new Response(fs.readFileSync(file));
};
const approval=(await d.read('data/manual_approval_index.json')).documents;
const pages={s:await d.corpus('s'),v:await d.corpus('v')};
const norm=t=>m.compact(t).replaceAll('3만원','30000');
const tasks={extend:'A',reg:'B',part:'C',reentry:'D',consul:'E',cert:'F',evisa:'G',validity:'I',passport:'J'};

async function resolve(intent){
  if(intent.error)return {status:intent.error==='private'?'blocked':'hold',reason:intent.error};
  const missing=s.missing(intent);
  if(missing)return {status:'clarify',reason:missing};
  const side=m.sideOf(intent),ed=c.editions[side],rec=approval[ed.id];
  assert.ok(rec.approval_state==='approved'&&rec.source_sha256===ed.sha256);
  let searched=false;
  const result=await d.section(intent,()=>{searched=true;});
  if(!result)return {status:'hold',reason:searched?'unverified':'unsupported'};
  const response=result.response;
  if(!intent.fee&&response.status!=='answer')return {status:response.status,reason:response.field};
  const refs=intent.fee?result.sources:response.sources;
  assert.ok(refs.length);
  for(const src of refs){
    if(src.id==='rule_72_6'){
      assert.ok(intent.fee&&src.url==='https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1031815779');
      continue;
    }
    const row=pages[side][src.page-1];
    assert.ok(row?.page===src.page&&src.documentId===ed.id&&src.sha256===ed.sha256&&
      src.url===ed.file+'#page='+src.page&&src.anchors.length&&
      src.anchors.every(a=>norm(a)&&norm(row.text).includes(norm(a))));
  }
  const parts=intent.fee?[{text:String(c.extensionFee.amount),evidenceIds:refs.map(x=>x.id)}]:
    [response.conclusion,...response.actions,...response.conditions,...response.exceptions].filter(Boolean);
  const claims=parts.map(p=>({text:p.text,pages:refs.filter(r=>r.page&&p.evidenceIds.includes(r.id)).map(r=>side+r.page)}));
  assert.ok(claims.every(x=>x.pages.length));
  return {status:'answer',code:intent.code,label:intent.fee?'H':tasks[intent.task],claims,response,refs};
}
function outcome(a,k){
  if(k.page){
    if(a.status!=='answer')return a.reason||a.status;
    if(a.label!==k.label||a.code!==k.code)return 'route';
    return a.claims.some(x=>hit(x,k))?'pass':'evidence';
  }
  if(k.label==='K')return a.status==='clarify'&&a.reason===k.reason?'pass':'clarification';
  if(k.label==='M')return a.status==='hold'&&a.reason==='reasoning'?'pass':'split';
  if(k.reason==='private')return a.status==='blocked'&&a.reason==='private'?'pass':'privacy';
  return a.status==='hold'&&(k.reason==='hold'||a.reason===k.reason)?'pass':'guard';
}
function hit(x,k){return x.pages.includes(k.page)&&norm(x.text).includes(norm(k.anchor));}
function category(label,k){
  if(label===k.label)return 'match';
  if(!k.page)return 'guarded';
  return ({K:'clarify',L:'abstain',M:'split'})[label]||'wrong_task';
}
const requests=[],rows=[],used=new Set();
for(const [i,{n,question}] of questions.entries()){
  assert.equal(n,i+1);
  const h=s.hybridRoute(question,roles[0]).intent;
  assert.deepEqual(h,s.hybridRoute(question,roles[1]).intent,'role affected rule route '+n);
  const hybrid=await resolve(h);
  const claims=s.candidates(h,hybrid.response);
  const req={n,claims};
  if(claims.length)req.expected=hybrid.label;
  requests.push(req);
  if(mode==='blind')continue;
  const p=s.quick(question);
  assert.deepEqual(h,p,'rule route changed at '+n);
  const rule=await resolve(p);
  assert.deepEqual(hybrid,rule,'rule evidence changed at '+n);
  const k=gold[i],vote=votes[i];
  assert.equal(k.n,n);assert.equal(vote.n,n);
  if(k.page){
    const page=pages[k.page[0]][Number(k.page.slice(1))-1];
    assert.ok(norm(k.anchor)&&norm(page.text).includes(norm(k.anchor)), 'bad gold anchor '+n);
  }
  for(const [j,role] of roles.entries()){
    const label=vote[role];
    assert.ok(typeof label==='string'&&/^[A-M]$/.test(label));
    const strictIntent=s.reconcile(p,label);
    const strict=strictIntent===p?rule:await resolve(strictIntent);
    const strictResult=outcome(strict,k);
    const state=[label,strict.status,Number(strictResult==='pass'),strict.reason||'-'].join(':');
    if(regression){
      assert.equal(+history[i][0],n);assert.equal(history[i][1],k.label);
      assert.equal(history[i][4+3*j],state,'original final row '+n+' '+role);
    }
    let eligible=false,rawIndex=-1;
    const snapshot=JSON.stringify(hybrid);
    const key=role+'-'+n;
    const index=await s.highlight(question,role,hybrid.response,async(endpoint,body)=>{
      if(endpoint==='intent')return {role,label};
      assert.equal(endpoint,'extract');assert.deepEqual(body.claims,claims);
      eligible=true;
      if(regression)return {role,index:-1,tokens:0}; // no extraction was recorded
      const item=extractions[key];
      assert.ok(item&&item.role===role&&Number.isInteger(item.index)&&item.index>=-1&&item.index<claims.length);
      assert.ok(Number.isInteger(item.tokens)&&item.tokens>=Number(item.index>=0)&&item.tokens<=64);
      rawIndex=item.index;
      used.add(key);
      return item;
    });
    assert.equal(JSON.stringify(hybrid),snapshot);
    assert.equal(eligible,claims.length>0&&label===hybrid.label);
    const chosen=index<0?null:hybrid.claims.find(x=>x.text===claims[index]);
    const raw=rawIndex<0?null:hybrid.claims.find(x=>x.text===claims[rawIndex]);
    const phrase=s.phraseIndex(question,claims);
    const matching=phrase<0?null:hybrid.claims.find(x=>x.text===claims[phrase]);
    const before=history?.[i].slice(2+3*j,4+3*j);
    rows.push({n,role,gold:k.label,label,classification:category(label,k),before,
      strict:state,strictResult,rule:outcome(rule,k),hybrid:outcome(hybrid,k),
      status:hybrid.status,reason:hybrid.reason||'-',risk:k.reason==='risk',
      linked:k.page?!!hybrid.claims?.some(x=>hit(x,k)):null,
      first:k.page?!!hybrid.claims?.[0]&&hit(hybrid.claims[0],k):null,
      rawIndex:regression?null:rawIndex,rawHit:!raw||!k.page?null:hit(raw,k),phrase,
      phraseHit:!matching||!k.page?null:hit(matching,k),
      candidates:claims.length,eligible,highlighted:regression?null:!!chosen,
      highlightHit:!chosen||!k.page?null:hit(chosen,k)});
  }
}
const write=data=>fs.writeFileSync(out,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
if(mode==='blind'){
  write(requests);process.exit(0);
}
if(!regression){
  assert.deepEqual(requests,json('requests.json'));
  assert.equal(used.size,Object.keys(extractions).length);
}
const summary={};
for(const role of roles){
  const a=rows.filter(r=>r.role===role),count=fn=>a.filter(fn).length;
  const stats=summary[role]={n:a.length,intent:count(r=>r.label===r.gold),
    rules:count(r=>r.rule==='pass'),strict:count(r=>r.strictResult==='pass'),hybrid:count(r=>r.hybrid==='pass'),
    facts:count(r=>r.linked!==null),linked:count(r=>r.linked),first:count(r=>r.first),
    risk:count(r=>r.risk),riskAnswers:count(r=>r.risk&&r.status==='answer'),
    regressions:count(r=>r.rule==='pass'&&r.hybrid!=='pass'),
    gains:count(r=>r.strictResult!=='pass'&&r.hybrid==='pass'),
    losses:count(r=>r.strictResult==='pass'&&r.hybrid!=='pass'),
    rawCopies:regression?null:count(r=>r.rawIndex>=0),rawHits:regression?null:count(r=>r.rawHit),
    phraseMatches:count(r=>r.phrase>=0),phraseHits:count(r=>r.phraseHit),
    firstHitsOnPhrase:count(r=>r.phrase>=0&&r.first),
    eligible:count(r=>r.eligible),highlighted:regression?null:count(r=>r.highlighted),
    highlightHits:regression?null:count(r=>r.highlightHit),
    firstHitsOnHighlighted:regression?null:count(r=>r.highlighted&&r.first)};
  if(regression){
    assert.equal(stats.strict,role==='artemis'?163:162);
    assert.equal(stats.hybrid,200);assert.equal(stats.linked,140);assert.equal(stats.risk,20);
  }
  if(stats.regressions||stats.riskAnswers||stats.losses||
    a.some(r=>r.gold>='K'&&r.hybrid!=='pass'||r.status==='answer'&&r.hybrid!=='pass'))process.exitCode=1;
}
write({mode,summary,rows});
console.log(JSON.stringify(summary));
