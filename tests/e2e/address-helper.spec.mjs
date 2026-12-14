// Address Helper (address-helper.html) — JUSOYUNO folded into Visable as a tool.
//
// The static E2E server has no serverless runtime and no JUSO_API_KEY, so the
// API is intercepted: one spec proves the honest NOT_CONFIGURED fallback (the
// state the preview shows until the key is registered on this project), the
// other drives the full search → candidate → card flow on a stubbed official
// response. Nothing here calls the live JUSO API. Layout is asserted at phone
// widths in every shipped UI language, including the original Hindi edition.
import { test, expect } from '@playwright/test';

const LANGUAGES = [
  'ko',
  'en',
  'zh',
  'vi',
  'id',
  'hi',
  'zh-TW',
  'ja',
  'tl',
  'ru',
  'fr',
  'es',
  'ar',
  'de',
  'tr',
  'uk',
];
const RESULT = {
  roadAddr: '제주특별자치도 제주시 중앙로 1',
  roadAddrPart2: '',
  engAddr: '1, Jungang-ro, Jeju-si, Jeju-do, Republic of Korea',
  jibunAddr: '제주특별자치도 제주시 이도일동 1',
  zipNo: '63264',
  buildingName: '',
};

test.describe('address helper', () => {
  test('not configured: manual fallback, no fabricated results', async ({ page }) => {
    await page.route('**/api/address/search', (route) =>
      route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'NOT_CONFIGURED' }),
      }),
    );
    await page.goto('/address-helper.html');
    await expect(page.locator('#search')).toBeVisible();
    await page.locator('#keyword').fill('제주시 중앙로 1');
    await page.locator('#search').click();
    await expect(page.locator('#manualHelp')).toBeVisible();
    await expect(page.locator('#candidates .candidate')).toHaveCount(0);
    await expect(page.locator('#selected')).toBeHidden();
  });

  test('configured: search → candidate → Korean/English card', async ({ page }) => {
    await page.route('**/api/address/search', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'OK',
          totalCount: 1,
          source: 'MOIS_JUSO',
          verifiedBaseOnly: true,
          results: [RESULT],
        }),
      }),
    );
    await page.goto('/address-helper.html');
    await page.locator('#keyword').fill('제주시 중앙로 1');
    await page.locator('#search').click();
    const candidate = page.locator('#candidates .candidate');
    await expect(candidate).toHaveCount(1);
    await candidate.click();
    await expect(page.locator('#selected')).toBeVisible();
    await expect(page.locator('#krResult')).toHaveText(RESULT.roadAddr);
    await expect(page.locator('#enResult')).toHaveText(RESULT.engAddr);
    await expect(page.locator('#zipResult')).toContainText('63264');
  });

  test('no horizontal overflow at phone widths in any shipped language', async ({ page }) => {
    await page.route('**/api/address/search', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 'OK',
          totalCount: 1,
          source: 'MOIS_JUSO',
          verifiedBaseOnly: true,
          results: [RESULT],
        }),
      }),
    );
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto('/address-helper.html');
      for (const lang of LANGUAGES) {
        await page.locator('#language').selectOption(lang);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
        const overflow = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            Math.min(window.innerWidth, document.documentElement.clientWidth),
        );
        expect(overflow, `overflow at ${width}px in ${lang}`).toBeLessThanOrEqual(1);
      }
      // The result card carries the longest unbroken strings (the addresses).
      await page.locator('#language').selectOption('ko');
      await page.locator('#keyword').fill('제주시 중앙로 1');
      await page.locator('#search').click();
      await page.locator('#candidates .candidate').click();
      await expect(page.locator('#selected')).toBeVisible();
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          Math.min(window.innerWidth, document.documentElement.clientWidth),
      );
      expect(overflow, `overflow with result card at ${width}px`).toBeLessThanOrEqual(1);
    }
  });
});

test('a change of language or brightness preserves a selection, changing buildings clears the unit', async ({
  page,
}) => {
  const requests = [];
  await page.route('**/api/address/search', (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({
      json: { code: 'OK', results: [RESULT, { roadAddr: '가상대로 2', buildingName: '테스트' }] },
    });
  });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: () => Promise.reject(new Error('denied')) },
    }),
  );
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/address-helper.html?lang=zh-CN');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect(page.locator('#language')).toHaveValue('zh');
  const word = page.locator('#keyword');
  const before = (await word.boundingBox()).y;
  await word.fill('제주시 중앙로 1');
  await expect(page.locator('#clearData')).toBeVisible();
  expect((await word.boundingBox()).y).toBe(before);
  await word.press('Enter');
  await page.locator('#candidates button').first().click();
  await page.fill('#unit', 'TEST 202');
  await page.click('#brightness');
  for (const lang of LANGUAGES) {
    await page.selectOption('#language', lang);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('#keyword')).toHaveValue('제주시 중앙로 1');
    await expect(page.locator('#unit')).toHaveValue('TEST 202');
    await expect(page.locator('#krResult')).toHaveText(RESULT.roadAddr);
    await expect(page.locator('#result-title')).toHaveText(
      await page.evaluate(() => VisableAddressCopy.present(document.documentElement.lang).step2),
    );
    const locale = lang === 'zh' ? 'zh-CN' : lang === 'hi' ? 'en' : lang;
    const state = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      links: [...document.querySelectorAll('a[data-page],.vs-service-nav a')].map(
        (a) => new URL(a.href).search,
      ),
      saved: decodeURI(JSON.stringify([location.href, history.state, localStorage, sessionStorage])),
    }));
    expect(state.overflow, lang).toBeLessThanOrEqual(1);
    expect(state.saved).not.toMatch(/중앙로|TEST/);
    expect(state.links).toHaveLength(8);
    for (const params of state.links) {
      expect(new URLSearchParams(params).get('lang') || 'ko').toBe(locale);
      expect([...new URLSearchParams(params).keys()].every((k) => ['lang', 'procedure'].includes(k))).toBe(
        true,
      );
    }
  }
  await page.click('#copyKr');
  await expect(page.locator('#copyKr + #copyStatus.error')).toBeVisible();
  await page.click('#otherMatches');
  await page.locator('#candidates button').last().click();
  await expect(page.locator('#unit')).toHaveValue('');
  await expect(page.locator('#copyStatus')).toBeHidden();
  await expect(page.locator('#extraResult')).toHaveText('테스트');
  await expect(page.locator('#zipResult')).toBeHidden();
  await page.click('#clearData');
  await expect(word).toHaveValue('');
  await expect(page.locator('#krResult')).toHaveText('');
  await expect(word).toBeFocused();
  expect(requests).toEqual([{ keyword: '제주시 중앙로 1' }]);
});

test('a missing or malformed language file keeps the prior form usable and retries locally', async ({
  page,
}) => {
  let attempt = 0;
  await page.route('**/data/i18n/address/ar.json', (r) => {
    expect(r.request().headers().referer).toBeUndefined();
    if (++attempt === 1) return r.abort();
    if (attempt === 2)
      return r.fulfill({ json: { version: 1, language: 'ar', labels: { searchBtn: '<b>bad</b>' } } });
    return r.continue();
  });
  await page.goto('/address-helper.html?lang=en');
  await page.fill('#keyword', 'a');
  await page.click('#search');
  await expect(page.locator('#searchStatus')).toHaveClass(/error/);
  const retry = page.locator('#languageNote button');
  await page.selectOption('#language', 'ar');
  for (let i = 1; i <= 2; i++) {
    await expect(retry).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#language')).toHaveValue('en');
    await expect(page.locator('#keyword')).toHaveValue('a');
    expect(attempt).toBe(i);
    await retry.click();
  }
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#searchStatus')).toHaveText(
    await page.evaluate(() => VisableAddressCopy.present('ar').enter),
  );
  await expect(page.locator('#keyword')).toHaveValue('a');
  expect(attempt).toBe(3);
});

test('a slow optional translation cannot replace the language the user chose while waiting', async ({
  page,
}) => {
  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/data/i18n/address/ja.json', async (r) => {
    await ready;
    await r.continue();
  });
  await page.goto('/address-helper.html?lang=ja', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#language')).toHaveAttribute('aria-busy', 'true');
  await page.fill('#keyword', '가상대로');
  await page.selectOption('#language', 'hi');
  release();
  await page.waitForFunction(() => !!VisableAddressCopy.present('ja'));
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi');
  await expect(page.locator('#keyword')).toHaveValue('가상대로');
  await expect(page.locator('.vs-service-nav [data-preparation]')).toHaveAttribute(
    'href',
    'prepare.html?lang=en',
  );
});

test('reviewed unit numbers and identifiers are stopped locally, including an OCR draft before narrowing', async ({
  page,
}) => {
  const requests = [];
  await page.route('**/api/address/search', (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { code: 'OK', results: [] } });
  });
  await page.route('**/worker.min.js', (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: `
    onmessage=({data:{workerId,jobId,action}})=>{
      const data=action==='recognize'?{text:'가상시 중앙로 1 501동',confidence:92}:{};
      postMessage({workerId,jobId,action,data,status:'resolve'});
    }
  `,
    }),
  );
  await page.goto('/address-helper.html?lang=ko');
  const keyword = page.locator('#keyword');
  await page.click('.read-photo > summary');
  const image = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 500;
    c.height = 320;
    return c.toDataURL().split(',')[1];
  });
  await page.setInputFiles('#photo', {
    name: 'blank.png',
    mimeType: 'image/png',
    buffer: Buffer.from(image, 'base64'),
  });
  await page.click('#runOcr');
  await expect(keyword).toHaveValue(/501동/);
  await page.click('#search');
  await expect(keyword).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#searchStatus')).toContainText('동·호수');
  for (const value of [
    '가상대로 1, ５０１호실.',
    '가상대로 1 010 (0000) 0000',
    '가상대로 1 M000A0000',
    '가상대로 1, #B203',
    '가상대로 1 101-4004',
    '가상대로 1 ９９９９９９ – ９９９９９９９',
  ]) {
    await keyword.fill(value);
    await expect(keyword).not.toHaveAttribute('aria-invalid', 'true');
    await keyword.press('Enter');
    await expect(keyword).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#searchStatus.error')).toBeVisible();
  }
  expect(requests).toEqual([]);
  await keyword.fill('상계8동');
  await keyword.press('Enter');
  await expect(page.locator('#searchStatus')).toHaveText(
    await page.evaluate(() => VisableAddressCopy.present('ko').none),
  );
  expect(requests).toEqual([{ keyword: '상계8동' }]);
});

test('the keyword is not sent when a local privacy check is unavailable', async ({ page }) => {
  let lookups = 0;
  await page.route('**/identifier-guard.js', (route) => route.abort());
  await page.route('**/api/address/search', (route) => {
    lookups++;
    return route.abort();
  });
  await page.goto('/address-helper.html?lang=en');
  await page.fill('#keyword', '가상대로 1');
  await page.click('#search');
  await expect(page.locator('#manualHelp a')).toHaveAttribute('href', 'https://www.juso.go.kr/');
  await expect(page.locator('#manualHelp')).toBeVisible();
  expect(lookups).toBe(0);
});

test('address lookup handles an interrupted or malformed response without a stale match and allows a retry', async ({
  page,
}) => {
  const replies = [
    null,
    { code: 'JUSO_AUTH_FAILED' },
    { code: 'UPSTREAM_TIMEOUT' },
    { code: 'RATE_LIMITED' },
    { code: 'unknown', results: [RESULT] },
    { code: 'OK', results: [{ roadAddr: '<script>bad</script>' }] },
    { code: 'OK', results: [{ roadAddr: '가상대로', engAddr: {} }] },
    { code: 'OK', results: [RESULT] },
  ];
  let n = 0;
  await page.route('**/api/address/search', (route) => {
    const reply = replies[n++];
    return reply ? route.fulfill({ json: reply }) : route.abort();
  });
  await page.goto('/address-helper.html?lang=en');
  await page.fill('#keyword', '제주시 중앙로 1');
  for (const key of [
    'network',
    'authProblem',
    'timeout',
    'rateLimited',
    'providerError',
    'providerError',
    'providerError',
  ]) {
    await page.click('#search');
    await expect(page.locator('#searchStatus.error')).toHaveText(
      await page.evaluate((k) => VisableAddressCopy.present('en')[k], key),
    );
    await expect(page.locator('#candidates')).toBeHidden();
    await expect(page.locator('#manualHelp')).toBeVisible();
    await expect(page.locator('#search')).toBeEnabled();
  }
  await page.click('#search');
  await page.locator('#candidates button').click();
  await expect(page.locator('#krResult')).toHaveText(RESULT.roadAddr);
  await expect(page.locator('#manualHelp')).toBeHidden();
  expect(n).toBe(replies.length);
});

test('a stalled address request times out even when abort is ignored and a late match cannot take over', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const direct = window.fetch.bind(window);
    window.fetch = (url, init) => {
      if (url !== '/api/address/search') return direct(url, init);
      if (window.finishLate) return Promise.resolve(Response.json({ code: 'OK', results: [] }));
      return new Promise((resolve) => {
        window.finishLate = () => resolve(Response.json({ code: 'OK', results: [{ roadAddr: 'STALE' }] }));
      });
    };
  });
  await page.goto('/address-helper.html?lang=en');
  await page.fill('#keyword', '가상대로 1');
  await page.click('#search');
  await expect(page.locator('#search')).toBeDisabled();
  await page.clock.fastForward(13000);
  await expect(page.locator('#search')).toBeEnabled();
  await expect(page.locator('#manualHelp')).toBeVisible();
  await expect(page.locator('#searchStatus.error')).toHaveText(
    await page.evaluate(() => VisableAddressCopy.present('en').timeout),
  );
  await page.fill('#keyword', '가상대로 2');
  await page.click('#search');
  await expect(page.locator('#searchStatus')).toHaveText(
    await page.evaluate(() => VisableAddressCopy.present('en').none),
  );
  await page.evaluate(() => window.finishLate());
  await page.clock.fastForward(1000);
  await expect(page.locator('#candidates button')).toHaveCount(0);
  await expect(page.locator('#keyword')).toHaveValue('가상대로 2');
});
