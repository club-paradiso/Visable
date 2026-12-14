// Only the cited November domestic extension rule has this presentation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = (path) => readFileSync(path, 'utf8');
const load = (path) => JSON.parse(read(path));
const bundle = load('data/status-guidance-202609.json');
const manual = 'stay_manual_2026_11_02';
const pages = load('data/manual-corpus/' + manual + '_pdf.json');
const ctx = { URLSearchParams };
runInNewContext(read('assets/js/status-guidance.js'), ctx);
const sg = ctx.VisableStatusGuidance;
const locales = load('data/i18n/manifest.json').supportedLocales;
const packs = Object.fromEntries(locales.map((lang) => [lang, load('data/i18n/' + lang + '.json')]));
function answer(query, lang = 'ko', data = bundle) {
  const state = {
    query,
    lang: lang === 'ko' ? 'ko' : 'en',
    interp: sg.interpret(query, data),
    status: null,
    procedure: null,
    history: [],
    answers: {},
  };
  const step = sg.nextStep(state, data);
  ctx.document = { documentElement: { lang } };
  ctx.tx = (k) => packs[lang][k] ?? k;
  return sg.renderModel(step, state, data);
}
test('both dated stay manuals preserve the cited passage, including the continuation', () => {
  const date = '2026-12-04';
  const current = load('data/manual-reader/catalog.json').sources.s;
  assert.equal(current.date, date);
  const november = read(bundle.sources[manual].text);
  const december = read(current.crosscheck_text);
  const excerpt = (text) =>
    text
      .slice(
        text.indexOf('학사일정을 고려한 체류기간 부여'),
        text.indexOf('유학활동 종료자 등 체류기간 연장 특례 상한'),
      )
      .replace(/\s/g, '');
  const passage = excerpt(november);
  assert.match(passage, /연구유학생은2년을초과하여체류할수없음/);
  assert.equal(excerpt(december), passage);
  const pdf = pages
    .slice(41, 43)
    .map((p) => p.text)
    .join('')
    .replace(/-\s*42\s*-/, '')
    .replace(/\s/g, '');
  assert.ok(pdf.includes(passage));
  assert.ok(pages[41].text.includes('학사일정을 고려한 체류기간 부여'));
  assert.ok(pages[42].text.includes('야간'));
  assert.ok(pages[43].text.includes('수료증명서'));
});
test('all eight courses select the applicable group, preserving the common rule, conditions and review state', () => {
  const original = bundle.guidance.find((r) => r.target === 'D-2' && r.procedure === 'extension');
  assert.equal(original.source.review_state, 'needs_review');
  for (const [locale, pack] of Object.entries(packs)) {
    const family = answer('D-2 연장', locale);
    assert.match(family.html, /class="sg-course-list"/);
    for (const key of ['studyDegreePeriod', 'studyResearchPeriod', 'studyVisitPeriod'])
      assert.ok(family.html.includes(pack[key]), locale + ' ' + key);
    for (let i = 1; i <= 8; i++) {
      const out = answer('D-2-' + i + ' 연장', locale);
      const key =
        i === 5 ? 'studyResearchPeriod' : [6, 8].includes(i) ? 'studyVisitPeriod' : 'studyDegreePeriod';
      assert.ok(out.html.includes('<strong>' + pack[key] + '</strong>'), locale + ' D-2-' + i);
      assert.ok(!out.html.includes('class="sg-course-list"'));
      assert.ok(out.html.includes(pack.studyLeaveLimits));
      assert.ok(out.html.includes(pack.manualNeedsReview));
      assert.ok(out.html.includes('data-sg-page="42"'));
      assert.ok(out.html.includes('data-sg-page="44"'));
      assert.ok(out.html.includes(bundle.sources[manual].pdf + '#page=42'));
      assert.ok(out.html.includes(original['summary_' + out.model.lang]));
      assert.equal(out.model.docCounts.required, 6);
      assert.equal(out.model.docCounts.conditional, 1);
      assert.equal(out.model.entry.source.review_state, original.source.review_state);
    }
  }
});
test('different procedures, other courses and stale or missing evidence do not receive this rule', () => {
  for (const query of [
    'D-2-1 사증발급',
    'D-2-1 외국인등록',
    'D-4-1 연장',
    'D-2-9 연장',
    '교환학생 연장',
    'D-2-8 시간제취업',
  ]) {
    assert.ok(!answer(query).html.includes('sg-study'), query);
  }
  for (const field of ['date', 'manual', 'chapter', 'pdf_page', 'file', 'review_state']) {
    const altered = structuredClone(bundle);
    const entry = altered.guidance.find((r) => r.target === 'D-2' && r.procedure === 'extension');
    entry.source[field] = field === 'pdf_page' ? 43 : 'mismatch';
    const out = answer('D-2-2 연장', 'ko', altered);
    assert.ok(!out.html.includes('sg-study'));
    assert.ok(out.html.includes(entry.summary_ko));
  }
});
