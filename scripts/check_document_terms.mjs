/** Labels describe an existing record only. No procedure or applicability in these files. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (name) => JSON.parse(readFileSync(new URL('../' + name, import.meta.url)));
const ids = new Map();
for (const { id, ko_name } of read('doc_master.json')) {
  if (!ids.has(ko_name)) ids.set(ko_name, id);
}
for (const { ref, name } of read('data/document_forms.json').forms) {
  if (![...ids.values()].includes(ref)) ids.set(name.ko, ref);
}
const names = [...ids.values()].sort();
const tips =
  'translated pending sourceText passport card address form photo charge family job school bank income clinic proof issuers checked issueOnline issueFamily issueIncome issueRegister issueTax nationalTax localTax courtPortal courtGuide'.split(
    ' ',
  );
const locales = 'ko en zh-CN zh-TW ja vi id tl ar ru fr es tr uk de'.split(' ');
for (const locale of locales) {
  const file = read('data/document_terms/' + locale + '.json');
  assert.equal(file.version, 1);
  assert.equal(file.locale, locale);
  assert.deepEqual(
    Object.keys(file).sort(),
    locale === 'ko' ? ['locale', 'tips', 'version'] : ['labels', 'locale', 'tips', 'version'],
  );
  assert.deepEqual(Object.keys(file.tips), tips);
  if (locale !== 'ko') {
    assert.deepEqual(Object.keys(file.labels).sort(), names);
    const labels = Object.values(file.labels);
    assert.equal(new Set(labels).size, names.length, locale);
    assert.ok(
      labels.every((v) => v.length <= 90),
      locale + ' search length',
    );
  }
  for (const item of [...Object.values(file.tips), ...Object.values(file.labels || {})]) {
    assert.equal(typeof item, 'string');
    assert.ok(item.length > 1 && item.trim() === item, locale + ' label');
    assert.doesNotMatch(item, /[<>\p{Cc}\u202a-\u202e\u2066-\u2069]|https?:|₩/u);
  }
}
console.log(
  '[document_terms] OK',
  names.length,
  'records and',
  tips.length,
  'reader strings in',
  locales.length,
  'languages',
);
