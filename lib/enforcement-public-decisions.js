'use strict';

// Public reading links are independent of the search service. These decisions
// involve other circumstances and must never enter the model's evidence set.
const references = {
  OVERSTAY_ART25: {
    seq: '273831', number: '2026-07493', date: '2026-09-01',
    title: '체류기간 연장허가 거부처분 취소청구',
    summary: '만료 6일 뒤에 연장을 신청한 유학생의 사례예요. 과거에 체류기간을 넘긴 기록과 체류지 변경 신고 위반도 함께 검토됐어요.',
  },
  UNAUTHORIZED_STAY_OR_WORK_ART18_1: {
    seq: '272185', number: '2025-18900', date: '2026-01-27',
    title: '출국명령 취소청구',
    summary: '방문동거 자격으로 9일간 일하다 적발된 사례예요. 2025년에 범칙금 통고와 출국명령이 있었고, 가족 사정과 위반 전력 등을 함께 검토했어요.',
  },
};

function publicReference(facts) {
  const item = references[facts.violationCode];
  if (!item?.seq || facts.assessmentDate < item.date) return null;
  return {
    sourceUrl: 'https://www.law.go.kr/LSW/deccInfoP.do?deccSeq=' + item.seq,
    sourceTitle: item.title + ' (' + item.number + ')', sourceDate: item.date, summary: item.summary,
  };
}

module.exports = { publicReference };
