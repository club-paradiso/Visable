'use strict';

const { resolveLawCredential } = require('./law-credential');

const { resolveSnapshot } = require('./enforcement-fallback');
const { dateIso } = require('./enforcement-law-validity');
const { publicReference } = require('./enforcement-public-decisions');

const DEFAULT_BASE_URL = 'https://www.law.go.kr';
const RAILWAY_CASES_URL = 'https://web-production-14f9a.up.railway.app/api/enforcement/official-cases';
const BRIDGE_FAILURES = new Set(['access', 'network', 'timeout']);

async function readBoundedBridgeJson(response) {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('missing bridge response body');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0, text = '';
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 8000000) throw new Error('oversize bridge response');
      text += decoder.decode(value, { stream: true });
      if (text.length > 2000000) throw new Error('oversize bridge response');
    }
    text += decoder.decode();
    if (text.length > 2000000) throw new Error('oversize bridge response');
    return JSON.parse(text);
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
}


function useRailwayCases() {
  const override = process.env.ENFORCEMENT_OFFICIAL_CASES_VIA_RAILWAY;
  if (override === 'true' || override === 'false') return override === 'true';
  return process.env.VERCEL_ENV === 'production' || process.env.VERCEL_ENV === 'preview';
}

// Fixed first-party transport: never send the case narrative, visa, dates,
// credential or a user-supplied URL. Malformed or mismatched responses fail closed.
async function railwayCaseBodies(code, failures) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(RAILWAY_CASES_URL + '?' + new URLSearchParams({ violation_code: code }), {
      headers: { Accept: 'application/json' }, signal: controller.signal, redirect: 'error',
    });
    if (!response.ok) {
      failures.add([401, 403, 404].includes(response.status) ? 'access' : 'network');
      // No error payload is needed. Abort the request before the timer is
      // cleared, including a stalled or arbitrarily large error body.
      controller.abort();
      return [];
    }
    const data = await readBoundedBridgeJson(response);
    if (data?.schemaVersion !== 1 || data.violationCode !== code || data.source !== 'law.go.kr'
      || !['ok', 'partial', 'unavailable'].includes(data.status)
      || !Array.isArray(data.failures) || data.failures.some((x) => !BRIDGE_FAILURES.has(x))
      || !Array.isArray(data.documents) || data.documents.length > 6
      || (data.status === 'ok' && data.failures.length)
      || (data.status !== 'ok' && !data.failures.length)
      || (data.status === 'unavailable' && data.documents.length)
      || (data.status === 'partial' && !data.documents.length)) {
      failures.add('network');
      return [];
    }
    const seen = new Set(), counts = { prec: 0, decc: 0 };
    for (const doc of data.documents) {
      const target = doc?.target, id = doc?.id, body = doc?.body;
      if (!['prec', 'decc'].includes(target) || typeof id !== 'string' || !/^[0-9]{1,20}$/.test(id)
        || !body || typeof body !== 'object' || Array.isArray(body)
        || body[target === 'prec' ? '판례정보일련번호' : '행정심판례일련번호'] !== id
        || seen.has(target + ':' + id) || ++counts[target] > (target === 'prec' ? 4 : 2)) {
        failures.add('network');
        return [];
      }
      seen.add(target + ':' + id);
    }
    data.failures.forEach((failure) => failures.add(failure));
    return data.documents;
  } catch (error) {
    failures.add(error?.name === 'AbortError' ? 'timeout' : 'network');
    return [];
  } finally {
    clearTimeout(timer);
  }
}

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

async function fetchJson(url, failures) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs());
  try {
    const response = await fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal });
    if (!response.ok) {
      failures.add([401, 403].includes(response.status) ? 'access' : 'network');
      return null;
    }
    const text = await response.text();
    const data = JSON.parse(text);
    // DRF also sends user-verification errors with HTTP 200.
    const message = [data?.msg, data?.errorMessage, data?.resultMsg, data?.message, typeof data?.result === 'string' ? data.result : ''].filter(Boolean).join(' ');
    if (!data || typeof data !== 'object' || message || (data.result && !data.PrecSearch && !data.DeccSearch)) {
      failures.add(/사용자.*검증|인증|승인|권한|도메인|등록|forbidden|unauthorized/i.test(message) ? 'access' : 'network');
      return null;
    }
    return data;
  } catch (error) {
    failures.add(error?.name === 'AbortError' ? 'timeout' : 'network');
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

// The list API uses 행정심판재결례일련번호, the detail API uses 행정심판례일련번호.
// Never pass the user's narrative, visa, dates or other facts into searches.
const decisionIds = ['행정심판재결례일련번호', '행정심판례일련번호'];
const decisionIssues = {
  STATUS_OUTSIDE_ACTIVITY_ART20: /제20조(?!의|제\d+항)/,
  UNAUTHORIZED_STAY_OR_WORK_ART18_1: /제18조제1항/,
  UNAUTHORIZED_EMPLOYMENT_ART18_2: /제18조제2항/,
  UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1: /제21조제1항/,
  OVERSTAY_ART25: /제25조(?:제1항)?(?!의|제\d+항)/,
};

// The offense period, not the later notice or appeal date, determines
// whether both cases use the same schedule. Reject ambiguous date counts.
function sameScheduleAndDays(findings, decisionDate, baseline) {
  if ((findings.match(/위반기간/g) || []).length !== 1) return false;
  const period = findings.match(/위반기간[:：]?(\d{4}[./-]\d{1,2}[./-]\d{1,2}\.?)(?:[~∼～–-]|부터)(\d{4}[./-]\d{1,2}[./-]\d{1,2}\.?)(?:까지)?\((\d+)일\)/);
  if (!period) return false;
  const start = dateIso(period[1]), end = dateIso(period[2]);
  if (!start || !end || start > end || end > decisionDate || !baseline.legalSnapshotId) return false;
  const days = 1 + (Date.parse(end) - Date.parse(start)) / 86400000;
  if (days !== Number(period[3]) || days !== baseline.durationDays) return false;
  const snapshot = resolveSnapshot({ violationStartDate: start, violationEndDate: end });
  return snapshot?.id === baseline.legalSnapshotId;
}

function normalizeDecision(data, sourceId, facts, baseline) {
  const row = objects(data).find((o) => pick(o, decisionIds) === sourceId);
  const number = pick(row, ['사건번호']);
  const title = clean(pick(row, ['사건명']), 180);
  const authority = clean(pick(row, ['재결청']), 80);
  const sourceDate = dateIso(pick(row, ['의결일자']));
  const decisionDate = dateIso(pick(row, ['처분일자']));
  const issue = decisionIssues[facts.violationCode];
  if (!row || !number || !title || !authority || !(issue instanceof RegExp) || !sourceDate || !decisionDate
    || !baseline.effectiveFrom || decisionDate < baseline.effectiveFrom || decisionDate > sourceDate
    || sourceDate > (facts.assessmentDate || new Date().toISOString().slice(0, 10))) return null;

  // Look only at findings about a single claimant. Appeals often quote an
  // employer's notice, previous sanctions, requested relief or a criminal fine.
  const reasons = clean(pick(row, ['이유']), 60000).replace(/\s/g, '');
  const findings = reasons.match(/인정사실(.+?)(?:\d+\.이사건|\d+\.판단|\d+\.결론|$)/)?.[1] || '';
  const status = String(facts.statusOfStay || '').toUpperCase();
  if (!/^청구인의청구를기각한다[.]?$/.test(clean(row.주문).replace(/\s/g, ''))
    || !/출입국관리법/.test(findings) || !issue.test(findings)
    || !status || !findings.toUpperCase().includes('(' + status + ')')
    || /고용주|사업주|청구인들|공동청구|위조|허위|다른위반|감액변경/.test(findings)) return null;
  if ((facts.priorViolations === 0 && /재범|동종전력있|위반전력[1-9]|과거범법사실[:：]?[1-9]/.test(findings))
    || (facts.priorViolations > 0 && /초범|최초법위반|과거범법사실[:：]?0건/.test(findings))
    || (facts.voluntaryDisclosure === true && /단속.{0,25}적발/.test(findings))
    || (facts.voluntaryDisclosure === false && /자진신고|자진출석/.test(findings))) return null;
  if (!sameScheduleAndDays(findings, decisionDate, baseline)) return null;
  // Require one expressly attributed violation and amount. Other articles,
  // paragraphs, consolidated amounts or a different act are not separable.
  const notice = findings.match(/(?:피청구인은청구인에게|청구인은피청구인으로부터)(?:\d{4}\.\d{1,2}\.\d{1,2}\.?)?「?출입국관리법」?(제\d+조(?:제\d+항)?)(?:위반으로|을위반하여|를위반하여)범칙금(\d{1,4})만원(?:을통고하였|을통고했|의통고처분을받았|처분을받았|의부과처분을받았)(?:다|고|으며)(?=[.。]|$)/);
  if (!notice || !issue.test(notice[1]) || (findings.match(/범칙금/g) || []).length !== 1
    || /합산|일괄|상계|병합|합계|각각|추가부과/.test(findings)) return null;
  const articles = findings.match(/제?\d+조(?:의\d+)?(?:제?\d+항)?(?:제?\d+호)?/g) || [];
  if (articles.some((article) => article !== notice[1])) return null;
  const amount = Number(notice[2]) * 10000;
  const range = baseline.legallyAdjustableRange;
  if (!range || amount < range.minimumKrw || amount > range.maximumKrw) return null;
  const id = 'decc:' + sourceId;
  const sourceUrl = 'https://www.law.go.kr/LSW/deccInfoP.do?deccSeq=' + sourceId;
  const sourceTitle = title + ' (' + number + ')';
  const sourceType = 'ADMINISTRATIVE_DECISION';
  const excerpt = '인정사실에 기록된 본인 범칙금 통고액 ' + amount.toLocaleString('ko-KR') + '원 · 위반기간 ' + baseline.durationDays + '일';
  return {
    evidence: { id, sourceType, title: sourceTitle, authority, sourceDate, sourceUrl, excerpt,
      citationGrade: 'DIRECT', resultKind: 'BODY_RESULT', applicable: true },
    similarCase: { id: 'similar:' + id, sourceType, sourceTitle, sourceDate, sourceUrl, evidenceId: id,
      matchingFactors: ['위반 유형', '체류자격', '위반 일수'], differingFactors: ['개별 조정 사유가 다를 수 있음'],
      outcomeSummary: excerpt, monetaryOutcomeKrw: amount },
  };
}

async function retrieveOfficialPrecedents(caseData, baseline) {
  const cfg = config();
  const base = { status: 'UNAVAILABLE', evidence: [], similarCases: [], limitations: [] };
  if (!baseline || baseline.status !== 'AVAILABLE') return base;
  base.reference = publicReference(caseData);
  const queries = QUERY_BY_VIOLATION[caseData && caseData.violationCode];
  if (!queries?.length) return base;
  const failures = new Set();
  if (useRailwayCases()) {
    const bodies = await railwayCaseBodies(caseData.violationCode, failures);
    return finishPrecedents(base, bodies.map(({ target, id, body }) =>
      target === 'decc' ? normalizeDecision(body, id, caseData, baseline) : normalizeBody(body, id, caseData)), failures);
  }
  if (!cfg.credential) {
    base.failureCategory = 'source_unavailable';
    base.limitations.push('법령 API 인증값이 없어 공식 판례 본문 검색을 실행하지 않았습니다.');
    return base;
  }
  // Keep parallel lookups bounded: two court queries and one appeal query,
  // at most four court bodies and two administrative decisions.
  async function search(target, query) {
    const params = new URLSearchParams({
      OC: cfg.credential, target, type: 'JSON', search: '2', query, display: '6', sort: 'ddes',
    });
    const data = await fetchJson(`${cfg.baseUrl}/DRF/lawSearch.do?${params}`, failures);
    if (!data) return [];
    const candidates = target === 'prec' ? listCandidates(data) : objects(data)
      .map((row) => ({ id: pick(row, decisionIds) })).filter(({ id }) => /^\d+$/.test(id));
    if (!candidates.length && !objects(data).some((row) => String(row.totalCnt) === '0')) failures.add('network');
    return candidates.map((entry) => ({ ...entry, target }));
  }

  const [first, second, appeals] = await Promise.all([
    search('prec', queries[0]), search('prec', queries[1]), search('decc', queries[0] + ' 범칙금'),
  ]);
  const courts = Array.from({ length: Math.max(first.length, second.length) }, (_, i) => [first[i], second[i]]).flat().filter(Boolean);
  const distinct = (items, limit) => [...new Map(items.map((item) => [item.id, item])).values()].slice(0, limit);
  const candidates = [...distinct(appeals, 2), ...distinct(courts, 4)];
  const checked = await Promise.all(candidates.map(async ({ target, id }) => {
    const params = new URLSearchParams({ OC: cfg.credential, target, type: 'JSON', ID: id });
    const detail = await fetchJson(`${cfg.baseUrl}/DRF/lawService.do?${params}`, failures);
    if (!detail) return null;
    if (target === 'decc') return normalizeDecision(detail, id, caseData, baseline);
    return normalizeBody(detail, id, caseData);
  }));
  return finishPrecedents(base, checked, failures);
}

function finishPrecedents(base, checked, failures) {
  for (const normalized of checked.filter(Boolean).sort((a, b) =>
    Number(Boolean(b.similarCase.monetaryOutcomeKrw || b.similarCase.dispositionOutcome))
      - Number(Boolean(a.similarCase.monetaryOutcomeKrw || a.similarCase.dispositionOutcome))).slice(0, 4)) {
    base.evidence.push(normalized.evidence);
    base.similarCases.push(normalized.similarCase);
  }

  if (failures.size) {
    base.failureCategory = failures.has('timeout') ? 'timeout' : failures.has('network') ? 'network_error' : 'source_unavailable';
    base.limitations.push('공식 사례 조회를 모두 마치지 못했습니다.');
  }
  if (base.similarCases.length) base.status = 'AVAILABLE';
  else if (!failures.size) base.status = 'LIMITED';
  return base;
}

// Operator diagnostic: does the official precedent search return anything for each
// violation query, and can each body be read and accepted? Returns statuses, case
// names and reasons only. The credential is never echoed (it is redacted from any
// upstream text that might repeat the request).
async function diagnosePrecedentSearch() {
  if (useRailwayCases()) {
    // Report the active transport rather than the intentionally unused Vercel
    // credential. Return only aggregate availability, never source bodies.
    const rows = await Promise.all(Object.keys(QUERY_BY_VIOLATION).map(async (violationCode) => {
      const failures = new Set();
      const documents = await railwayCaseBodies(violationCode, failures);
      return { violationCode, status: failures.size ? (documents.length ? 'partial' : 'unavailable') : 'ok',
        failures: [...failures], courtBodies: documents.filter((d) => d.target === 'prec').length,
        appealBodies: documents.filter((d) => d.target === 'decc').length };
    }));
    return { configured: true, transport: 'railway', rows };
  }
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
