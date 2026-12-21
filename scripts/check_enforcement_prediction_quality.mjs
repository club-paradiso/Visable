// Prediction-quality guards that a prompt alone cannot guarantee.
// The model text below is a real gpt-oss-120b answer captured from the preview
// probe (?diagnose=raw, fixed synthetic case) on 2026-11-03.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { analyzeBaselineCase, validatePrediction, restatesViolation } = require('../lib/enforcement-grounded-ai.js');

const caseData = {
  schemaVersion: '1', statusOfStay: 'D-2', violationCode: 'STATUS_OUTSIDE_ACTIVITY_ART20',
  durationDays: 18, authorizationObtained: false, priorViolations: 0, assessmentDate: '2026-11-03',
  unknownFacts: ['자진신고 여부', '사범조사 시작 여부'],
};
const base = analyzeBaselineCase(caseData);
const baseline = base.legalBaseline;
const evidence = base.prediction.evidence;

const captured = JSON.stringify({
  status: 'LIMITED',
  monetaryPrediction: {
    predictedLikelyRange: { minimumKrw: 1500000, maximumKrw: 2500000 },
    pointEstimateKrw: 2000000,
    predictedDirection: 'BASELINE',
    confidence: { level: 'HIGH', reasons: ['사실관계가 명확히 제공됨'] },
    rationale: [
      { code: 'FIRST_OFFENSE', label: '첫 위반이므로 감경 요인입니다', direction: 'MITIGATING', basis: 'SUPPORTED', evidenceIds: [] },
      { code: 'SHORT_DURATION', label: '위반 기간이 18일로 짧아 감경 요인입니다', direction: 'MITIGATING', basis: 'SUPPORTED', evidenceIds: [] },
      { code: 'UNAUTHORIZED_ACTIVITY', label: '허가 없이 체류자격 외 활동을 하여 가중 요인입니다', direction: 'AGGRAVATING', basis: 'SUPPORTED', evidenceIds: [] },
    ],
  },
  primaryDisposition: {
    type: 'STAY_PERMISSION_DISADVANTAGE', likelihood: 'HIGH',
    confidence: { level: 'HIGH', reasons: ['가장 흔한 처분입니다'] },
    rationale: [{ code: 'VIOLATION_NATURE', label: '체류자격 외 활동 위반은 체류 허가에 불이익을 주는 처분이 일반적입니다', direction: 'NEUTRAL', basis: 'INFERRED', evidenceIds: [] }],
    supportingEvidence: [],
  },
  alternativeDispositions: [],
  stayImpact: ['체류자격 외 활동 위반은 향후 체류 연장 신청 시 불리하게 작용할 가능성이 있습니다'],
  aggravatingFactors: [
    { code: 'UNAUTHORIZED_ACTIVITY', label: '허가 없이 체류자격 외 활동을 하여 가중 요인입니다', direction: 'AGGRAVATING', basis: 'SUPPORTED', evidenceIds: [] },
  ],
  mitigatingFactors: [{ code: 'FIRST_OFFENSE', label: '첫 위반이므로 감경 요인입니다', direction: 'MITIGATING', basis: 'SUPPORTED', evidenceIds: [] }],
  unresolvedFactors: [],
  confidence: { level: 'HIGH', reasons: ['입력된 사실이 충분히 제공됨'] },
  limitations: ['추가 요인은 반영되지 않을 수 있습니다'],
});

const grounding = { status: 'UNAVAILABLE', limitations: [] };
const out = validatePrediction(captured, caseData, baseline, evidence, [], grounding, 'groq/test');
assert.equal(out.failureCategory, 'insufficient_evidence');
assert.equal(out.confidence.level, 'INSUFFICIENT');
assert.equal(out.monetaryPrediction, null);
assert.equal(out.primaryDisposition, null);
assert.deepEqual(out.alternativeDispositions, []);
assert.deepEqual(out.stayImpact, []);
assert.equal(out.aggravatingFactors.some((item) => /허가 없이 체류자격 외 활동/.test(item.label)), false);
assert.equal(out.mitigatingFactors.find((item) => item.code === 'FIRST_OFFENSE').basis, 'SUPPORTED');

const direct = { id: 'official-test-case', sourceType: 'ADMINISTRATIVE_DECISION', resultKind: 'BODY_RESULT', citationGrade: 'DIRECT' };
const recorded = {
  evidenceId: direct.id, sourceType: direct.sourceType, matchingFactors: ['위반 유형'],
  monetaryOutcomeKrw: 2000000, dispositionOutcome: 'STAY_PERMISSION_DISADVANTAGE',
};
const grounded = JSON.parse(captured);
grounded.primaryDisposition.supportingEvidence = [direct.id];
grounded.monetaryPrediction.rationale[0].evidenceIds = [direct.id];
const supported = validatePrediction(JSON.stringify(grounded), caseData, baseline, [...evidence, direct], [recorded], grounding);
assert.equal(supported.primaryDisposition.type, recorded.dispositionOutcome);
assert.equal(supported.monetaryPrediction.pointEstimateKrw, 2000000);
assert.equal(supported.monetaryPrediction.rationale.some((item) => item.direction === 'AGGRAVATING'), false);
assert.ok(supported.validationNotes.includes('DROPPED_VIOLATION_RESTATED_AS_AGGRAVATING'));

const fullRange = { ...grounded, monetaryPrediction: { ...grounded.monetaryPrediction, predictedLikelyRange: baseline.legallyAdjustableRange } };
assert.equal(validatePrediction(JSON.stringify(fullRange), caseData, baseline, [...evidence, direct], [recorded], grounding).monetaryPrediction, null);
const court = { ...direct, sourceType: 'COURT' };
const courtOnly = validatePrediction(JSON.stringify(grounded), caseData, baseline, [...evidence, court], [{ ...recorded, sourceType: 'COURT' }], grounding);
assert.equal(courtOnly.monetaryPrediction, null);
assert.equal(courtOnly.primaryDisposition.type, recorded.dispositionOutcome);
const wrongOrder = { ...grounded, primaryDisposition: { ...grounded.primaryDisposition, type: 'DEPORTATION' } };
assert.equal(validatePrediction(JSON.stringify(wrongOrder), caseData, baseline, [...evidence, direct], [recorded], grounding).primaryDisposition, null);

// Real aggravation is kept even when the sentence also mentions the violation.
assert.equal(restatesViolation({ direction: 'AGGRAVATING', label: '과거 위반 전력이 있는 상태에서 허가 없이 다시 일했습니다' }), false);
assert.equal(restatesViolation({ direction: 'AGGRAVATING', label: '단속으로 적발되었습니다' }), false);
assert.equal(restatesViolation({ direction: 'MITIGATING', label: '허가 없이 일한 기간이 짧습니다' }), false);
assert.equal(restatesViolation({ direction: 'AGGRAVATING', label: '근무처 변경 허가 없이 다른 회사에서 일했습니다' }), true);

console.log('Enforcement prediction quality guards passed (captured gpt-oss output).');

// ---- Shape slips are unwrapped, not thrown away ----------------------------------
const { unwrapPredictionPayload, analyzeGroundedCase } = require('../lib/enforcement-grounded-ai.js');
const inner = JSON.parse(captured);
assert.equal(unwrapPredictionPayload([inner]).primaryDisposition.type, 'STAY_PERMISSION_DISADVANTAGE');
assert.equal(unwrapPredictionPayload({ prediction: inner }).primaryDisposition.type, 'STAY_PERMISSION_DISADVANTAGE');
assert.equal(unwrapPredictionPayload(inner), inner, 'a correct payload is left alone');
const fromArray = validatePrediction(JSON.stringify([inner]), caseData, baseline, evidence, [], { status: 'UNAVAILABLE', limitations: [] }, 'groq/test');
assert.equal(fromArray.failureCategory, 'insufficient_evidence');

// ---- One retry on a different model when the first answer is unusable -----------
const saved = { ...process.env };
const realFetch = globalThis.fetch;
try {
  process.env.GROQ_API_KEY = 'synthetic-test-only';
  process.env.ENFORCEMENT_GROQ_MODELS = 'test/broken-model,test/good-model';
  delete process.env.OPENROUTER_API_KEY;
  for (const name of ['LAW_API_OC', 'LAW_OC', 'OPEN_LAW_ID', 'LAW_API_KEY']) delete process.env[name];
  process.env.LAW_API_OC = 'test-only';
  const asked = [];
  let serveCases = false;
  globalThis.fetch = async (url, init) => {
    const target = new URL(url);
    const reply = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) });
    if (target.host !== 'api.groq.com') {
      if (!serveCases || target.searchParams.get('target') !== 'prec') return { ok: false, status: 503 };
      if (target.pathname.endsWith('lawSearch.do')) return reply({ 판례일련번호: '123', 사건명: '체류자격외활동 처분' });
      return reply({
        판례정보일련번호: '123', 사건명: '체류자격외활동 처분', 사건번호: '2026구합123', 법원명: '서울행정법원',
        선고일자: '20261101', 참조조문: '출입국관리법 제20조',
        판결요지: '체류자격외활동 사안에서 피고는 원고에게 출국명령을 하였다.',
      });
    }
    const { model } = JSON.parse(init.body);
    asked.push(model);
    const prediction = {
      ...grounded, monetaryPrediction: null,
      primaryDisposition: { ...grounded.primaryDisposition, type: 'DEPARTURE_ORDER', supportingEvidence: ['precedent:123'] },
    };
    const content = model === 'test/broken-model' ? '"not an object"' : JSON.stringify(prediction);
    return { ok: true, status: 200, json: async () => ({ model, choices: [{ message: { content } }] }) };
  };
  const held = await analyzeGroundedCase(caseData, { timeoutMs: 20000 });
  assert.deepEqual(asked, []);
  assert.equal(held.prediction.failureCategory, 'network_error');
  assert.equal(held.prediction.retryable, true);
  assert.equal(held.legalBaseline.baselineAmountKrw, baseline.baselineAmountKrw);
  serveCases = true;
  const result = await analyzeGroundedCase(caseData, { timeoutMs: 20000 });
  assert.deepEqual(asked, ['test/broken-model', 'test/good-model']);
  assert.equal(result.prediction.primaryDisposition?.type, 'DEPARTURE_ORDER');
  assert.equal(result.prediction.primaryDisposition.likelihood, 'MODERATE');
  assert.equal(result.prediction.modelId, 'groq/test/good-model');
  assert.ok(result.prediction.validationNotes.some((note) => note.startsWith('RETRY_REJECTED:invalid_prediction_object')));
} finally {
  globalThis.fetch = realFetch;
  for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
  Object.assign(process.env, saved);
}

console.log('Enforcement prediction shape-unwrap and retry checks passed.');

// HTTP 200 is not evidence that a lookup ran. All records below are synthetic.
const sixDays = {
  schemaVersion: '1', statusOfStay: 'D-10', violationCode: 'OVERSTAY_ART25',
  durationDays: 6, priorViolations: 0, voluntaryDisclosure: true, assessmentDate: '2026-12-21',
};
const { retrieveOfficialPrecedents } = require('../lib/enforcement-precedent-grounding.js');
const sixBaseline = analyzeBaselineCase(sixDays).legalBaseline;
const reply = (data) => ({ ok: true, text: async () => JSON.stringify(data) });
try {
  process.env.LAW_API_OC = 'synthetic-only';
  process.env.LAW_GROUNDING_MODE = 'disabled';
  let unexpectedCalls = 0;
  function respondWith(handler) {
    globalThis.fetch = async (url) => {
      const u = new URL(url);
      if (u.host !== 'www.law.go.kr') { unexpectedCalls++; return { ok: false, status: 503 }; }
      return handler(u.searchParams);
    };
  }
  respondWith(() => reply({ result: 'error', msg: '사용자 정보 검증에 실패하였습니다. 도메인 등록 필요' }));
  const denied = await analyzeGroundedCase(sixDays);
  assert.equal(denied.legalBaseline.baselineAmountKrw, 500000);
  assert.equal(denied.precedentGrounding.status, 'UNAVAILABLE');
  assert.equal(denied.prediction.failureCategory, 'source_unavailable');
  assert.equal(denied.prediction.retryable, false);
  assert.equal(denied.prediction.monetaryPrediction, null);
  assert.equal(denied.prediction.primaryDisposition, null);
  assert.equal(denied.prediction.similarCases.length, 0);
  assert.ok(denied.precedentGrounding.reference.sourceUrl.startsWith('https://www.law.go.kr/'));
  assert.deepEqual(denied.prediction.mitigatingFactors.map((x) => x.code), ['FIRST_OFFENSE', 'VOLUNTARY_DISCLOSURE']);
  assert.ok(!/synthetic-only|도메인 등록|현재 AI 예상 처분/.test(JSON.stringify(denied)));
  respondWith(() => reply({ totalCnt: '0' }));
  const empty = await analyzeGroundedCase(sixDays);
  assert.equal(empty.prediction.failureCategory, 'insufficient_evidence');
  assert.equal(empty.prediction.retryable, false);
  assert.equal(empty.precedentGrounding.status, 'LIMITED');
  respondWith(async () => { await new Promise((resolve) => setTimeout(resolve, 15)); return reply({ totalCnt: 0 }); });
  const late = await analyzeGroundedCase(sixDays, { timeoutMs: 1 });
  assert.equal(late.prediction.failureCategory, 'timeout');
  assert.equal(late.prediction.retryable, true);
  assert.equal(late.legalBaseline.baselineAmountKrw, 500000);
  assert.equal(unexpectedCalls, 0);

  const record = {
    행정심판례일련번호: '791', 사건번호: '가상-0001', 사건명: '가상 체류기간 사건', 재결청: '가상 기관',
    의결일자: '20261201', 처분일자: '20261101', 주문: '청구인의 청구를 기각한다.',
    이유: '4. 인정사실 구직(D-10) 위반기간: 2026.10.01~2026.10.06(6일) 피청구인은 청구인에게 출입국관리법 제25조제1항 위반으로 범칙금 40만원을 통고하였다. 5. 판단',
  };
  respondWith((params) => params.get('target') !== 'decc' ? reply({ totalCnt: 0 })
    : params.has('ID') ? reply({ DeccService: record }) : reply({ DeccSearch: { decc: [{ 행정심판재결례일련번호: '791' }] } }));
  const lookup = () => retrieveOfficialPrecedents(sixDays, sixBaseline);
  const matched = await lookup();
  assert.equal(matched.similarCases[0].monetaryOutcomeKrw, 400000);
  assert.equal(matched.evidence[0].sourceType, 'ADMINISTRATIVE_DECISION');
  assert.equal(matched.similarCases[0].dispositionOutcome, undefined);
  const findings = record.이유;
  for (const [a, b] of [
    ['제25조제1항', '제25조제1항 및 제24조'], ['제25조제1항', '제25조제1항과 제2항'],
    ['제25조제1항', '제25조의2'], ['5. 판단', '제24조 금액도 합산. 5. 판단'],
    ['2026.10.01~2026.10.06', '2025.10.01~2025.10.06'],
    ['2026.10.01~2026.10.06', '2026.01.20~2026.01.25'],
    ['2026.10.01~2026.10.06', '2026.11.01~2026.11.06'],
    ['2026.10.01~2026.10.06', '날짜 미상'], ['2026.10.01', '2026.10.02'],
    ['6일', '90일'], ['구직', '과거 범법사실 1건 구직'], ['구직', '단속에 적발된 구직'], ['D-10', 'D-2'], ['제25조', '제20조'], ['청구인에게', '고용주에게'],
    ['범칙금', '벌금'], ['통고하였다', '통고하지 않았다'], ['40만원', '400만원'], ['5. 판단', '별도 범칙금 10만원 5. 판단']]) {
    record.이유 = findings.replace(a, b);
    assert.equal((await lookup()).similarCases.length, 0, b);
  }
  // Production uses the first-party Railway bridge, without sending any case
  // attributes except the fixed violation taxonomy. Re-run the same local gate.
  record.이유 = findings;
  process.env.ENFORCEMENT_OFFICIAL_CASES_VIA_RAILWAY = 'true';
  delete process.env.LAW_API_OC;
  const doc = { target: 'decc', id: '791', body: record };
  const envelope = { schemaVersion: 1, violationCode: sixDays.violationCode, source: 'law.go.kr',
    status: 'ok', failures: [], documents: [doc] };
  function bridge(data) {
    globalThis.fetch = async (url, options) => {
      const u = new URL(url);
      assert.equal(u.origin, 'https://web-production-14f9a.up.railway.app');
      assert.equal(u.pathname, '/api/enforcement/official-cases');
      assert.deepEqual([...u.searchParams.entries()], [['violation_code', sixDays.violationCode]]);
      assert.equal(options.redirect, 'error');
      return new Response(JSON.stringify(data));
    };
  }
  bridge(envelope);
  assert.equal((await lookup()).similarCases[0].monetaryOutcomeKrw, 400000);
  record.이유 = findings.replace('D-10', 'D-2');
  assert.equal((await lookup()).similarCases.length, 0);
  record.이유 = findings;
  bridge({ ...envelope, documents: [] });
  assert.equal((await lookup()).status, 'LIMITED');
  bridge({ ...envelope, status: 'unavailable', failures: ['access'], documents: [] });
  assert.equal((await lookup()).failureCategory, 'source_unavailable');
  bridge({ ...envelope, status: 'partial', failures: ['timeout'] });
  const partial = await lookup();
  assert.equal(partial.failureCategory, 'timeout');
  assert.equal(partial.similarCases.length, 1);
  let errorSignal;
  globalThis.fetch = async (_url, options) => {
    errorSignal = options.signal;
    return new Response(new ReadableStream({ start() {} }), { status: 503 });
  };
  assert.equal((await lookup()).failureCategory, 'network_error');
  assert.equal(errorSignal.aborted, true);
  let cancelled = false;
  globalThis.fetch = async () => new Response(new ReadableStream({
    start(controller) { controller.enqueue(new Uint8Array(2000001).fill(65)); },
    cancel() { cancelled = true; },
  }));
  assert.equal((await lookup()).failureCategory, 'network_error');
  assert.equal(cancelled, true);
  for (const invalid of [
    { ...envelope, schemaVersion: 2 },
    { ...envelope, source: 'example.invalid' },
    { ...envelope, violationCode: 'STATUS_OUTSIDE_ACTIVITY_ART20' },
    { ...envelope, documents: [{ ...doc, id: '792' }] },
    { ...envelope, documents: [doc, doc] },
    { ...envelope, status: 'ok', failures: ['access'] },
  ]) {
    bridge(invalid);
    const rejected = await lookup();
    assert.equal(rejected.similarCases.length, 0);
    assert.equal(rejected.failureCategory, 'network_error');
  }
} finally {
  globalThis.fetch = realFetch;
  for (const key of Object.keys(process.env)) if (!(key in saved)) delete process.env[key];
  Object.assign(process.env, saved);
}
console.log('Enforcement lookup status and administrative decision checks passed.');
