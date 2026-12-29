// Exercise the public session layer. No network, prompts or evaluation keys in the bundle.
import assert from 'node:assert/strict';
globalThis.window=globalThis;
for(const name of ['catalog','manual','session'])await import('../../assets/js/artemis-'+name+'.js');
const {quick,detect}=ArtemisSession;
const deadlines=[
  'D-2 연장 서류 언제까지 내요?', 'E-7 연장은 몇 일 걸리나요?', 'D-2 연장 서류 제출일이 언제예요?',
  'D-2 extension documents due date', 'D-2 visa extension documents how many days?',
  'When do I need to submit D-2 extension documents?', 'D-2 extension turnaround time',
  'D-2 gia hạn hồ sơ mất mấy ngày', 'D-2 gia hạn hồ sơ hạn nộp', 'D-2 gia hạn hồ sơ bao giờ nộp'
];
const identifiers=['٠١٠١٢٣٤٥٦٧٨','010\u200b1234\u200b5678','010‑1234‑5678','０１０．１２３４．５６７８','०१२३४५६७८९'];
for(const value of identifiers){
  const question='D-2 연장 서류 '+value;
  assert.equal(quick(question).error,'private');
  assert.equal(detect(question,true).error,'private');
}
for(const q of deadlines)assert.equal(quick(q).error,'numbers',q);
for(const q of ['D-2 연장 서류','D-2 extension documents','hồ sơ gia hạn D-2']){
  const p=quick(q);
  assert.deepEqual([p.code,p.task,p.docs],['D-2','extend',true]);
}
assert.equal(quick('F-6 연장 수수료').fee,true);
assert.equal(quick('D-2 비자 잔고증명서 유효기간').topic,'bank');
console.log('Verified deadline, identifier and ordinary intake controls',deadlines.length+identifiers.length*2+5);
