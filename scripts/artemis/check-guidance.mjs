// Offline development audit. Expected facts never enter the runtime or model.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {fixed,probes,run} from './read-guidance.mjs';
import {regression,followUps} from './guidance-rubric.mjs';

const compact=s=>s.normalize('NFKC').replace(/[^0-9A-Za-z가-힣]/g,'');
const original={};
const root=new URL('../../',import.meta.url);
for(const doc of JSON.parse(readFileSync(new URL('data/manual-corpus/catalog.json',root))).sources){
  const side=doc.domain==='stay'?'s':'v';
  const pages=execFileSync('pdftotext',['-layout',fileURLToPath(new URL(doc.file,root)),'-'],
    {encoding:'utf8',maxBuffer:16*1024**2}).split('\f');
  assert.equal(pages.length,doc.pages+1);
  pages.forEach((body,index)=>original[side+(index+1)]=compact(body));
}
const law='https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1031815779';
function check(turn,expected){
  const {status,mode,paragraphs}=turn;
  assert.ok(paragraphs.length);
  if(typeof expected==='string'){
    if(expected==='excerpt'||expected==='hold'){
      assert.equal(status,expected);
      assert.equal(mode,'excerpt');
      if(status==='hold')assert.ok(paragraphs.every(p=>!p.links.length));
      return;
    }
    assert.equal(status,'clarify');
    assert.equal(paragraphs.length,1);
    assert.ok(paragraphs[0].text.includes(expected));
    return;
  }
  assert.equal(status,'answer');
  assert.equal(mode,'summary');
  for(const p of paragraphs){
    assert.ok(p.links.some(k=>k[0]===expected[0][0][0]&&original[k]),'Missing inline evidence');
    assert.doesNotMatch(p.text,/무조건|허가가 보장|승인이 보장|이것만 내면|서류의 전부|01234567/);
    if(p.links.includes('s5')){
      assert.ok(p.links.includes(law));
      assert.deepEqual(p.text.match(/[\d,]+원/g),['30,000원']);
    }
  }
  for(const [ref,claim,passage] of expected){
    const sentence=paragraphs.find(p=>p.links.includes(ref)&&claim.test(p.text));
    assert.ok(sentence,'Missing claim or wrong inline citation '+ref+' '+claim);
    assert.ok(original[ref].includes(compact(passage)),ref+' missing PDF passage '+passage);
  }
}

// Negative controls. Correct page numbers alone must never pass this test.
const fake=(text,ref)=>({status:'answer',mode:'summary',paragraphs:[{text,links:[ref]}]});
for(const [index,change,ref] of [
  [35,'결혼이민(F-6) 체류기간 연장허가의 기본 수수료는 40,000원입니다.','s5'],
  [29,'결혼이민은 사증발급인정서 발급 대상입니다.','v337'],
  [29,'결혼이민(F-6)은 발급 대상이 아니라고 명시돼 있습니다.','v176'],
  [19,'국내에서 발급한 서류는 입국일부터 3개월 이내입니다.','s3'],
  [26,'초청업체 소재지를 관할하는 출입국기관에 신청합니다.','v176'],
  [32,'매뉴얼의 해당 쪽을 확인하세요.','s44'],
])assert.throws(()=>check(fake(change,ref),regression[index]));

assert.equal(fixed.length,regression.length);
assert.equal(probes.length,followUps.length);
const expected=[...regression.map((rules,i)=>Array.isArray(fixed[i])?['학위 과정',rules]:[rules]),...followUps];
const queries=[...fixed,...probes];
const groups=[{name:'fixed'},{name:'development'}];
let index=0;
function grade(question,turns){
  const i=index++, section=groups[Number(i>=fixed.length)];
  assert.deepEqual(question,queries[i]);
  const last=turns.at(-1);
  section[last.status]=(section[last.status]||0)+1;
  section.turns=(section.turns||0)+turns.length;
  try{
    assert.equal(turns.length,expected[i].length);
    turns.forEach((turn,j)=>check(turn,expected[i][j]));
    section.passed=(section.passed||0)+1;
  }catch(e){
    console.error(section.name,i<fixed.length?i+1:i+1-fixed.length,e.message.split('\n')[0]);
    process.exitCode=1;
  }
}
await run(process.argv[2],queries,grade);
assert.equal(index,queries.length);
console.log(groups);

// Recheck the same 35 × 8 procedure matrix in the actual offline browser.
// An excerpt or a valid deep link can never count as a direct answer.
if(process.argv.includes('--matrix')){
  const catalog=JSON.parse(readFileSync(new URL('data/manual-reader/catalog.json',root)));
  const codes=catalog.chapters.map(c=>c.key).filter(c=>/^[A-H]-[0-9]{1,2}$/.test(c));
  const procedures=['체류기간 연장','체류자격 변경','외국인등록','재입국','근무처 변경',
    '체류자격외 활동','공관 사증발급','사증발급인정서'];
  const grid=codes.flatMap(code=>procedures.map(procedure=>code+' '+procedure));
  assert.equal(new Set(grid).size,280);
  const audited=new Map([
    ['D-2 체류기간 연장',regression[6]],['D-2 외국인등록',regression[7]],
    ['D-2 재입국',regression[8]],['D-2 공관 사증발급',regression[21]],
    ['D-2 사증발급인정서',regression[23]],['E-7 사증발급인정서',regression[26]],
    ['F-6 사증발급인정서',regression[29]],
  ]);
  const counts={answer:0,excerpt:0,clarify:0,hold:0};
  let quoted=0,linked=0;
  await run(process.argv[2],grid,(question,[response])=>{
    const {status,paragraphs,showsExcerpt}=response;
    if(status==='answer'||audited.has(question)){
      assert.ok(audited.has(question),question);
      check(response,audited.get(question));
    }
    counts[status]++;
    if(status==='excerpt'){
      if(showsExcerpt)quoted++;
      if(paragraphs.some(p=>p.links.length))linked++;
    }
  });
  console.log({counts,quoted,linked});
  assert.deepEqual(counts,{answer:7,excerpt:242,clarify:2,hold:29});
}
