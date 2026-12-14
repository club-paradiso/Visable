#!/usr/bin/env node
// Check the exact displayed source strings, including repeated headings
// where the hub has Chinese copy but the path itself does not.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createHash } from 'node:crypto';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const json = (name) => JSON.parse(read(name));
const locales = Object.keys(json('data/i18n/manifest.json').localeLabels);
const labels = new Set();
const fillChinese = new Set();
const lists = [];
function collect(ko, en, zh) {
  if (Array.isArray(ko)) {
    assert.equal(ko.length, en.length);
    if (zh) assert.equal(ko.length, zh.length);
    lists.push(ko);
    ko.forEach((item, i) => collect(item, en[i], zh?.[i]));
    return;
  }
  assert.equal(typeof ko, 'string');
  assert.ok(ko.trim() && en?.trim(), ko);
  labels.add(ko);
  if (!zh) fillChinese.add(ko);
}
function visit(node) {
  if (!node || typeof node !== 'object') return;
  if (Object.hasOwn(node, 'ko')) collect(node.ko, node.en, node['zh-CN']);
  for (const [name, value] of Object.entries(node)) {
    if (name.startsWith('_') || ['ko', 'en', 'zh-CN'].includes(name)) continue;
    if (name.endsWith('Ko')) collect(value, node[name.slice(0, -2) + 'En'], node[name.slice(0, -2) + 'Zh']);
    else visit(value);
  }
}
for (const name of ['content', 'flows', 'paths']) visit(json('data/nationality_' + name + '.json'));
visit(json('data/nationality_sources.json').groups);
const guide = read('assets/js/nationality-guide.js');
const ui = read('assets/js/pages/new-home-main.js');
const act = read('data/nationality-act-286415.json');
const version = JSON.parse(act);
assert.equal(version.effective, '2026-12-03');
assert.equal(version.source, 'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=286415');
assert.equal(version.lawId, '001435');
assert.equal(version.mst, '286415');
assert.equal(Object.keys(version.articles).length, 17);
assert.ok(guide.includes(version.source));
assert.ok(
  guide.includes(createHash('sha256').update(act).digest('hex')),
  'Check the law reader against the dated edition',
);
// Ancillary UI and law explanations are literals with built-in en/zh-CN.
// The locale names "KO" and "한국어" must never be translated.
for (const [, value] of (guide + '\n' + ui).matchAll(/\bko\s*:\s*['"]([^'"]+)['"]/gu)) {
  if (!['한국어', 'KO'].includes(value)) labels.add(value);
}
assert.ok(labels.size >= 523);
const calls = [];
const window = { AbortController };
const env = vm.createContext({
  window,
  setTimeout,
  clearTimeout,
  AbortController,
  async fetch(path, opts) {
    assert.match(path, /^data\/i18n\/nationality\/[a-zA-Z-]+\.json$/);
    assert.equal(opts.mode, 'same-origin');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    calls.push(path);
    return { ok: true, json: async () => json(path) };
  },
});
vm.runInContext(guide, env, { filename: 'nationality-guide.js' });
const { prepare } = window.VisableNationalityGuide;
for (const code of ['ko', 'en', 'xx', '../../', 'constructor']) assert.equal(await prepare(code), null);
assert.equal(calls.length, 0);
const anchors = (text) =>
  (text.replaceAll('하이코리아', 'HiKorea').match(/\d+|\{\w+\}|KIIP|HiKorea|Waymaker|New Home/gi) || [])
    .map((s) => s.toLowerCase())
    .sort();
let count = 0;
for (const lang of locales.filter((code) => !['ko', 'en'].includes(code))) {
  const needed = lang === 'zh-CN' ? fillChinese : labels;
  const [lookup, again] = await Promise.all([prepare(lang), prepare(lang)]);
  assert.equal(typeof lookup, 'function', lang);
  assert.equal(lookup, again);
  const name = 'data/i18n/nationality/' + lang + '.json';
  assert.equal(calls.at(-1), name);
  assert.deepEqual(
    new Set(Object.keys(json(name).labels)),
    needed,
    'Missing or unused guide entry for ' + lang,
  );
  for (const input of needed) {
    const output = lookup(input);
    assert.ok(output?.trim() && output.trim() === output, lang + ' ' + input);
    assert.doesNotMatch(output, /[가-힣<>]/u, lang + ' ' + input);
    assert.deepEqual(anchors(output), anchors(input), lang + ' ' + input);
    count++;
  }
  assert.equal(lookup('__proto__'), undefined);
  assert.equal(lookup([Array.from(needed)[0], '__unmapped__']), undefined);
  for (const list of lists) {
    if (list.every((item) => needed.has(item)))
      assert.deepEqual(
        [...lookup(list)],
        list.map((item) => lookup(item)),
      );
  }
}
assert.equal(calls.length, locales.length - 2);
console.log('New Home guides checked', {
  locales: locales.length,
  uniqueLabels: labels.size,
  chineseGaps: fillChinese.size,
  translated: count,
  orderedLists: lists.length,
});
