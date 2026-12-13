#!/usr/bin/env node
// Offline contract for the visible guide layer. Never generate a translation
// by looking at a user's answers, and never translate the overlay values.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const E = createRequire(import.meta.url)('../assets/js/form-engine.js');
const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const json = (path) => JSON.parse(read(path));
const defs = json('data/form_definitions.json');
const inventory = json('data/forms_inventory.json');
const samples = json('tests/fixtures/form_field_samples.json');
const locales = Object.keys(json('data/i18n/manifest.json').localeLabels);
const fetched = [];
const window = { AbortController };
const sandbox = vm.createContext({
  window,
  document: { addEventListener() {} },
  setTimeout,
  clearTimeout,
  AbortController,
  fetch: async (path, opts) => {
    assert.match(path, /^data\/(?:document_terms|i18n\/form-guides)\/[a-zA-Z-]+\.json$/);
    if (path.includes('form-guides/')) {
      assert.equal(opts.credentials, 'omit');
      assert.equal(opts.mode, 'same-origin');
      assert.equal(opts.referrerPolicy, 'no-referrer');
    }
    fetched.push(path);
    return { ok: true, json: async () => json(path) };
  },
});
for (const file of ['zh-traditional', 'document-library', 'form-guides']) {
  vm.runInContext(read('assets/js/' + file + '.js'), sandbox, { filename: file + '.js' });
}
const G = window.VisableFormGuides;
const entries = [];
function collect(node) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.ko === 'string' && typeof node.en === 'string') entries.push(node);
  else for (const [key, value] of Object.entries(node)) if (key !== 'output') collect(value);
}
collect(defs);
const all = new Map(entries.map((item) => [item.ko, item]));
const names = new Set(
  Object.entries(defs.forms)
    .filter(([key]) => key !== 'F08')
    .map(([, form]) => form.name.ko),
);
const captions = [...all.keys()].filter((key) => !names.has(key)).sort();
const numbers = (s) => (s.match(/[0-9]+/g) || []).map(Number).sort((a, b) => a - b);
let terms = 0,
  queries = 0,
  validations = 0;
for (const invalid of ['ko', 'en', '', 42, null, '__proto__', '../x']) await G.prepare(invalid);
assert.equal(fetched.length, 0);
for (const lang of locales) {
  const pack = json('data/i18n/' + (lang === 'zh-TW' ? 'zh-CN' : lang) + '.json').fh;
  const aliases = G.aliases(pack, lang);
  assert.equal(Object.keys(aliases).length, 5);
  assert.ok(pack.searchHint.includes('{tasks}') && pack.allForms && pack.viewKorean);
  const requests = fetched.length;
  await Promise.all([G.prepare(lang), G.prepare(lang)]);
  const L = (item) => G.label(item, lang) || E.pick(item, lang);
  if (!['ko', 'en'].includes(lang)) {
    const path = 'data/i18n/form-guides/' + lang + '.json';
    assert.deepEqual(fetched.slice(requests).sort(), [path, 'data/document_terms/' + lang + '.json'].sort());
    const { labels } = json(path);
    assert.deepEqual(Object.keys(labels).sort(), captions, lang + ' keys must match the current source');
    for (const [source, entry] of all) {
      const translated = G.label(entry, lang);
      assert.ok(
        translated && translated === translated.trim() && translated.normalize('NFC') === translated,
        lang + ' ' + source,
      );
      for (const code of source.match(/[A-H]-[0-9]+(?:-[0-9]+)?/g) || []) {
        assert.ok(translated.includes(code), lang + ' lost ' + code + ' in ' + source);
      }
      if (source.includes('ⓐ') || source.includes('ⓗ') || source.includes('⑰')) {
        for (const token of source.match(/[①-⑰ⓐ-ⓗ]/gu))
          assert.ok(translated.includes(token), lang + ' lost ' + token);
      }
      terms++;
    }
    for (const form of Object.values(defs.forms)) {
      for (const item of [form.number, form.when, ...(form.notes || [])].filter(Boolean)) {
        assert.deepEqual(numbers(L(item)), numbers(item.ko), lang + ' printed reference ' + item.ko);
      }
    }
    assert.equal(G.label({ ko: '체류지변경신고서 (변경된 원문)' }, lang), '');
    assert.equal(G.label({ ko: 'constructor' }, lang), '');
    assert.equal(G.label({ ko: '__proto__' }, lang), '');
  }
  const index = E.buildSearchIndex(defs, inventory, lang, L, aliases);
  function check(query, id) {
    assert.equal(E.search(index, query, 1)[0]?.entry.id, id, lang + ' search ' + query);
    queries++;
  }
  for (const [id, query] of Object.entries(aliases)) check(query, id);
  for (const [id, form] of Object.entries(defs.forms)) {
    for (const label of [form.short, form.name, form.number]) check(L(label), id);
    for (const draft of [E.initialValues(form), samples[id]]) {
      const overlay = E.overlayValues(form, draft);
      const before = E.validate(form, draft, 'ko');
      const after = E.validate(form, draft, lang, undefined, L);
      const conditions = (issues) => issues.map(({ msg, ...issue }) => issue);
      assert.deepEqual(conditions(before), conditions(after));
      assert.deepEqual(E.overlayValues(form, draft), overlay);
      validations++;
    }
  }
}
console.log(
  '[form-guides] ' +
    locales.length +
    ' languages, ' +
    terms +
    ' localized captions and titles, ' +
    queries +
    ' first results, ' +
    validations +
    ' validation and overlay comparisons.',
);
