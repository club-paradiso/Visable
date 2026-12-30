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
// Context is navigation only. An exact match must still come first.
const header=stub(10,'연구활동 체류자격 소득자료');
const detail=stub(11,'연구활동 원천징수 증명서');
const phrase='연구활동 소득자료 원천징수';
const full=stub(12,phrase);
assert.deepEqual(m.pageSearch([header,detail,full],phrase).map(x=>[x.page,x.contextPage]),[[12,undefined],[11,10]]);
for(const rows of [[header,{...detail,page:12}],[header,{...detail,domain:'other'}],
  [header,{...detail,source_file:'old.pdf'}],[header,{...detail,source_id:'older'}],
  [{...header,source_file:null},{...detail,source_file:null}],
  [header,{...detail,heading:'제 3장 다른 절'}],[stub(10,'소득자료'),detail],
  [stub(10,header.text+' D-4-1'),stub(11,detail.text+' D-4-2')],
  [stub(10,header.text+' D-4-1 E-7'),stub(11,detail.text+' D-4-2 E-7')]]){
  assert.deepEqual(m.pageSearch(rows,phrase),[]);
}
for(const t of ['수수료','신청기한','최소금액','F-4']){
  assert.deepEqual(m.pageSearch([stub(10,'연구활동 '+t),detail],'연구활동 원천징수 '+t+(t==='F-4'?' 소득자료':'')),[]);
}
for(const [q,from,to] of [['영주 생계유지능력 배당소득',438,439],['내항 상선 연봉 근로계약',615,616]]){
  assert.ok(m.pageSearch(pages.s,q).slice(0,5).some(x=>x.page===to&&x.contextPage===from),q);
}
for(const [q,expected] of [['재외동포 국내거소신고',[539]],['F4 기간 갱신 서류',[539,540]],
  ['F4 사증 발급 해외 범죄경력 서류는 어디서 확인하나요',[391]],
  ['특정활동 기간 연장 시 소득금액을 증명하는 제출 서류는?',[227]]]){
  const p=s.resolve(q),result=await d.section(p,()=>{});
  assert.equal(result?.response?.status,'answer',q);
  assert.deepEqual(result.candidates.slice(0,expected.length).map(x=>x.page),expected,q);
  assert.ok(expected.every(i=>result.response.sources.some(x=>x.page===i)),q);
  if(p.needs?.includes('income'))assert.match(result.response.conclusion.text,/소득금액증명원/);
}
const branch=await d.section(s.resolve('D-2 사증 발급 인정 신청처가 분교면 어디죠?'),()=>{});
assert.equal(branch.response.status,'answer');
assert.ok(branch.response.sources.some(x=>x.page===66));
assert.ok(!branch.response.sources.some(x=>x.page===65));
const seam=[stub(1,'자격심사 공적소득산정기준'),stub(2,'공적소득산정기준 예시 배당소득 이자소득')];
assert.equal(m.pageSearch(seam,'자격심사 배당소득 이자소득')[0].contextPage,1);
assert.deepEqual(m.pageSearch(seam,'자격심사 150만원 이자소득'),[]);
assert.equal(m.pageSearch([stub(1,'새 자격으로 변경')],'자격변경')[0].page,1);
assert.deepEqual(m.pageSearch([stub(1,'새 자격에 관한 사항과 주소 변경')],'자격변경'),[]);
assert.ok(m.pageSearch(pages.s,'제주 국제학교 자격변경').slice(0,5).some(x=>x.page===85));
assert.ok(m.pageSearch(pages.s,'거소신고자 제출 유예').slice(0,5).some(x=>x.page===539));
// A PDF column label can separate two parts of a repeated list.
const wrapped={...stub(7,'거주지 입증서류 임대차계약서 숙소제공 확인서\n체류기간\n공공요금 영수증 기숙사비'),status_codes_detected:['D-2']};
const flat=Array.from({length:6},(_,i)=>stub(i+1,wrapped.text.replace('\n체류기간\n',' ')));
const grouped=m.pageSearch([...flat,wrapped],'거주지 기숙사비 공공요금 영수증');
assert.ok(grouped.slice(0,4).some(x=>x.page===7 && x.snippet.includes('거주지')));
assert.ok(m.pageSearch(pages.v,'대리인 재직증명서 위임장 경력증명서').slice(0,5).some(x=>x.page===177));
assert.ok(m.pageSearch(pages.v,'학위증 재직증명서 신분증 위임장').slice(0,5).some(x=>x.page===177));
for(const [q,anchor,num] of [
  ['D-2 연장 체류지 자료 중 전기요금 납부 영수증도 되나요','공공요금',44],
  ['D2 재입국허가 면제에서 빠지는 예외가 있나요','입국규제',44],
  ['D2 알바 신청에 업체 등록을 입증하는 서류','사업자등록증',39],
  ['D-2 사증발급인정서 서류 잔고 유지 기간','체류허가기간',64],
  ['어학당 과정 등록 후 한국어연수 사증 발급 신청처','거주국',72],
  ['마감 전에 E-7 연장 제출 서류 중 세금 납부 증명','납세증명서',227],
  ['F-6-1 사증 발급 때 신청인 여권 사본만 내나요','여권 원본',331],
  ['어학당 연장 거주지 입증 자료','체류지 증빙',92],
  ['한국어 연수 연장 연수일정은 어디에 기재해야 하나요','연수계획서',91],
  ['D-2 휴학 중 연장 제한이 있나요','휴학',43],
  ['E7 연장 소득금액증명원 발급처 말고 제출 서류','세무서',227],
  ['D-2 시간제 근로 고용계약 자료','표준근로계약서',39],
  ['D2 사증 신청 사진 규격은?','반명함',61],
  ['D-2 사증 신청 부모 계좌 사용 시 추가 서류 이름은?','가족관계',61]]){
  const r=await d.section(s.resolve(q),()=>{}),a=r.response;
  assert.equal(a.status,'answer',q);
  assert.ok(a.sources.some(x=>x.page===num && a.conclusion.evidenceIds.includes(x.id)),q);
  assert.ok(a.conclusion.text.includes(anchor),q);
}
// The generic documents block must not enter a different procedure tree.
assert.equal(await d.section(s.resolve('D-2 사증발급인정서 신청 서류 대리인 위임장'),()=>{}),null);
const reg=s.resolve('D2 외국인등록 재학증명서 대신 등록금 납입 증빙이 되나요');
const chapter=read('data/manual-reader/chapters/s/D-2.json');
const result=r.search(reg,chapter,pages.s),bank=read(c.answers);
const verify=lines=>ArtemisVerify.manual(reg,{...result,lines},bank,pages.s,chapter);
const proof=verify(result.lines);
assert.match(proof.conclusion.text,/인증대학 이상.*등록금납입증명서.*일반대학 이하.*개별접수.*협조요청서.*단체접수/s);
assert.ok(proof.sources.some(x=>x.page===45 && proof.conclusion.evidenceIds.includes(x.id)));
assert.throws(()=>verify(result.lines.filter(l=>!l.includes('개별접수'))),/enrollment/);
assert.throws(()=>verify(result.lines.map(l=>l.replace('협조요청서','다른 문서'))),/enrollment/);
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
