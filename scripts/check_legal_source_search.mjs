#!/usr/bin/env node
/**
 * check_legal_source_search.mjs — offline validation of the Waymaker
 * "Waymaker 리걸 리서치 / Waymaker Legal Research" module (assets/js/legal-source-search.js).
 *
 * Loads the module's REAL pure functions (no jsdom needed) and asserts:
 *  - HTML escaping + official-source-URL allow-listing (no XSS injection vector);
 *  - law/precedent card builders escape all upstream fields and only emit a
 *    link for a valid law.go.kr URL (else a "check official text" hint);
 *  - the response→state classifier maps ok/empty/missing-key/error correctly;
 *  - KO/EN string-pack parity + the exact required labels & disclaimers;
 *  - the quick chips and panel skeleton (tabs / input / chips) are present;
 *  - no forbidden dummy / fake-professional strings in the module.
 *
 * Run: node scripts/check_legal_source_search.mjs
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);

let failures = 0, checks = 0;
function ok(cond, label, extra) {
  checks++;
  if (cond) console.log(`  PASS  ${label}`);
  else { failures++; console.log(`  FAIL  ${label}${extra ? ' — ' + extra : ''}`); }
}
function section(t) { console.log(`\n== ${t}`); }

global.currentLanguage = 'ko';
require('../assets/js/legal-source-search.js');
const L = globalThis.ParadisoLegalSearch;

section('module surface');
ok(L && typeof L === 'object', 'ParadisoLegalSearch exposed');
for (const fn of ['escapeHtml', 'safeSourceUrl', 'buildLawCardHtml', 'buildPrecedentCardHtml', 'buildResultsHtml', 'classifyResponse', 'panelHtml', 'S']) {
  ok(typeof L[fn] === 'function', `exposes ${fn}()`);
}

section('escaping + URL safety (no injection)');
ok(L.escapeHtml('<script>x</script>') === '&lt;script&gt;x&lt;/script&gt;', 'escapeHtml neutralizes tags');
ok(L.escapeHtml('a&b"c\'d') === 'a&amp;b&quot;c&#39;d', 'escapeHtml handles & " \'');
ok(L.safeSourceUrl('https://www.law.go.kr/법령/출입국관리법') === 'https://www.law.go.kr/법령/출입국관리법', 'allows www.law.go.kr');
ok(L.safeSourceUrl('http://law.go.kr/x') === 'http://law.go.kr/x', 'allows law.go.kr');
ok(L.safeSourceUrl('/DRF/lawService.do?target=prec&ID=123') === 'https://www.law.go.kr/precInfoP.do?precSeq=123', 'converts relative DRF precedent URL to a public page');
ok(L.safeSourceUrl('https://law.go.kr/DRF/lawService.do?target=prec&ID=171615&type=HTML&OC=secret') === 'https://www.law.go.kr/precInfoP.do?precSeq=171615', 'converts absolute legacy URL and discards OC');
ok(L.safeSourceUrl('/DRF/lawService.do?target=prec') === '', 'rejects missing precedent serial');
ok(L.safeSourceUrl('/DRF/lawService.do?target=prec&ID=1&ID=2') === '', 'rejects duplicate precedent serials');
ok(L.safeSourceUrl('/DRF/lawService.do?target=prec&ID=2013구합13617') === '', 'rejects case number in serial field');
ok(L.safeSourceUrl('/DRF/lawService.do?target=prec&target=law&ID=1') === '', 'rejects ambiguous target');
const legacyPrec = L.buildPrecedentCardHtml({title: '강제퇴거명령 및 보호명령취소', sourceUrl: 'https://www.law.go.kr/DRF/lawService.do?target=prec&ID=171615&type=HTML'}, 'ko');
ok(legacyPrec.includes('href="https://www.law.go.kr/precInfoP.do?precSeq=171615"') && !legacyPrec.includes('/DRF/'), 'precedent card renders the verified public link');
ok(L.safeSourceUrl('javascript:alert(1)') === '', 'rejects javascript: URL');
ok(L.safeSourceUrl('data:text/html,x') === '', 'rejects data: URL');
ok(L.safeSourceUrl('https://evil.com/x') === '', 'rejects non-law.go.kr host');
ok(L.safeSourceUrl('https://law.go.kr.evil.com/x') === '', 'rejects look-alike host law.go.kr.evil.com');
ok(L.safeSourceUrl('https://evillaw.go.kr/x') === '', 'rejects look-alike host evillaw.go.kr');
ok(L.safeSourceUrl('//evil.com/x') === '', 'rejects protocol-relative external URL');
ok(L.safeSourceUrl('/DRF/../lawService.do?target=prec') === '', 'rejects relative path traversal');
ok(L.safeSourceUrl('https://law.go.kr/%2e%2e/x') === '', 'rejects encoded path traversal');
ok(L.safeSourceUrl('https://law.go.kr/x\njavascript:alert(1)') === '', 'rejects control characters');
ok(L.safeSourceUrl('') === '', 'empty URL → empty');

section('law card builder');
const malicious = { title: '<img src=x onerror=alert(1)>', snippet: '<b>boom</b>', sourceUrl: 'https://www.law.go.kr/법령/x', type: '법률', articleNo: '제10조', promulgationDate: '20240101' };
const lawHtml = L.buildLawCardHtml(malicious, 'ko');
ok(lawHtml.indexOf('<img src=x') === -1, 'law card does NOT contain raw <img');
ok(lawHtml.indexOf('&lt;img') !== -1, 'law card escapes the malicious title');
ok(lawHtml.indexOf('<b>boom</b>') === -1 && lawHtml.indexOf('&lt;b&gt;boom') !== -1, 'law card escapes the snippet');
ok(/href="https:\/\/www\.law\.go\.kr\/[^"]*"/.test(lawHtml) && lawHtml.indexOf('rel="noopener noreferrer"') !== -1, 'law card renders a safe official-source link');
const lawNoLink = L.buildLawCardHtml({ title: 'x', sourceUrl: 'javascript:alert(1)' }, 'ko');
ok(lawNoLink.indexOf('<a ') === -1 && lawNoLink.indexOf('lss-needsrc') !== -1, 'law card with unsafe URL shows no link, shows check-official hint');

section('precedent card builder');
const precHtml = L.buildPrecedentCardHtml({ title: '<script>', court: '대법원', caseNumber: '2020두1', decisionDate: '20210115', summary: 'x', sourceUrl: 'https://www.law.go.kr/precInfoP.do?precSeq=9' }, 'ko');
ok(precHtml.indexOf('<script>') === -1 && precHtml.indexOf('&lt;script&gt;') !== -1, 'precedent card escapes title');
ok(precHtml.indexOf('lss-prec-flag') !== -1 && precHtml.indexOf('원문 확인 필요') !== -1, 'precedent card shows "원문 확인 필요"');
ok(precHtml.indexOf('대법원') !== -1 && precHtml.indexOf('2020두1') !== -1, 'precedent card shows court + case number');

section('results state machine');
ok(L.buildResultsHtml('idle', 'laws', [], 'ko').indexOf(L.S('idleTitle', 'ko')) !== -1, 'idle state renders');
ok(L.buildResultsHtml('loading', 'precedents', [], 'ko').indexOf('lss-spinner') !== -1, 'loading state renders spinner');
ok(L.buildResultsHtml('loading', 'precedents', [], 'ko').indexOf(L.S('loadingPrec', 'ko')) !== -1, 'loading precedent label');
ok(L.buildResultsHtml('missing-key', 'laws', [], 'ko').indexOf('법령 API 미설정') !== -1, 'legacy missing-key maps to the not-configured state');
ok(L.buildResultsHtml('error', 'laws', [], 'ko').indexOf('검색에 실패했습니다') !== -1, 'error state renders');
ok(L.buildResultsHtml('empty', 'laws', [], 'ko').indexOf('법령 검색 결과 없음') !== -1, 'empty laws → no-result state');
ok(L.buildResultsHtml('empty', 'precedents', [], 'ko').indexOf('판례 없음') !== -1, 'empty precedents → no-precedent state');
ok(L.buildResultsHtml('results', 'laws', [], 'ko').indexOf('법령 검색 결과 없음') !== -1, 'results with no data falls back to no-result');
ok(L.buildResultsHtml('results', 'laws', [{ title: '출입국관리법', sourceUrl: 'https://www.law.go.kr/법령/x' }], 'ko').indexOf('lss-results') !== -1, 'results state renders cards');

section('UX-07 failure states (node 438:37)');
// Every failure state must offer at least one action the reader can take.
for (const [name, spec] of Object.entries(L.FAILURE_STATES)) {
  const html = L.failureStateHtml(name, 'ko');
  ok(html.indexOf('data-lss-state="' + name + '"') !== -1, `${name} carries its state name`);
  ok(html.indexOf('data-lss-recover="' + spec.act + '"') !== -1, `${name} offers a recovery action`);
  ok(html.indexOf('lss-state-title') !== -1 && html.indexOf('lss-state-body') !== -1,
    `${name} states both what happened and what it means`);
  const en = L.failureStateHtml(name, 'en');
  ok(en.indexOf('lss-state-cta') !== -1, `${name} has an English recovery label`);
}
ok(Object.keys(L.FAILURE_STATES).length === 7, 'all seven design failure states exist');
// Distinct causes must not collapse into one state.
const distinct = new Set(Object.values(L.FAILURE_STATES).map((s) => s.act));
ok(distinct.size === 7, 'each failure state has its own recovery action');

section('UX-07 Legal / Progress (node 435:8)');
{
  const ko = L.buildResearchProgressHtml({ lang: 'ko', includePrecedents: true, elapsedMs: 0 });
  ok((ko.match(/lss-prog-step/g) || []).length === 6, 'six steps rendered');
  ok(L.RESEARCH_STEPS.length === 6, 'six steps defined');
  // The endpoint has no progress stream, so the client cannot know what a step
  // found while it is running. Claiming otherwise would invent findings.
  ok(!/찾았어요|건을 찾/.test(ko), 'progress must not claim per-step findings');
  ok(!/✓/.test(ko), 'progress must not mark steps complete');
  ok(ko.includes('예정'), 'steps are labelled as planned');
  ok(ko.includes('마지막 단계에서'), 'states that citations are verified at the end');

  // The skipped step IS real — it comes from the client's own option.
  const skipped = L.buildResearchProgressHtml({ lang: 'ko', includePrecedents: false, elapsedMs: 0 });
  ok(skipped.includes('data-lss-step-skipped="1"'), 'precedent step marked skipped when the option is off');
  ok(skipped.includes('건너뜀'), 'skipped step labelled');
  ok(skipped.includes('판례 포함'), 'skipped step explains how to turn it back on');
  ok(!ko.includes('data-lss-step-skipped'), 'nothing is skipped when precedents are included');

  // Elapsed time is measured, so it is shown.
  ok(/경과 12초/.test(L.buildResearchProgressHtml({ lang: 'ko', includePrecedents: true, elapsedMs: 12400 })),
    'elapsed seconds rendered from the measured value');
  const en = L.buildResearchProgressHtml({ lang: 'en', includePrecedents: false, elapsedMs: 0 });
  ok(en.includes('Skipped') && en.includes('Planned'), 'EN progress labels present');
  ok((en.match(/lss-prog-step/g) || []).length === 6, 'EN renders six steps too');
}

section('UX-07 progress — live step records');
{
  // Step names must line up with the backend's LEGAL_RESEARCH_STEPS, since the
  // stream keys its records by them.
  ok(JSON.stringify(L.RESEARCH_STEP_NAMES) ===
     JSON.stringify(['issues', 'manuals', 'laws', 'precedents', 'citations', 'memo']),
    'step names match the backend pipeline order');

  // A step with no record yet is "waiting" — never "0 found", which would
  // claim a completed empty search that has not happened.
  ok(L.progressStepNote(null, 'ko') === '대기 중', 'no record reads as waiting');
  ok(L.progressStepNote({ status: 'done', foundCount: 0 }, 'ko') === '해당 없음',
    'a completed empty stage reads as none-found');
  ok(L.progressStepNote(null, 'ko') !== L.progressStepNote({ status: 'done', foundCount: 0 }, 'ko'),
    'waiting and none-found must not read the same');

  // "could not look" vs "looked and found none" stay distinct.
  const unavailable = L.progressStepNote({ status: 'unavailable' }, 'ko');
  const zero = L.progressStepNote({ status: 'done', foundCount: 0 }, 'ko');
  const skipped = L.progressStepNote({ status: 'skipped' }, 'ko');
  ok(unavailable !== zero, 'unavailable must not read as none-found');
  ok(skipped !== zero, 'skipped must not read as none-found');
  ok(skipped !== unavailable, 'skipped must not read as unavailable');

  ok(L.progressStepNote({ status: 'done', foundCount: 3 }, 'ko').includes('3'),
    'a real count is shown');

  // Without the stream the component stays a plan: no ticks, no counts.
  const planned = L.buildResearchProgressHtml({ lang: 'ko', includePrecedents: true, elapsedMs: 0 });
  ok(planned.includes('예정'), 'planned mode labels steps as planned');
  ok(!planned.includes('✓'), 'planned mode never ticks a step');
  ok(!/\d+건 찾음/.test(planned), 'planned mode never claims a count');

  // With the stream it reports what actually happened.
  const live = L.buildResearchProgressHtml({
    lang: 'ko', streaming: true, elapsedMs: 11000,
    steps: {
      issues: { status: 'done', foundCount: 3 },
      manuals: { status: 'done', foundCount: 1 },
      laws: { status: 'done', foundCount: 2 }
    }
  });
  ok(live.includes('3건 찾음'), 'live mode shows the reported count');
  ok(live.includes('✓'), 'a delivered step is ticked');
  ok(live.includes('대기 중'), 'steps with no record yet still read as waiting');
  ok(live.includes('data-lss-step-status="done"'), 'the raw status is carried on the element');
  ok(!live.includes('완료 후에 함께'), 'the "results shown after the run" caveat drops once live');

  // A skipped precedent step reported by the stream stays skipped.
  const skippedLive = L.buildResearchProgressHtml({
    lang: 'ko', streaming: true, elapsedMs: 0,
    steps: { precedents: { status: 'skipped', foundCount: 0 } }
  });
  ok(skippedLive.includes('data-lss-step-skipped="1"'), 'stream-reported skip is marked');
}

section('failure reason mapping');
ok(L.failureStateForReason('not_configured') === 'not-configured', 'not_configured → not-configured');
ok(L.failureStateForReason('law_api_not_configured') === 'not-configured', 'law_api_not_configured → not-configured');
ok(L.failureStateForReason('law_api_timeout') === 'timeout', 'law_api_timeout → timeout');
ok(L.failureStateForReason('law_api_no_results', 'laws') === 'no-result', 'no results (laws) → no-result');
ok(L.failureStateForReason('law_api_no_results', 'precedents') === 'no-precedent', 'no results (precedents) → no-precedent');
// An unrecognised reason must NOT be guessed into a specific state — telling a
// user their query "found nothing" when the cause was a 403 misstates coverage.
ok(L.failureStateForReason('law_api_http_error') === '', 'http error is not reported as "no result"');
ok(L.failureStateForReason('law_api_parse_error') === '', 'parse error is not reported as "no result"');
ok(L.failureStateForReason('') === '', 'empty reason maps to nothing');

section('response classifier');
ok(L.classifyResponse({ ok: true, results: [1, 2] }).state === 'results', 'ok + results → results');
ok(L.classifyResponse({ ok: true, results: [] }, 'laws').state === 'no-result', 'ok + no laws → no-result');
ok(L.classifyResponse({ ok: true, results: [] }, 'precedents').state === 'no-precedent', 'ok + no precedents → no-precedent');
ok(L.classifyResponse({ ok: false, error: 'LAW_API_OC is not configured' }).state === 'not-configured', 'not-configured error → not-configured');
ok(L.classifyResponse({ ok: false, reason: 'not_configured' }).state === 'not-configured', 'not_configured reason → not-configured');
ok(L.classifyResponse({ ok: false, reason: 'law_api_timeout' }).state === 'timeout', 'timeout reason → timeout state');
ok(L.classifyResponse({ ok: false, error: 'search_failed' }).state === 'error', 'other failure → error');
ok(L.classifyResponse(null).state === 'error', 'null → error');

section('research notices sit above results, never replace them');
const okResult = { ok: true, synthesisStatus: 'deterministic', directEvidenceCount: 2 };
ok(L.researchNoticeHtml(okResult, 'ko') === '', 'a clean result shows no notice');
ok(L.researchNoticeHtml({ ...okResult, citationVerification: { failureCount: 1 } }, 'ko')
  .indexOf('citation-failed') !== -1, 'an unverified citation raises a notice');
ok(L.researchNoticeHtml({ ...okResult, directEvidenceCount: 0 }, 'ko')
  .indexOf('no-direct-manual') !== -1, 'no direct manual authority raises a notice');
ok(L.researchNoticeHtml({ ...okResult, synthesisStatus: 'failed' }, 'ko')
  .indexOf('ai-failed') !== -1, 'a failed summary raises a notice');
ok(L.researchNoticeHtml({ ok: false }, 'ko') === '', 'a failed request produces no inline notice');

section('i18n parity + required labels');
const koKeys = Object.keys(L.STR_KO).sort();
const enKeys = Object.keys(L.STR_EN).sort();
ok(JSON.stringify(koKeys) === JSON.stringify(enKeys), 'KO and EN packs have identical key sets',
  `missing in EN: ${koKeys.filter(k => !enKeys.includes(k))}; missing in KO: ${enKeys.filter(k => !koKeys.includes(k))}`);
const required = {
  title: ['Waymaker 리걸 리서치', 'Waymaker Legal Research'],
  tabLaws: ['법령', 'Laws'],
  tabPrec: ['판례', 'Precedents'],
  inputPlaceholder: ['검색어 입력', 'Enter a search term'],
  searchBtn: ['검색', 'Search'],
  viewSource: ['공식 원문 보기', 'View official source'],
  checkOfficial: ['원문 확인 필요', 'Check official text'],
  stNoResultTitle: ['법령 검색 결과 없음', 'No matching statute found'],
  stNotConfiguredTitle: ['법령 API 미설정', 'Legal API not configured'],
  loadingLaws: ['법령 검색 중입니다', 'Searching legal sources'],
  loadingPrec: ['판례 검색 중입니다', 'Searching precedents'],
  errorTitle: ['검색에 실패했습니다', 'Search failed']
};
for (const [key, [ko, en]] of Object.entries(required)) {
  ok(L.STR_KO[key] === ko, `KO label "${key}" = "${ko}"`, `got "${L.STR_KO[key]}"`);
  ok(L.STR_EN[key] === en, `EN label "${key}" = "${en}"`, `got "${L.STR_EN[key]}"`);
}
ok(L.STR_KO.disclaimer.includes('변호사·행정사의 법률 자문을 대체하지 않으며'), 'KO disclaimer present & cautious');
ok(L.STR_EN.disclaimer.includes('does not replace advice from a qualified professional'), 'EN disclaimer present & cautious');

section('quick chips');
ok(Array.isArray(L.CHIPS) && L.CHIPS.length === 10, 'ten quick chips defined');
ok(L.CHIPS.every(c => c.label && c.labelEn && c.query), 'every chip has label + labelEn + query');
for (const need of ['출입국관리법', '체류자격 변경', '체류기간 연장', '재외동포 F-4', '결혼이민 F-6', '유학생 D-2', '난민 G-1', '강제퇴거', '사증발급', '귀화']) {
  ok(L.CHIPS.some(c => c.label === need), `chip present: ${need}`);
}

section('panel skeleton');
const panel = L.panelHtml('ko');
ok(panel.indexOf('role="tablist"') !== -1, 'panel has a tablist');
ok(panel.indexOf('data-lss-tab="laws"') !== -1 && panel.indexOf('data-lss-tab="precedents"') !== -1, 'panel has Laws + Precedents tabs');
ok(panel.indexOf('data-lss-input') !== -1 && panel.indexOf('data-lss-search') !== -1, 'panel has search input + button');
ok(panel.indexOf('lss-disclaimer') !== -1, 'panel shows the disclaimer');
ok((panel.match(/data-lss-chip=/g) || []).length === 10, 'panel renders all 10 chips');
const panelEn = L.panelHtml('en');
ok(panelEn.indexOf('Waymaker Legal Research') !== -1 && panelEn.indexOf('Immigration Act') !== -1, 'EN panel uses English labels + chip glosses');

section('research depth — labels, selector, auto-select');
ok(Array.isArray(L.DEPTHS) && L.DEPTHS.join(',') === 'fast,basic,pro', 'DEPTHS = fast/basic/pro (internal names)');
const depthRequired = {
  depthFast: ['빠른 확인', 'Quick check'], depthBasic: ['기본 리서치', 'Standard research'], depthPro: ['심층 리서치', 'Deep research'],
  researchDepthLabel: ['리서치 깊이', 'Research depth'], tabResearch: ['리걸 리서치', 'Legal Research'],
};
for (const [key, [ko, en]] of Object.entries(depthRequired)) {
  ok(L.STR_KO[key] === ko, `KO label "${key}" = "${ko}"`, `got "${L.STR_KO[key]}"`);
  ok(L.STR_EN[key] === en, `EN label "${key}" = "${en}"`, `got "${L.STR_EN[key]}"`);
}
ok(L.STR_KO.depthFastDesc === '빠른 확인: 핵심 경로와 근거 후보를 짧게 확인합니다.', 'KO fast description exact');
ok(L.STR_KO.depthBasicDesc === '기본 리서치: 공식자료 기반으로 쟁점과 다음 확인사항을 정리합니다.', 'KO basic description exact');
ok(L.STR_KO.depthProDesc === '심층 리서치: 법령·판례·실무자료를 함께 검토해 리서치 메모 형태로 정리합니다.', 'KO pro description exact');
ok(L.STR_EN.depthFastDesc === 'Quick check: Quickly identifies key routes and source candidates.', 'EN fast description exact');
const depthSel = L.buildDepthSelectorHtml('basic', 'ko');
ok((depthSel.match(/data-lss-depth=/g) || []).length === 3, 'depth selector renders 3 options');
ok(depthSel.indexOf('aria-checked="true"') !== -1 && depthSel.indexOf('빠른 확인') !== -1, 'depth selector marks current + shows labels');
ok(L.clientAutoDepth('F-4?') === 'fast', 'auto-depth: short → fast');
ok(L.clientAutoDepth('강제퇴거 다툴 수 있어?') === 'pro', 'auto-depth: keyword → pro');
ok(L.clientAutoDepth('귀화 불허 어떻게 다퉈?') === 'pro', 'auto-depth: 불허 → pro');
ok(L.clientAutoDepth('D-2에서 D-10으로 바꾸려면 서류가 뭐가 필요한가요') === 'basic', 'auto-depth: normal → basic');

section('research result render (deterministic backend envelope)');
const proResult = {
  ok: true, depth: 'pro', depthLabel: '심층 리서치', depthAutoSelected: true, mode: 'memo', locale: 'ko',
  headings: ['리서치 메모', '1. 쟁점', '2. 사실관계에서 중요한 부분', '3. 관련 법령', '4. 관련 판례 또는 판례 검색 결과', '5. 출입국 실무상 확인할 자료', '6. 적용 가능성', '7. 위험 신호', '8. 부족한 사실관계', '9. 다음 확인사항', '10. 출처', '주의'],
  issues: ['강제퇴거명령과 출국명령의 요건·효과 구분'], lawSearchTerms: ['출입국관리법 강제퇴거'], precedentSearchTerms: ['강제퇴거명령 취소'],
  laws: [{ title: '출입국관리법', type: '법률', snippet: '<img src=x onerror=alert(1)>', sourceUrl: 'https://www.law.go.kr/법령/x', strengthLabel: '직접 근거' }],
  precedents: [{ title: '취소', caseNumber: '2020두1', summary: 'y', sourceUrl: 'https://www.law.go.kr/precInfoP.do?precSeq=1', strengthLabel: '관련 근거' }],
  riskFlags: ['입국금지·재입국 제한 가능성'], missingFacts: ['처분서 송달일'], nextChecks: ['1345에 사실관계 확인'],
  limitations: ['이 정리는 검색·구조화 결과이며 법적 결론이 아닙니다.'],
  sourceGroups: [{ group: 'law', label: '법령', cards: [{ title: '출입국관리법', sourceUrl: 'https://www.law.go.kr/법령/x', strengthLabel: '직접 근거' }] }],
  disclaimer: '법령·판례 리서치는 공식 원문 확인을 돕기 위한 정리이며, 변호사·행정사의 법률 자문이나 최종 판단을 대체하지 않습니다.'
};
const proHtml = L.buildResearchHtml(proResult, 'ko');
ok(proHtml.indexOf('심층 리서치') !== -1, 'pro render shows depth label');
ok(proHtml.indexOf('리서치 메모') !== -1, 'pro render shows memo title');
ok(proHtml.indexOf('강제퇴거명령과 출국명령의 요건') !== -1, 'pro render shows issues');
ok(proHtml.indexOf('입국금지') !== -1, 'pro render shows risk flags');
ok(proHtml.indexOf('처분서 송달일') !== -1, 'pro render shows missing facts');
ok(proHtml.indexOf('직접 근거') !== -1, 'pro render shows source-strength label');
ok(proHtml.indexOf('lss-rgroup-title') !== -1, 'pro render groups sources by type');
ok(proHtml.indexOf('<img src=x') === -1 && proHtml.indexOf('&lt;img') !== -1, 'pro render escapes malicious law snippet');
ok(proHtml.indexOf('대체하지 않습니다') !== -1, 'pro render shows disclaimer');
const fastResult = { ok: true, depth: 'fast', depthLabel: '빠른 확인', locale: 'ko', headings: ['빠른 요약', '관련 경로', '확인할 근거', '주의'], issues: ['경로'], lawSearchTerms: ['출입국관리법'], laws: [], precedents: [], riskFlags: [], missingFacts: [], nextChecks: [], limitations: ['x'], disclaimer: 'd' };
const fastHtml = L.buildResearchHtml(fastResult, 'ko');
ok(fastHtml.indexOf('리서치 메모') === -1, 'fast render omits the memo title');
ok(fastHtml.indexOf('위험 신호') === -1, 'fast render omits risk-flag section');
ok(L.buildResearchHtml({ ok: false, error: 'LAW_API_OC is not configured' }, 'ko').indexOf('법령 API 미설정') !== -1, 'research not-configured → not-configured state');
ok(L.buildResearchHtml({ ok: false, error: 'search_failed' }, 'ko').indexOf('검색에 실패했습니다') !== -1, 'research failure → error state');

section('AI synthesis — labels, status badges, synthesis render');
const synthRequired = {
  synthToggle: ['AI 리서치 요약 사용', 'Use AI research synthesis'],
  badgeStandard: ['기본 리서치 결과', 'Standard research result'],
  badgeAI: ['AI 리서치 요약', 'AI research synthesis'],
  badgeFailed: ['AI 요약 검증 실패: 기본 결과 표시', 'AI synthesis validation failed: showing standard result'],
};
for (const [key, [ko, en]] of Object.entries(synthRequired)) {
  ok(L.STR_KO[key] === ko, `KO label "${key}" = "${ko}"`, `got "${L.STR_KO[key]}"`);
  ok(L.STR_EN[key] === en, `EN label "${key}" = "${en}"`, `got "${L.STR_EN[key]}"`);
}
ok(typeof L.buildSynthesisHtml === 'function', 'exposes buildSynthesisHtml()');
// deterministic status → standard badge
ok(L.buildResearchHtml({ ok: true, depth: 'basic', issues: ['x'], laws: [], precedents: [], limitations: ['l'], disclaimer: 'd', synthesisStatus: 'deterministic' }, 'ko').indexOf('기본 리서치 결과') !== -1, 'deterministic status → 기본 리서치 결과 badge');
// validation_failed → failed badge + warning + deterministic content
const vf = L.buildResearchHtml({ ok: true, depth: 'pro', issues: ['쟁점x'], laws: [], precedents: [], riskFlags: ['위험'], missingFacts: ['사실'], limitations: ['l'], disclaimer: 'd', synthesisStatus: 'validation_failed', synthesisWarning: 'AI 요약 검증 실패: 기본 결과 표시' }, 'ko');
ok(vf.indexOf('AI 요약 검증 실패: 기본 결과 표시') !== -1, 'validation_failed shows failed badge + warning');
ok(vf.indexOf('쟁점x') !== -1, 'validation_failed still shows deterministic content');
// llm status → AI synthesis view
const synthResult = {
  ok: true, depth: 'pro', depthLabel: '심층 리서치', synthesisStatus: 'llm',
  laws: [{ title: '출입국관리법', sourceUrl: 'https://www.law.go.kr/법령/x', strengthLabel: '직접 근거' }],
  precedents: [{ title: '취소', caseNumber: '2020두1', sourceUrl: 'https://www.law.go.kr/p', strengthLabel: '관련 근거' }],
  sourceGroups: [{ group: 'law', label: '법령', cards: [{ title: '출입국관리법', sourceUrl: 'https://www.law.go.kr/법령/x' }] }, { group: 'precedent', label: '판례', cards: [{ title: '취소', caseNumber: '2020두1', sourceUrl: 'https://www.law.go.kr/p' }] }],
  synthesisSources: [{ sourceId: 's1', title: '출입국관리법' }, { sourceId: 's2', title: '강제퇴거명령취소' }],
  synthesis: {
    summary: '출처 기반 정리 <img src=x>', issues: ['강제퇴거 쟁점'],
    sourceBackedRules: [{ text: '출입국관리법 관련 근거', sourceIds: ['s1'] }],
    analysis: [{ text: '재량 일탈 여부 검토', sourceIds: ['s2'], confidence: 'medium' }],
    riskFlags: ['재입국 제한'], missingFacts: ['송달일'], nextQuestions: ['질문1'], nextDocuments: ['서류1'],
    limitations: ['참고용'], caution: '최종 판단은 관할기관'
  }
};
const sh = L.buildResearchHtml(synthResult, 'ko');
ok(sh.indexOf('AI 리서치 요약') !== -1, 'llm status → AI 리서치 요약 badge');
ok(sh.indexOf('리서치 메모') !== -1, 'pro synthesis shows memo title');
ok(sh.indexOf('강제퇴거 쟁점') !== -1, 'synthesis issues rendered');
ok(sh.indexOf('출입국관리법 관련 근거') !== -1 && sh.indexOf('[근거: 출입국관리법]') !== -1, 'source-backed rules + basis tags rendered');
ok(sh.indexOf('재량 일탈 여부 검토') !== -1 && sh.indexOf('lss-conf-medium') !== -1, 'analysis + confidence rendered');
ok(sh.indexOf('재입국 제한') !== -1 && sh.indexOf('송달일') !== -1, 'risk flags + missing facts rendered');
ok(sh.indexOf('질문1') !== -1 && sh.indexOf('서류1') !== -1, 'next questions + documents rendered');
ok(sh.indexOf('최종 판단은 관할기관') !== -1, 'synthesis caution rendered');
ok(sh.indexOf('<img src=x') === -1 && sh.indexOf('&lt;img') !== -1, 'synthesis escapes malicious summary');
ok(sh.indexOf('lss-rgroup-title') !== -1, 'synthesis still shows source cards (always)');

section('i18n UX/i18n keys — positioning, examples, options, source-language, sections');
const uxRequired = {
  positioning: ['공식 법령·판례·출입국 자료를 바탕으로 쟁점을 정리하는 리서치 도구입니다. 법률 자문이나 합격·승소 예측이 아닙니다.',
    'A research tool that organizes immigration issues based on official statutes, precedents, and immigration materials. It is not legal advice or a prediction of approval or lawsuit outcomes.'],
  examplesLabel: ['예시 질문', 'Example questions'],
  optPrecedents: ['판례도 함께 검색', 'Search precedents too'],
  optShowOriginal: ['공식 원문 함께 보기', 'Show official source text'],
  srcKoBadge: ['한국어 원문', 'Korean source'],
  srcShowOriginal: ['원문 보기', 'Show original Korean'],
  secIssueMap: ['주요 쟁점', 'Key issues'],
  secApplyPoints: ['적용 포인트', 'Application points'],
  secDocsToCheck: ['확인할 서류', 'Documents to check'],
  whyItMattersLabel: ['왜 중요한가', 'Why it matters'],
  handoffToResearch: ['법령·판례 기준으로 더 분석하기', 'Analyze with legal sources'],
  researchRun: ['분석 시작하기', 'Start analysis'],
};
for (const [key, [ko, en]] of Object.entries(uxRequired)) {
  ok(L.STR_KO[key] === ko, `KO label "${key}" = "${ko}"`, `got "${L.STR_KO[key]}"`);
  ok(L.STR_EN[key] === en, `EN label "${key}" = "${en}"`, `got "${L.STR_EN[key]}"`);
}
// EN-only honesty notices (KO intentionally empty so nothing renders in KO).
ok(L.STR_KO.officialKoNotice === '' && /Korean/.test(L.STR_EN.officialKoNotice), 'officialKoNotice EN-only');
ok(L.STR_KO.translatedSummaryNotice === '' && /unofficial/i.test(L.STR_EN.translatedSummaryNotice), 'translatedSummaryNotice EN-only + marked unofficial');

section('research examples');
ok(Array.isArray(L.RESEARCH_EXAMPLES) && L.RESEARCH_EXAMPLES.length >= 4, 'research examples defined (>=4)');
ok(L.RESEARCH_EXAMPLES.every(e => e.ko && e.en && e.depth), 'every example has ko + en + depth');
ok(L.RESEARCH_EXAMPLES.some(e => e.ko.includes('F-6') && e.ko.includes('소득요건')), 'example: F-6 income requirement present');
ok(L.RESEARCH_EXAMPLES.some(e => e.ko.includes('강제퇴거명령') && e.ko.includes('출국명령')), 'example: deportation vs departure order present');

section('panel — positioning, example chips, options row, renamed CTA');
const rpanel = L.panelHtml('ko');
ok(rpanel.indexOf('lss-positioning') !== -1 && rpanel.indexOf('리서치 도구입니다') !== -1, 'panel shows positioning text');
ok((rpanel.match(/data-lss-example=/g) || []).length === L.RESEARCH_EXAMPLES.length, 'panel renders all example chips');
ok(rpanel.indexOf('data-lss-opt-prec') !== -1 && rpanel.indexOf('판례도 함께 검색') !== -1, 'panel renders "search precedents too" option');
ok(rpanel.indexOf('data-lss-opt-orig') !== -1 && rpanel.indexOf('공식 원문 함께 보기') !== -1, 'panel renders "show official source text" option');
ok(rpanel.indexOf('data-lss-run') !== -1 && rpanel.indexOf('분석 시작하기') !== -1, 'CTA renamed to 분석 시작하기');
ok((rpanel.match(/data-lss-chip=/g) || []).length === 10, 'quick chips still 10 (unaffected by example chips)');

section('normalizeSynthesis — old + new shapes → canonical rich shape');
ok(typeof L.normalizeSynthesis === 'function', 'exposes normalizeSynthesis()');
const nOld = L.normalizeSynthesis({ issues: ['쟁점A'], sourceBackedRules: [{ text: '근거1', sourceIds: ['s1'] }], analysis: [{ text: '검토1', sourceIds: ['s2'], confidence: 'medium' }], riskFlags: ['위험1'], nextDocuments: ['서류1'] });
ok(nOld.issueMap.length === 1 && nOld.issueMap[0].issue === '쟁점A', 'old issues → issueMap');
ok(nOld.sourceBackedRules[0].rule === '근거1', 'old rule.text → rule');
ok(nOld.applicationPoints[0].point === '검토1' && nOld.applicationPoints[0].confidence === 'medium', 'old analysis → applicationPoints');
ok(nOld.riskFlags[0].risk === '위험1' && nOld.riskFlags[0].why === '', 'old string riskFlags → object');
ok(nOld.documentsToCheck[0] === '서류1', 'old nextDocuments → documentsToCheck');
const nNew = L.normalizeSynthesis({ issueMap: [{ issue: '쟁점B', whyItMatters: '중요한 이유', sourceIds: ['s1'] }], sourceBackedRules: [{ rule: '규칙1', sourceIds: ['s1'] }], applicationPoints: [{ point: '적용1', confidence: 'high', sourceIds: ['s2'] }], riskFlags: [{ risk: '위험2', why: '근거 때문', sourceIds: ['s1'] }], documentsToCheck: ['서류2'] });
ok(nNew.issueMap[0].whyItMatters === '중요한 이유', 'new issueMap.whyItMatters preserved');
ok(nNew.riskFlags[0].why === '근거 때문', 'new riskFlags.why preserved');
ok(nNew.applicationPoints[0].confidence === 'high', 'new applicationPoints.confidence preserved');

section('buildSynthesisHtml — rich shape rendering');
const richResult = {
  ok: true, depth: 'pro', depthLabel: '심층 리서치', synthesisStatus: 'llm',
  laws: [{ title: '출입국관리법', sourceUrl: 'https://www.law.go.kr/법령/x' }], precedents: [],
  sourceGroups: [{ group: 'law', label: '법령', cards: [{ title: '출입국관리법', sourceUrl: 'https://www.law.go.kr/법령/x' }] }],
  synthesisSources: [{ sourceId: 's1', title: '출입국관리법' }, { sourceId: 's2', title: '강제퇴거명령취소' }],
  synthesis: {
    summary: '핵심 요약', issueMap: [{ issue: '재량 일탈 쟁점', whyItMatters: '처분의 적법성', sourceIds: ['s1'] }],
    sourceBackedRules: [{ rule: '출입국관리법 제46조 강제퇴거 대상', sourceIds: ['s1'] }],
    applicationPoints: [{ point: '재량권 일탈·남용 검토', confidence: 'medium', sourceIds: ['s2'] }],
    riskFlags: [{ risk: '재입국 제한', why: '강제퇴거 시 입국금지', sourceIds: ['s1'] }],
    missingFacts: ['송달일'], nextQuestions: ['이의신청 기한?'], documentsToCheck: ['처분서'],
    limitations: ['참고용'], caution: '최종 판단은 관할기관'
  }
};
const rich = L.buildResearchHtml(richResult, 'ko');
ok(rich.indexOf('재량 일탈 쟁점') !== -1 && rich.indexOf('왜 중요한가') !== -1 && rich.indexOf('처분의 적법성') !== -1, 'issueMap renders issue + whyItMatters');
ok(rich.indexOf('출입국관리법 제46조 강제퇴거 대상') !== -1 && rich.indexOf('[근거: 출입국관리법]') !== -1, 'sourceBackedRules.rule + basis rendered');
ok(rich.indexOf('재량권 일탈·남용 검토') !== -1 && rich.indexOf('lss-conf-medium') !== -1, 'applicationPoints.point + confidence rendered');
ok(rich.indexOf('재입국 제한') !== -1 && rich.indexOf('강제퇴거 시 입국금지') !== -1, 'object riskFlags risk + why rendered');
ok(rich.indexOf('확인할 서류') !== -1 && rich.indexOf('처분서') !== -1, 'documentsToCheck rendered');
ok(rich.indexOf('lss-rdrawer') !== -1, 'sources rendered in a collapsible drawer');

section('source-language delivery — EN card badge / original toggle / notice');
const enCard = L.buildLawCardHtml({ title: '출입국관리법', snippet: '외국인의 입국과 체류', sourceUrl: 'https://www.law.go.kr/법령/x', translationNotice: 'Official source text may be in Korean' }, 'en');
ok(enCard.indexOf('lss-langbadge') !== -1 && enCard.indexOf('Korean source') !== -1, 'EN law card shows Korean-source badge');
ok(enCard.indexOf('lss-orig') !== -1 && enCard.indexOf('Show original Korean') !== -1, 'EN law card keeps Korean original behind a toggle');
ok(enCard.indexOf('Official source text may be in Korean') !== -1, 'EN law card shows the official-Korean notice');
ok(enCard.indexOf('외국인의 입국과 체류') !== -1, 'EN law card still contains the Korean original text (escaped, accessible)');
const koCard = L.buildLawCardHtml({ title: '출입국관리법', snippet: '외국인의 입국과 체류', sourceUrl: 'https://www.law.go.kr/법령/x' }, 'ko');
ok(koCard.indexOf('lss-langbadge') === -1 && koCard.indexOf('lss-orig') === -1, 'KO law card shows neither badge nor original toggle (Korean is the source language)');

section('EN synthesis — unofficial/translated-summary notice');
const enSynth = L.buildResearchHtml(richResult, 'en');
ok(enSynth.indexOf('lss-synth-notice') !== -1 && /unofficial/i.test(enSynth), 'EN synthesis shows the unofficial-summary notice');
ok(L.buildResearchHtml(richResult, 'ko').indexOf('lss-synth-notice') === -1, 'KO synthesis omits the EN-only notice');

section('UX-07 Legal / Entry (434:5) — depth time estimates');
for (const [lang, etas] of [['ko', ['약 30초', '약 2분', '약 5분']], ['en', ['about 30 sec', 'about 2 min', 'about 5 min']]]) {
  const sel = L.buildDepthSelectorHtml('basic', lang);
  ok(etas.every((e) => sel.indexOf(e) !== -1), `${lang}: every depth carries its time estimate`);
  ok(sel.indexOf(L.S('etaNote', lang)) !== -1, `${lang}: the estimate is labelled as an estimate, not a promise`);
  ok(sel.indexOf(`aria-label="${L.S('depthBasic', lang)} · ${L.S('etaLabel', lang)} ${L.S('depthBasicEta', lang)}`) !== -1,
    `${lang}: the accessible name includes the estimate`);
}

section('UX-07 Legal / Entry (434:33) — status-context chip claims nothing it was not given');
ok(L.buildVisaContextChipHtml('', 'ko') === '' && L.buildVisaContextChipHtml(null, 'ko') === '' && L.buildVisaContextChipHtml(undefined, 'ko') === '',
  'no status supplied → no chip (never a default status)');
for (const junk of ['취업', '<img src=x>', 'D2', 'DD-222', 'https://x.test']) {
  ok(L.buildVisaContextChipHtml(junk, 'ko') === '', `non-code value "${junk}" renders no chip`);
}
ok(L.normalizeVisaContext('d-2') === 'D-2' && L.normalizeVisaContext(' e-7-1 ') === 'E-7-1' && L.normalizeVisaContext('d-10-t') === 'D-10-T',
  'parent codes, subcodes and -T variants all normalize');
const ctxChip = L.buildVisaContextChipHtml('D-2', 'ko');
ok(ctxChip.indexOf('현재 체류자격') !== -1 && ctxChip.indexOf('D-2') !== -1, 'chip labels the code as the current status');
ok(ctxChip.indexOf('data-lss-ctx-clear') !== -1, 'chip is removable (the steering is consented to, not permanent)');

section('UX-07 Legal / Result (436:8) — memo structure');
const memo = L.buildResearchHtml({
  ok: true, depth: 'basic', question: 'D-10으로 바꾸면 아르바이트를 할 수 있나요?',
  issues: ['허가 없이 시간제 취업이 가능한지', '허가 대상 업종·시간 범위'],
  missingFacts: ['근무 시간'], laws: [], precedents: [{ caseName: '대법원 2020두1234' }],
  nextChecks: ['체류자격외활동허가는 어디에서 신청하나요?'], limitations: ['참고용'], disclaimer: 'd'
}, 'ko');
ok(memo.indexOf('질문') !== -1 && memo.indexOf('D-10으로 바꾸면') !== -1, 'the question that produced the result is echoed with it');
ok(memo.indexOf('lss-rnum') !== -1, '주요 쟁점 renders as a numbered list (the numerals are content)');
ok(memo.indexOf('비교·유추') !== -1 && memo.indexOf('직접 근거가 아니라') !== -1, 'precedents carry the analogy-only notice');
ok(memo.indexOf('data-lss-copy-q') !== -1, 'the questions for the authority can be copied');

section('UX-07 Legal / Result (437:71) — the basis tally is counted, never asserted');
const tallyGroups = L.evidenceTally({ sourceGroups: [
  { group: 'manual', cards: [1, 2] }, { group: 'paradiso', cards: [3] },
  { group: 'law', cards: [4] }, { group: 'subordinate', cards: [5] }, { group: 'precedent', cards: [6] }] });
ok(tallyGroups.manual === 3 && tallyGroups.law === 2 && tallyGroups.precedent === 1,
  'manual/statute/precedent stay three separate counts (§3.6 scales do not merge)');
const tallyFlat = L.evidenceTally({ laws: [1, 2], precedents: [3], directEvidenceCount: 4 });
ok(tallyFlat.manual === 4 && tallyFlat.law === 2 && tallyFlat.precedent === 1, 'flat payloads fall back to the top-level arrays');
const emptyTally = L.evidenceTally({});
ok(emptyTally.manual === 0 && emptyTally.law === 0 && emptyTally.precedent === 0, 'an empty payload counts zero, not "some"');
const noSrc = L.buildResearchHtml({ ok: true, depth: 'fast', question: 'q', issues: ['a'], laws: [], precedents: [], limitations: [], disclaimer: 'd' }, 'ko');
ok(noSrc.indexOf('붙은 출처가 없어요') !== -1, 'no sources → says so, instead of printing a zero-count tally');
ok(noSrc.indexOf('직접 근거가 아니라') === -1, 'no precedents → no precedent notice');

section('UX-07 Legal / Result — hostile payloads stay escaped');
const hostile = L.buildResearchHtml({
  ok: true, depth: 'basic', question: '<img src=x onerror=alert(1)>',
  issues: ['<script>bad()</script>'], missingFacts: [], laws: [], precedents: [],
  nextChecks: ['"><svg onload=alert(1)>'], limitations: [], disclaimer: 'd'
}, 'ko');
ok(hostile.indexOf('<img') === -1 && hostile.indexOf('&lt;img') !== -1, 'the echoed question is escaped');
ok(hostile.indexOf('<script>bad') === -1, 'a hostile issue is escaped inside the numbered list');
ok(hostile.indexOf('<svg onload') === -1, 'a hostile next-check is escaped inside the copy-payload attribute');

section('no dummy / fake-professional strings');
const src = readFileSync(join(ROOT, 'assets/js/legal-source-search.js'), 'utf8');
for (const bad of ['Mr.Visa', 'Mr Visa', 'lorem ipsum', '행정사 검토', '법무법인']) {
  ok(src.toLowerCase().indexOf(bad.toLowerCase()) === -1, `module free of forbidden term "${bad}"`);
}

console.log(`\n${failures ? 'FAIL' : 'OK'} — ${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
