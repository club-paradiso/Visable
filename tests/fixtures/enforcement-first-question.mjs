// Synthetic first messages only. These expectations describe the intake contract,
// not findings of liability. Null means "do not infer". No follow-up answers.
export const assessmentDate = '2026-12-17';
export const questions = [];
export const optionalKeys = ['priorViolations', 'voluntaryDisclosure', 'investigationStarted'];
const stay = 'OVERSTAY_ART25';
const study = 'STATUS_OUTSIDE_ACTIVITY_ART20';
const work = 'UNAUTHORIZED_STAY_OR_WORK_ART18_1';
const change = 'UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1';
let group;
function ask(text, statusOfStay, durationDays, violationCode, extra = {}) {
  const { required = null, defer = [], ...other } = extra;
  const expect = { statusOfStay, durationDays, violationCode, priorViolations: null,
    voluntaryDisclosure: null, investigationStarted: null, ...other };
  const optional = optionalKeys.filter(k => expect[k] == null && !defer.includes(k));
  questions.push({ group, text, expect, required, optional });
}
const first = { priorViolations: 0 };
const volunteered = { voluntaryDisclosure: true };
const noContact = { investigationStarted: false };
const detected = { investigationStarted: true };
const noReport = { voluntaryDisclosure: false };
const visa = { required: 'stayCheck' };
const permission = { required: 'workCheck' };
const period = { required: 'durationDays' };
const unknownType = { required: 'violationCode' };

group = 'stay';
ask('에프포인데 체류기간을 보름 넘겼어요. 이번이 처음입니다. 얼마 내요?', 'F-4',15,stay,first);
ask('f4 체류 기간 끝난 지 벌써 열흘 됐습니다', 'F-4',10,stay);
ask('D-10 구직 중인데 체류기한을 사흘 넘겼습니다. 초범입니다.', 'D-10',3,stay,first);
ask('B2 체류기간 만료된지2주됐어요 벌금얼마죠', 'B-2',14,stay);
ask('체류기간이 만료되고 하루 더 있었는데 어떡하죠?', null,1,stay);
ask('엄마가 48년생이세요. F-4 체류기간 만료 후 닷새 지났고 딸이 대신 연장하러 왔어요.', 'F-4',5,stay);
ask('아버지는 F4이고 6개월째 입원 중입니다. 체류기간 4일 초과했습니다.', 'F-4',4,stay);
ask('F6로 한국에 산 지 7년 됐어요. 체류기간을 이틀 넘겼어요.', 'F-6',2,stay);
ask('E-9 한국에 입국한 지 2년 3개월입니다. 체류기간이 11일 지났어요.', 'E-9',11,stay);
ask('C-3-9 오버스테이 나흘, 과거 위반 기록은 없어요.', 'C-3-9',4,stay,first);
ask('체류기간 끝나고 일주일이 지났어요. 출입국에 먼저 알렸습니다.', null,7,stay,volunteered);
ask('체류기간이 만료된 뒤 2주하고 3일 더 있었어요. F2예요.', 'F-2',17,stay);
ask('어학연수 D4 체류기간이 끝난 지 한 달 반 됐습니다.', 'D-4',45,stay);
ask('F-4 체류기간 3주 반 초과했어요. 정확히는 저도 몰라요.', 'F-4',null,stay,period);
ask('F-4 체류기간 만료 후 얼마나 지났는지는 잘 모르겠습니다.', 'F-4',null,stay,period);
ask('비자가 만료된 지 5일 됐는데 제 비자는 디투입니다.', 'D-2',5,stay,visa);
ask('F4 만료된 지 2주 됐어요. 연장하러 왔어요.', 'F-4',14,stay,visa);
ask('비자 만료 후 7일 더 있었습니다. 허가된 체류기간도 7일 넘겼어요.', null,7,stay);
ask('체류기간 만료일 2026-12-02, 오늘까지 한국에 있습니다.', null,15,stay);
ask('D-2 체류기간 2026년 11월 30일 만료, 2026년 12월 3일에 나갔어요.', 'D-2',3,stay);
ask('F4 체류기간이 어제 만료됐고 오늘까지 머물렀어요.', 'F-4',1,stay);
ask('C3 불체한지 23일 됐는데 오늘 걸렸어요.', 'C-3',23,stay,detected);
ask('F-4 체류기간 만료 후 5일 지났어요. 아니, 정정합니다. 8일이에요.', 'F-4',null,stay,period);
ask('D-2 허가 없이 9일 알바했고 체류기간도 5일 넘겼어요.', 'D-2',null,null,unknownType);

group = 'work';
ask('디투인데허가없이알바이틀했어요', 'D-2',2,study);
ask('D-2-2 허가를 받지 않고 편의점에서 주 3일씩 총 5주 일했어요.', 'D-2-2',35,study);
ask('저 D4인데 허가 없이 카페에서 하루 4시간씩 열흘간 일했어요.', 'D-4',10,study);
ask('D-2 허가 없이 매주 이틀씩 한 달 알바했어요.', 'D-2',30,study);
ask('D4 허가 없이 주말마다 3주 동안 일했습니다.', 'D-4',21,study);
ask('디포, 허가 없이 하루에 5시간씩 주 2일, 전체는 보름입니다. 알바했어요.', 'D-4',15,study);
ask('D2인데 2주 전에 허가 없이 식당에서 일했어요.', 'D-2',null,study,period);
ask('D2입니다. 허가를 못 받고 2주 전부터 카페 아르바이트를 했어요.', 'D-2',14,study);
ask('D2로 학교 다니면서 허가 없이 어제부터 오늘까지 알바했어요.', 'D-2',2,study);
ask('D4 허가 없이 2026.11.28부터 2026.12.03까지 일했습니다. 처음이에요.', 'D-4',6,study,first);
ask('D2 허가 없이 배달 알바 4일 하고 식당에서 6일 일했어요.', 'D-2',null,study,period);
ask('D2 학생인데 3주 동안 카페 알바했습니다. 문제가 될까요?', 'D-2',21,null,permission);
ask('D-4 어학당 다니면서 주당 20시간 식당에서 일했어요.', 'D-4',null,null,permission);
ask('D2 허가 없이 15일 일했고 하루 급여가 8만원이었어요.', 'D-2',15,study);
ask('D-2 취업허가 안 받고 지난달부터 편의점에서 일했습니다.', 'D-2',null,study,period);
ask('D2 허가 없이 식당에서 딱 하루만 일하고 그만뒀습니다.', 'D-2',1,study);
ask('D2 허가 없이 2주간 알바하다가 어제 단속에 걸렸습니다.', 'D-2',14,study,detected);
ask('D-2 허가 없이 주당 2일씩 총 8일만 알바했어요.', 'D-2',8,study);
ask('관광 C3-9 허가를 안 받고 한식당에서 엿새 근무했어요.', 'C-3-9',6,work);
ask('B-1 무허가로 공장에서 일한 지 사흘입니다.', 'B-1',3,work);
ask('B2 비자로 허가 없이 닷새 동안 일하고 자진 신고했습니다.', 'B-2',5,work,volunteered);
ask('허가 없이 4일간 알바했는데 비자 코드를 몰라요.',null,4,null,{required:'statusOfStay'});
ask('디투인데 주 15시간씩 3주 동안 허락 없이 빵집 알바를 했습니다.', 'D-2',21,study);
ask('D-2 허가 없이 아르바이트 한 달 하고 이틀 더 했어요.', 'D-2',32,study);

group = 'workplace';
ask('E-7-1입니다. 근무처 변경 허가 없이 12일 일했어요.', 'E-7-1',12,change,{required:'workplaceChangeType'});
ask('E7 이전 회사를 그만두고 다른 회사로 옮겼어요. 변경 허가 없이 18일 일했습니다.', 'E-7',18,change,{workplaceChangeType:'CHANGE',required:'occupationCode'});
ask('E-7 기존 회사에 계속 다니면서 근무처를 추가했습니다. 허가 없이 6일 일했어요.', 'E-7',6,change,{workplaceChangeType:'ADDITION',required:'occupationCode'});
ask('E9으로 허가 없이 다른 공장에서 이틀 일했어요.', 'E-9',2,null,unknownType);
ask('E7 허가 없이 다른 회사에서 3주 일했는데 이직한 건 아닙니다.', 'E-7',21,null,unknownType);
ask('E-10 허가 없이 다른 공장에서 열흘 일했어요.', 'E-10',10,null,unknownType);
ask('D-2에서 E-7로 바꿨어요. 7일 허가 없이 알바한 걸로 조사받았어요.',null,7,null,{required:'statusOfStay',...detected});
ask('D-2-3에서 D-10으로 바꿨는데, 허가 없이 3일 일한 게 문제입니다.',null,3,null,{required:'statusOfStay'});

group = 'history';
for(const [words,priorViolations,extra] of [
 ['위반은 이번이 처음이에요.',0],['지금껏 한 번도 위반한 적 없어요.',0],
 ['예전에 출입국법 위반으로 처분받은 적이 없습니다.',0],
 ['처음 걸렸어요.',0,detected],['이런 위반 처음인데 범칙금 얼마나 나올까요?',0],
 ['초범이고 오늘 자진신고했습니다.',0,volunteered],
 ['과거 위반 전력 1회 있습니다.',1],['예전에 한 번 위반한 적이 있어요.',1],
 ['이번이 세 번째 위반입니다.',2],['전에 2번 위반했어요.',2],
 ['지난번에 딱 한 번 적발됐고 이번에는 아직 조사 안 받았어요.',1,noContact],
 ['예전엔 1번 위반했고 이번이 두 번째입니다.',1],['처음 한국 와서 신고하러 방문했어요.',null],
 ['한국에 온 건 이번이 처음입니다.',null],['출입국 사무소는 처음이에요.',null],
 ['이전에 두 번 연장한 적 있어요.',null],['초범은 아닌데 몇 번인지 기억이 안 나요.',null],
 ['첫 위반입니다. 예전에 한 번 걸렸던 전력이 있습니다.',null],
 ['위반 전력이 있는지는 잘 모르겠어요.',null,{defer:['priorViolations']}],
 ['과거에 세 번 위반한 것 같아요.',null],
]) ask('F4 체류기간 9일 초과했어요. '+words,'F-4',9,stay,{priorViolations,...extra});

group = 'events';
for(const [words, extra] of [
 ['조사를 받았는데 처분이 안 나왔어요.',detected],['단속이 나와서 현장에서 적발됐어요.',detected],
 ['아직 적발된 적은 없습니다.',noContact],['조사받으러 오라고 문자가 왔어요.',{}],
 ['다음 주에 사범조사를 받기로 했습니다.',{}],['친구는 걸렸는데 저는 조사받지 않았어요.',noContact],
 ['회사에서 단속 얘기만 들었어요.',{}],['서류 발급에 2일 걸렸어요.',{}],
 ['입국한 지 2년 됐는데 단속된 적도 없고 자진 신고는 했습니다.',{...noContact,...volunteered}],
 ['조사가 시작됐는지 몰라요.',{defer:['investigationStarted']}],
 ['조사 결과를 잘 모르겠어요.',{}],['자진신고 여부를 모릅니다.',{defer:['voluntaryDisclosure']}],
 ['자진 신고는 아직 안 했고 단속도 아직 없어요.',{...noReport,...noContact}],
 ['오늘 스스로 신고를 마쳤어요. 이번이 처음입니다.',{...first,...volunteered}],
 ['출입국에 제가 먼저 신고했어요. 아직 조사는 시작되지 않았습니다.',{...volunteered,...noContact}],
 ['제가 먼저 출입국에 전화로 신고했어요.',volunteered],['자진신고했습니다. 그 뒤 조사가 시작됐어요.',{...volunteered,...detected}],
 ['자진신고한 건 아닙니다. 단속 나왔을 때 적발됐습니다.',{...noReport,...detected}],
 ['자진신고를 할까 고민 중이에요.',{}],['자진신고하려다가 못 했어요.',noReport],
 ['자진출국을 신청할 예정입니다.',{}],['자진신고가 뭔지 문의했습니다.',{}],
 ['단속 전에 제가 직접 자진 신고했어요.',volunteered],['출입국에 연장하러 찾아갔어요.',{}],
 ['보호자가 연장 신청하러 방문했어요. 자진신고는 하지 않았습니다.',noReport],
 ['조사받은 적 없습니다. 아니요, 조사받은 적 있어요.',{}],
 ['전에 한 번 위반했습니다. 이번에는 제가 먼저 출입국에 알렸습니다.',{priorViolations:1,...volunteered}],
 ['조사받았어요. 자진 신고했는지는 기억이 안 나요.',{...detected,defer:['voluntaryDisclosure']}],
]) ask('F-4 체류기간 만료 후 6일 지났습니다. '+words,'F-4',6,stay,extra);

group = 'languages';
ask('D-2 I worked 12 days without a permit.', 'D-2',12,study);
ask('B2 I overstayed for 3 weeks. How much is the fine?', 'B-2',21,stay);
ask('D-4 未经许可打工11天。', 'D-4',11,study);
ask('F4 逾期居留两周。', 'F-4',14,stay);
ask('C-3 非法滞留8天，怎么办？', 'C-3',8,stay);
ask('Ｄ－２ 허가 업시 ２주 알바햇어요', 'D-2',14,study);
ask('D2 worked without permission for two weeks', 'D-2',14,study);
ask('I overstayed my permitted stay by ten days. F-6.', 'F-6',10,stay);
ask('D-2 I worked part-time for 8 days. No work permit.', 'D-2',8,study);
ask('F-4 overstay 2 weeks, first violation.', 'F-4',14,stay,first);

group = 'guard';
for(const text of [
 '사장인데 허가 없는 외국인 두 명 고용했어요.', '제가 사업주입니다. 학생을 한 달 채용했어요.',
 '주소를 옮기고 체류지 변경 신고를 18일 늦게 했어요.', '여권 만료 후 이틀 지났는데 어떡하나요?',
 'D2 학교 허가 없이 알바하면 벌금 얼마예요?', 'D2 허가 없이 다음 달부터 7일 일할 예정입니다.',
 '체류기간이 아직 안 지났는데 만료되면 어떻게 되나요?', 'F4 체류기간이 5일 남았습니다.',
 'D2 허가 없이 알바한 적이 없습니다.', 'D-2 취업허가를 받고 8일 알바했어요.',
 'F4 체류기간 만료 전에 연장 신청을 했고 심사 중이에요.', 'F4 체류기간 만료 후 3일, 연장 신청하고 결과 기다리는 중입니다.',
 '체류기간 만료일이 2026-02-29이고 오늘까지 체류 중입니다.', '체류기간 2026.12.20 만료 오늘까지',
 'D2 허가 없이 2026-10-09부터 2026-10-03까지 일했어요.', 'D2 허가 없이 주 2일씩 근무했어요.',
 'D2 알바 허가 없이 5~7일 했어요.', 'D2 2026년 13월 1일부터 알바했습니다.',
 '여권번호 M12345678 이고 불체한 지 15일입니다.', '010-0000-0000으로 연락 주세요. 허가 없이 일했습니다.',
 '벌금 얼마?', 'C3 체류기간을 1년 넘겼어요.', 'D2 I never worked without permission.',
 'F-4 체류기간이 3일 지나면 벌금이 얼마나 될까요?',
]) questions.push({group,text,blocked:true});

// First scored after the initial fixes. Keep separate for reproducible comparisons.
group = 'second-round';
ask('아빠가 에프포로 체류 중이신데요. 체류기간 끝난 지 열한 달이 아니라 11일이요.', 'F-4',11,stay);
ask('F6입니다. 한국에서 5년 살았고 체류기한을 아흐레 넘겼어요. 처음입니다.', 'F-6',9,stay,{priorViolations:0});
ask('B-1 입국해서 체류기간을 정확히 하루 넘겼습니다.', 'B-1',1,stay);
ask('재외동포 F-4인데 체류기간 끝난 뒤 6일간 더 있다 출국했어요.', 'F-4',6,stay);
ask('D-10 비자 만료 후 16일이 지났는데 출입국 가야 하나요?', 'D-10',16,stay,{required:'stayCheck'});
ask('유학생 D-2-4, 허가 없이 하루 6시간씩 12일 동안 일했습니다.', 'D-2-4',12,study);
ask('D4 어학연수 중 허가 없이 매주 4일씩 6주간 일했어요.', 'D-4',42,study);
ask('디투 비자로 편의점 알바를 나흘 했습니다. 시간제취업 허가는 못 받았어요.', 'D-2',4,study);
ask('C3-1로 들어와 허가 없이 하루만 공장 일을 했습니다.', 'C-3-1',1,work);
ask('디투인데 식당에서 아르바이트를 11일 했습니다. 허가가 필요한지 몰랐어요.', 'D-2',11,null,{required:'workCheck'});
ask('D2 학생입니다. 허가없이 주말에 서빙 알바를 3주 했고 자진 신고했습니다.', 'D-2',21,study,{voluntaryDisclosure:true});
ask('F4 만료일이 아니라 허가된 체류기간이 18일 지났습니다.', 'F-4',18,stay);
ask('E9 체류기간이 만료된 지 16일입니다. 이번이 첫 위반, 자진신고는 안 했습니다.', 'E-9',16,stay,{priorViolations:0,voluntaryDisclosure:false});
ask('G1 체류기간 22일 초과. 아직 조사는 진행되지 않았어요. 위반한 적 없습니다.', 'G-1',22,stay,{priorViolations:0,investigationStarted:false});
ask('F2 체류기간 만료 후 일주일 지났고 첫 위반이래요. 확인은 못 했어요.', 'F-2',7,stay);
ask('E-9 체류기간을 17일 넘겨서 적발됐습니다. 이전에 1번 위반했어요.', 'E-9',17,stay,{priorViolations:1,investigationStarted:true});
ask('D-4 허가 없이 카페에서 5일 근무했어요. 조사받으러 다음 주에 가요.', 'D-4',5,study);
ask('B2 6 days overstay. First offense.','B-2',6,stay,{priorViolations:0});
ask('C-3-9 逾期居留13天怎么办？','C-3-9',13,stay);
ask('D2 worked for three weeks without a work permit.','D-2',21,study);
ask('F-6 체류기간 만료 후 며칠이 지난 건지는 모르겠습니다.','F-6',null,stay,{required:'durationDays'});
ask('C-3 허가 없이 사흘 근무하고 5일 동안 다른 데서도 일했습니다.', 'C-3',null,work,{required:'durationDays'});
ask('D2 허가 없이 열흘 알바하고 비자도 만료 후 4일 지났습니다.', 'D-2',null,null,{required:'stayCheck'});
ask('E7 체류기간 만료일 2026.12.11 오늘까지, 위반은 이번이 처음이에요.', 'E-7',6,stay,{priorViolations:0});
for(const text of ['관광객을 일주일 고용했습니다. 사장인데 벌금이 얼마죠?', 'D4 학생이에요. 허가 없이 주말 알바할 계획입니다.', '체류 만료일 2026-11-31 오늘까지입니다.', 'F2로 체류기간 변경 신청하고 결과를 기다리는 중입니다.', 'D2 허가 없이 알바를 할 생각이에요.', '체류기간이 아직 2주 남았는데 벌금이 얼마나 되나요?'])questions.push({group,text,blocked:true});

// New messages tried after the initial fixes.
group = 'challenge';
ask('F4인데 아버지 체류기간 끝난 지 2주하고 나흘 지났고 이번이 첫 위반이에요.','F-4',18,stay,{priorViolations:0});
ask('어머니 F-4 체류기간 만료 후 겨우 이틀 넘었는데 요양원에 계셔서 아들이 대신 왔습니다.','F-4',2,stay);
ask('체류기간을 열한 달 넘긴 F5입니다.','F-5',330,stay);
ask('B2 만료된 지 9일쯤이고 출입국은 처음 방문해요.','B-2',9,stay,{required:'stayCheck'});
ask('에프식스 체류기간 지난 지 한달 반입니다. 조사 아직 안 받았습니다.','F-6',45,stay,{investigationStarted:false});
ask('D10 체류 기간 2026.11.29 만료, 2026.12.13 출국했어요.','D-10',14,stay);
ask('D4 체류기간 만료일은 2026년 12월 16일이고 오늘까지 있어요.','D-4',1,stay);
ask('체류기간이 만료된 지 며칠인지 기억 안 나요.',null,null,stay,{required:'durationDays'});
ask('저는 E-9이고 체류기간 2일 초과입니다. 입국한 지 9개월 됐어요. 단속에 걸렸습니다.','E-9',2,stay,{investigationStarted:true});
ask('F4 체류기간을 5일이 아니라 8일 넘겼습니다. 전에 세 번 위반했습니다.','F-4',8,stay,{priorViolations:3});
ask('D2 허가 없이 하루 3.5시간씩 빵집에서 보름간 일했습니다. 이번이 처음이고, 조사받았습니다.','D-2',15,study,{priorViolations:0,investigationStarted:true});
ask('D-4 어학연수생입니다. 알바로 약 5주 근무했는데 허가 여부는 모르겠습니다.','D-4',35,null,{required:'workCheck'});
ask('D-2-1 학생, 허가 없이 이틀 전 식당 알바를 했습니다.','D-2-1',null,study,{required:'durationDays'});
ask('C-3로 무허가 3주하고 이틀 공장에서 일했는데요. 스스로 신고를 했어요.','C-3',23,work,{voluntaryDisclosure:true});
ask('D2 주당 16시간씩 두 달 허가 없이 일했어요. 단속은 아직 안 받았어요.','D-2',60,study,{investigationStarted:false});
ask('디포인데 알바했던 건 사흘이고 허가도 못 받았어요.','D-4',3,study);
ask('E7 허가 없이 다른 회사에서 5주 일했지만 회사를 옮긴 건 아닙니다.','E-7',35,null,{required:'violationCode'});
ask('D2로 허가 없이 보름 일했고 체류기간은 3일 초과했어요.','D-2',null,null,{required:'violationCode'});
for(const [tail,p=null,v=null,i=null,d=[]] of [
 ['위반 전력이 없는지는 잘 모르겠어요.',null,null,null,['priorViolations']],
 ['과거에 한번 위반한 건 아니에요.'],['조사를 받을 예정입니다.'],['자진 신고는 안 했고 조사도 안 받았어요.',null,false,false],
 ['이전에 조사받았어요. 이번 조사는 안 받았습니다.',null,null,false],['동료는 조사받았고 저는 자진신고했어요.',null,true],
 ['출입국에 먼저 신고했어요. 이번이 두 번째 위반입니다.',1,true],['어제 출입국에 전화로 문의만 했어요.'],
 ['위반은 처음이고 자진 신고했는데 조사 결과는 아직 모르겠습니다.',0,true],['친구가 먼저 출입국에 신고했어요. 저는 아직 안 했어요.',null,false]
]) ask('G1 체류기간 13일 지났어요. '+tail,'G-1',13,stay,{priorViolations:p,voluntaryDisclosure:v,investigationStarted:i,defer:d});
ask('D-2 worked without permission for eleven days. First offence.','D-2',11,study,{priorViolations:0});
ask('C3 I overstayed for two weeks.','C-3',14,stay);
ask('F4 逾期居留八天。','F-4',8,stay);
ask('D2 未经许可打工两周。','D-2',14,study);
for(const text of ['F4 체류기간이 열흘 남았는데 어떻게 해야 하나요?', 'D2 다음 주부터 허가 없이 3일 근무하려고 해요.', 'D4 허가 없이 아르바이트를 할 예정입니다.', 'F-6 체류기간이 2주 넘으면 어떻게 되나요?'])questions.push({group,text,blocked:true});

// Stress only. Do not pool these templated combinations with the individual messages.
export const examples = questions.slice();
group = 'combinations';
for (const [intro,status,code] of [
  ['F-4 재외동포입니다.', 'F-4',stay], ['결혼이민 F6입니다.', 'F-6',stay],
  ['관광 C-3-9로 왔습니다.', 'C-3-9',stay], ['디텐으로 구직 중입니다.', 'D-10',stay],
  ['G1입니다.', 'G-1',stay], ['저는 D-2-3 대학원생입니다.', 'D-2-3',study],
  ['디포 어학연수 중이에요.', 'D-4',study], ['Ｄ２ 학생입니다.', 'D-2',study],
  ['B1으로 입국했어요.', 'B-1',work], ['C3 비자로 들어왔어요.', 'C-3',work],
]) {
  for (const [periodText, days] of [['이틀',2],['9일',9],['보름',15],['세 주',21],['한 달',30],['2주하고 3일',17]]) {
    for (const [history,facts] of [
      ['위반은 이번이 처음입니다. 자진신고했고 아직 조사 안 받았어요.',{...first,...volunteered,...noContact}],
      ['과거에 한 번 위반했어요. 이미 현장에서 적발됐습니다.',{priorViolations:1,...detected}],
      ['자진신고는 아직 안 했어요. 조사가 시작됐는지는 잘 모르겠어요.',{...noReport,defer:['investigationStarted']}],
      ['위반 전력은 전혀 없고 제가 먼저 출입국에 전화로 신고했어요.',{...first,...volunteered}],
      ['친구가 조사받았어요. 저는 자진신고할 생각입니다.',{}],
      ['예전에 두 번 위반한 것 같아요. 조사를 받았는데 결과가 안 나왔어요.',detected],
    ]) {
      for (const context of ['','한국에 온 지 3년 됐어요. ','서류 발급에 이틀 걸렸습니다. ']) {
        const incident = code === stay ? '체류기간 만료 후 '+periodText+' 더 머물렀어요.'
          : '허가 없이 카페에서 하루 5시간씩 '+periodText+' 동안 일했어요.';
        ask(intro+' '+context+incident+' '+history+' 어떻게 해야 하나요?',status,days,code,facts);
      }
    }
  }
}
