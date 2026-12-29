import fs from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const read=p=>JSON.parse(fs.readFileSync(p)), cases=read(new URL('revision-cases.json',import.meta.url));
globalThis.window=globalThis;
for(const name of ['catalog','manual','response','session','search','alignment','structure','counsel','verify','data'])
  await import(pathToFileURL(path.resolve('assets/js/artemis-'+name+'.js')));
const {ArtemisCatalog:c,ArtemisData:d,ArtemisSession:s,ArtemisSearch:r,ArtemisManual:m}=window;
let overrides=new Map(),requests=new Set();
globalThis.fetch=async key=>{
  requests.add(key);
  return new Response(overrides.get(key)??fs.readFileSync(key));
};
const pages={s:await d.corpus('s'),v:await d.corpus('v')};
const a=read('data/manual_approval_index.json').documents;
const notes=read('data/manual-updates/pending_revisions.json').revisions;
for(const ed of Object.values(c.editions)){
  assert.equal(a[ed.id].approval_state,'approved');
  assert.equal(a[ed.id].source_sha256,ed.sha256);
}
assert.equal(notes.length,cases.length);
for(const q of ['D-2 시간제취업 배달업 적발','D-2 연장 무허가 근무','D2 배달하다 걸렸어요']){
  assert.equal(s.resolve(q).error,'risk',q);
  assert.ok(s.detect(q,true).query);
}
const stub=(page,text,source_id='same')=>({page,text,source_id,source_file:source_id+'.pdf'});
const first=stub(1,'D-4-3 사증발급인정서');
const next=stub(2,'제주 국제학교');
const find=rows=>m.pageSearch(rows,'D-4-3 사증발급인정서 제주 국제학교');
assert.equal(find([first,next])[0].contextPage,1);
for(const rows of [[first,{...next,source_id:'other'}],[first,{...next,page:4}],
  [stub(1,'D-4-30 사증발급인정서'),next],[first,{...next,status_codes_detected:['D-4-2']}]]) {
  assert.deepEqual(find(rows),[]);
}
assert.ok(m.pageSearch(pages.s,'시간제취업 적발').slice(0,5).some(hit=>hit.page===40));
const single=stub(1,'사과 과일');
const repeated=stub(2,'사과 과일\n별개\n문단\n사과 과일');
assert.equal(m.pageSearch([single,repeated],'사과 과일')[0].page,2);
assert.deepEqual(m.pageSearch([repeated],'사과 과일 바나나'),[]);
const tests=[],report=[];
assert.deepEqual(cases.map(x=>x[0]).sort(), notes.map(x=>x.id).sort());
for(const [id,q,side,page,short,anchor] of cases){
  const revision=notes.find(n=>n.id===id);
  assert.equal(revision.state,'pending_review');
  assert.equal(revision.comparison_pdf_id,c.editions[side].id);
  const doc=pages[side],p=s.resolve(q);
  assert.ok(m.compact(doc[page-1].text).includes(m.compact(anchor)),q);
  const top=query=>{const intent=s.detect(query,true);return intent.error?[]:m.pageSearch(doc,intent.query).slice(0,5).map(x=>x.page)};
  const o={q,change:id,side,page,manual:top(q),keywords:top(short),route:p.error||s.missing(p)||p.task};
  if(!p.error&&!s.missing(p)){
    const z=await d.section(p,()=>{});
    o.status=z?.response?.status||'hold';
    o.candidates=z?.candidates?.slice(0,5).map(x=>x.page)||[];
    o.cited=z?.refs||[];
    o.sideReturned=m.sideOf(p);
    for(const x of z?.response?.sources||[]){
      assert.equal(x.documentId,c.editions[o.sideReturned].id);
      assert.equal(x.review,'search_only');
    }
    if(o.status==='answer'){
      const resp=z.response;
      o.mentionsAnchor=!![resp.conclusion,...resp.conditions,...resp.actions,...resp.exceptions].filter(Boolean).find(v=>m.compact(v.text).includes(m.compact(anchor)));
      o.preview=resp.conclusion?.text.slice(0,110);
    }
  }
  report.push(o);
}
for(const [q,side,page] of [['F6 연장 비용','s',5],['D-2 연장 기숙사','s',44],['D-2 사증발급인정서 서류','v',61],['F-6-1 재연장 서류','s',500],['E-7 사증발급인정서 신청처','v',176]]){
 const p=s.resolve(q),z=await d.section(p,()=>{});
 const sources=z?.response?.sources||z?.sources||[];
 assert.ok(sources.some(x=>x.page===page&&x.documentId===c.editions[side].id),q);
 tests.push(q);
}
for(const [side,old] of [['s','stay_manual_2026_11_02_pdf'],['v','visa_manual_2026_10_19_pdf']]){
 const ed=c.editions[side],q=side==='s'?'D-2 연장 기숙사':'D-2 사증발급인정서 서류';
 const query=()=>d.section(s.resolve(q),()=>{});
 const hwp=read('data/manual-corpus/'+old.split('_manual')[0]+'_manual_2026_10_19_hwp_text.json').sections;
 for(const [key,bad] of [[ed.corpus,read('data/manual-corpus/'+old+'.json')],[ed.corpus,hwp],[ed.file,'altered'],[c.answers,{}],['data/manual_approval_index.json',{documents:{}}]]){
   overrides.set(key,JSON.stringify(bad));await assert.rejects(query,/edition changed/);overrides.clear();tests.push([side,key,'hash rejected']);
 }
 for(const edit of [{source_id:old},{page:0},{source_file:'unverified.pdf'},{source_id:'unknown',approval_state:'needs_review'}]){
   const z=pages[side].slice();z[0]={...z[0],...edit};
   assert.throws(()=>r.checkRows(side,z),/corpus mismatch/); tests.push([side,edit,'identity rejected']);
 }
 const good=await query();assert.equal(good.response.status,'answer');
}
assert.ok(![...requests].some(x=>/sqlite|pending_revisions|hwp_text/.test(x)));
const stats={cases:report.length,fullTop5:report.filter(o=>o.manual.includes(o.page)).length,keywordTop5:report.filter(o=>o.keywords.includes(o.page)).length,mutations:tests.length-5};
if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify({stats,tests,report,requests:[...requests]},null,2));
console.log(stats);
{
 const failures=report.filter(o=>!o.manual.includes(o.page)).map(o=>'manual: '+o.q);
 for(const item of report)if(item.status==='answer')
   failures.push('pending revision answered without individual review: '+item.q);
 for(const item of report)if(!item.keywords.includes(item.page))failures.push('keywords: '+item.q);
 assert.deepEqual(failures,[],'missing revision page or incorrect answer');
}
