'use strict';

const { resolveLawCredential } = require('./law-credential');

const DEFAULT_BASE_URL = 'https://www.law.go.kr';
// Short alternate body searches are less brittle than a long AND-like query.
const QUERY_BY_VIOLATION = {
  STATUS_OUTSIDE_ACTIVITY_ART20: ['체류자격외활동', '체류자격 외 활동'],
  UNAUTHORIZED_STAY_OR_WORK_ART18_1: ['불법취업', '취업활동 체류자격'],
  UNAUTHORIZED_EMPLOYMENT_ART18_2: ['지정된 근무처', '근무처 외'],
  UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1: ['근무처 변경', '근무처 추가'],
  OVERSTAY_ART25: ['체류기간 연장', '초과체류'],
};
// A result with just the phrase "출입국관리법" is not necessarily comparable.
const ISSUE_BY_VIOLATION = {
  STATUS_OUTSIDE_ACTIVITY_ART20: /체류자격\s*외\s*활동|제\s*20\s*조/,
  UNAUTHORIZED_STAY_OR_WORK_ART18_1: /취업활동.*체류자격|불법\s*취업|제\s*18\s*조/,
  UNAUTHORIZED_EMPLOYMENT_ART18_2: /지정된\s*근무처|근무처\s*외|제\s*18\s*조\s*제\s*2\s*항/,
  UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1: /근무처\s*(?:변경|추가)|제\s*21\s*조/,
  OVERSTAY_ART25: /체류기간\s*(?:연장|초과)|초과\s*체류|제\s*25\s*조/,
};

function config() {
  const resolved = resolveLawCredential();
  const base = String(process.env.LAW_API_BASE_URL || DEFAULT_BASE_URL).trim();
  return {
    credential: resolved.credential,
    credentialSource: resolved.credentialSource,
    baseUrl: /^https:\/\/([a-z0-9-]+\.)*law\.go\.kr(?::\d+)?$/i.test(base) ? base.replace(/\/+$/, '') : DEFAULT_BASE_URL,
  };
}

function timeoutMs() {
  const seconds = Number(process.env.LAW_GROUNDING_TIMEOUT_SECONDS || 6.5);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, 12000) : 6500;
}

async function fetchJson(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs());
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) return null;
    const text = await response.text();
    try { return JSON.parse(text); } catch { return null; }
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function objects(root) {
  const out = [];
  const visit = (value) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== 'object') return;
    out.push(value);
    Object.values(value).forEach(visit);
  };
  visit(root);
  return out;
}

function pick(object, keys) {
  for (const key of keys) {
    const value = object && object[key];
    if (value !== undefined && value !== null && value !== '' && typeof value !== 'object') return String(value).trim();
  }
  return '';
}

function clean(value, limit = 700) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
}

function listCandidates(data) {
  const out = [];
  const seen = new Set();
  for (const object of objects(data)) {
    const id = pick(object, ['판례일련번호', '판례정보일련번호', 'ID', 'id']);
    if (!id || seen.has(id)) continue;
    const title = pick(object, ['사건명', '판례명', 'title']);
    if (!title) continue;
    seen.add(id);
    out.push({ id, title });
  }
  return out.slice(0, 6);
}

// An expressly recorded order to the plaintiff, distinct from the court's own ruling.
function recordedDisposition(text) {
  const orders = new Set(Array.from(text.matchAll(/피고(?:는|가)\s*(?:\d{4}[.년]\s*\d{1,2}[.월]\s*\d{1,2}[.일]?\s*)?원고에게\s*(출국\s*명령|강제\s*퇴거\s*명령)(?:\s*처분)?(?:을|를)\s*(?:하였|했|발령하였|발령했)(?:다|고|으며)/g), (match) => match[1].replace(/\s+/g, '')));
  if (orders.size !== 1) return null;
  return orders.has('출국명령') ? 'DEPARTURE_ORDER' : 'DEPORTATION';
}

function normalizeBody(data, sourceId, caseData) {
  const all = objects(data);
  const object = all.find((item) => pick(item, ['판례정보일련번호', '판례일련번호', 'ID', 'id']) === String(sourceId))
    || all.find((item) => pick(item, ['사건명', '판례명', 'title']))
    || {};
  const title = clean(pick(object, ['사건명', '판례명', 'title']), 240);
  const caseNumber = clean(pick(object, ['사건번호', 'caseNumber']), 90);
  const court = clean(pick(object, ['법원명', 'court']), 120);
  const dateRaw = clean(pick(object, ['선고일자', 'decisionDate']), 20).replace(/\D/g, '');
  const issue = clean(pick(object, ['판시사항', 'issue']), 420);
  const holding = clean(pick(object, ['판결요지', 'holdingSummary']), 620);
  const body = clean(pick(object, ['판례내용', '본문', 'text']), 900);
  const reference = clean(pick(object, ['참조조문', 'referenceStatutes']), 500);
  const combined = `${reference} ${issue} ${holding} ${body}`;
  if (!title || !combined || !/출입국관리법|체류자격|출입국/.test(combined)) return null;
  // Exclude decisions about a different statute, party or paragraph, even if
  // the judgment quotes the requested article as background.
  const focus = [issue,holding].filter(Boolean).join(' ') || body;
  if(!caseNumber || !court || dateRaw.length!==8 || !/출입국관리법/.test(title+' '+combined))return null;
  const principal = caseData?.violationCode;
  if(principal==='UNAUTHORIZED_STAY_OR_WORK_ART18_1' &&
      /고용한\s*사람|파견사업주|고용주|제\s*18\s*조\s*제\s*[345]\s*항|제\s*94\s*조\s*제\s*9\s*호/.test(focus))return null;
  const relevant = {
    STATUS_OUTSIDE_ACTIVITY_ART20:/체류자격\s*외\s*활동|체류자격\s*이외의\s*활동/,
    UNAUTHORIZED_STAY_OR_WORK_ART18_1:/취업활동|불법\s*취업|취업\s*자격/,
    UNAUTHORIZED_EMPLOYMENT_ART18_2:/지정된\s*근무처|근무처\s*외/,
    UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1:/근무처(?:를|의)?\s*(?:변경|추가)/,
    OVERSTAY_ART25:/체류기간(?:을|의)?\s*(?:연장|초과)|초과\s*체류|불법\s*체류/
  }[principal];
  if(!relevant?.test(focus))return null;
  const issuePattern = ISSUE_BY_VIOLATION[caseData?.violationCode];
  if (!issuePattern || !issuePattern.test(`${title} ${combined}`)) return null;
  const excerpt = clean([issue, holding].filter(Boolean).join(' / ') || body, 700);
  if (!excerpt) return null;
  const date = dateRaw.length === 8 ? `${dateRaw.slice(0, 4)}-${dateRaw.slice(4, 6)}-${dateRaw.slice(6, 8)}` : null;
  const url = `https://www.law.go.kr/LSW/precInfoP.do?precSeq=${encodeURIComponent(sourceId)}`;
  const evidenceId = `precedent:${sourceId}`;
  const matchingFactors = ['위반 유형'];
  if (caseData.statusOfStay && combined.toUpperCase().includes(String(caseData.statusOfStay).toUpperCase())) matchingFactors.push('체류자격');
  return {
    evidence: {
      id: evidenceId,
      sourceType: 'COURT',
      title: caseNumber ? `${title} (${caseNumber})` : title,
      authority: court || '대한민국 법원',
      sourceDate: date,
      sourceUrl: url,
      excerpt,
      citationGrade: 'DIRECT',
      resultKind: 'BODY_RESULT',
      applicable: true,
    },
    similarCase: {
      id: `similar:${sourceId}`,
      sourceType: 'COURT',
      matchingFactors,
      differingFactors: ['공개 판결문만으로 사실관계와 행정청 내부 재량요소의 동일성은 확인할 수 없음'],
      outcomeSummary: excerpt,
      dispositionOutcome: recordedDisposition(excerpt),
      sourceTitle: caseNumber ? `${title} (${caseNumber})` : title,
      sourceDate: date,
      sourceUrl: url,
      evidenceId,
    },
  };
}

async function retrieveOfficialPrecedents(caseData, baseline) {
  const cfg = config();
  const base = { status: 'UNAVAILABLE', evidence: [], similarCases: [], limitations: [] };
  if (!cfg.credential) {
    base.limitations.push('법령 API 인증값이 없어 공식 판례 본문 검색을 실행하지 않았습니다.');
    return base;
  }
  if (!baseline || baseline.status !== 'AVAILABLE') return base;
  const queries = QUERY_BY_VIOLATION[caseData && caseData.violationCode];
  if (!queries?.length) return base;

  // Two bounded queries, unique candidates, and a maximum of four body lookups.
  // The source must still contain the relevant legal issue before use as a case.
  const searches = await Promise.all(queries.map(async (query) => {
    const params = new URLSearchParams({
      OC: cfg.credential, target: 'prec', type: 'JSON', search: '2',
      query, display: '6', sort: 'ddes',
    });
    const data = await fetchJson(`${cfg.baseUrl}/DRF/lawSearch.do?${params.toString()}`);
    return data ? listCandidates(data) : null;
  }));
  const interleaved = Array.from({ length: 6 }, (_, i) => searches.map((row) => row?.[i])).flat().filter(Boolean);
  const candidates = [...new Map(interleaved.map((candidate) => [candidate.id, candidate])).values()].slice(0, 4);
  if (!searches.some(Boolean)) {
    base.limitations.push('국가법령정보센터 판례 목록 조회를 완료하지 못했습니다.');
    return base;
  }

  let detailFailures = 0;
  const checked = await Promise.all(candidates.map(async (candidate) => {
    const detailParams = new URLSearchParams({ OC: cfg.credential, target: 'prec', type: 'JSON', ID: candidate.id });
    const detail = await fetchJson(`${cfg.baseUrl}/DRF/lawService.do?${detailParams.toString()}`);
    if (!detail) detailFailures++;
    return detail ? normalizeBody(detail, candidate.id, caseData) : null;
  }));
  for (const normalized of checked.filter(Boolean).slice(0, 3)) {
    base.evidence.push(normalized.evidence);
    base.similarCases.push(normalized.similarCase);
  }

  if (searches.some((row) => row === null) || detailFailures) {
    base.limitations.push('일부 공식 유사사례 검색 또는 본문 조회를 완료하지 못했습니다.');
  }
  if (base.similarCases.length) base.status = 'AVAILABLE';
  else {
    base.status = 'LIMITED';
    base.limitations.push('현재 질의로 직접 인용 가능한 공개 판례 본문을 찾지 못했습니다.');
  }
  return base;
}

// Operator diagnostic: does the official precedent search return anything for each
// violation query, and can each body be read and accepted? Returns statuses, case
// names and reasons only. The credential is never echoed (it is redacted from any
// upstream text that might repeat the request).
async function diagnosePrecedentSearch() {
  const cfg = config();
  if (!cfg.credential) return { configured: false, rows: [] };
  const redact = (value) => String(value || '').split(cfg.credential).join('[redacted]').replace(/\s+/g, ' ').slice(0, 160);
  async function raw(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs());
    try {
      const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
      const text = await response.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON */ }
      return { status: response.status, json, head: json ? null : redact(text) };
    } catch (error) {
      return { status: null, json: null, head: error && error.name === 'AbortError' ? 'timeout' : 'network_error' };
    } finally {
      clearTimeout(timer);
    }
  }
  const rows = await Promise.all(Object.entries(QUERY_BY_VIOLATION).map(async ([violationCode, queries]) => {
    const query = queries[0];
    const params = new URLSearchParams({ OC: cfg.credential, target: 'prec', type: 'JSON', search: '2', query, display: '3', sort: 'ddes' });
    const list = await raw(`${cfg.baseUrl}/DRF/lawSearch.do?${params.toString()}`);
    const row = {
      violationCode,
      query,
      listStatus: list.status,
      listIsJson: Boolean(list.json),
      listTopKeys: list.json && typeof list.json === 'object' ? Object.keys(list.json).slice(0, 6) : [],
      listHead: list.head,
      // law.go.kr answers {result, msg} when the request is refused (e.g. the API
      // type is not enabled for this OC, or the caller IP is not registered).
      listMessage: list.json && (list.json.result || list.json.msg) ? redact(`${list.json.result || ''} ${list.json.msg || ''}`) : null,
      candidates: [],
    };
    if (!list.json) return row;
    for (const candidate of listCandidates(list.json)) {
      const detailParams = new URLSearchParams({ OC: cfg.credential, target: 'prec', type: 'JSON', ID: candidate.id });
      const detail = await raw(`${cfg.baseUrl}/DRF/lawService.do?${detailParams.toString()}`);
      const accepted = detail.json ? Boolean(normalizeBody(detail.json, candidate.id, { violationCode })) : false;
      let reason = null;
      if (!detail.json) reason = `detail_not_json:${detail.status}`;
      else if (!accepted) {
        const text = JSON.stringify(detail.json);
        reason = /출입국관리법|체류자격|출입국/.test(text) ? 'no_title_or_excerpt' : 'no_immigration_terms_in_body';
      }
      row.candidates.push({ title: redact(candidate.title), detailStatus: detail.status, accepted, reason });
    }
    return row;
  }));
  return { configured: true, credentialSource: cfg.credentialSource, rows };
}

module.exports = { retrieveOfficialPrecedents, diagnosePrecedentSearch, normalizeBody };
