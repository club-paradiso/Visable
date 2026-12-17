import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url);
const {read,period}=require('../assets/js/enforcement-intake');
const extract=require('../api/enforcement/extract');
const {calculateLegalBaseline}=require('../lib/enforcement-fallback');
const {normalizeBody}=require('../lib/enforcement-precedent-grounding');
const assessmentDate='2026-12-16';
async function facts(text){
  const response={setHeader(){},status(n){this.code=n;return this},json(body){return body}};
  const data=await extract({method:'POST',body:{text,assessmentDate}},response);
  assert.equal(response.code,200,JSON.stringify(data));
  return data.case;
}
for(const s of ['디투인데 허가안받고 알바 2주했는데 얼마야','D2 알바허가없이 이주동안 일햇음','Ｄ２ 허가 업시 알바 두 주 했는데요','D-2 worked without a permit for 14 days','D-2 未经许可打工14天']){
  const f=await facts(s);
  assert.equal(f.statusOfStay,'D-2',s);
  assert.equal(f.violationCode,'STATUS_OUTSIDE_ACTIVITY_ART20',s);
  assert.equal(f.durationDays,14,s);
  assert.equal(calculateLegalBaseline(f).baselineAmountKrw,2000000);
}
for(const text of ['사장인데 불체자 1명 고용했어요','비자 아직 안 끝났는데 알바 가능?', '여권 만료 후 열흘','주소 변경 신고를 늦게 했어요','연장 신청하고 결과 기다리는 중인데 체류기간 만료', '체류기간 2026년 2월 30일 만료 오늘까지','D-2 허가 없이 주 3일 근무','2026-12-17부터 알바','D2 허가 없이 10~20일 알바','D2 허가 없이 알바 할 예정','010-0000-0000','M12345678','123456-5000000'])assert.ok(read(text,assessmentDate).block,text);
const weekly=await facts('유학생인데 주당 25시간 식당에서 일했습니다.');
assert.ok(weekly.activity);
assert.ok(weekly.durationDays==null);
assert.ok(weekly.violationCode==null);
assert.equal((await facts('D-2 허가 없이 주당 25시간 식당에서 2주 일했습니다.')).durationDays,14);
const late=await facts('체류기간 2026.12.01 만료 오늘까지');
for (const label of ['체류기한','체류 만료일','체류기간 만료일']) {
  const exp=await facts(label+' 2026-12-01 오늘까지');
  assert.equal(exp.violationStartDate,'2026-12-02');
  assert.equal(exp.durationDays,15);
}
for (const text of ['불체 2주','불체한지 14일됐어요','비자 만료 14일','비자 14일 지남']) {
  const f=await facts(text);
  assert.equal(f.violationCode,'OVERSTAY_ART25',text);
  assert.equal(f.durationDays,14,text);
}
assert.equal(read('비자 14일 지남').visaOnly,true);
assert.equal((await facts('디투인데 알바 이틀했음 허가 안받았음')).durationDays,2);
for(const text of ['일주일 전에','2주 전에','10일 전'])assert.ok((await facts('D2 '+text+' 허가없이 알바했어')).durationDays==null);
assert.equal(late.violationStartDate,'2026-12-02');
assert.equal(late.durationDays,15);
assert.equal(calculateLegalBaseline(late).baselineAmountKrw,500000);
assert.equal((await facts('비자끝난지열흘됬어')).durationDays,10);
assert.equal((await facts('D-2 알바 2주 했어요')).violationCode,null);
assert.equal((await facts('D-2 허가 없이 10일 일했고 체류기간도 만료 후 3일 지났어요.')).durationDays,undefined);
const family=await facts('42년생 아버지 F4 체류기간 만료 후 15일 지남. 이번이 처음이고 자녀가 연장을 위해 방문했습니다.');
assert.equal(family.durationDays,15);
assert.equal(family.priorViolations,0);
assert.ok(family.voluntaryDisclosure==null);
assert.ok(family.investigationStarted==null);
assert.equal((await facts('F4 체류 만료일 2026-12-01 오늘까지. 1942년생입니다.')).durationDays,15);
assert.equal((await facts('입국한 지 2년. D2 허가를 못 받고 매주 3일씩 2주 동안 알바했어요.')).durationDays,14);
assert.equal((await facts('D2 주당 3일씩 한 달 동안 허가를 받지 못하고 파트타임으로 일했어요.')).durationDays,30);
assert.equal((await facts('F4 만료된지 보름이 지났어요.')).durationDays,15);
assert.equal(read('F4 만료된지 보름이 지났어요.').visaOnly,true);
assert.ok(read('F4 만료된지 보름, 연장 신청 후 심사 중입니다.').block);
assert.ok(read('D2 주 3일 허가 없이 일했어요.').block);
assert.equal((await facts('F4 만료된지보름이 지났어요.')).durationDays,15);
assert.ok((await facts('D2 허가 없이 3일 일함. 과거에 2번 병원에 갔어요.')).priorViolations==null);
assert.equal(period('2주 3일'),17);
assert.ok(read('F4 체류기간 8일 초과. 연장 신청하러 방문했고 접수 완료됐어요.').block);
assert.ok(read('F4 체류기간 8일 초과. 연장 신청했고 심사 중입니다.').block);
assert.ok(read('F4 체류기간 8일 초과. 이번에 위반한 건 아니에요.').block);
assert.ok(read('과거에 한 번 위반한 건 아니에요.').block);
assert.ok(read('체류기간 8일 초과. 과거에 한 번 위반한 건 아니에요. 이번 위반도 아니에요.').block);
assert.equal((await facts('F4 체류기간 8일 초과. 첫 위반은 아니고 이전에 한 번 위반했어요.')).priorViolations,1);
assert.equal(period('3주'),21);
assert.equal(period('이틀'),2);
assert.equal(period('0'),null);
const clean={...late,violationStartDate:null,violationEndDate:null};
for(const [days,amount] of [[0,undefined],[30,undefined],[360,5000000],[365,5000000],[366,undefined],[367,10000000]]){
  assert.equal(calculateLegalBaseline({...clean,durationDays:days}).baselineAmountKrw,amount);
}
const ruling={사건번호:'가상',법원명:'시험법원',선고일자:'20261011',사건명:'출입국관리법위반',판시사항:'출입국관리법 제18조 제3항의 고용주가 취업활동 체류자격을 받지 않은 외국인을 고용한 사람인지 여부'};
const worker={violationCode:'UNAUTHORIZED_STAY_OR_WORK_ART18_1'};
assert.equal(normalizeBody(ruling,'1',worker),null);
assert.ok(normalizeBody({...ruling,판시사항:'출입국관리법 제18조 제1항의 취업활동과 체류자격'},'2',worker));

// Background periods and future plans may coexist with a completed incident.
for (const [text, days, code] of [
  ['F4 입국한 지 한 달 반 됐어요. 체류기간 만료됐어요.', null, 'OVERSTAY_ART25'],
  ['F4 입국한 지 한 달 반 됐어요. 체류기간 4일 초과했어요.', 4, 'OVERSTAY_ART25'],
  ['F4 입국한 지 한 달 하고 이틀 됐어요. 체류기간 4일 초과했어요.', 4, 'OVERSTAY_ART25'],
  ['F4 요양 기간 두 달 반입니다. 체류기간이 7일 지났어요.', 7, 'OVERSTAY_ART25'],
  ['F4 한 달 반 동안 입원 중입니다. 체류기간 만료 후 9일 지났어요.', 9, 'OVERSTAY_ART25'],
  ['D2 허가 없이 5일 알바했어요. 앞으로 알바를 할 생각은 없어요.', 5, 'STATUS_OUTSIDE_ACTIVITY_ART20'],
  ['D2 허가 없이 5일 알바했고 앞으로는 3일 알바할 계획이에요.', 5, 'STATUS_OUTSIDE_ACTIVITY_ART20'],
  ['D2 체류기간 4일 초과했어요. 다음 달부터 허가 없이 3주 알바를 할 예정이에요.', 4, 'OVERSTAY_ART25'],
  ['D2 체류기간이 열흘 남았어요. 허가 없이 6일 일했습니다.', 6, 'STATUS_OUTSIDE_ACTIVITY_ART20'],
]) {
  const result = await facts(text);
  assert.equal(result.durationDays ?? null, days, text);
  assert.equal(result.violationCode, code, text);
}

console.log('PASS: informal intake, fact boundaries, duration tiers, precedent relevance');
