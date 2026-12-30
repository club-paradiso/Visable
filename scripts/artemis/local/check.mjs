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
const stripped=t=>t.replace(/[\s\uE000-\uF8FF\u{F0000}-\u{FFFFD}]/gu,'');
let pages=0;
for(const ed of Object.values(c.editions)){
  for(const {text} of JSON.parse(fs.readFileSync(ed.corpus))){
    assert.equal(stripped(m.readableSnippet(text)),stripped(text));pages++;
  }
}
assert.ok(pages>1000);
console.log({pages,checks:'display, approvals boundary, intent, privacy, enforcement'});
