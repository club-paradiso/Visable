'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { publicFacts, validDay, hasIdentifier, publicAnalysis } = require('../../lib/enforcement-public');
const extract = require('../../api/enforcement/extract');
const analyze = require('../../api/enforcement/analyze');
const confirm = require('../../api/enforcement/confirm');

async function post(handler, body) {
  const response = { headers: {},
    status(code) { this.code = code; return this; },
    setHeader(name, value) { this.headers[name] = value; },
    json(data) { this.data = data; return this; },
  };
  await handler({ method: 'POST', body }, response);
  assert.match(response.headers['Cache-Control'], /no-store/);
  return response;
}

test('a temporary entry never reaches the provider by omission or implicit truthiness', async () => {
  const original = global.fetch;
  let calls = 0;
  global.fetch = () => { calls++; throw new Error('unexpected outbound request'); };
  try {
    const ex = await post(extract, { text: 'D-2 시간제취업 허가 없이 18일 일했습니다. 처음입니다.', assessmentDate: '2026-08-19' });
    const facts = ex.data.case;
    assert.equal(ex.code, 200);
    for (const params of [{}, {baselineOnly: false}, {includePrediction:true}, {baselineOnly: true, includePrediction:true},
      {baselineOnly: false, includePrediction:'true'}]) {
      const res = await post(analyze, { caseData: facts, ...params });
      assert.equal(res.code, 200);
      assert.equal(res.data.legalBaseline.status, 'AVAILABLE');
      assert.equal(res.data.prediction.status, 'UNAVAILABLE');
      assert.ok(res.data.prediction.evidence?.length > 0);
      assert.ok(!JSON.stringify(res.data).includes('modelId'));
    }
    const blocked = await post(analyze, {caseData: {assessmentDate:'2026-08-19'}, baselineOnly:false, includePrediction:true});
    assert.equal(blocked.code, 200);
    assert.notEqual(blocked.data.legalBaseline.status,'AVAILABLE');
    assert.equal((await post(confirm, {caseData: facts})).data.summary, null);
    assert.equal(calls, 0);
  } finally { global.fetch = original; }
});

test('untrusted narrative and provider diagnostics cannot return through structured fields', () => {
  const data = publicFacts({statusOfStay:'D-2', activity:'취업활동', unknownFacts:['sensitive narrative'],
    extractionWarnings:['sensitive narrative'], workplaceType:'sensitive narrative', abilityToPay:'sensitive narrative',
    nationality:'sensitive narrative', authorizationObtained:false, priorViolations:0});
  assert.doesNotMatch(JSON.stringify(data),/sensitive/);
  assert.equal(data.priorViolations,0);
  assert.equal(data.authorizationObtained,false);
  assert.ok(data.unknownFacts.includes('위반기간'));
  for (const input of [{statusOfStay:'my name'}, {occupationCode:'sample'}, {priorViolations:-1},
    {voluntaryDisclosure:'yes'}, {investigationStarted:0}, {violationCandidates:['abc']}, {__proto_key__:'abc'},
    {workplaceChangeDate:'2025-02-29'}, {durationDays:1.5}, {violationCode:'unknown'}]) {
    assert.throws(()=>publicFacts(input));
  }
  const projected = publicAnalysis({prediction:{validationNotes:['diagnostic'], modelId:'diagnostic',
    limitations:['공식 근거 확인 필요','OpenRouter prediction unavailable: diagnostic']},
    lawGrounding:{credentialSource:'diagnostic'},debug:{raw:'diagnostic'}});
  assert.doesNotMatch(JSON.stringify(projected),/diagnostic/);
  assert.ok(projected.prediction.limitations.includes('공식 근거 확인 필요'));
});

test('identifier and calendar checks work on the API even without the UI', async () => {
  for (const text of ['Ｍ１２３Ａ４５６７입니다','991212-1234567','０１０ １２３４ ００００','비자 user@invalid.test이에요','M12\u200b345678']) {
    assert.equal(hasIdentifier(text),true);
    const r = await post(extract, {text});
    assert.equal(r.code,422);
    assert.ok(!JSON.stringify(r.data).includes(text));
  }
  for (const text of ['E-7-4', '2026-11-27', 'D-2-2 직종코드 2224']) assert.equal(hasIdentifier(text),false);
  assert.equal(validDay('2024-02-29'),true);
  assert.equal((await post(extract,{text:'D-2',assessmentDate:'2025-02-29'})).code,422);
  assert.equal((await post(analyze,{caseData:{statusOfStay:'A12345678'}})).code,422);
});

test('source-only checks never ask an available external AI service for a prediction', async () => {
  const saved = process.env;
  const original = global.fetch;
  const calls = [];
  process.env = {...saved, LAW_GROUNDING_MODE:'disabled', GROQ_API_KEY:'test-only', OPENROUTER_API_KEY:'test-only'};
  global.fetch = async url => { calls.push(String(url)); throw new Error('offline'); };
  try {
    const ex = await post(extract, {text:'D-2 허가 없이 18일 일했습니다. 처음입니다.',assessmentDate:'2026-08-19'});
    const res=await post(analyze,{caseData: ex.data.case, baselineOnly:false,includePrediction:false});
    assert.equal(res.code,200);
    assert.ok(res.data.prediction.evidence.length);
    assert.equal(res.data.lawGrounding.status,'UNAVAILABLE');
    assert.ok(calls.every(url=>new URL(url).hostname.endsWith('law.go.kr')));
    assert.equal(res.data.prediction.status,'UNAVAILABLE');
  } finally { global.fetch=original; process.env=saved; }
});
