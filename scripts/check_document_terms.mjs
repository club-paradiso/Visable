/** Labels describe an existing record only. No procedure or applicability in these files. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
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
const original = read('data/document_terms/ko.json').reading.terms;
const terms = Object.keys(original);
assert.equal(terms.length, 14);
const english = read('data/document_terms/en.json').reading.terms;
const examples = new Map();
for (const procedure of ['registration', 'change', 'extension']) {
  const snapshot = read('data/immigration-checklists/' + procedure + '-202609.json');
  assert.equal(snapshot.source_document_date, '2026-09');
  for (const item of snapshot.items) examples.set(item.id, item.required_text);
}

// Exercise the public reader with the local release files, without browser,
// network, credentials or a model. Detect drift in both directions.
const window = {};
const document = { documentElement: { lang: 'ko' }, addEventListener() {} };
runInNewContext(readFileSync(new URL('../assets/js/document-library.js', import.meta.url), 'utf8'), {
  window,
  document,
  AbortController,
  setTimeout,
  clearTimeout,
  fetch: async (path) => ({ ok: true, json: async () => read(path) }),
});
const library = window.VisableDocuments;
for (const locale of locales) {
  const file = read('data/document_terms/' + locale + '.json');
  assert.equal(file.version, 1);
  assert.equal(file.locale, locale);
  assert.deepEqual(
    Object.keys(file).sort(),
    locale === 'ko'
      ? ['locale', 'reading', 'tips', 'version']
      : ['labels', 'locale', 'reading', 'tips', 'version'],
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
  const { reading } = file;
  assert.deepEqual(Object.keys(reading).sort(), ['example', 'label', 'terms']);
  assert.deepEqual(Object.keys(reading.terms), terms);
  const extras = [reading.label, reading.example];
  document.documentElement.lang = locale;
  const catalogue = await library.load();
  const phrases = catalogue.filter((row) => row.word);
  assert.equal(phrases.length, terms.length, locale);
  assert.equal(catalogue.length, names.length + terms.length, locale);
  for (const key of terms) {
    const copy = reading.terms[key];
    assert.deepEqual(Object.keys(copy).sort(), ['meaning', 'title']);
    assert.ok(
      copy.title.length <= 90 && copy.meaning.length >= 15 && copy.meaning.length <= 360,
      locale + ' ' + key,
    );
    extras.push(copy.title, copy.meaning);
    const entry = phrases.find((row) => row.id === 'term_' + key);
    assert.ok(entry, locale + ' ' + key);
    assert.equal(entry.ko, original[key].title);
    assert.equal(entry.en, english[key].title);
    assert.equal(library.title(entry), copy.title);
    assert.equal(library.matches(copy.title)[0]?.id, entry.id, locale + ' ' + key);
    assert.equal(entry.word.meaning, copy.meaning);
    assert.match(entry.example, /^[erc]-\d{4}$/);
    assert.ok(examples.get(entry.example)?.includes(entry.ko), entry.example + ' ' + entry.ko);
    assert.equal(library.readingKey(entry.ko), entry.id);
    assert.equal(library.readingKey(entry.ko + ' 면제'), '');
    assert.equal(library.reference(entry.ko), '');
    assert.equal(entry.family, undefined);
  }
  for (const item of [...Object.values(file.tips), ...Object.values(file.labels || {}), ...extras]) {
    assert.equal(typeof item, 'string');
    assert.ok(item.length > 1 && item.trim() === item, locale + ' label');
    assert.doesNotMatch(item, /[<>\p{Cc}\u202a-\u202e\u2066-\u2069]|https?:|₩/u);
  }
}
console.log(
  '[document_terms] OK',
  names.length,
  'records,',
  terms.length,
  'explanations and',
  tips.length,
  'reader strings in',
  locales.length,
  'languages',
);
