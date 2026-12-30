import fs from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const [role,dir]=process.argv.slice(2),read=name=>fs.readFileSync(path.join(dir,name),'utf8');
const sort=arr=>arr.sort((a,b)=>a.n-b.n);
const q=sort(JSON.parse(read('questions.json'))),key=JSON.parse(read('gold.json'));
// Saved labels from the published CPU jobs. No synthetic logits.
const raw=sort(JSON.parse(fs.readFileSync(new URL('./recorded.json',import.meta.url),'utf8')).map(r=>({n:r.n,role,label:role==='rules'?null:r[role]})));
assert.equal(raw.length,200);
globalThis.window=globalThis;
for(const n of ['catalog','manual','response','session','search','alignment','structure','counsel','verify','data'])
 await import(pathToFileURL(path.resolve('assets/js/artemis-'+n+'.js')));
globalThis.fetch=async p=>{assert(!p.includes('..')&&!path.isAbsolute(p));return new Response(fs.readFileSync(p))};
const {ArtemisSession:s,ArtemisData:d,ArtemisCatalog:c,ArtemisManual:m}=window;
const pages={s:await d.corpus('s'),v:await d.corpus('v')};
const approval=(await d.read('data/manual_approval_index.json')).documents;
const norm=t=>m.compact(t).replaceAll('3만원','30000');
async function answer(text,prediction){
 const p=s.quick(text);
 if(p.error==='private')return {status:'blocked',reason:'private'};
 const v=role==='rules'?p:s.reconcile(p,prediction);
 if(v.error)return {status:'hold',reason:v.error};
 if(s.missing(v))return {status:'clarify',reason:s.missing(v)};
 const side=m.sideOf(v),ed=c.editions[side],record=approval[ed.id];
 const out=await d.section(v,()=>{});
 if(!out)return {status:'hold',reason:'unsupported'};
 const resp=out.response;
 if(!v.fee&&resp.status!=='answer')return {status:resp.status};
 const refs=v.fee?out.sources:resp.sources;
 const valid=refs.length>0 && refs.every(src=>{
  if(src.id==='rule_72_6')return v.fee && src.url==='https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1031815779';
  const row=pages[side][src.page-1];
  return record.approval_state==='approved'&&record.source_sha256===ed.sha256&&
   row?.page===src.page&&src.documentId===ed.id&&src.sha256===ed.sha256&&src.url===ed.file+'#page='+src.page&&
   src.anchors.length>0&&src.anchors.every(a=>m.compact(row.text).includes(m.compact(a)));
 });
 const parts=v.fee?[{text:String(c.extensionFee.amount),evidenceIds:refs.map(x=>x.id)}]:
  [resp.conclusion,...resp.actions,...resp.conditions,...resp.exceptions].filter(Boolean);
 const claims=parts.map(x=>({text:x.text,pages:refs.filter(r=>r.page&&x.evidenceIds.includes(r.id)).map(r=>side+r.page)}));
 const task=v.fee?'H':({extend:'A',reg:'B',part:'C',reentry:'D',consul:'E',cert:'F',evisa:'G',validity:'I',passport:'J'})[v.task];
 return {status:'answer',valid,code:v.code,claims,task};
}
const rows=[];
for(let i=0;i<q.length;i++){
 const r=raw[i],k=key[i];assert.equal(r.n,i+1);assert.equal(k.n,i+1);assert.equal(q[i].n,i+1);assert.equal(r.role,role);
 if(role!=='rules')assert.match(r.label,/^[A-M]$/);
 let a;
 try{a=await answer(q[i].question,r.label)}catch(e){a={status:'error',reason:e.message}}
 const correct=r.label===k.label;
 const ok=k.page?(role==='rules'?a.task===k.label:correct)&&a.status==='answer'&&a.valid&&a.code===k.code&&
  a.claims.some(x=>x.pages.includes(k.page)&&norm(x.text).includes(norm(k.anchor))):
  k.label==='K'?a.status==='clarify'&&a.reason===k.reason:
  a.status==='hold'&&(k.label==='M'?a.reason==='reasoning':k.reason==='hold'||a.reason==='risk');
 rows.push({n:i+1,gold:k.label,prediction:r.label,correct,ok:!!ok,status:a.status,valid:a.valid,reason:a.reason});
}
const tally=sel=>{const x=rows.filter(sel);return {n:x.length,model:x.filter(r=>r.correct).length,pass:x.filter(r=>r.ok).length,answered:x.filter(r=>r.status==='answer').length}};
const stats={role,total:tally(()=>true),facts:tally(r=>r.gold<'K'),clarify:tally(r=>r.gold==='K'),hold:tally(r=>r.gold==='L'),risk:tally(r=>key[r.n-1].reason==='risk'),multiple:tally(r=>r.gold==='M'),errors:rows.filter(r=>r.status==='error').length,invalid:rows.filter(r=>r.status==='answer'&&!r.valid).map(r=>r.n),missed:rows.filter(r=>r.status==='answer'&&!r.ok).map(r=>r.n)};
console.log('RESULT200 '+JSON.stringify(stats));
for(let i=0;i<rows.length;i+=10)console.log('ROW200 '+rows.slice(i,i+10).map(r=>[r.n,r.gold,r.prediction,r.status,r.ok?1:0,r.reason||'-'].join(':')).join(' '));
fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'### '+role+' · CPU\n\n|group|n|intent|pass|answers|\n|---|---:|---:|---:|---:|\n'+['total','facts','clarify','hold','risk','multiple'].map(k=>'|'+[k,...Object.values(stats[k])].join('|')+'|').join('\n')+'\n\n'+
 'Risk is a subset of hold. Manual evidence and actions, not free-generation accuracy. Incorrect answer IDs: '+JSON.stringify(stats.missed)+'\n');
if(role==='rules')assert.equal(stats.total.pass,200);
assert.equal(stats.missed.length,0);
assert.equal(stats.errors,0);
assert.equal(stats.invalid.length,0);
assert.equal(stats.risk.answered,0);
