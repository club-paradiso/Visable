import { test, expect } from '@playwright/test';

const route = '/ai.html?lang=ko#legalSourceSearchRoot';
const input = '[data-lss-input]';
const question = '[data-lss-rinput]';
const cases = '[data-lss-tab=precedents]';
const run = '[data-lss-run]';
const share = '[data-lss-synth-toggle]';
const out = '[data-lss-out]';
const proceed = '[data-lss-search]';
const result = {
  ok: true,
  kind: 'laws',
  results: [{ id: 'A', title: '출입국관리법', sourceUrl: 'https://www.law.go.kr/법령/출입국관리법' }],
};
async function setup(page, handler) {
  const requests = [];
  await page.route('**/api/legal/**', async (interceptor) => {
    const r = interceptor.request();
    const url = new URL(r.url());
    const record = {
      path: url.pathname,
      method: r.method(),
      search: url.search,
      referrer: r.headers().referer,
      body: r.postDataJSON(),
    };
    requests.push(record);
    if (handler) return handler(interceptor, record);
    return interceptor.fulfill({ json: result });
  });
  await page.goto(route);
  await expect(page.locator(input)).toBeVisible();
  return requests;
}
async function search(page, q) {
  await page.locator(input).fill(q);
  await page.locator(input).press('Enter');
}
async function research(page) {
  await page.click('[data-lss-tab=research]');
  await page.fill(question, '체류기간 연장 절차 중 확인할 사항');
  await page.click('.lss-extras>summary');
  await page.click('[data-lss-depth=basic]');
}
test('law search uses a private POST, keeps distinct editions, and paginates with focus', async ({
  page,
}) => {
  const first = result.results[0];
  const results = [
    first,
    first,
    { ...first, effectiveDate: '20990101', lifecycleStatus: 'scheduled' },
    {
      ...first,
      id: 'B',
      lifecycleStatus: 'repealed',
      nameMatch: false,
      sourceUrl: 'https://www.law.go.kr/DRF/lawService.do?OC=secret',
    },
    { title: '<img src=x>', sourceUrl: 'https://law.go.kr.invalid/' },
    ...['5', '6', '7'].map((id) => ({
      id,
      title: '조문 ' + id,
      articleNo: id,
      sourceUrl: 'http://www.law.go.kr/',
    })),
  ];
  const requests = await setup(page, (route) => route.fulfill({ json: { ...result, results } }));
  await search(page, '  체류자격 변경 요건  ');
  const cards = page.locator('.lss-card');
  await expect(cards).toHaveCount(5);
  expect(requests).toEqual([
    {
      path: '/api/legal/laws/search',
      method: 'POST',
      search: '',
      referrer: undefined,
      body: { q: '체류자격 변경 요건' },
    },
  ]);
  await expect(page.locator('.lss-caution')).toHaveText([/시행 예정/, /폐지/]);
  await expect(cards.nth(2)).toContainText('연관 법령');
  await expect(cards.nth(2).locator('a')).toHaveCount(0);
  await expect(cards.nth(3).locator('img,a')).toHaveCount(0);
  await expect(cards.nth(4).locator('a')).toHaveAttribute('href', 'https://www.law.go.kr/');
  await page.click('.lss-more');
  await expect(cards).toHaveCount(7);
  await expect(cards.nth(5).locator('h4')).toBeFocused();
  await page.selectOption('#lssLanguage', 'vi');
  await expect(page.locator(input)).toHaveValue('체류자격 변경 요건');
  await expect(cards).toHaveCount(7);
  await expect(page.locator('.lss-caution').first()).not.toContainText('시행 예정');
  await expect(page.locator('.lss-links a[href^="manual"]')).toHaveAttribute('href', 'manual.html?lang=vi');
  await page.fill(input, '다른 주제');
  await expect(cards).toHaveCount(0);
  await page.click(cases);
  await expect(page.locator(input)).toHaveValue('다른 주제');
  expect(requests).toHaveLength(1);
});

test('a precedent opens only the matching serial, bounds the excerpt and ignores arbitrary detail URLs', async ({
  page,
}) => {
  let details = 0;
  const requests = await setup(page, (res, { path, search }) => {
    if (path.endsWith('/detail')) {
      details++;
      const id = new URLSearchParams(search).get('id');
      return res.fulfill({
        json: {
          ok: true,
          kind: 'precedent_detail',
          id,
          results: [{ id: id === '102' ? '101' : id, summary: '<img>' + '요지'.repeat(300) }],
        },
      });
    }
    return res.fulfill({
      json: {
        ok: true,
        kind: 'precedents',
        results: ['101', '102', '2000두1'].map((id) => ({
          id,
          caseNumber: id,
          title: '판례 ' + id,
          detailAvailable: true,
          detailApiPath: 'https://example.invalid/' + id,
        })),
      },
    });
  });
  await page.click(cases);
  await search(page, '체류 관련 판례');
  const both = page.locator('[data-lss-detail]');
  await expect(both).toHaveCount(2);
  expect(details).toBe(0);
  await both.first().locator('summary').click();
  const slot = both.first().locator('[data-lss-excerpt]');
  await expect(slot).toContainText('<img>요지');
  await expect(slot.locator('img')).toHaveCount(0);
  expect((await slot.textContent()).length).toBe(500);
  expect(requests[1]).toMatchObject({
    path: '/api/legal/precedents/detail',
    search: '?id=101',
    method: 'GET',
  });
  await both.first().locator('summary').click();
  await both.first().locator('summary').click();
  await both.last().locator('summary').click();
  await expect(both.last().locator('[data-lss-excerpt]')).toHaveText(/제공되는 요지가 없습니다/);
  expect(details).toBe(2);
  await page.click('[data-lss-clear]');
  await expect(page.locator(input)).toBeEmpty();
  await expect(both).toHaveCount(0);
});

test('guarding partial loads and identifiers prevents even a first request', async ({ page }) => {
  const requests = await setup(page);
  for (const value of ['  ', '010 0000 0000', 'user@example.invalid', 'Ａ１２３４５６７８']) {
    await search(page, value);
    await expect(page.locator(input)).toHaveAttribute('aria-invalid', 'true');
  }
  await page.click('[data-lss-tab=research]');
  await page.fill(question, 'user@example.invalid');
  await page.click(run);
  await expect(page.locator(question)).toHaveAttribute('aria-invalid', 'true');
  await page.route('**/identifier-guard.js*', (r) => r.abort());
  await page.reload();
  await search(page, '국적법');
  await expect(page.locator(input)).toHaveAttribute('aria-invalid', 'true');
  expect(requests).toHaveLength(0);
});

test('only fixed public topics can fall back to an older GET server', async ({ page }) => {
  const requests = await setup(page, (r, { method }) =>
    method === 'POST' ? r.fulfill({ status: 405 }) : r.fulfill({ json: result }),
  );
  await search(page, '체류자격에 관한 특정 질문');
  await expect(page.locator('[data-lss-state=error]')).toBeVisible();
  expect(requests).toHaveLength(1);
  await page.click('.lss-terms>summary');
  await page.click('[data-lss-chip="0"]');
  await expect(page.locator('.lss-card')).toHaveCount(1);
  expect(requests.map((r) => r.method)).toEqual(['POST', 'POST', 'GET']);
  expect(new URLSearchParams(requests[2].search).get('q')).toBe('출입국관리법');
});

test('invalid, empty and unavailable law data stay separate, with working recovery choices', async ({
  page,
}) => {
  const replies = [
    { ...result, results: [{}] },
    { ...result, kind: 'precedents' },
    { ...result, results: [] },
    { ok: false, reason: 'not_configured' },
  ];
  const requests = await setup(page, (res) => res.fulfill({ json: replies.shift() }));
  await search(page, '국적법');
  await expect(page.locator('[data-lss-state=error]')).toBeVisible();
  await page.click('.lss-links button');
  await expect.poll(() => requests.length).toBe(2);
  await expect(page.locator('[data-lss-state=error]')).toBeVisible();
  await page.click('.lss-links button');
  await expect(page.locator('[data-lss-state=no-result]')).toBeVisible();
  await page.click('[data-lss-recover=reword]');
  await expect(page.locator(input)).toBeFocused();
  await page.click(proceed);
  await expect(page.locator('[data-lss-state=not-configured]')).toBeVisible();
  await expect(page.locator('.lss-official')).toHaveAttribute('href', /^https:\/\/www\.law\.go\.kr\//);
  await page.click('[data-lss-recover=manual-only]');
  await expect(page.locator(question)).toHaveValue('국적법');
  expect(requests).toHaveLength(4);
});

test('cancel and editing both detach pending searches, so stale replies cannot replace a new result', async ({
  page,
}) => {
  let unlock;
  const gate = new Promise((resolve) => {
    unlock = resolve;
  });
  const requests = await setup(page, async (res, { body }) => {
    if (body.q !== '가장 최근') await gate;
    return res.fulfill({ json: { ...result, results: [{ title: body.q }] } }).catch(() => {});
  });
  try {
    await search(page, '먼저');
    await expect.poll(() => requests.length).toBe(1);
    await page.press(input, 'Enter');
    await expect(page.locator(proceed)).toBeDisabled();
    await page.click('[data-lss-cancel]');
    await expect(page.locator(input)).toBeFocused();
    await expect(page.locator(input)).toHaveValue('먼저');
    expect(requests).toHaveLength(1);
    await search(page, '두번째');
    await expect.poll(() => requests.length).toBe(2);
    await search(page, '가장 최근');
    await expect(page.locator('.lss-card-title')).toHaveText('가장 최근');
  } finally {
    unlock();
  }
  await expect(page.locator('.lss-card-title')).toHaveText('가장 최근');
  expect(requests).toHaveLength(3);
  await page.click('.lss-links [data-workspace-route=chat]');
  await expect(page.locator(input)).not.toBeVisible();
  await page.click('[data-workspace-route=research]:visible');
  // A workspace tab change stays within this page. Do not lose the user's work.
  await expect(page.locator(input)).toHaveValue('가장 최근');
  await expect(page.locator('.lss-card-title')).toHaveText('가장 최근');
  expect(requests).toHaveLength(3);
  expect(
    await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage])),
  ).not.toContain('가장 최근');
  await page.click('[data-lss-clear]');
  await expect(page.locator(input)).toHaveValue('');
  await expect(page.locator('.lss-card-title')).toHaveCount(0);
  await page.fill(input, '저장하지 않은 검색어');
  await page.goto('/index.html');
  await page.goBack();
  await expect(page.locator(input)).toHaveValue('');
});

const standard = {
  ok: true,
  depth: 'basic',
  mode: 'memo',
  issues: ['검토 항목'],
  laws: [{ ...result.results[0], snippet: '원문 발췌' }],
  precedents: [],
  synthesisStatus: 'deterministic',
  limitations: ['범위 확인'],
};
const grounded = {
  ...standard,
  synthesisStatus: 'llm',
  synthesisSources: [{ sourceId: 'a', title: '출입국관리법' }],
  synthesis: {
    summary: '검증 응답 예시',
    sourceBackedRules: [{ rule: '확인할 법령', sourceIds: ['a'] }],
    limitations: ['추가 확인 필요'],
  },
};
function stream(res, reply) {
  let data = 'event: step\r\ndata: {"step":"issues","status":"done","count":1}\r\n\r\n';
  if (reply) data += 'event: done\r\ndata: ' + JSON.stringify(reply) + '\r\n\r\n';
  return res.fulfill({ contentType: 'text/event-stream; charset=utf-8', body: data });
}
test('an interrupted stream never reissues a request, even when AI was explicitly requested', async ({
  page,
}) => {
  const requests = await setup(page, (r) => stream(r));
  await research(page);
  await page.check(share);
  await page.click(run);
  await expect(page.locator('[data-lss-state=error]')).toBeVisible();
  expect(requests.map((r) => r.path)).toEqual(['/api/legal/research/stream']);
  expect(requests[0].body.synthesis).toBe('source_grounded_llm');
  await expect(page.locator(share)).not.toBeChecked();
  await page.click('.lss-links button');
  await expect.poll(() => requests.length).toBe(2);
  await expect(page.locator('[data-lss-state=error]')).toBeVisible();
  expect(requests[1].body.synthesis).toBe('deterministic');
});

test('one consent covers one edited question, with valid referenced sources only', async ({ page }) => {
  const replies = [
    grounded,
    grounded,
    { ...grounded, synthesisSources: [{ sourceId: 'other' }] },
    { ok: true },
  ];
  const requests = await setup(page, (r) => stream(r, replies.shift()));
  await research(page);
  await expect(page.locator(share)).not.toBeChecked();
  await page.check(share);
  await page.fill(question, '한국에 더 머물고 싶어요');
  await expect(page.locator(share)).not.toBeChecked();
  await page.uncheck('[data-lss-opt-prec]');
  await page.click(run);
  await expect(page.locator('.lss-badge-fail')).toBeVisible();
  await expect(page.locator(out)).not.toContainText('검증 응답 예시');
  await expect(page.locator(out)).toContainText('검토 항목');
  await page.check(share);
  await page.click(run);
  await expect(page.locator('.lss-badge-ai')).toBeVisible();
  await expect(page.locator(out)).toContainText('검증 응답 예시');
  await expect(page.locator(share)).not.toBeChecked();
  await page.check(share);
  await page.click(run);
  await expect(page.locator('.lss-badge-fail')).toBeVisible();
  await expect(page.locator(out)).not.toContainText('검증 응답 예시');
  await page.click(run);
  await expect(page.locator('[data-lss-state=error]')).toBeVisible();
  expect(requests.every((r) => r.body.includePrecedents === false)).toBe(true);
  expect(requests.map((r) => r.body.synthesis)).toEqual([
    'deterministic',
    'source_grounded_llm',
    'source_grounded_llm',
    'deterministic',
  ]);
});

test('an unsupported stream may use the JSON endpoint once, switching language keeps results locally', async ({
  page,
}) => {
  const requests = await setup(page, (r, { path }) =>
    path.endsWith('stream') ? r.fulfill({ status: 404 }) : r.fulfill({ json: standard }),
  );
  await research(page);
  await page.click(run);
  await expect(page.locator('.lss-research')).toContainText('검토 항목');
  await page.selectOption('#lssLanguage', 'en');
  await expect(page.locator(question)).toHaveValue('체류기간 연장 절차 중 확인할 사항');
  await expect(page.locator('.lss-orig')).toHaveCount(1);
  await expect(page.locator('.lss-snip')).not.toBeVisible();
  await expect(page.locator('.lss-extras')).not.toHaveAttribute('open', '');
  await page.click('.lss-extras>summary');
  await page.check('[data-lss-opt-orig]');
  await expect(page.locator('.lss-snip')).toBeVisible();
  expect(requests.map((r) => r.path)).toEqual(['/api/legal/research/stream', '/api/legal/research']);
  expect(requests[0].body).toEqual(requests[1].body);
  await page.reload();
  await page.click('[data-lss-tab=research]');
  await expect(page.locator(question)).toBeEmpty();
});

test('local language changes and tab keys retain drafts without sending them', async ({ page }) => {
  const requests = await setup(page);
  await page.fill(input, '입력 중');
  const locales = await page
    .locator('#lssLanguage option')
    .evaluateAll((options) => options.map((o) => o.value));
  expect(new Set(locales).size).toBe(15);
  for (const lang of locales) {
    await page.selectOption('#lssLanguage', lang);
    await expect(page.locator('#legalSourceSearchRoot')).toHaveAttribute('lang', lang);
    await expect(page.locator(input)).toHaveValue('입력 중');
    await expect(page.locator(input)).toHaveAccessibleName(/\S/);
    await expect(page.locator(proceed)).toHaveAccessibleName(/\S/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
  }
  await page.selectOption('#lssLanguage', 'ar');
  await page.press('[data-lss-tab=laws]', 'ArrowLeft');
  await expect(page.locator(cases)).toBeFocused();
  await page.press(cases, 'End');
  await expect(page.locator(question)).toBeVisible();
  await page.fill(question, '연장 질문');
  await page.selectOption('#lssLanguage', 'ja');
  await expect(page.locator(question)).toHaveValue('연장 질문');
  await page.click('[data-lss-clear]');
  await expect(page.locator(question)).toBeEmpty();
  await page.click('[data-lss-tab=laws]');
  await expect(page.locator(input)).toBeEmpty();
  expect(requests).toHaveLength(0);
});
test('unavailable, failed, empty, excluded and AI fallback are visible before a legal outline', async ({
  page,
}) => {
  const replies = [
    { laws: 'unavailable', precedents: 'skipped' },
    { laws: 'failed', precedents: 'no_results' },
  ];
  await setup(page, (r) => stream(r, { ...standard, laws: [], retrievalStatuses: replies.shift() }));
  await research(page);
  await page.check(share);
  await page.click(run);
  const notice = page.locator('[data-lss-coverage]');
  await expect(notice).toContainText('법령 · 조회 불가');
  await expect(notice).toContainText('판례 · 조회 제외');
  await expect(notice).toContainText('AI 요약을 생성하지 못했습니다');
  await expect(page.locator('.lss-badge-ai')).toHaveCount(0);
  expect(
    await notice.evaluate(
      (e) =>
        e.getBoundingClientRect().top < document.querySelector('.lss-research').getBoundingClientRect().top,
    ),
  ).toBe(true);
  await page.click(run);
  await expect(notice).toContainText('법령 · 조회 실패');
  await expect(notice).toContainText('판례 · 검색 결과 없음');
  await expect(notice).not.toContainText('AI 요약');
});
