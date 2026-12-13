// Interface labels only. Always render the Korean source beside a translation.
// A checklist heading may describe a different applicant than the short
// index entry. Use the complete source string, never a prefix or the code alone.
(function (root) {
  'use strict';
  const shared = new Map(
    Object.entries({
      공무: 'A-2',
      사증면제: 'B-1',
      관광통과: 'B-2',
      일시취재: 'C-1',
      문화예술: 'D-1',
      전문학사: 'D-2-1',
      학사: 'D-2-2',
      석사: 'D-2-3',
      박사: 'D-2-4',
      연구: 'E-3',
      교환학생: 'D-2-6',
      '일·학습연계 유학': 'D-2-7',
      방문학생: 'D-2-8',
      '해외직접투자업체 연수': 'D-3-11',
      '플랜트수출업체 연수': 'D-3-13',
      한국어연수: 'D-4-1',
      '기업 맞춤형 인턴십(K-Trainee)': 'D-4-2K',
      '고교 이하 유학': 'D-4-3',
      한식조리연수: 'D-4-5',
      외국어연수: 'D-4-7',
      취재: 'D-5',
      종교: 'D-6',
      법인투자: 'D-8-1',
      벤처투자: 'D-8-2',
      '개인기업 투자': 'D-8-3',
      기술창업: 'D-8-4',
      '점수제 무역': 'D-9-1',
      기술창업준비: 'D-10-2',
      첨단기술인턴: 'D-10-3',
      교수: 'E-1',
      '일반 회화지도': 'E-2-1',
      'FTA 영어보조교사': 'E-2-91',
      기술지도: 'E-4',
      전문직업: 'E-5',
      '예술·연예': 'E-6-1',
      '호텔·유흥': 'E-6-2',
      운동: 'E-6-3',
      전문인력: 'E-7-1',
      준전문인력: 'E-7-2',
      일반기능인력: 'E-7-3',
      숙련기능인력: 'E-7-4',
      유망톱티어: 'E-7-T',
      국내성장인력: 'E-7-Y',
      '농업 MOU': 'E-8-1',
      '농업 결혼이민자 친척': 'E-8-2',
      '어업 MOU': 'E-8-3',
      '어업 결혼이민자 친척': 'E-8-4',
      '농업 G-1 참여자 재입국': 'E-8-5',
      '어업 G-1 참여자 재입국': 'E-8-6',
      '농업 유학생 부모': 'E-8-7',
      '어업 유학생 부모': 'E-8-8',
      제조업: 'E-9-1',
      건설업: 'E-9-2',
      농축산업: 'E-9-3',
      어업: 'E-9-4',
      서비스업: 'E-9-5',
      임업: 'E-9-9',
      광업: 'E-9-10',
      내항선원: 'E-10-1',
      어선원: 'E-10-2',
      순항여객선원: 'E-10-3',
      '구 국민 미성년 외국인자녀 유형': 'F-1-1',
      '고교 이하 유학생 동반부모': 'F-1-13',
      '난민인정자의 배우자·미성년자녀': 'F-1-16',
      '국제입양 외국인 아동': 'F-1-51',
      '결혼이민자 전혼관계 출생자녀': 'F-1-52',
      '디지털 노마드·워케이션': 'F-1-D',
      '국민의 미성년자녀': 'F-2-2',
      '영주자의 배우자·미성년자녀': 'F-2-3',
      난민인정자: 'F-2-4',
      고액투자자: 'F-2-5',
      '점수제 우수인재': 'F-2-7',
      '기타 장기체류': 'F-2-99',
      '재외동포(F-4) 가족': 'F-3-19',
      '방문취업(H-2) 가족': 'F-3-20',
      '산업재해 청구·치료 및 가족': 'G-1-1',
      '질병·사고 치료 및 가족': 'G-1-2',
      '각종 소송 진행': 'G-1-3',
      '임금체불 중재': 'G-1-4',
      난민신청자: 'G-1-5',
      '인도적 체류허가자': 'G-1-6',
      '인도적 체류허가자 가족': 'G-1-12',
      관광취업: 'H-1',
      '만기출국 후 재입국': 'H-2-7',
      '지역특화 숙련기능인력': 'E-7-4R',
      지역우수인재: 'F-2-R',
      '지역우수인재 가족': 'F-3-1R',
      '지역동포 가족': 'F-3-2R',
      '지역특화 숙련기능인력 가족': 'F-3-3R',
      지역특화동포: 'F-4-R',
      '톱티어 부모': 'F-1-15',
      '톱티어 가사보조인': 'F-1-24',
      'K-STAR 거주': 'F-2-7S',
      '톱티어 거주 가족': 'F-2-T1',
      '유망톱티어 가족': 'F-3-17',
      외교: 'A-1',
      협정: 'A-3',
      'Fulbright 협정 유형': 'A-3-99',
      연구유학: 'D-2-5',
      주재: 'D-7',
      '스타트업코리아 특별비자 기술창업': 'D-8-4S',
      일반구직: 'D-10-1',
      '유망톱티어 특정활동': 'E-7-T',
      '국민 미성년자녀': 'F-2-2',
      '관광·휴양 투자': 'F-2-8',
      특별기여자: 'F-5-28',
      '지역특화 우수인재': 'F-2-R',
      '과거 대한민국 국적 보유자': 'F-4-41',
      '구 국민 외국인 미성년자녀': 'F-1-1',
      기술연수: 'D-3',
      호텔유흥: 'E-6-2',
      계절근로: 'E-8',
      선원취업: 'E-10',
      '국제입양 아동': 'F-1-51',
      '디지털노마드·워케이션': 'F-1-D',
      난민인정: 'F-2-4',
      '관광·휴양시설 투자': 'F-2-8',
      'F-4 동포 가족': 'F-3-19',
      'H-2 동포 가족': 'F-3-20',
      '과거 대한민국 국적': 'F-4-41',
      일반영주: 'F-5-1',
      '일반영주자의 배우자·미성년자녀': 'F-5-4',
      고액투자: 'F-5-5',
      '국적취득 요건 동포': 'F-5-7',
      '첨단분야 박사': 'F-5-9',
      '특정분야 탁월능력': 'F-5-11',
      특별공로: 'F-5-12',
      '점수제 영주': 'F-5-16',
      '영주자 국내출생 자녀': 'F-5-20',
      '공익 일반투자': 'F-5-21',
      '공익 은퇴투자': 'F-5-23',
      '인도적 체류가족': 'G-1-12',
      '지역숙련기능 가족': 'F-3-3R',
      '지역특화 숙련기능': 'E-7-4R',
      '톱티어 동반가족': 'F-2-T1',
      '유망톱티어 동반가족': 'F-3-17',
      '톱티어 영주가족': 'F-5-T1',
      'K-STAR 영주': 'F-5-S1',
      'K-STAR 영주 동반가족': 'F-5-S2',
      '결혼이민자 부모 등': 'F-1-5',
      '귀화자 외국국적 부모': 'F-1-28',
    }),
  );
  // The following source captions differ in wording but have the same meaning.
  const equivalent = new Map(
    Object.entries({
      '외교: 동반가족': '동반가족',
      '유학생 출신 무역경영': '유학생 출신 무역경영자',
      협정특례: '협정 적용 특례',
      '공관원 비세대 동거인': '외국공관원 비세대 동거인',
      '국민 혼외 미성년자녀 양육자': '국민의 혼외 미성년 자녀 양육자',
      '동포 가족 관련 유형': '외국국적동포 가족: 해당 동포 가족 유형',
      '점수제 우수인재 소득 미달 가족': '점수제 우수인재 소득 미달자의 가족',
      '공관원 가사보조인': '주한공관원 가사보조인',
      '톱티어 거주 / 첨단산업': '톱티어 거주 / 첨단산업 트랙',
      '톱티어 거주 / 과학기술': '톱티어 거주 / 과학기술 트랙',
      '동반 일반': '일반 동반',
      '사망자 가족': '사망한 사람의 가족',
      '성폭력 등 피해': '성폭력 피해자 등',
      '자격외활동 전산기호': '자격외 활동 전산기호',
      '동등 특권·면제 대상': '외교: 동등 특권·면제 대상',
      '일반구직 점수제': '일반구직: 점수제 적용',
      '네거티브 고소득': '네거티브 비자 고소득자',
      '네거티브 첨단산업': '네거티브 비자 첨단산업',
      '국민의 혼외 미성년자녀 양육': '국민의 혼외 미성년 자녀 양육자',
      'F-2-99 동반가족': '기타 장기거주(F-2-99)자의 동반가족',
      '국내성장 청소년 특례': '국내 성장 기반 청소년 전용 특례',
      '톱티어 첨단산업': '톱티어 거주 / 첨단산업 트랙',
      '톱티어 과학기술': '톱티어 거주 / 과학기술 트랙',
      'K-STAR 거주 동반가족': 'K-STAR 동반가족',
    }),
  );
  const packs = new Map();
  const inFlight = new Map();
  function supported(lang) {
    return (
      typeof lang === 'string' &&
      lang !== 'ko' &&
      !!root.PrepStatusCodes?.copy &&
      Object.hasOwn(root.PrepStatusCodes.copy, lang)
    );
  }
  function label(source, lang) {
    if (!supported(lang)) return '';
    const code = shared.get(source);
    if (code) return root.VisableStatusDirectory?.name(code, lang) || '';
    return packs.get(lang)?.get(equivalent.get(source) || source) || '';
  }
  // A failed or out-of-order request must never change an earlier selection.
  // No search term, case identifier, or user data is used in this request.
  async function read(lang) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller && setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch('data/i18n/checklist-cases/' + lang + '.json', {
        credentials: 'omit',
        mode: 'same-origin',
        referrerPolicy: 'no-referrer',
        signal: controller?.signal,
      });
      if (!response.ok) return false;
      const pack = await response.json();
      if (
        pack?.language !== lang ||
        !pack.labels ||
        Array.isArray(pack.labels) ||
        typeof pack.labels !== 'object'
      )
        return false;
      const headings = new Map();
      for (const [key, value] of Object.entries(pack.labels)) {
        if (
          !key.trim() ||
          typeof value !== 'string' ||
          !value.trim() ||
          value.length > 300 ||
          /[<>\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value)
        )
          continue;
        headings.set(key, value);
      }
      if (!headings.size) return false;
      packs.set(lang, headings);
      return true;
    } catch {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  function prepare(lang) {
    if (!supported(lang) || packs.has(lang)) return null;
    if (!inFlight.has(lang))
      inFlight.set(
        lang,
        read(lang).finally(() => inFlight.delete(lang)),
      );
    return inFlight.get(lang);
  }
  root.VisableChecklistCases = Object.freeze({ label, prepare });
})(window);
