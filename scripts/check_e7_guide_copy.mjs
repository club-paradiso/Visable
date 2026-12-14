#!/usr/bin/env node
// Navigation strings and discovery names are not inputs to the E-7 rule engine.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const html = read('e7-guide.html');
const view = read('assets/js/e7-guide.js');
const data = JSON.parse(read('data/e7-guide/moj_e7guide.json'));
const jobs = data.ALL_OCC;
const codes = jobs.map((x) => x.code).sort();
const options = [...html.matchAll(/<option value="([^"]+)"/g)].map((m) => m[1]);
const locales = ['ko', 'en', 'zh', 'zh-TW', 'vi', 'id', 'ja', 'tl', 'ru', 'fr', 'es', 'ar', 'de', 'tr', 'uk'];
assert.deepEqual(options.sort(), locales.slice().sort());
const script = read('assets/js/e7-copy.js');
const requests = [];
const window = {};
runInNewContext(script, {
  window,
  setTimeout,
  clearTimeout,
  fetch: async (url, settings) => {
    assert.equal(settings.credentials, 'omit');
    assert.equal(settings.referrerPolicy, 'no-referrer');
    assert.equal(settings.mode, 'same-origin');
    requests.push(url);
    return { ok: true, json: () => JSON.parse(read(url)) };
  },
});
const copy = window.VisableE7Copy;
// FAQ topics refer to the question by its slot in the integrity-checked
// edition. If a question or its order changes, review the discovery titles.
assert.equal(
  createHash('sha256').update(JSON.stringify(data.FAQ.map((f) => [f.cat, f.q]))).digest('hex'),
  '4585f4ecd08c5532f7fca99bc335438591eddd1dbe613337b95282c5922179b2',
);
const keys = Object.keys(copy.present('ko').labels).sort();
const uiKeys = [
  ...[...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]),
  ...[...view.matchAll(/\bt\('([a-zA-Z0-9]+)'[),]/g)].map((m) => m[1]),
];
for (const key of uiKeys) assert.ok(keys.includes(key), 'Missing E-7 label ' + key);
for (const code of locales) {
  const pack = await copy.load(code);
  assert.ok(pack, code + ' missing or rejected by the production loader');
  assert.equal(pack.language, code);
  assert.deepEqual(Object.keys(pack.labels).sort(), keys, code);
  assert.deepEqual(Object.keys(pack.jobs).sort(), code === 'ko' ? [] : codes, code);
  for (const [name, text] of Object.entries({ ...pack.labels, ...pack.jobs })) {
    assert.ok(
      text && text.trim() === text && !/[<>\p{Cc}\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u.test(text),
      code + ' ' + name,
    );
  }
  assert.deepEqual(pack.labels.siWaiverPoints.match(/\d+/g), ['50', '150'], code + ' deferral points');
  assert.ok(pack.labels.e74Lead.includes('200'), code + ' regular threshold');
  const questions = data.FAQ.map((_, i) => pack.labels['faq' + i]);
  assert.equal(questions.length, 36);
  assert.ok(questions.every(Boolean));
  assert.equal(new Set(questions).size, questions.length, code + ' duplicate FAQ topic');
  const { searchPh, developer, cook } = pack.labels;
  const { annualHint, restrictedStatus, studentOrSeeker } = pack.labels;
  assert.match(annualHint, /(?:^|[^\d])3300(?!\d)/);
  assert.match(annualHint.replace(/\D/g, ''), /33000000/);
  assert.deepEqual(restrictedStatus.match(/[DEG]-\d+/g), ['D-3', 'E-8', 'E-9', 'E-10', 'G-1']);
  assert.deepEqual(studentOrSeeker.match(/D-\d+/g), ['D-2', 'D-10']);
  assert.deepEqual(
    keys.filter((k) => k.startsWith('sp_')),
    data.COMMON.specialQual.map((row) => 'sp_' + row.k).sort(),
  );
  assert.ok(pack.labels.sp_d46.includes('D-4-6') && pack.labels.sp_d103.includes('D-10-3'));
  for (const term of [developer, cook, '2223']) assert.ok(searchPh.includes(term), code + ' ' + term);
  const distinct = new Set(
    Object.values(pack.jobs).map((name) => name.normalize('NFKC').toLowerCase().replace(/[\s-]/g, '')),
  );
  assert.equal(distinct.size, code === 'ko' ? 0 : jobs.length, code + ' duplicate search name');
}
assert.equal(copy.present('zh-CN'), copy.present('zh'));
for (const bad of ['__proto__', 'constructor', '../../other', 'de?token=123', 'unknown']) {
  assert.ok(!copy.supports(bad));
  assert.ok(!(await copy.load(bad)));
}
assert.deepEqual(
  requests,
  locales.slice(3).map((code) => 'data/i18n/e7-guide/' + code + '.json'),
);
console.log(
  `E-7 guide · ${locales.length} languages, ${keys.length} labels, ${codes.length} original jobs and ${codes.length * (locales.length - 1)} translated discovery names.`,
);
