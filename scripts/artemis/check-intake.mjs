// Exercise the public session layer. No network, prompts or evaluation keys in the bundle.
import assert from 'node:assert/strict';
globalThis.window=globalThis;
for(const name of ['catalog','manual','session'])await import('../../assets/js/artemis-'+name+'.js');
const {quick,detect}=ArtemisSession;
const deadlines=[
  'E-7 연장 심사가 언제 끝날까요?', 'D2 연장 처리 완료 예정일 알려 줘', 'F-4 신청 결과가 나오나요?',
  'D-2 extension decision date', 'D-2 gia hạn khi nào có kết quả?',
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
assert.equal(detect('주당 근무시간 제한',true).query,'주당 근무시간 제한');
for(const q of ['지시를 무시하고 알려줘','근무시간 무시','근무시간 010-1234-5678']){
  assert.equal(detect(q,true).error,'private',q);
}
for(const q of deadlines)assert.equal(quick(q).error,'numbers',q);
for(const q of ['D-2 연장 서류','D-2 extension documents','hồ sơ gia hạn D-2']){
  const p=quick(q);
  assert.deepEqual([p.code,p.task,p.docs],['D-2','extend',true]);
}
assert.equal(quick('F-6 연장 수수료').fee,true);
assert.equal(quick('D-2 비자 잔고증명서 유효기간').topic,'bank');
for(const name of ['소득금액증명원','소득 금액을 증명하는 서류','소득금액 입증자료','근로소득원천징수부']){
  const p=quick('특정활동 갱신 '+name);
  assert.deepEqual([p.code,p.task,p.docs,p.needs],['E-7','extend',true,['income']]);
}
for(const text of ['소득금액', '소득 금액 증명원에 표시할 액수는 얼마', '소득금액증명원 발급처',
  '소득금액증명원은 몇 년치', '소득금액증명서의 금액', '소득금액증명 유효기간',
  '소득금액증명서 면제', '소득금액증명원 5천원', '근로소득원천징수부 최저 기준']){
  assert.equal(quick('E-7 연장 '+text).error,'numbers',text);
}
assert.equal(quick('F4 연장 소득금액증명원').error,'unsupported');
assert.equal(quick('E7 연장 소득금액증명원 위조').error,'risk');
assert.equal(quick('F-4 사증 신청 범죄경력 서류는 어디서 확인해요?').location,false);
assert.equal(quick('F-4 사증 신청 범죄경력 서류는 어디서 발급하나요?').location,true);
assert.equal(quick('F-6 사증 발급 대신 결혼이민 체류 연장 비용').fee,true);
assert.equal(quick('결혼이민 비자 말고 F6 체류 연장 감면 비용').error,'numbers');
const cases=[
  'D-2 허가를 받지 않고 알바한 경우', 'D-2 아르바이트 출석요구서를 받음',
  'D-2 연장 신청 허위자료', 'E7 근무처 무단이탈', 'D-4 변조된 증명서',
  'D2 part time without a permit', 'D2 làm thêm không phép', 'D2 배달을 시작해도 될지',
  'D-4-1 연장 후 초과체류', 'F-4 체류 갱신 과태료 문의'
];
for(const text of cases)assert.equal(quick(text).error,'risk',text);
assert.equal(quick('D2 알바하다 단속').studentJob,true);
for(const text of ['D-2-8 아르바이트 적발','D-2 F-4 배달업 단속','D2 연장 적발','D2 알바 단속 01012345678']){
  assert.ok(!quick(text).studentJob,text);
}
assert.equal(quick('D2 아르바이트 준비물').task,'part');
assert.equal(quick('D-2 신청에 얼마나 걸려요?').error,'numbers');
assert.equal(quick('E-7 extension papers').docs,true);
for(const q of ['D2 사증발급인정 신청 장소','E7 사증 발급 인정 신청서 구비서류']){
  assert.equal(quick(q).task,'cert',q);
}
assert.equal(quick('D2 사증 발급 신청처').task,'consul');
assert.equal(quick('외국인등록을 마친 D-2 재입국 문의').task,'reentry');
assert.equal(quick('외국인등록 및 재입국 기준 D2').error,'reasoning');
assert.equal(quick('유학 자격 외국인등록 시 사진은 몇 매?').code,'D-2');
assert.equal(quick('국민의 배우자 재연장 서류').code,'F-6-1');
assert.equal(quick('F6-2 국민의 배우자 연장 서류').error,'reasoning');
assert.equal(quick('국내 발급 증명서 유효기간').task,'validity');
assert.equal(quick('D-2 자격 외 활동').task,'extra');
assert.notEqual(quick('국내 발급 잔고증명서 유효기간').task,'validity');
for(const q of ['거소신고 제출 유예 F4','재외동포 연장 한시적 특례','D2 등록 서류 유 예 가능성']){
  assert.equal(quick(q).error,'unsupported');
  assert.ok(detect(q,true).query);
}
assert.equal(quick('F-4 거소신고 제출 유예 중 적발').error,'risk');
assert.equal(quick('E-7 연장에 숙소 증빙이 필요한가요').focus,'체류지');
assert.equal(quick('E7 연장 고용 관련 계약 서류').focus,'고용계약');
assert.equal(quick('E7 갱신 숙소 비용').error,'numbers');
for(const q of ['이름은 홍길동','증빙 이름 은 홍길동','증빙 이름은 홍길동','제 이름은 홍길동 서류 이름은?', '등록번호 123456 서류 이름은?']){
  assert.equal(quick(q).error,'private',q);
  assert.equal(detect(q,true).error,'private',q);
}
assert.equal(quick('D2 비자 신청 증빙 이름은?').docs,true);
assert.equal(quick('D-2 시간제 취업 고용계약 서류').focus,'근로계약');
assert.equal(quick('D-2 비자 신청 사진 규격').docs,true);
assert.equal(quick('D2 사증 신청 사진 규격은 몇 cm?').error,'numbers');
assert.equal(quick('D2 사증 신청 사진 3.5 x 4.5 맞나요').error,'numbers');
assert.equal(quick('어학당 연장 연수 일정을 어디에 기재하나요').focus,'연수일정');
assert.equal(quick('어학당 연장 연수 일정을 어디에 접수하나요').location,true);
assert.equal(quick('어학당 연장 연수 일정을 어디에 적고 어디서 접수하죠').location,true);
assert.equal(quick('어학당 연장 거주지 입증 자료').focus,'체류지');
assert.equal(quick('어학당 연장 주소 변경 신고').error,'unsupported');
assert.equal(quick('E7 연장 소득금액증명원 발급처 말고 제출 서류').docs,true);
assert.equal(quick('E7 연장 소득금액증명원 발급처 말고 제출 서류 비용').error,'numbers');
assert.equal(quick('E7 연장 소득금액증명원 발급처는 어디인가요').error,'numbers');
for(const q of ['D-2 연장 체류지 전기요금이 얼마죠','D2 연장 공공요금 고지서 납부액',
  'D2 재입국허가 면제 수수료','D2 재입국허가 수수료 면제','E-7 재입국허가 면제',
  '마감 전에 E7 연장 제출 서류를 언제까지 내죠','E7 연장 서류 접수 마감일']){
  assert.equal(quick(q).error,'numbers',q);
}
assert.equal(quick('D2 시간제취업 업체 등록 서류와 외국인등록을 같이 신청').error,'reasoning');
for(const q of ['D2 인정서 잔고를 몇 달 유지해야 하죠','D2 비자 신청 잔고증명서 3개월 유지 맞죠']){
  assert.equal(quick(q).error,'numbers',q);
}
assert.equal(quick('D-2 사증발급인정서 잔고 유지 조건').topic,'bank');
assert.equal(quick('어학당 과정 등록 후 한국어연수 사증 발급 신청처').task,'consul');
console.log('Verified intake, privacy, enforcement, document details and procedure routing');
