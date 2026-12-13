import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { loadCivic } from './build_landing_shell.mjs';
const require = createRequire(import.meta.url);
const router = require('../assets/js/search-router.js');
const civic = loadCivic();
for (const query of [
  'F-6 연장', 'F-6 연장 서류가 뭐예요?', '외국인등록', '주소 변경 신고',
  'D-2에서 D-10 변경', 'D-2 체류기간 연장 수수료와 서류',
  'E-7 workplace change documents', 'How do I extend my F-6 visa?',
  '여권을 재발급했는데 변경 신고 서류가 뭐예요?',
  'F-6 extension documents before visiting the office',
]) assert.equal(router.assessComplexity(query).complex, false, query);
for (const query of [
  'F-6 연장 심사 중인데 출국했다가 돌아와도 되나요?',
  'D-2 만료 전에 D-10으로 자격 변경하면서 아르바이트도 계속할 수 있나요?',
  'F-2와 F-6 중 어느 비자가 더 유리한지 비교해 주세요',
  'My visa expires next week but I need to travel and return to Korea.',
  'Can I change my status while I change my employer?',
]) assert.equal(router.assessComplexity(query).complex, true, query);
for (let i = 0; i < 100; i++) {
  const ids = civic.selectExamples(Math.random, null);
  assert.equal(new Set(ids).size, 4);
  assert(ids.every(id => civic.examplePool[id]?.length === 2));
  const previous = civic.selectExamples(() => 0.5, null);
  const next = civic.selectExamples(() => 0.5, previous);
  assert.notEqual(previous.slice().sort().join(','), next.slice().sort().join(','));
}
// Mount the actual home controller, then use its controls as a user would.
const dom = new JSDOM('<!doctype html><html lang="ko"><body class="landing"><header id="hero"></header><input id="q"><main id="mainContent"></main></body></html>', { url: 'https://visable.test/', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
w.matchMedia = () => ({ matches: false, addEventListener() {} });
w.HTMLElement.prototype.scrollIntoView = function () {};
w.fetch = async () => ({ ok: true, json: async () => ({ sources: [], entries: [] }) });
w.eval(readFileSync(new URL('../assets/js/civic-search.js', import.meta.url), 'utf8'));
const doc = w.document;
// JSDOM runs just the civic controller here, not the ES entry. Exercise the
// missing-dependency path before providing the same exported readiness hook.
doc.dispatchEvent(new w.Event('DOMContentLoaded'));
assert.equal(doc.querySelector('#civicLanding'),null,'no partially usable search when main cannot boot');
assert.match(readFileSync(new URL('../src/boot.js',import.meta.url),'utf8'),/export \{ onDomReady \}/);
w.Visable = {boot:{onDomReady(){}}};
doc.dispatchEvent(new w.Event('DOMContentLoaded'));
assert.equal(doc.querySelectorAll('.cs-service').length, 17);
// The full catalogue starts collapsed: the search field and the core tools own the first screen.
const directory = doc.querySelector('.cs-directory');
assert.equal(directory.open, false, 'the full tools directory is collapsed on a fresh visit');
assert.equal(directory.tagName, 'DETAILS');
assert.equal(doc.querySelector('.cs-nav [data-cs-open-tools]'), null, 'the top nav must not replace the theme button with an all-tools link');
assert.equal(doc.querySelectorAll('.cs-nav .cs-theme-toggle[data-vt-open][aria-controls="vtCivicPop"]').length, 1, 'the home header keeps the brightness control in the original position');
const langControl = doc.querySelector('.cs-nav .cs-lang-home');
assert.equal(langControl.nextElementSibling.classList.contains('cs-theme-toggle'), true, 'theme control follows language immediately');
// The native directory summary owns expansion; a direct deep link may expand it.
directory.open = true; directory.dispatchEvent(new w.Event('toggle'));
assert.equal(w.VisableCivicSearch.directory.isOpen(), true);
directory.open = false; directory.dispatchEvent(new w.Event('toggle'));
assert.equal(directory.open, false);
// Filters work inside the expanded catalogue.
directory.open = true;
assert(doc.querySelector('.cs-directory').compareDocumentPosition(doc.querySelector('.cs-footer')) & w.Node.DOCUMENT_POSITION_FOLLOWING);
const filter = doc.querySelector('[data-cs-tool-filter]');
filter.value = '병원'; filter.dispatchEvent(new w.Event('input'));
assert.deepEqual([...doc.querySelectorAll('.cs-service')].filter(x => !x.hidden).map(x => x.textContent.trim()), ['법무부지정 병원법무부 지정 의료기관과 위치를 확인해요.']);
filter.value = '없는 도구'; filter.dispatchEvent(new w.Event('input'));
assert.equal(doc.querySelector('.cs-tool-empty').hidden, false);
filter.value = ''; filter.dispatchEvent(new w.Event('input'));
doc.querySelector('[data-cs-tool-group="stay"]').click();
assert([...doc.querySelectorAll('.cs-service')].filter(x => !x.hidden).every(x => x.dataset.serviceGroup === 'stay'));
assert.equal(doc.querySelector('[data-cs-tool-group="stay"]').getAttribute('aria-pressed'), 'true');
doc.querySelector('[data-cs-tool-group="all"]').click();
assert.equal([...doc.querySelectorAll('.cs-service')].filter(x => !x.hidden).length, 17);
assert.equal(doc.querySelector('.cs-result-count').textContent, '17개 도구');
filter.value = 'appointment'; filter.dispatchEvent(new w.Event('input'));
assert.equal([...doc.querySelectorAll('.cs-service')].filter(x => !x.hidden).length, 1, 'English synonyms should find the reservation helper');
filter.value = '체류기간연장'; filter.dispatchEvent(new w.Event('input'));
assert([...doc.querySelectorAll('.cs-service')].some(x => !x.hidden), 'normalized Korean search should match unspaced terms');
// Every typed word must match (any order); multi-word queries used to return nothing.
const names = () => [...doc.querySelectorAll('.cs-service')].filter(x => !x.hidden).map(x => x.querySelector('strong').textContent);
filter.value = '취업 서류'; filter.dispatchEvent(new w.Event('input'));
assert.deepEqual(names(), ['E-7 취업비자 길잡이'], 'multi-word Korean query');
filter.value = 'work visa'; filter.dispatchEvent(new w.Event('input'));
assert.deepEqual(names(), ['E-7 취업비자 길잡이'], 'multi-word English query');
filter.value = '서류 취업'; filter.dispatchEvent(new w.Event('input'));
assert.deepEqual(names(), ['E-7 취업비자 길잡이'], 'word order does not matter');
filter.value = '외국인등록증'; filter.dispatchEvent(new w.Event('input'));
assert(names().includes('신청서 작성') && names().includes('내게 필요한 서류'), 'residence card finds the form and checklist tools');
// The empty state offers a way out instead of a dead end.
filter.value = '없는 도구'; filter.dispatchEvent(new w.Event('input'));
assert.equal(doc.querySelector('.cs-tool-empty').hidden, false);
assert.equal(doc.querySelector('.cs-tool-empty a[href="ai.html"]').textContent.trim(), 'Waymaker에게 물어보기');
doc.querySelector('[data-cs-tool-reset]').click();
assert.equal(filter.value, '');
assert.equal(doc.querySelector('.cs-tool-empty').hidden, true);
assert.equal(names().length, 17, 'reset restores every tool');
// Enter opens a single match; with several matches it moves focus to the first.
let opened = '';
doc.querySelector('.cs-service[href="e7-guide.html"]').addEventListener('click', (e) => { e.preventDefault(); opened = 'e7'; });
filter.value = 'e-7 취업'; filter.dispatchEvent(new w.Event('input'));
filter.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
assert.equal(opened, 'e7', 'Enter activates the only matching tool');
// Open state, words and group survive a re-render (Back navigation / language change).
filter.value = '병원'; filter.dispatchEvent(new w.Event('input'));
const saved = JSON.parse(w.sessionStorage.getItem('visable.tools-directory'));
assert.equal(saved.q, '병원');
filter.value = ''; filter.dispatchEvent(new w.Event('input'));
w.document.dispatchEvent(new w.Event('paradiso:landing-reset'));
assert.equal(w.sessionStorage.getItem('visable.tools-directory') === null || JSON.parse(w.sessionStorage.getItem('visable.tools-directory')).q === '', true, 'a landing reset does not restore an old query');
w.document.dispatchEvent(new w.Event('paradiso:landing-reset'));
assert.equal(doc.querySelector('.cs-directory').open, false, 'a landing reset re-renders the directory collapsed');
w.location.hash = '#csTools';
w.dispatchEvent(new w.Event('hashchange'));
assert.equal(doc.querySelector('.cs-directory').open, true, 'navigating to #csTools expands the directory');
assert.equal(doc.querySelector('.cs-nav [data-cs-open-tools]'), null);
w.document.dispatchEvent(new w.Event('paradiso:landing-reset'));
assert.equal(doc.querySelector('.cs-directory').open, true, 'cross-page catalogue deep links must expand the directory');
// A language re-render keeps an intentional expansion.
w.location.hash = '';
w.document.dispatchEvent(new w.Event('paradiso:landing-reset'));
assert.equal(doc.querySelector('.cs-directory').open, false);
doc.querySelector('.cs-directory').open = true;
w.document.documentElement.lang = 'en';
w.dispatchEvent(new w.Event('paradiso-language-applied'));
assert.equal(doc.querySelector('.cs-directory').open, true, 'a language change must not cancel an intentional expansion');
assert.equal(doc.querySelector('.cs-nav [data-cs-open-tools]'), null);
w.document.documentElement.lang = 'ko';
w.dispatchEvent(new w.Event('paradiso-language-applied'));
assert.equal(new Set([...doc.querySelectorAll('.cs-examples button')].map(x => x.dataset.csQuery)).size, 4);
dom.window.close();

// Regression: response headers arrive, but its body never completes. The
// request deadline must still abort it rather than leave the spinner forever.
const src = readFileSync(new URL('./enforcement-ui.mjs', import.meta.url), 'utf8');
const start = src.indexOf('async function request('), end = src.indexOf('\nfunction detectLocale', start);
const request = new Function('fetch', 'AbortController', 'setTimeout', 'clearTimeout', 'apiBase', src.slice(start, end) + '; return request;')(
  async (_url, options) => ({ ok: true, headers: { get: () => 'application/json' }, json: () => new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(new DOMException('timeout', 'AbortError')))) }),
  AbortController, setTimeout, clearTimeout, '',
);
await assert.rejects(request('/api/enforcement/analyze', {}, { timeoutMs: 15 }), /분석 시간이 길어져/);
const { analyzeBaselineCase } = require('../lib/enforcement-grounded-ai.js');
assert.throws(() => analyzeBaselineCase(null));
const baseline = analyzeBaselineCase({ schemaVersion: '1', statusOfStay: 'D-2', violationCode: 'STATUS_OUTSIDE_ACTIVITY_ART20', durationDays: 30, authorizationObtained: false, assessmentDate: '2026-10-21', priorViolations: 0 });
assert.equal(baseline.legalBaseline.status, 'MISSING_FACTS');
assert.equal(baseline.lawGrounding.status, 'UNAVAILABLE');
console.log('Search/tools reliability passed: simple vs complex questions, refresh selection, mounted catalogue filters, empty/reset states, body timeout and baseline fallback.');

// Exercise the entire shipped enforcement controller, not just its helpers.
const enforcementDom = new JSDOM(readFileSync(new URL('../enforcement.html', import.meta.url), 'utf8'), { url: 'https://visable.test/enforcement.html', runScripts: 'outside-only', pretendToBeVisual: true });
const ew = enforcementDom.window;
ew.HTMLElement.prototype.scrollIntoView = function () {};
const { extractStructuredCaseV2 } = require('../lib/enforcement-grounded-ai.js');
let analyzeCalls = 0;
const attempts = [];
// Use both real scripts that run before the controller on enforcement.html.
// A missing privacy guard must block a submission, not silently simulate consent.
for (const file of ['identifier-guard', 'enforcement-copy']) {
  ew.eval(readFileSync(new URL(`../assets/js/${file}.js`, import.meta.url), 'utf8'));
}
assert.equal(typeof ew.VisableHasIdentifier, 'function');
ew.fetch = async (url, options) => {
  const body = JSON.parse(options.body);
  const result = url.endsWith('/extract') ? { case: extractStructuredCaseV2(body.text, body.assessmentDate) } : analyzeBaselineCase(body.caseData);
  if (url.endsWith('/analyze')) {
    analyzeCalls++;
    attempts.push({ baseline: body.baselineOnly, predict: body.includePrediction, raw: Object.hasOwn(body, 'text') });
  }
  return { ok: true, headers: { get: () => 'application/json' }, json: async () => result };
};
ew.eval(src);
const ed = ew.document;
ed.querySelector('[data-example]').click();
// Use an unambiguous legal duration so an AI-only outage should offer retry.
ed.querySelector('#case-text').value = 'D-2 유학생이 음식점에서 허가 없이 18일 일했습니다. 처음 위반입니다.';
ed.querySelector('#case-form').dispatchEvent(new ew.Event('submit', { bubbles: true, cancelable: true }));
await new Promise(resolve => setTimeout(resolve, 20));
assert.equal(ed.body.dataset.enforcementStep, '2');
ed.querySelector('#confirm-form').dispatchEvent(new ew.Event('submit', { bubbles: true, cancelable: true }));
await new Promise(resolve => setTimeout(resolve, 30));
assert.equal(ed.body.dataset.enforcementStep, '3');
assert.equal(analyzeCalls, 1, 'confirmation alone must only get the legal baseline');
assert.deepEqual(attempts, [{ baseline: true, predict: undefined, raw: false }]);
const optIn = ed.querySelector('#predict-once');
assert(optIn && !optIn.disabled);
assert.equal(optIn.textContent.trim(), '동의하고 한 번만 요청');
optIn.click();
await new Promise(resolve => setTimeout(resolve, 30));
assert.equal(analyzeCalls, 2, 'return baseline, then attempt enrichment on explicit consent');
assert(ed.querySelector('#result-root').textContent.includes('법령 기준'));
assert(!ed.querySelector('#result-root .analysis-loading'), 'spinner must be replaced by results');
assert.equal(ed.querySelector('#result-root').getAttribute('aria-busy'), 'false');
const retry = [...ed.querySelectorAll('#result-root button')].find(b => b.textContent === '동의하고 다시 요청');
assert(retry && !retry.disabled);
retry.click();
await new Promise(resolve => setTimeout(resolve, 30));
assert.equal(analyzeCalls, 3, 'a new opt-in must request exactly one uncached prediction');
const retryAgain = ed.querySelector('#predict-once');
assert(retryAgain && !retryAgain.disabled);
assert.equal(retryAgain.textContent.trim(), '동의하고 다시 요청');
retryAgain.click();
await new Promise(resolve => setTimeout(resolve, 30));
assert.equal(analyzeCalls, 4, 'unavailable predictions must not be cached');
assert.deepEqual(attempts.slice(1), Array(3).fill({ baseline: false, predict: true, raw: false }));
assert(ed.querySelector('#result-root').textContent.includes('법령 기준'));
assert.equal(ed.querySelector('#result-root').getAttribute('aria-busy'), 'false');
enforcementDom.window.close();
console.log('Full enforcement controller passed: input, confirmation, baseline, enrichment failure, enabled retry.');

const { classifyProviderError } = require('../lib/enforcement-grounded-ai.js');
assert.equal(classifyProviderError(404, 'No endpoints found matching your data policy (Free model publication).'), 'provider_data_policy');
assert.equal(classifyProviderError(429, 'free-models-per-day exceeded'), 'provider_rate_limit');
assert.equal(classifyProviderError(404, 'No endpoints found for this model'), 'no_compatible_endpoint');

// A provider's 429 must not disable unrelated free providers. Only the shared
// account bucket or its data policy can justify skipping the remaining ids.
const groundedSource = readFileSync(new URL('../lib/enforcement-grounded-ai.js', import.meta.url), 'utf8');
const libRequire = createRequire(new URL('../lib/enforcement-grounded-ai.js', import.meta.url));
async function checkProviderFailover(message, expectedAttempts, expectedOk) {
  let attempts = 0;
  const invoke = new Function('require','process','fetch','AbortController','setTimeout','clearTimeout','module','console',groundedSource + '\nreturn callOpenRouter;')(
    libRequire,
    { env: { OPENROUTER_API_KEY: 'synthetic-test-key', ENFORCEMENT_OPENROUTER_MODEL: 'test/first:free', ENFORCEMENT_OPENROUTER_MODEL_CANDIDATES: 'test/second:free' } },
    async () => ++attempts === 1
      ? { ok: false, status: 429, json: async () => ({ error: { message: 'Provider returned error', metadata: { raw: message } } }) }
      : { ok: true, json: async () => ({ choices: [{ message: { content: '{"ok":true}' } }] }) },
    AbortController,setTimeout,clearTimeout,{ exports: {} },{ warn() {} },
  );
  const result = await invoke([{ role: 'user', content: 'synthetic probe' }]);
  assert.equal(attempts, expectedAttempts); assert.equal(result.ok, expectedOk);
}
await checkProviderFailover('provider rate limit exceeded', 2, true);
await checkProviderFailover('free-models-per-day quota exceeded', 1, false);
console.log('Provider failover passed: upstream 429 retries another model; shared quota stops.');
