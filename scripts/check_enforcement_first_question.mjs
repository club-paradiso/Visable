import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {questions, examples, assessmentDate, optionalKeys} from '../tests/fixtures/enforcement-first-question.mjs';

const extract = createRequire(import.meta.url)('../api/enforcement/extract.js');
const intake = createRequire(import.meta.url)('../assets/js/enforcement-intake.js');
const labels = ['과거 위반 전력', '자진신고 여부', '사범조사 시작 여부'];
assert.equal(new Set(questions.map(item => item.text)).size, questions.length);
const failures = [];
for (const {text, expect, blocked} of questions) {
  const response = {
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(data) { this.data = data; },
  };
  await extract({method:'POST', body:{text,assessmentDate}}, response);
  const actual = response.data?.case;
  if (response.code !== (blocked ? 422 : 200) || Boolean(actual) === Boolean(blocked)) {
    failures.push([text, response.code, response.data?.detail]);
    continue;
  }
  if (blocked) {
    const reason = intake.read(text, assessmentDate).block;
    if (!reason || response.data?.detail !== reason) failures.push([text,'unexpected rejection']);
    continue;
  }
  for (const [key,value] of Object.entries(expect)) {
    if ((actual[key] ?? null) !== value) failures.push([text,key,value,actual[key]]);
  }
  optionalKeys.forEach((key,index) => {
    if (actual.unknownFacts.includes(labels[index]) !== (expect[key] == null)) failures.push([text,key,'unknownFacts']);
  });
}
assert.equal(failures.length, 0, JSON.stringify(failures.slice(0,6)));
console.log('First-question extraction passed:',examples.length,'individual cases +',questions.length-examples.length,'combinations.');
