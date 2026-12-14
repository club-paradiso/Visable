/* Visable E-7 guide — decision & calculation core (no DOM).
 *
 * Ported from the Ministry of Justice pilot page "취업비자(E-7·E-7-4) 안내 길잡이"
 * (snapshot docs/source-snapshots/moj-e7guide/2026-12-02/e7guide.html,
 * sha256 deb4c5a1775235640c5d692a913d9e89e691147e8b72b2239fe8f0952b89de2e).
 * The legal content (occupations, requirements, documents) lives in
 * data/e7-guide/moj_e7guide.json, extracted verbatim. The code-specific
 * branches below are transcribed from the page's own functions (wageReq,
 * allowCalc, cookCalc, dutyCalc, e74Allow, runDiagF, runDiagC, runE74F,
 * runE74C, quickCalc). Behaviour is kept identical EXCEPT for the fixes
 * listed in FIXES; scripts/check_e7_guide_core.mjs pins each of them.
 *
 * Every function returns plain data: {status, text} items with status in
 * ok | bad | warn | na. The page escapes all text when rendering.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.E7GuideCore = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const FIXES = Object.freeze([
    'F1 Ratio caps use integer arithmetic. The source used Math.round(n*0.7) etc., which returns 31 for 45×70% (31.5) because 0.7 is stored as 0.6999…; the source\'s own rule (첫째 자리 5 이상 올림) gives 32.',
    'F2 GNI-percentage wage floors compare against the exact amount (e.g. 80% of 4,995.5 = 3,996.4만원) instead of a value rounded to 3,996만원, which let 3,996만원 pass.',
    'F3 Time-limited special rules (한국어 요건 한시 유예 ~2026-12-31, 아시아 QS 시범 ~2027-10, 육성형 해외전문기술인력 시범 ~2028-06) stop being counted after their end date stated in the source text.',
    'F4 Locally saved threshold overrides are ignored when the bundled data changes (the source restored a saved copy over newer defaults, including the year).',
    'F5 People counts are whole numbers; decimal inputs are truncated and flagged instead of silently producing fractional ratios.',
    'F6 The one E74.bonus employer recommendation is the same condition as E74.basic. Do not pre-award it or award a tenure bonus with fewer years than the selected threshold.',
    'F7 The E74.company e9 test includes H-2 or prior conversion, but the ratio minimum specifies employment of E-9 or E-10. Keep these inputs distinct.'
  ]);

  /* Dates stated in the source text (not invented): see FIXES F3. */
  const TIME_LIMITS = Object.freeze({
    e74KoreanWaiver: { until: '2026-12-31', label: '한국어 요건 한시 유예(’26.12.31.까지)' },
    special_asiaqs: { until: '2027-10-31', label: '아시아 QS 1,000위 이내 대학 이공계 시범(’27.10월까지)' },
    special_nurture: { until: '2028-06-30', label: '육성형 해외전문기술인력 시범(’26.6~’28.6)' }
  });

  /* ---------- arithmetic helpers (F1, F2, F5) ---------- */
  const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
  const toCount = (v) => (isNum(v) ? Math.max(0, Math.trunc(v)) : null);
  const tenths = (v) => Math.round(v * 10); // money in 만원 with one decimal → integer tenths
  /** round-half-up of n × pct% (n integer, pct integer percent) */
  const roundPct = (n, pct) => Math.floor((n * pct + 50) / 100);
  /** ceil of n × pct% */
  const ceilPct = (n, pct) => Math.floor((n * pct + 99) / 100);
  /** floor of n × pct% */
  const floorPct = (n, pct) => Math.floor((n * pct) / 100);
  const fmt = (n) => Number(n || 0).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
  /** exact GNI × pct% in 만원 (one decimal place is all the source data carries) */
  const gniPct = (base, pct) => (tenths(base.gniPrev) * pct) / 1000;
  /** wage >= threshold, compared on integer tenths of 만원 */
  const meets = (wage, threshold) => tenths(wage) * 100 >= Math.round(threshold * 1000);

  const isActive = (key, today) => {
    const lim = TIME_LIMITS[key];
    if (!lim) return true;
    return String(today || '').slice(0, 10) <= lim.until;
  };

  const item = (status, text) => ({ status, text });

  /* ---------- code tables transcribed from the source functions ---------- */
  const R = Object.freeze({
    gni80Codes: ['7406', '76212', '78369'], // + alt E-7-3 floor until 3rd year (’24.10 이후 입국자)
    gni80PlainCodes: ['6301', 'S8417'],
    gni70Codes: ['S85411', 'S75104'],
    shipGniCodes: ['7406', '76212', '78369', '6301', 'S8417'], // SME 70% option in company check
    companyRatioExemptCodes: ['451', '31124', '2351', '2395', '295', '7406', '76212', '78369', '6301', '7103', '76231', 'S71032', '3612', 'S3612', '44213', '2832'],
    ownCalcCodes: ['451', '31124']
  });

  /* ---------- wage requirement (source: wageReq) ---------- */
  function wageReq(o, base) {
    const c = o.code;
    if (R.gni80Codes.includes(c)) {
      const amt = gniPct(base, 80);
      return { amt, text: `전전년도 GNI 80%(${fmt(amt)}만원). ’24.10월 이후 입국자는 도입 3년차까지 ${fmt(base.wageE73)}만원 이상`, alt: base.wageE73 };
    }
    if (R.gni80PlainCodes.includes(c)) { const amt = gniPct(base, 80); return { amt, text: `전전년도 GNI 80%(${fmt(amt)}만원)` }; }
    if (R.gni70Codes.includes(c)) { const amt = gniPct(base, 70); return { amt, text: `전전년도 GNI 70%(${fmt(amt)}만원)` }; }
    if (c === '76231') return { amt: 4200, text: '연 4,200만원 상당(월 350만원, ’24년 기준)' };
    if (c === '3620') return { amt: base.wageE72, text: `${fmt(base.wageE72)}만원 이상이면서 같은 사업장 같은 업무 내국인 평균임금 이상` };
    if (c === '2612') return { amt: 0, text: '시간당 단가가 교육부 공시 강사 강의료 평균단가 이상(연봉 기준 아님)' };
    if (o.group === 'E-7-1') return { amt: base.wageE71, text: `연 ${fmt(base.wageE71)}만원 이상(전문인력 기준)` };
    if (o.group === 'E-7-2') return { amt: base.wageE72, text: `연 ${fmt(base.wageE72)}만원 이상(준전문인력 기준)` };
    return { amt: base.wageE73, text: `연 ${fmt(base.wageE73)}만원 이상(일반기능인력 기준)` };
  }

  /* ---------- allowed headcount for E-7-1~3 (source: allowCalc/cookCalc/dutyCalc) ---------- */
  function cookCalc(x) {
    const t = x.r_type || 'gen';
    const area = x.r_area || 0, vat = x.r_vat || 0, nat = toCount(x.r_nat) || 0;
    if (t === 'zone') {
      const A = [30, 51, 101, 151, 201], V = [200, 250, 500, 750, 1000], N = [0, 0, 0, 1, 2];
      let n = 0;
      for (let i = 0; i < 5; i++) if (area >= A[i] && vat >= V[i] && nat >= N[i]) n = i + 1;
      return { allow: n, basis: `규제특구 기준(면적·부가세·내국인 모두 충족하는 단계): ${n}명 (특구 지자체장 고용추천 필요)` };
    }
    const cn = t === 'cn';
    const A = cn ? [200, 250, 300, 350, 400, 500, 600, 700, 800, 900, 1000, 1000] : [60, 70, 100, 150, 200, 250, 300, 350, 400, 500, 600, 700];
    const V = cn ? [500, 600, 800, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 5000, 6000] : [300, 500, 600, 800, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 5000];
    const N = cn ? [3, 5, 6, 7, 8, 9, 10, 11, 13, 16, 18, 20] : [2, 3, 4, 4, 5, 6, 7, 8, 9, 10, 11, 12];
    const cnt = (v, arr) => { let k = 0; arr.forEach((b, i) => { if (v >= b) k = i + 1; }); return k; };
    let a = cnt(area, A); const v = cnt(vat, V), n = cnt(nat, N);
    const tour = !!x.r_tour;
    const minArea = tour ? A[0] * 0.5 : A[0];
    const okMin = area >= minArea && vat >= V[0] && nat >= N[0];
    if (!okMin) return { allow: 0, basis: `최소요건 미충족(${cn ? '중식당' : '일반식당'}: 면적 ${minArea}㎡·부가세 ${V[0]}만원·내국인 ${N[0]}명). 부가세가 최소기준 2배 이상이면 면적요건 면제 가능` };
    if (tour && a === 0) a = 1;
    let allow = Math.min(Math.floor((a + v + n) / 3), n);
    let b = `면적 기준 ${a}명, 부가세 기준 ${v}명, 내국인 기준 ${n}명 → 평균 ${((a + v + n) / 3).toFixed(1)} → 내국인 기준 이내 ${allow}명`;
    if (tour) { const add = allow >= 9 ? 2 : (allow >= 5 ? 1 : 0); if (add) { allow += add; b += ` + 관광편의시설 지정 추가 ${add}명`; } }
    return { allow, basis: b };
  }

  function dutyCalc(x) {
    const area = x.d_area || 0, sales = x.d_sales || 0, nat = toCount(x.d_nat) || 0;
    if (area < 200 || sales < 24000 || nat < 2) return { allow: 0, basis: '최소요건 미충족(면적 200㎡, 연매출 2억4천만원, 국민고용 2명)' };
    const a = 1 + Math.floor((area - 200) / 50), s = 1 + Math.floor((sales - 24000) / 24000), n = 1 + (nat - 2) * 2;
    let allow = Math.min(Math.floor((a + s + n) / 3), s);
    let b = `면적 ${a}명, 매출 ${s}명, 국민고용 ${n}명 → 평균 ${((a + s + n) / 3).toFixed(1)} → 매출 기준 이내 ${allow}명`;
    if (x.d_good) { const add = floorPct(allow, 30); allow += add; b += ` + 관리우수업체 30% 추가 ${add}명`; }
    return { allow, basis: b };
  }

  /** x: {nat, all, sp, ...occupation extras}. Returns {allow:number|null, basis}. */
  function allowCalc(o, x) {
    const nat = toCount(x.nat) || 0, all = toCount(x.all) || 0, c = o.code, p = o.prot || {}, sp = x.sp || '';
    const pct = (r) => roundPct(nat, r);
    if (c === '2351') { if (all < 5) return { allow: 0, basis: '상시근로자 5인 미만: 고용 제한' }; if (all <= 10) return { allow: 1, basis: '상시근로자 5~10인: 1명' }; if (all <= 30) return { allow: 2, basis: '상시근로자 11~30인: 2명' }; return { allow: 3, basis: '상시근로자 30인 초과: 최대 3명' }; }
    if (c === '2395') { if (all <= 10) return { allow: 0, basis: '상시근로자 10인 이하: 허가 제한' }; return { allow: Math.min(2, pct(20)), basis: '업체당 최대 2명(국민고용인원 20% 이내)' }; }
    if (c === '295') { if (nat < 5) return { allow: 0, basis: '내국인 피보험자 5명 미만: 제한' }; if (nat < 50) return { allow: 1, basis: '5~50명 미만: 1명' }; if (nat < 100) return { allow: 2, basis: '50~99명: 2명' }; return { allow: 3, basis: '100명 이상: 3명(대기업은 본부 승인으로 추가 가능)' }; }
    if (c === '2832') {
      const t = x.t_cnt || 0; let a = 2; const r = [];
      if (t >= 5000) { a++; r.push('유치실적 5,000명 이상 +1'); }
      if (x.t_kr) { a++; r.push('한국학 전공·국내 졸업자 +1'); }
      a = Math.min(a, 3);
      return { allow: t >= 2000 ? a : 0, basis: t >= 2000 ? ('업체당 최대 2명' + (r.length ? ' / ' + r.join(', ') : '') + ' (상한 3명)') : '외국인 관광객 유치실적 2,000명 미만: 업체요건 미충족(상응 실적 있으면 가능)' };
    }
    if (c === '44213') { const t = x.t_cnt || 0; return { allow: t >= 2000 ? 2 + Math.floor((t - 2000) / 2000) : 0, basis: t >= 2000 ? '최대 2명 + 유치실적 2,000명 초과분 2,000명당 1명' : '유치실적 2,000명 미만: 업체요건 미충족(상응 실적 있으면 가능)' }; }
    if (c === '3612') return { allow: 5, basis: '호텔당 최대 5명(전체 400명 쿼터, 유학생 특례는 제외)' };
    if (c === 'S3612') { const t = x.m_type || 'hosp', m = x.m_cnt || 0; const b0 = { hosp: 2, agent: 1, dhosp: 3, dagent: 2 }[t]; const add = m >= 1000 ? Math.floor((m - 1000) / 1000) : 0; return { allow: b0 + add, basis: `기본 ${b0}명 + 유치실적 1,000명 초과 1,000명당 1명(${add}명)` }; }
    if (c === '3620' || (c === '2842' && isNum(x.x_sales))) {
      const s = x.x_sales || 0, xa = toCount(x.x_all) || 0;
      if (c === '2842' && s === 0) return { allow: pct(20), basis: '해외영업원(일반): 국민고용인원의 20%' };
      if (s < 50) return { allow: 0, basis: '매출(수출) 50억 미만: 고용 제한' };
      if (s < 100) return { allow: Math.min(40, floorPct(xa, 70)), basis: '50억~100억 미만: 최대 40명(해당 분야 인력의 70% 이내)' };
      return { allow: floorPct(xa, 70), basis: '100억 이상: 인원 상한 없음, 해당 분야 인력의 70% 이내' };
    }
    if (R.gni80Codes.includes(c)) {
      if (x.s_small) { const s = x.s_sales || 0; return { allow: 5 + Math.floor(s / 20), basis: '소규모 조선업체: 최소 5명 + 연매출 20억당 1명' }; }
      return { allow: pct(30), basis: '국민고용인원의 30% 이내(조선업 E-7-3 합산)' };
    }
    if (c === '7103') { const s = x.h_sales || 0; return { allow: s <= 80 ? 4 : 7, basis: s <= 80 ? '연매출 80억 이하: 4명' : '연매출 80억 초과: 7명' }; }
    if (c === '76231') return { allow: 60, basis: '업체당 최대 60명(이탈자는 1년간 공제)' };
    if (c === 'S71032') return { allow: Math.max(2, pct(20)), basis: '업체당 2명, 3명 이상은 국민고용인원의 20%까지' };
    if (c === 'S85411') return { allow: pct(30), basis: '국민고용인원의 30% 이내' };
    if (['S8417', 'S75104', 'S85513', '42210'].includes(c)) return { allow: pct(20), basis: '국민고용인원의 20% 이내' };
    if (c === '6301') return { allow: 3, basis: '업체당 최대 3명(시범운영 품목 2명)' };
    if (c === '451') return cookCalc(x);
    if (c === '31124') return dutyCalc(x);
    if (c === '1512') return { allow: null, basis: '선박관리전문가만 기본요건(관리선박 10척 + 외화수입 100만불 또는 매출 10억)당 1명, 최대 5명' };
    if (!p.apply) return { allow: null, basis: '국민고용 보호 비적용 직종: 고용비율·업체규모 제한 없음(고용 필요성과 임금요건은 확인)' };
    if (sp === 'd27') return { allow: null, basis: '일-학습연계유학(D-2-7) 졸업자: 고용비율·업체규모 적용 면제' };
    if (sp === 'startup') return { allow: null, basis: '창업 2년 이내 소규모 외투·벤처기업: 고용허용 기준 적용 유예' };
    if (sp === 'fdi') return { allow: Math.max(1, pct(20)), basis: '외투·특수언어 무역업체·벤처 특례: 국민고용 1~4명이라도 1명 허용' };
    if (sp === 'fez') return { allow: pct(30), basis: '경제자유구역 등 입주기업: 국민고용인원의 30%' };
    if (sp === 'hitech') return { allow: pct(50), basis: '첨단산업분야 제조업체: 국민고용인원의 50%' };
    if (sp === 'lang') return { allow: pct(70), basis: '특수언어지역 수출업체: 국민고용인원의 70%' };
    return { allow: pct(20), basis: '원칙: 국민고용인원의 20% 이내(소수점 첫째 자리 4 이하 버림·5 이상 올림)' };
  }

  /* ---------- E-7-4 allowed headcount (source: e74Allow) ---------- */
  function e74Allow(ind, nat, shrink, constAmt, hasE9) {
    nat = toCount(nat) || 0;
    if (ind === 'const') {
      const ct = tenths(constAmt || 0);
      const a = Math.floor((ct * 4 + 99) / 100);
      return { allow: a, basis: `건설업: 시공능력평가액(또는 연평균 공사금액) ${fmt(constAmt || 0)}억 × 0.4 = ${a}명 (1억당 0.4명, 소수점 올림)` };
    }
    const special = !!shrink || ind === 'root' || ind === 'agri';
    const r = special ? 50 : 30; let a = ceilPct(nat, r); const min = special ? 2 : 1;
    let b = `${special ? '특례(인구감소지역·뿌리산업·농축어업) 50%' : '원칙 30%'}: 국민고용 ${nat}명 × ${r}% = ${a}명 (소수점 올림)`;
    if (a < min && hasE9) { a = min; b += ` → E-9·E-10 고용 기업 최소 ${min}명 적용`; }
    return { allow: a, basis: b };
  }

  /* ---------- quick ratio table (source: quickCalc) ---------- */
  function quickRatios(nat, forn) {
    nat = toCount(nat); forn = toCount(forn) || 0;
    if (nat === null) return null;
    const rows = [['원칙(국민고용 보호 직종)', 20, 'round'], ['경제자유구역·새만금·식품클러스터 입주기업', 30, 'round'], ['첨단산업분야 제조업체(추천)', 50, 'round'], ['특수언어지역 수출업체(추천)', 70, 'round'], ['조선업 E-7-3 (조선용접공·선박전기원·선박도장공)', 30, 'round'], ['E-7-4 원칙', 30, 'ceil'], ['E-7-4 특례(인구감소지역·뿌리산업·농축어업)', 50, 'ceil']];
    return { lowNat: nat < 5, rows: rows.map(([label, p, mode]) => { const a = mode === 'ceil' ? ceilPct(nat, p) : roundPct(nat, p); return { label, pct: p, mode, allow: a, remain: Math.max(0, a - forn) }; }) };
  }

  /* ---------- verdict helper ---------- */
  const verdict = (cls) => ({
    ok: '요건을 충족할 가능성이 높습니다',
    warn: '추가 확인·보완이 필요합니다',
    bad: '현재 입력으로는 요건을 충족하기 어렵습니다'
  }[cls]);

  /* ---------- foreigner self-check E-7-1~3 (source: runDiagF) ---------- */
  function diagnoseForeigner(o, x, ctx) {
    const base = ctx.base, today = ctx.today, COMMON = ctx.data.COMMON;
    const deg = x.deg, where = x.where, rel = x.rel, exp = isNum(x.exp) ? x.exp : 0, wage = isNum(x.wage) ? x.wage : null, st = x.status || 'abroad';
    let sp = (x.special || []).slice();
    const out = []; let pass = null;
    const expired = sp.filter((k) => !isActive('special_' + k, today));
    if (expired.length) {
      sp = sp.filter((k) => !expired.includes(k));
      expired.forEach((k) => out.push(item('warn', `${TIME_LIMITS['special_' + k].label}은 원문에 적힌 기한이 지나 계산에서 제외했습니다. 연장 여부는 ☎1345로 확인하세요.`)));
    }
    const kr = where === 'kr';
    if (o.qual.type === 'none') { pass = true; out.push(item('ok', '이 직종은 학력·경력 요건을 따로 정하지 않습니다(이력서 등으로 전문성 확인).')); }
    else if (o.qual.type === 'special') {
      if (x.own === 'yes') { pass = true; out.push(item('ok', '별도 요건 충족(본인 확인): ' + o.qual.text)); }
      else if (x.own === 'no') { pass = false; out.push(item('bad', '별도 요건을 충족하지 않습니다: ' + o.qual.text)); }
      else { pass = null; out.push(item('warn', '별도 요건 충족 여부를 확인해야 합니다: ' + o.qual.text)); }
    } else {
      const reasons = [];
      if (deg === 'master' && (rel === 'yes' || kr)) reasons.push('관련 분야 석사 이상 학위' + (kr ? '(국내 대학은 전공 무관)' : ''));
      if (deg === 'bach' && kr) reasons.push('국내 대학 학사 학위(전공 무관, 경력 면제)');
      if (deg === 'bach' && !kr && rel === 'yes' && exp >= 1) reasons.push('관련 학사 + 1년 이상 경력');
      if (deg === 'bach' && !kr && rel === 'no' && exp >= 3) reasons.push('전공과 무관하나 해당 분야 전문인력 3년 이상 경력');
      if (deg === 'assoc' && kr && rel === 'yes') reasons.push('국내 전문대학 졸업(예정) + 전공 관련 직종(경력 면제)');
      if (exp >= 5) reasons.push('관련 분야 5년 이상 경력');
      if (sp.includes('f500')) reasons.push('세계 500대 기업 1년 이상 근무');
      if (sp.includes('topuniv') && (deg === 'bach' || deg === 'master')) reasons.push('세계 우수대학 졸업(경력 면제)');
      if (sp.includes('gni15') && o.group === 'E-7-1') reasons.push('GNI 1.5배 소득 + 중앙행정기관장 추천(학력·경력 면제)');
      if (sp.includes('gni3')) reasons.push('GNI 3배 이상 소득(학력·경력 면제)');
      if (sp.includes('d103')) reasons.push('첨단기술인턴(D-10-3) 1년 후 정식 취업');
      if (sp.includes('young')) reasons.push('29세 이하 해외 유망인재');
      if (sp.includes('asiaqs') && (deg === 'bach' || deg === 'master')) reasons.push('아시아 QS 1,000위 이내 대학 이공계 졸업 + TOPIK 2급');
      if (sp.includes('dual') && deg !== 'none') reasons.push('일학습병행제 수료');
      if (sp.includes('nurture') && ['2321', '2341', '2343'].includes(o.code) && (deg === 'bach' || deg === 'master')) reasons.push('육성형 해외전문기술인력 교육 이수');
      if (sp.includes('goldcard')) reasons.push('주무부처 우대 고용추천(골드카드)');
      let block = null;
      if (o.code === '2352' && deg !== 'master') block = '로봇공학 전문가는 석사 이상 학위가 필요합니다(학사는 불가).';
      if ((o.code === '2832' || o.code === '3612') && deg !== 'bach' && deg !== 'master' && !(deg === 'assoc' && kr)) block = '이 직종은 학위 없이 경력(5년)만으로는 신청할 수 없습니다.';
      if (o.code === '2351' && st === 'e9' && exp >= 5 && deg !== 'bach' && deg !== 'master') block = '국내 E-9로 체류했던 분이 5년 경력으로 기계공학 기술자를 신청하려면 학사 이상 학위가 필요합니다.';
      if (block) { pass = false; out.push(item('bad', block)); }
      else if (reasons.length) { pass = true; out.push(item('ok', '자격요건 충족 근거: ' + reasons.join(' / '))); }
      else {
        pass = false; out.push(item('bad', '일반 요건(관련 석사 / 관련 학사+1년 경력 / 5년 경력)과 특별요건 중 해당하는 것이 없습니다.'));
        if (deg === 'bach' && !kr && rel === 'yes') out.push(item('warn', `경력이 ${exp}년입니다. 학위 취득 후 관련 경력 1년 이상(현장실습 포함)이 되면 요건을 충족합니다.`));
        if (deg === 'assoc' && !kr) out.push(item('warn', '외국 전문학사는 일반 요건에 해당하지 않습니다. 관련 분야 5년 경력 또는 특별요건이 필요합니다.'));
      }
      if (deg === 'bach' && kr && rel === 'no') out.push(item('warn', '국내 학사는 전공과 무관하게 가능하지만, 업종·매출·국민고용·활용계획 등을 종합해 고용 필요성을 확인합니다.'));
      if (deg === 'assoc' && kr && rel === 'no') out.push(item('warn', '국내 전문학사는 전공과 관련된 직종에만 경력 면제 특례가 적용됩니다(관련성은 넓게 인정).'));
    }
    const w = wageReq(o, base);
    if (wage === null) out.push(item('warn', '연봉을 입력하면 임금요건을 확인할 수 있습니다. 기준: ' + w.text));
    else if (w.amt === 0) out.push(item('warn', '임금요건: ' + w.text));
    else if (meets(wage, w.amt)) out.push(item('ok', `임금요건 충족: 연 ${fmt(wage)}만원 ≥ 기준 ${fmt(w.amt)}만원 (${w.text})`));
    else if (w.alt && meets(wage, w.alt)) out.push(item('warn', `연 ${fmt(wage)}만원은 완화 기준(${fmt(w.alt)}만원, 도입 3년차까지)은 충족하지만 원칙 기준(${fmt(w.amt)}만원)에는 미달합니다.`));
    else { out.push(item('bad', `임금요건 미달: 연 ${fmt(wage)}만원 < 기준 ${fmt(w.amt)}만원 (${w.text})`)); if (pass) pass = null; }
    if (wage !== null && wage * 10000 < base.minWageMonth * 12) out.push(item('bad', `연봉이 최저임금 연 환산액(${fmt(base.minWageMonth * 12)}원)보다 적습니다. 시급·월급 모두 최저임금 이상이어야 합니다.`));
    if (st === 'short') { if (o.group === 'E-7-1') out.push(item('warn', '단기 체류자격에서는 전문인력(E-7-1) 67개 직종만 예외적으로 변경할 수 있습니다(불법체류 다발 21개국 국민 제외).')); else out.push(item('bad', '단기 체류자격(B·C계열)에서는 이 직종으로 체류자격 변경이 제한됩니다. 출국 후 사증발급인정서로 입국해야 합니다.')); }
    if (st === 'e9') out.push(item('bad', 'D-3·E-8·E-9·E-10·G-1 자격에서는 E-7-1~3으로 체류자격 변경이 제한됩니다. E-9·E-10·H-2 4년 이상 체류자는 E-7-4 전환을 확인하세요.'));
    if (o.rec.required === true) out.push(item('warn', '고용추천 필수 직종: ' + o.rec.org + ' 추천서가 있어야 접수됩니다.'));
    else if (o.rec.required === 'partial') out.push(item('warn', '조건부 고용추천 필수: ' + o.rec.org));
    const cls = pass === true ? 'ok' : (pass === false ? 'bad' : 'warn');
    const title = pass === true ? '외국인 요건을 충족할 가능성이 높습니다' : (pass === false ? '현재 입력으로는 요건을 충족하기 어렵습니다' : '추가 확인이 필요합니다');
    return { cls, title, items: out, docs: [...COMMON.docsForeigner, ...(o.docs || [])], docsNote: COMMON.docsNote };
  }

  /* ---------- company self-check E-7-1~3 (source: runDiagC) ---------- */
  function diagnoseCompany(o, x, ctx) {
    const base = ctx.base, COMMON = ctx.data.COMMON;
    const out = []; let bad = 0, warn = 0; const p = o.prot || {};
    out.push(x.tax ? item('ok', '세금 체납 없음') : item('bad', '세금 체납이 있으면 허가가 제한됩니다(완납 후 신청).'));
    out.push(x.noBan ? item('ok', '사증발급인정서 발급 제한 대상 아님') : item('bad', '불법고용 등 제한 사유가 있으면 허가가 제한됩니다.'));
    if (!x.tax || !x.noBan) bad++;
    const nat = toCount(x.nat), forn = toCount(x.forn) || 0, nw = toCount(x.nw) || 1, dom = x.dom || 'export', sp = x.sp || '';
    if (isNum(x.nat) && x.nat !== nat) out.push(item('warn', `국민고용인원은 사람 수이므로 ${nat}명으로 계산했습니다.`));
    if (p.apply) {
      out.push(x.m3 ? item('ok', '고용보험 3개월 이상 가입자명부 제출 가능') : item('warn', '국민고용 보호 직종은 고용보험 3개월 이상 등재 명부가 필요해 원칙적으로 개업 3개월 후 신청할 수 있습니다.'));
      if (!x.m3) warn++;
    }
    const r = allowCalc(o, x);
    if (p.apply && nat !== null && nat < 5 && !R.companyRatioExemptCodes.includes(o.code) && !['fdi', 'startup', 'd27'].includes(sp)) {
      out.push(item(dom === 'dom' ? 'bad' : 'warn', `국민 근로자가 ${nat}명(5명 미만)입니다. 내수 위주 업체는 원칙적으로 초청이 제한되고, 그 외에는 고용 필요성·국민 대체성을 종합해 판단합니다.`));
      if (dom === 'dom') bad++; else warn++;
    }
    if (r.allow == null) out.push(item('ok', '고용허용 인원: ' + r.basis));
    else {
      const remain = r.allow - forn, okN = remain >= nw;
      out.push(item(okN ? 'ok' : 'bad', `고용허용 인원: 최대 ${r.allow}명 (${r.basis}) / 현재 ${forn}명 고용 중 → 추가 가능 ${Math.max(0, remain)}명, 신청 ${nw}명 ${okN ? '가능' : '초과'}`));
      if (!okN) bad++;
      if (r.allow === 0) out.push(item('warn', '허용 인원이 0명으로 계산되었습니다. 입력값(국민고용인원·업체요건)을 다시 확인하세요.'));
    }
    if (p.apply && !R.ownCalcCodes.includes(o.code)) out.push(item('na', COMMON.ratioExclude));
    if (p.company) { out.push(x.cmp ? item('ok', '직종별 업체요건 충족(자체 확인)') : item('bad', '직종별 업체요건: ' + p.company)); if (!x.cmp) bad++; }
    if (o.rec.required) { out.push(x.rec ? item('ok', '고용추천서 준비됨') : item(o.rec.required === true ? 'bad' : 'warn', '고용추천서: ' + o.rec.org)); if (!x.rec) { if (o.rec.required === true) bad++; else warn++; } }
    if (p.text) out.push(item('na', p.text));
    const w = wageReq(o, base); const wage = isNum(x.wage) ? x.wage : null;
    let amt = w.amt; let smeApplied = false;
    if (R.shipGniCodes.includes(o.code) && x.sme) { amt = gniPct(base, 70); smeApplied = true; }
    if (wage === null) { out.push(item('warn', '연봉을 입력하면 임금요건을 확인합니다. 기준: ' + w.text)); warn++; }
    else if (w.amt === 0) out.push(item('warn', '임금요건: ' + w.text));
    else if (meets(wage, amt)) out.push(item('ok', `임금요건 충족: 연 ${fmt(wage)}만원 ≥ ${fmt(amt)}만원${smeApplied ? ' (중소기업 특례 GNI 70% 적용, 3년 후 80%)' : ''} — ${w.text}`));
    else if (w.alt && meets(wage, w.alt)) { out.push(item('warn', `연 ${fmt(wage)}만원은 도입 3년차까지의 완화 기준(${fmt(w.alt)}만원)만 충족합니다. 3년 후에는 GNI 80% 이상이 필요합니다.`)); warn++; }
    else { out.push(item('bad', `임금요건 미달: 연 ${fmt(wage)}만원 < ${fmt(amt)}만원 — ${w.text}`)); bad++; }
    out.push(x.hours ? item('ok', '고용계약서에 근무시간·급여총액 명시') : item('warn', '고용계약서에 1일·월 근무시간과 급여총액(연봉)을 반드시 적어야 합니다.'));
    if (o.code === '3620') out.push(item('warn', '고객상담사무원은 같은 사업장 같은 업무 내국인 평균임금 이상이어야 합니다.'));
    const cls = bad ? 'bad' : (warn ? 'warn' : 'ok');
    return { cls, title: bad ? '현재 입력으로는 요건을 충족하기 어렵습니다' : (warn ? '추가 확인·보완이 필요합니다' : '기업 요건을 충족할 가능성이 높습니다'), items: out, ratioSpecial: p.apply ? COMMON.ratioSpecial : null, docs: [...COMMON.docsCompany, ...(o.docs || [])] };
  }

  /* ---------- E-7-4 foreigner score (source: runE74F) ---------- */
  function diagnoseE74(x, ctx) {
    const base = ctx.base, E74 = ctx.data.E74, today = ctx.today;
    const out = []; let bad = 0, warn = 0;
    const stay = isNum(x.stay) ? x.stay : 0, ind = x.ind || 'manu', cw = isNum(x.cwage) ? x.cwage : null, ct = isNum(x.cterm) ? x.cterm : null, ten = isNum(x.tenure) ? x.tenure : 0;
    const agri = ind === 'agri';
    const exc = (x.exclude || []).filter((i) => E74.exclude[i]);
    if (exc.length) { out.push(item('bad', '제외 대상에 해당하면 다른 요건과 관계없이 전환이 불가합니다: ' + exc.map((i) => E74.exclude[i]).join(' / '))); bad++; }
    if (stay >= 4 || x.nonmetro) out.push(item('ok', stay >= 4 ? `체류기간 ${stay}년 ≥ 4년` : '비수도권 3년 이상 체류 + 광역지자체 추천(특례)'));
    else { out.push(item('bad', `체류기간 ${stay}년 < 4년(비수도권 3년 + 광역지자체 추천 특례 해당 없음)`)); bad++; }
    if (x.working) out.push(item('ok', '현 근무처에서 등록·합법 근무 중')); else { out.push(item('bad', '신청 시 현 근무처에서 외국인등록을 하고 정상 근무 중이어야 합니다.')); bad++; }
    const wreq = agri ? base.wageE74Agri : base.wageE74;
    if (cw === null) { out.push(item('warn', `고용계약 연봉 미입력(기준 ${fmt(wreq)}만원 이상)`)); warn++; }
    else if (meets(cw, wreq)) out.push(item('ok', `고용계약 연봉 ${fmt(cw)}만원 ≥ ${fmt(wreq)}만원`)); else { out.push(item('bad', `고용계약 연봉 ${fmt(cw)}만원 < 기준 ${fmt(wreq)}만원`)); bad++; }
    if (ct === null) { out.push(item('warn', '계약기간 미입력(2년 이상 필요)')); warn++; } else if (ct >= 2) out.push(item('ok', `계약기간 ${ct}년 ≥ 2년`)); else { out.push(item('bad', `계약기간 ${ct}년 < 2년`)); bad++; }
    if (ten >= 1 && x.companyRec) out.push(item('ok', `현 근무처 ${ten}년 근무 + 기업 추천`)); else { out.push(item('bad', ten < 1 ? `현 근무처 근무 ${ten}년 < 1년(본인 책임 없는 이직은 직전 근무처 합산 가능)` : '기업 대표의 추천서가 필요합니다.')); bad++; }

    const i1 = isNum(x.inc1) ? x.inc1 : null, i2 = isNum(x.inc2) ? x.inc2 : null; let incS = 0, avg = null;
    if (i1 !== null && i2 !== null) { avg = (i1 + i2) / 2; const min = agri ? E74.incomeMinAgri : 2500; if (avg >= min) { incS = 50; E74.income.forEach(([b, s]) => { if (avg >= b) incS = s; }); } }
    const kor = E74.korean.find((k) => k.v === x.korean) || E74.korean[0]; const korS = kor.s;
    const age = isNum(x.age) ? x.age : null; let ageS = 0; if (age !== null) E74.age.forEach(([a, b, s]) => { if (age >= a && age <= b) ageS = s; });
    const bsel = x.bonus || []; let bonus = 0; const bl = [];
    if (bsel.includes('central') || bsel.includes('local')) { bonus += 30; bl.push((bsel.includes('central') ? '중앙부처' : '광역지자체') + ' 추천 +30' + (bsel.includes('central') && bsel.includes('local') ? '(중복은 하나만 인정)' : '')); }
    // E74.bonus.company explicitly treats one recommendation as both
    // a requirement and a bonus. Never trust a second checkbox for it.
    if (x.companyRec === true) { bonus += 50; bl.push('고용기업 추천 +50'); }
    // The entered years may include earlier service. Never infer continuous
    // employment from that value or silently downgrade the selected bracket.
    const tenure5 = bsel.includes('tenure5'), tenure3 = bsel.includes('tenure3');
    if ((tenure5 && tenure3) || (tenure5 && ten < 5) || (tenure3 && ten < 3)) {
      out.push(item('warn', '근무기간과 선택한 근속 구간을 확인하세요. 근속 가점은 합산하지 않았습니다.'));
      warn++;
    } else if (tenure5) { bonus += 30; bl.push('현 근무처 5년 이상 근속 +30'); }
    else if (tenure3) { bonus += 20; bl.push('현 근무처 3년 이상 근속 +20'); }
    if (bsel.includes('region')) { bonus += 20; bl.push('인구감소·읍면지역 3년 근무 +20'); }
    if (bsel.includes('cert')) { bonus += 20; bl.push('국내 자격증·학위 +20'); }
    if (bsel.includes('license')) { bonus += 10; bl.push('국내 운전면허 +10'); }
    let pen = 0; const pl = [];
    E74.penalty.forEach((p) => { const n = Math.min(3, Math.max(0, parseInt((x.penalty || {})[p.k] || 0, 10) || 0)); if (n > 0) { pen += p.s[n - 1]; pl.push(`${p.t.split('(')[0]} −${p.s[n - 1]}`); } });
    pen = Math.min(pen, 50);
    const total = incS + korS + ageS + bonus - pen;
    const waiverActive = isActive('e74KoreanWaiver', today);
    const korWait = !!x.korWaiver && waiverActive;
    if (x.korWaiver && !waiverActive) { out.push(item('warn', `${TIME_LIMITS.e74KoreanWaiver.label}는 기한이 지나 적용하지 않았습니다. 연장 여부는 ☎1345로 확인하세요.`)); warn++; }
    const minOk = incS >= 50 && (korS >= 50 || korWait);
    const need = korWait && korS < 50 ? 150 : 200;
    const scoreOk = total >= need && minOk;
    if (incS < 50) { out.push(item('bad', avg === null ? '최근 2년 소득을 입력하세요(평균 2,500만원 이상 필요, 농축어업 2,400만원).' : `평균소득 ${fmt(avg)}만원 — 최소 기준 미달(평균소득 50점 필수)`)); bad++; }
    else out.push(item('ok', `평균소득 ${fmt(avg)}만원 → ${incS}점`));
    if (korS < 50) {
      if (korWait) { out.push(item('warn', '한국어 요건 한시 유예 신청: 총점 150점 이상이면 가능하나 최초 연장(2년) 시까지 TOPIK 2급·KIIP 2단계 등을 갖춰야 하며, 유예 중 가족초청이 되지 않습니다.')); warn++; }
      else { out.push(item('bad', '한국어 능력이 최소 기준(50점) 미만입니다. TOPIK 2급 / KIIP 2단계 이수 / 사전평가 41점(3단계 배정) 중 하나가 필요합니다.')); bad++; }
    } else out.push(item('ok', `한국어 능력 → ${korS}점`));
    out.push(item(age !== null ? 'ok' : 'warn', age !== null ? `나이 만 ${age}세 → ${ageS}점` : '만 나이를 입력하세요.'));
    out.push(item('na', `가점 ${bonus}점: ${bl.join(', ') || '없음'}`));
    if (pen) out.push(item('warn', `감점 ${pen}점(최대 50점): ${pl.join(', ')}`));
    if (!scoreOk && minOk) { out.push(item('bad', `총점 ${total}점 < ${need}점`)); bad++; }
    else if (scoreOk) out.push(item('ok', `총점 ${total}점 ≥ ${need}점`));
    const cls = bad ? 'bad' : (warn ? 'warn' : 'ok');
    return { cls, title: bad ? '현재 입력으로는 전환 요건을 충족하기 어렵습니다' : (warn ? '추가 확인·보완이 필요합니다' : '전환 요건을 충족할 가능성이 높습니다'), items: out, score: { income: incS, korean: korS, age: ageS, bonus, penalty: pen, total, need }, waiverActive };
  }

  /* ---------- E-7-4 company (source: runE74C) ---------- */
  function diagnoseE74Company(x, ctx) {
    const E74 = ctx.data.E74; const out = []; let bad = 0;
    const ind = x.ind || 'manu', cur = toCount(x.cur) || 0, nw = toCount(x.nw) || 1;
    const current = x.e9 === true;
    const employment = current || x.otherEmployment === true;
    const employerRule = E74.company.find(rule => rule.k === 'e9');
    out.push(item(employment ? 'ok' : 'bad', employerRule.t));
    if (!employment) bad++;
    out.push(x.tax ? item('ok', '세금 체납·제한 사유 없음') : item('bad', '세금 체납이 있거나 제한 사유가 있으면 허가가 제한됩니다.')); if (!x.tax) bad++;
    const r = e74Allow(ind, x.nat, x.shrink, x.constAmt, current); const remain = r.allow - cur;
    out.push(item(remain >= nw ? 'ok' : 'bad', `고용허용 인원 최대 ${r.allow}명 (${r.basis}) / 현재 E-7-4·E-7-4R ${cur}명 → 추가 가능 ${Math.max(0, remain)}명, 신청 ${nw}명 ${remain >= nw ? '가능' : '초과'}`)); if (remain < nw) bad++;
    out.push(item('na', '외국인 고용인원은 E-7-4·E-7-4R만 계산합니다(E-7·E-9·E-10·H-2·F-2·F-4·F-5·F-6 제외). E-7-4R을 함께 고용하는 기업은 지역특화형 기준과 비교해 유리한 기준을 적용합니다.'));
    out.push(item('na', '기업 추천은 현재 1년 이상 근무 중인 외국인에 대해 대표자가 고용허용 인원 범위에서 합니다. 임금체불·폭행 등 인권침해나 불법고용이 있으면 추천권이 박탈되고 5년간 추천할 수 없습니다.'));
    const industry = { root: 'root', agri: 'agri', manu: 'manu', const: 'manu', ship: 'manu', sea: 'manu' }[ind];
    const job = E74.jobs.find((j) => j.industry === industry);
    return { cls: bad ? 'bad' : 'ok', title: bad ? '현재 입력으로는 요건을 충족하기 어렵습니다' : '사업장 요건을 충족할 가능성이 높습니다', items: out, job, allow: r };
  }

  /* ---------- thresholds & overrides (F4) ---------- */
  function resolveBase(data, saved) {
    const base = Object.assign({}, data.BASE);
    const sha = data._provenance && data._provenance.snapshot_sha256;
    let overridden = false;
    if (saved && saved.basis === sha && saved.values && typeof saved.values === 'object') {
      ['gniPrev', 'wageE71', 'wageE72', 'wageE73', 'wageE74', 'wageE74Agri', 'minWageHour'].forEach((k) => {
        const v = saved.values[k];
        if (isNum(v) && v > 0 && v !== base[k]) { base[k] = v; overridden = true; }
      });
      base.minWageMonth = Math.round(base.minWageHour * 209);
    }
    return { base, overridden };
  }
  /** Warn when the calendar year passed the year the thresholds were published for. */
  function staleYear(base, today) {
    const y = parseInt(String(today || '').slice(0, 4), 10);
    return isNum(y) && y > base.year ? y : null;
  }

  return { FIXES, TIME_LIMITS, R, roundPct, ceilPct, floorPct, gniPct, meets, isActive, wageReq, allowCalc, cookCalc, dutyCalc, e74Allow, quickRatios, diagnoseForeigner, diagnoseCompany, diagnoseE74, diagnoseE74Company, resolveBase, staleYear, verdict, fmt };
});
