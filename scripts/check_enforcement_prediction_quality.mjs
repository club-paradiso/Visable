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
  assert.equal(held.prediction.failureCategory, 'insufficient_evidence');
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
