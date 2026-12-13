#!/usr/bin/env node
// Offline discovery audit against the pre-guide product. Run from repo root.
// Optional argument is an extracted cfb356a checkout for shallow CI clones.
// Count title/locale pairs, including shared wording. No user queries or API.
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { gzipSync } = require('node:zlib');
const { join } = require('node:path');
const baseline = 'cfb356a0247ed116248b31f402693d5dbdc928d5';
const baselineDir = process.argv[2];
const { TOOLS } = require('../assets/js/search-suggest.js');
const { localeLabels } = require('../data/i18n/manifest.json');

function compare(read) {
  const api = {};
  for (const js of ['zh-traditional', 'status-guidance', 'search-router', 'search-suggest']) {
    const script = read('assets/js/' + js + '.js');
    new Function('window', 'globalThis', script)(api, api);
  }
  const raw = read('data/search-suggest-index.json');
  const index = JSON.parse(raw);
  const scores = {};
  let total = 0, correct = 0;
  for (const locale of Object.keys(localeLabels)) {
    const source = locale === 'zh-TW' ? 'zh-CN' : locale;
    const pack = JSON.parse(read('data/i18n/' + source + '.json')).civic;
    scores[locale] = 0;
    for (const { id, label } of TOOLS) {
      if (!pack[label]) throw Error('Missing title ' + locale + '/' + label);
      const title = locale === 'zh-TW' ? api.ParadisoZhT.convert(pack[label]) : pack[label];
      const language = locale === 'ko' ? 'ko' : 'en';
      const first = api.VisableSearchSuggest.suggest(title, index, { lang: language, limit: 6 }).items[0];
      total++;
      if (first?.tool === id) { correct++; scores[locale]++; }
    }
  }
  return { total, correct, scores, indexGzipBytes: gzipSync(raw).length };
}
const before = compare(file => baselineDir ? readFileSync(join(baselineDir, file), 'utf8')
  : execFileSync('git', ['show', baseline + ':' + file], { encoding: 'utf8' }));
const after = compare(file => readFileSync(file, 'utf8'));
console.log(JSON.stringify({ baseline, node: process.version, before, after }, null, 2));
