// From the repository root, without an installed model or network access.
import fs from 'node:fs';
import assert from 'node:assert/strict';
globalThis.window=globalThis;
for (const unit of ['catalog','manual','session']) await import('../../../assets/js/artemis-'+unit+'.js');
const {ArtemisCatalog:c,ArtemisManual:m,ArtemisSession:s}=window;
for(const text of ['D2 알바하다 들통났습니다','D-2 허가를 받기 전에 이미 일했어요. 연장 서류는?',
  'D-2 시간제취업 허가 없이 적발됐어요','D-2 연장할 때 허위 자료를 제출했어요']){
  for (const label of 'ABCDEFGHIJKLM')assert.equal(s.reconcile(s.quick(text),label).error,'risk');
}
assert.equal(s.reconcile(s.quick('D-2 연장 010-0000-0000'),'A').error,'private');
assert.equal(s.reconcile(s.quick('D-2 체류기간 연장 서류'),'A').task,'extend');
assert.equal(s.reconcile(s.quick('D-2 체류기간 연장 서류'),'C').error,'uncertain');
assert.equal(s.reconcile(s.quick('D-2 시간제취업 허가 서류'),'C').task,'part');
assert.equal(s.missing(s.reconcile(s.quick('연장 서류'),'A')),'code');
assert.equal(m.readableSnippet('체류지입증서류기숙사비납부영수증,공공요금영수증 (1 개월 )'),
  '체류지 입증서류 기숙사비 납부영수증, 공공요금 영수증 (1개월)');
assert.equal(m.readableSnippet('F-6) 3 만원, D-10'), 'F-6) 3만원, D-10');
const application=s.quick('D-2 외국인등록 서류');
assert.equal(s.reconcile(application,'K').confirm?.task,'reg');
for(const rejected of ['L','M','X',''])assert.equal(s.reconcile(application,rejected).confirm,undefined);
for(const q of ['D-2 외국인등록 개인별 접수 문의','D-2 외국인등록을 단체로 신청할 때는?','D2 외국인등록 혼자서 처리하는 경우']){
  assert.deepEqual(s.quick(q).needs,['enrollment']);
}
assert.equal(s.quick('D-2 사증 신청 때 교육기관 등록 증빙').task,'consul');
assert.equal(s.quick('E-7 회사 등록 관련 연장 서류').task,'extend');
assert.equal(s.quick('E-7 외국인등록과 연장').error,'reasoning');
assert.equal(s.quick('D-2 재입국 및 외국인등록').error,'reasoning');
assert.equal(s.quick('D2 등록 증명사진 가로 몇 mm?').error,'numbers');
assert.equal(s.quick('D-2 외국인등록 증명사진 몇 매?').focus,'표준규격사진');
assert.equal(s.quick('E-7 연장 서류 정식 이름은 김아무개?').error,'private');
assert.equal(s.quick('F6 연장 비용이 얼마나 드나요?').fee,true);
assert.equal(s.quick('결혼이민 연장 수수료가 30,000원이 맞아요?').fee,true);
assert.equal(s.quick('F6 연장과 재발급 총 비용이 얼마나 드나요?').error,'numbers');
const stripped=t=>t.replace(/[\s\uE000-\uF8FF\u{F0000}-\u{FFFFD}]/gu,'');
let pages=0;
for(const ed of Object.values(c.editions)){
  for(const {text} of JSON.parse(fs.readFileSync(ed.corpus))){
    assert.equal(stripped(m.readableSnippet(text)),stripped(text));pages++;
  }
}
assert.ok(pages>1000);
console.log({pages,checks:'display, explicit confirmation, intent, privacy, enforcement'});
// The registration summary alone does not say which school documents
// are needed for each filing method. Require the attached PDF evidence.
for (const unit of ['response','search','alignment','structure','counsel','verify','data'])
  await import('../../../assets/js/artemis-'+unit+'.js');
globalThis.fetch=async file=>{
  assert.ok(Object.hasOwn(c.checks,file)||file===c.editions.s.file);
  return new Response(fs.readFileSync(file));
};
for (const phrase of ['혼자 접수','일괄로 처리','단체 신청']){
  const intent=s.reconcile(s.quick('D2 외국인등록 '+phrase+' 준비 서류'),'B');
  const {response}=await ArtemisData.section(intent,()=>{});
  assert.equal(response.status,'answer');
  assert.match(response.conclusion.text,/개별접수.*협조요청서.*단체접수/s);
  assert.ok(response.sources.some(ref=>ref.page===45&&response.conclusion.evidenceIds.includes(ref.id)));
}
console.log('Individual and group evidence linked to the same reviewed page.');

assert.equal(s.quick('D2 기숙사 생활 중 외국인등록에 주소 증빙이 필요해요?').focus,'체류지');
assert.notEqual(s.quick('D2 외국인등록 기숙사 확인서로 주소 증빙이 가능한가요?').focus,'체류지');
assert.equal(s.quick('등록을 끝낸 D2 학생 재입국허가 면제 요건').task,'reentry');
assert.equal(s.quick('등록 D-2 학생 재입국 허가 면제 기간').task,'reentry');
assert.equal(s.quick('D2 등록 및 재입국 절차').error,'reasoning');
assert.equal(s.quick('E7 연장 납세증명서 문의').docs,true);
assert.equal(s.quick('특정활동 연장 소득금액 증명 자료의 이름은요?').task,'extend');
assert.equal(s.quick('특정활동 연장 소득금액 증명 자료의 이름은 홍길동?').error,'private');
assert.deepEqual(s.quick('F6-1 최초 연장 증명사진은 어떤 형식인가요?').needs,['photoFormat']);
assert.equal(s.quick('D2 사증 잔고증명서 금액을 유지하나요?').topic,'bank');
assert.equal(s.quick('일반관광 사증 여행 비용을 충당할 능력 관련 서류').focus,'재정능력');
assert.equal(s.quick('사증 준비용으로 떼는 국내 서류의 유효기간').task,'validity');
for(const q of ['D2 사증 잔고증명서 금액을 유지하려면 최소 얼마?', 'D2 사증 잔고증명서 금액을 유지해야 하는데 100달러 이상인가요?',
 '일반관광 사증 여행 비용을 충당할 능력 서류 비용','D2 연장 여행 비용을 충당할 능력 서류',
 'D2 재입국 허가 면제 수수료','사증 준비용으로 떼는 국내 서류의 유효기간과 비용'])assert.equal(s.quick(q).error,'numbers',q);
