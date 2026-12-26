// In-process development checks. No questions, expected answers or evaluation
// data are part of the web bundle. Follow every option, not just the first.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
globalThis.window=globalThis;
for(const name of ['catalog','manual','response','session','search','alignment','structure','counsel','verify'])
  await import('../../assets/js/artemis-'+name+'.js');
const {ArtemisCatalog:cat,ArtemisManual:m,ArtemisSession:state,ArtemisSearch:search,ArtemisVerify:verify}=window;
const file=path=>new URL('../../'+path,import.meta.url);
const read=path=>JSON.parse(readFileSync(file(path)));
const pages={s:read(cat.editions.s.corpus),v:read(cat.editions.v.corpus)};
const bank=read(cat.answers);
const transcripts=new Map();
const reports=[];
const metrics={roots:0,direct:0,clarified:0,leaves:0,checklists:0,questions:0,claims:0,sources:0};
const inputs=['체류기간 연장','체류자격 변경','외국인등록','재입국','근무처 변경','체류자격외 활동','공관 사증발급','사증발급인정서'];
let negative;
for(const code of cat.codes){
  for(const task of inputs){
    const p=state.resolve(code+' '+task);
    assert.equal(p.code,code);
    if(state.missing(p))continue;
    const side=m.sideOf(p),rows=pages[side],path='data/manual-reader/chapters/'+side+'/'+code+'.json';
    if(!cat.checks[path])continue;
    const chapter=read(path), result=search.search(p,chapter,rows);
    const first=verify.manual(p,result,bank,rows,chapter);
    if(!first||!Array.isArray(first.path))continue;
    metrics.roots++;
    metrics[first.status==='clarify'?'clarified':'direct']++;
    const stack=[[p,first]];
    while(stack.length){
      const [intent,response]=stack.pop();
      const r=response||verify.manual(intent,result,bank,rows,chapter);
      const key=[code,p.task,...intent.path||[]].join('/');
      assert.equal(r?.mode,'summary',key);
      assert.deepEqual(r.path,intent.path||[]);
      assert.ok(r.path.length<5,key);
      assert.ok(!r.sources.some(s=>/~~|<삭제>/.test(s.quote)),key);
      metrics.sources+=r.sources.length;
      if(r.status==='clarify'){
        metrics.questions++;
        assert.equal(r.conclusion,null);
        assert.equal(r.followUp.question.match(/\?/g)?.length,1);
        const options=r.followUp.options;
        assert.ok(options.length>=2&&options.every(o=>o.label.trim()),key);
        const current={...intent,path:r.path,options};
        assert.equal(state.resolve('모르겠어요',current).error,'uncertain');
        if(key==='E-8/extend'){
          assert.match(r.conditions[0].text,/정확히 40일/);
          assert.deepEqual(r.sources.map(s=>s.line),[1,3]);
        }
        for(const [branch,reply,idx] of [
          ['D-10/extend','창업 준비',1],['D-10/extend','구직 중이에요',0],
          ['D-10/extend/0','점수제 적용받아요',0],['D-10/extend/0','면제 대상이에요',1],
          ['E-7/work','사후 신고',1],['E-7/work','사전 허가',0]
        ])if(key===branch)assert.deepEqual(state.resolve(reply,current),state.choose(current,idx),reply);
        options.forEach((o,i)=>stack.push([state.choose(current,i)]));
        continue;
      }
      assert.equal(r.status,'answer',key);
      assert.ok(r.scope&&!r.followUp&&r.sources.length,key);
      const parts=[r.conclusion,...r.conditions,...r.actions,...r.exceptions];
      for(const part of parts){
        assert.ok(part.evidenceIds.length,key);
        assert.doesNotMatch(part.text,/해당 절을 찾았|허가가 보장|~~|,\s*~\s*,|,\s*,|<삭제>/,key);
        if(part.items){
          metrics.checklists++;
          assert.ok(part.items.length>1);
          for(const item of part.items){
            assert.ok(part.text.includes(item));
            assert.doesNotMatch(item,/소지자|대리인|대상|면제|중 하나|대체|택1|경우|또는|해당자/);
          }
        }
        metrics.claims++;
      }
      if(key==='D-10/extend/0/0'){
        assert.equal(r.conclusion.items.length,8);
        const edited=structuredClone(r);
        edited.conclusion.items.pop();
        assert.throws(()=>verify.procedure(intent,result,edited,rows,chapter));
        edited.conclusion.items.push('잘못된 준비물');
        assert.throws(()=>window.ArtemisResponse.validate(edited));
      }
      if(key==='E-7/work/1')assert.equal(parts.map(c=>c.text).join(' ').match(/고용계약서/g)?.length,1);
      assert.ok(!transcripts.has(key));
      reports.push({question:code+' '+task,scope:r.scope,partial:r.partial,path:r.path,
          paragraphs:parts.map(c=>({text:c.text,links:[...new Set(c.evidenceIds.map(id=>{
            const source=r.sources.find(s=>s.id===id);
            return side+source.page;
          }))]}))});
      transcripts.set(key,{text:parts.map(c=>m.compact(c.text)).join('|'),pages:r.sources.map(s=>s.page)});
      metrics.leaves++;
      if(key==='E-7/work/1')negative=mutate=>{
        const edited=structuredClone(r);
        mutate(edited);
        assert.throws(()=>verify.procedure(intent,result,edited,rows,chapter));
      };
    }
  }
}
console.log(metrics);
assert.deepEqual([metrics.roots,metrics.direct,metrics.clarified,metrics.leaves],[242,123,119,615]);
for(const mutation of [
  r=>r.sources[0].documentId=cat.editions.v.id,
  r=>r.sources[0].edition='old',
  r=>r.sources[0].page++,
  r=>r.sources[0].quote='무관한 원문',
  r=>r.conclusion.evidenceIds=[r.sources.at(-1).id],
  r=>r.conclusion.text='사업주가 반드시 30,000원을 내세요.',
  r=>r.conclusion.text=r.conclusion.text.replace('15일','15개월'),
  r=>r.conditions[0].text='고용주가 신고해야 합니다.',
  r=>r.path=[0],
  r=>r.exceptions=[]
])negative(mutation);
// Independent positive and negative predicates against actual PDF text.
const visa=execFileSync('pdftotext',['-layout',fileURLToPath(file(cat.editions.v.file)),'-'],
  {encoding:'utf8',maxBuffer:16*1024**2}).split('\f').map(m.compact);
const pdf=execFileSync('pdftotext',['-layout',fileURLToPath(file(cat.editions.s.file)),'-'],
  {encoding:'utf8',maxBuffer:16*1024**2}).split('\f').map(m.compact);
let facts=0;
function expect(key,need,avoid,anchors){
  const entry=transcripts.get(key);
  for(const phrase of need)assert.ok(entry.text.includes(m.compact(phrase)),key+' missing '+phrase);
  for(const phrase of avoid)assert.ok(!entry.text.includes(m.compact(phrase)),key+' leaked '+phrase);
  for(const [page,term] of anchors){
    assert.ok(entry.pages.includes(page),key+' page '+page);
    assert.ok((/\/(cert|consul)(?:\/|$)/.test(key)?visa:pdf)[page-1].includes(m.compact(term)),key+' PDF '+term);
  }
  facts++;
}
expect('D-10/extend/0/0',['구직활동계획서','체재비 입증서류','은행잔고증명서'],['인턴사원'],[[157,'구직활동계획서'],[158,'은행잔고증명서']]);
expect('D-10/extend/0/1/0',['구직활동계획서','체류지 입증서류'],['체재비 입증서류'],[[158,'국내 대학 졸업']]);
expect('D-10/extend/1',['기술창업활동계획서','K-Startup','면제'],['인턴사원'],[[159,'기술창업활동계획서']]);
expect('D-10/extend/2',['인턴사원','급여지급 내역서'],['기술창업활동계획서'],[[159,'인턴사원']]);
expect('E-7/work/0',['사전 허가','이적동의서','1/3','주방장'],['15일 이내'],[[222,'기계공학기술자'],[222,'근무시간의 1/3'],[223,'이적동의서']]);
expect('E-7/work/1',['15일 이내','관할','대리인','방문 신고','동의서','면제','임금체불'],['사전 허가 대상 직종이라면'],[[222,'신고'],[223,'임금체불']]);
expect('E-8/extend/0',['일괄 신청','지방자치단체 방문'],['출입국·외국인관서 방문','통합신청서'],[[326,'일괄 신청']]);
expect('E-8/extend/1',['추천서','지방자치단체 방문','출입국·외국인관서 방문'],['일괄 신청'],[[326,'추천서']]);
expect('E-8/work/0',['중도 해지'],['마약검사'],[[325,'중도 해지']]);
expect('E-8/work/1',['마약검사 확인서'],[],[[326,'마약검사']]);
expect('E-9/extend/0',['고용허가서 사본'],['구직등록필증'],[[330,'고용허가서']]);
expect('E-9/extend/1',['구직등록필증','신청일부터 3개월','발급일부터 90일','체류지','생략','수수료가 없습니다'],['고용허가서 사본'],[[331,'구직등록필증'],[331,'90일 범위 내'],[331,'수수료 없음']]);
expect('E-9/work/0',['1개월','고용센터','3개월','사유가 해소된 날'],[],[[328,'고용센터']]);
expect('E-1/reentry/0',['1년','남은 체류기간','입국규제'],['2년 이내'],[[174,'입국규제']]);
expect('F-5/reentry',['출국한 날부터 2년','재외공관'],['1년 이내'],[[481,'재외공관']]);
expect('F-3/extend',['배우자 또는 부모의 외국인등록증'],[],[[431,'배우자 또는 부모']]);
expect('F-6/reg/0',['혼인관계증명서','90일'],[],[[505,'혼인관계증명서']]);
expect('F-6/reg/1',['기본증명서','자녀'],['한국인 배우자의 혼인관계증명서'],[[506,'기본증명서']]);
expect('D-10/cert',['한 가지만','첨단기술인턴','계약서','1년'],[],[[130,'택1'],[129,'인턴기간']]);
expect('E-9/consul/0',['사증발급인정서'],['단체 신청만'],[[286,'사증발급인정서']]);
expect('E-9/consul/1',['단체 신청만'],[],[[286,'단체 신청']]);
expect('D-1/extra/1',['자원봉사','교통비'],['외교관신분증'],[[32,'자원봉사']]);
expect('D-1/change/2',['입국일부터','6개월 미만'],['독일인'],[[33,'캐나다']]);
expect('D-5/change/0',['장기취재','입증'],['독일인'],[[104,'일시취재']]);
expect('D-6/cert/2',['보수를 받는 경우는 제외'],[],[[90,'보수를 받는']]);
expect('E-9/change',['상한','재고용','1년 10개월'],[],[[330,'재고용']]);
expect('E-10/extra',['어선원','고용주가 같고','1/3'],[],[[337,'어선원'],[338,'허용기간']]);
expect('G-1/work',['고용주가 바뀌면','허가'],[],[[511,'고용주']]);
expect('F-2/change/7',['30일 이상 출국기간 제외'],[],[[394,'국내 3년 이상'],[367,'출국기간 제외']]);
expect('F-6/change/2',['기타(G-1)'],[],[[497,'제한 대상'],[498,'기타(G-1)']]);
assert.equal(facts,30);
// Surface quantities, durations and codes must be present on at least one
// of the pages of that particular statement. Keep punctuation between numbers
// (a subtype followed by a duration must not become one long number).
let units=0,codes=0;
function numericLinks(branches){
  for(const b of branches)for(const c of b.paragraphs){
    const pages=c.links.map(k=>(k[0]==='s'?pdf:visa)[Number(k.slice(1))-1].replaceAll('목차',''));
    const found=key=>pages.some(body=>body.includes(m.compact(key)));
    const text=c.text.normalize('NFKC');
    for(const [term,n,unit] of text.matchAll(/(\d+)\s*(개월|시간|년|월|일|세|매|장|명|주일|주간|주 이내|점 이상|회)/g)){
      assert.ok(found(term)||unit==='개월'&&found(n+'월'),b.scope+' '+term+' '+c.links);
      units++;
    }
    for(const [code] of text.matchAll(/(?<![A-Z])[A-H]-\d{1,2}(?:-[0-9A-Z]+)?/g)){
      assert.ok(found(code)||b.scope.includes(code),b.scope+' '+code+' '+c.links);
      codes++;
    }
  }
}
numericLinks(reports);
console.log({units,codes});

console.log({facts,mutations:12});
if(process.env.ARTEMIS_PATHS)writeFileSync(process.env.ARTEMIS_PATHS,JSON.stringify(reports),{flag:'wx'});
