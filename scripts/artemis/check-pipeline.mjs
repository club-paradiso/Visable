// Development only. Questions and expected pages never enter the application bundle.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
globalThis.window=globalThis;
for(const name of ['catalog','manual','response','session','search','verify'])await import('../../assets/js/artemis-'+name+'.js');
const {ArtemisCatalog:cat,ArtemisManual:m,ArtemisSession:state,ArtemisSearch:search,ArtemisVerify:verify}=window;
const read=path=>JSON.parse(readFileSync(new URL('../../'+path,import.meta.url),'utf8'));
const pages={s:read(cat.editions.s.corpus),v:read(cat.editions.v.corpus)};
const chapter=(p,side)=>read('data/manual-reader/chapters/'+side+'/'+(p.code==='F-4'?'dongpo':p.code.split('-').slice(0,2).join('-'))+'.json');
function run(p){
  if(p.error)return {status:'hold'};
  if(state.missing(p))return {status:'clarify'};
  const side=m.sideOf(p),rows=pages[side];
  if(!cat.checks['data/manual-reader/chapters/'+side+'/'+(p.code==='F-4'?'dongpo':p.code.split('-').slice(0,2).join('-'))+'.json'])return {status:'hold'};
  const ch=chapter(p,side);
  if(p.fee){
    const candidates=search.fees(p,rows,ch);
    verify.fee(p,read(cat.extensionFee.common),rows,candidates);
    return {status:'answer',candidates};
  }
  const result=search.search(p,ch,rows);
  const response=verify.manual(p,result,read(cat.answers),rows);
  return {status:response?.status||'hold',candidates:result?.candidates||[],response};
}
const dev=read('scripts/artemis/development.json');
let expected=0,top=0,base=0,wrong=0,excess=0;
const counts={},ms=[],baseline=[];
for(const [input,status,side,gold] of dev){
  const turns=[input].flat();
  let recent=null,pending=null,p,out;
  for(const text of turns){
    const t=performance.now();
    p=state.resolve(text,pending,recent);
    out=run(p);
    if(text===turns.at(-1))ms.push(performance.now()-t);
    pending=out.status==='clarify'?p:null;
    recent=['answer','excerpt'].includes(out.status)?{code:p.code,task:p.task,stage:p.stage}:null;
  }
  counts[out.status]=(counts[out.status]||0)+1;
  if(status!==out.status){
    console.warn(input,p,out.status,'expected',status);
    wrong++;
    if(out.status==='hold')excess++;
  }
  if(!gold)continue;
  const start=performance.now();
  const plain=m.pageSearch(pages[side],turns.at(-1)).slice(0,5);
  baseline.push(performance.now()-start);
  const candidates=out.candidates?.slice(0,5).map(s=>s.page)||[];
  for(const page of gold){
    expected++;
    if(plain.some(r=>r.page===page))base++;
    if(m.sideOf(p)===side&&candidates.includes(page))top++;
    else console.warn('miss',input,page,candidates);
  }
}
function timing(data){
  data.sort((a,b)=>a-b);
  return {n:data.length,median:Math.round(data[Math.floor(data.length/2)]),p95:Math.round(data[Math.ceil(data.length*.95)-1])};
}
console.log({questions:dev.length,counts,wrong,excess,expected,top,base,ms:timing(ms),baseline:timing(baseline)});
assert.equal(wrong,0);
assert.equal(top,expected);
const changed=pages.s.slice();
changed[43]={...changed[43],source_id:cat.editions.v.id};
assert.throws(()=>search.checkRows('s',changed));
assert.throws(()=>m.answer({code:'D-2',task:'extend',docs:true},read(cat.answers),changed));
for(const [text,code,count] of [['F-6-1','F-6',0],['F-6)3만원','F6',1],['F-63만원','F6',1],['D-10','D1',0],['D - 10','D 10',1]]){
  assert.equal(m.pageSearch([{text,page:1}],code).length,count,text);
}
const grid={};
for(const code of cat.codes){
  for(const task of ['extend','change','reg','reentry','work','extra','consul','cert']){
    const p={code,task,docs:true},side=m.sideOf(p);
    const {status,response}=run(p);
    grid[status]=(grid[status]||0)+1;
    if(status==='hold')assert.ok(!cat.checks['data/manual-reader/chapters/'+side+'/'+code+'.json']||!m.choose(chapter(p,side),p));
    if(response)assert.ok(response.sources.every(s=>s.documentId===cat.editions[side].id&&s.code===code&&s.procedure===task));
  }
}
assert.equal(Object.values(grid).reduce((a,b)=>a+b),280);
console.log('35 × 8',grid);
