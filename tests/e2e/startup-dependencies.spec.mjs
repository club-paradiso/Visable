import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.addInitScript(() => {
    window.startup = { publications: [], failures: 0, actions: false };
    document.addEventListener('visable:landing-actions-ready', () => {
      window.startup.actions = true;
    });
    document.addEventListener('paradiso:data-ready', () =>
      window.startup.publications.push({
        language: document.documentElement.lang,
        evidence: VISA_ISSUANCE_RECORDS.length,
        names: Object.keys(VISA_NAME_I18N).length,
        glossary: Object.keys(OFFICIAL_TERMS).length,
        actions: window.startup.actions,
      }),
    );
    document.addEventListener('paradiso:data-failed', () => {
      window.startup.failures++;
    });
  });
});

async function hold(page, url) {
  let release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(url, async (r) => {
    await gate;
    await r.continue();
  });
  return release;
}
test('the status catalogue starts independently but waits for the language and supporting evidence', async ({
  page,
}) => {
  const seen = [];
  page.on('request', (r) => seen.push(new URL(r.url()).pathname));
  const language = await hold(page, '**/i18n/manifest.json');
  const evidence = await hold(page, '**/visa_issuance_records.json');
  try {
    await page.goto('/index.html?lang=en');
    await expect
      .poll(() => seen)
      .toEqual(
        expect.arrayContaining([
          '/data/i18n/manifest.json',
          '/data/i18n/official-terms.json',
          '/data/i18n/visa-names.json',
          '/visa_data.json',
          '/data/visa_issuance_records.json',
          '/data/procedure_evidence_bindings.json',
        ]),
      );
    await page.fill('#civicQuery', 'D-2');
    await page.press('#civicQuery', 'Enter');
    expect(await page.evaluate(() => window.startup.publications)).toEqual([]);
    language();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.waitForFunction(() => window.startup.actions);
    await expect(page.locator('#sgQuestionTitle')).toHaveCount(0);
    expect(await page.evaluate(() => window.startup.publications)).toEqual([]);
    evidence();
    await expect(page.locator('#sgQuestionTitle')).toBeVisible();
    await expect(page.locator('#q')).toHaveValue('D-2');
    await expect(page.locator('#statusGuidance')).toHaveAttribute('lang', 'en');
    const log = await page.evaluate(() => window.startup);
    expect(log.publications).toHaveLength(1);
    expect(log.publications[0]).toMatchObject({ language: 'en', actions: true });
    expect(log.publications[0].evidence).toBeGreaterThan(0);
    expect(log.publications[0].names).toBeGreaterThan(0);
    expect(log.publications[0].glossary).toBeGreaterThan(0);
    expect(log.failures).toBe(0);
    expect(seen.filter((path) => path === '/visa_data.json')).toHaveLength(1);
  } finally {
    language();
    evidence();
  }
});

test('failure of an independent label pack preserves the other pack, the selected language and the search', async ({
  page,
}) => {
  await page.route('**/i18n/official-terms.json', (r) => r.abort());
  await page.goto('/index.html?lang=ja');
  await page.waitForFunction(() => window.startup.publications.length);
  const log = await page.evaluate(() => window.startup.publications[0]);
  expect(log).toMatchObject({ language: 'ja', actions: true, glossary: 0 });
  expect(log.names).toBeGreaterThan(0);
  await page.fill('#civicQuery', 'E-7');
  await page.press('#civicQuery', 'Enter');
  await expect(page.locator('#sgQuestionTitle')).toContainText('手続き');
  await expect(page.locator('.sg-interp-name')).toContainText('特定活動');
});

test('a failed catalogue can be retried without duplicating publication or reusing stale evidence', async ({
  page,
}) => {
  const fail = (r) => r.fulfill({ status: 200, json: [] });
  await page.route('**/visa_data.json', fail);
  await page.goto('/index.html?lang=en');
  await page.waitForFunction(() => window.startup.failures);
  expect(await page.evaluate(() => dataReady)).toBe(false);
  expect(await page.evaluate(() => window.startup.publications)).toEqual([]);
  await page.unroute('**/visa_data.json', fail);
  const calls = [];
  page.on('request', (r) => {
    if (/visa_data\.json$/.test(r.url())) calls.push(r.url());
  });
  await page.evaluate(() => Promise.all([Visable.boot.loadVisaData(), Visable.boot.loadVisaData()]));
  expect(calls).toHaveLength(1);
  const log = await page.evaluate(() => window.startup);
  expect(log.publications).toHaveLength(1);
  expect(log.publications[0].evidence).toBeGreaterThan(0);
  expect(log.failures).toBe(1);
});

for (const bookmark of [false, true]) {
  test(
    (bookmark ? 'a direct bookmark' : 'an early submission') +
      ' offers a retry at the result and keeps its destination',
    async ({ page }) => {
      const failure = (r) => r.abort();
      await page.route('**/visa_data.json', failure);
      await page.goto('/index.html?lang=ko' + (bookmark ? '&q=E-7' : ''));
      await page.waitForFunction(() => window.startup.failures > 0);
      if (!bookmark) {
        await page.fill('#civicQuery', 'E-7');
        await page.press('#civicQuery', 'Enter');
      }
      const box = page.locator('#csCatalogueState');
      await expect(box.getByRole('alert')).toContainText('비자 데이터를 불러오지');
      const retry = box.getByRole('button', { name: '다시 시도' });
      await expect(retry).toBeInViewport();
      await expect(page.locator('#sgQuestionTitle')).toHaveCount(0);
      await page.unroute('**/visa_data.json', failure);
      const url = page.url();
      const next = await hold(page, '**/visa_data.json');
      try {
        await retry.press('Enter');
        await expect(box.getByRole('status')).toBeVisible();
        await expect(box.getByRole('status')).toBeFocused();
        await expect(retry).toHaveCount(0);
        await expect(page.locator('#sgQuestionTitle')).toHaveCount(0);
      } finally {
        next();
      }
      await expect(page.locator('#sgQuestionTitle')).toContainText('E-7');
      await expect(box).toHaveCount(0);
      await expect(page.locator('#mainContent')).toBeFocused();
      await expect(page.locator('#q')).toHaveValue('E-7');
      await expect(page).toHaveURL(url);
      expect((await page.evaluate(() => window.startup.publications)).length).toBe(1);
    },
  );
}

test('Back cancels the visible loading state and a late answer cannot reopen the search', async ({
  page,
}) => {
  const release = await hold(page, '**/visa_data.json');
  try {
    await page.goto('/index.html?lang=ko');
    await page.fill('#civicQuery', 'D-2');
    await page.press('#civicQuery', 'Enter');
    await expect(page.locator('#csCatalogueState [role=status]')).toBeVisible();
    await page.goBack();
    await expect(page.locator('body')).toHaveClass(/landing/);
    await expect(page.locator('#csCatalogueState')).toHaveCount(0);
    release();
    await page.waitForFunction(() => window.startup.publications.length === 1);
    await expect(page.locator('body')).toHaveClass(/landing/);
    await expect(page.locator('#civicQuery')).toBeVisible();
    await expect(page.locator('#statusGuidance')).toBeHidden();
  } finally {
    release();
  }
});

test('loading the guide reserves the result slot and keeps lower links from shifting into a tap', async ({
  page,
}) => {
  // Exercise the full fallback even when an exact-code picker is available.
  await page.route('**/data/status-picker-202609.json', (r) => r.abort());
  const release = await hold(page, '**/data/status-guidance-202609.json');
  try {
    await page.goto('/index.html?lang=ko');
    await page.waitForFunction(() => window.startup.publications.length === 1);
    await page.fill('#civicQuery', 'D-2');
    await page.press('#civicQuery', 'Enter');
    const box = page.locator('#statusGuidance');
    await expect(box).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#civicRawSources')).not.toBeInViewport();
    const first = await box.boundingBox();
    release();
    await expect(box).toHaveAttribute('aria-busy', 'false');
    await expect(page.locator('#sgQuestionTitle')).toBeInViewport();
    const final = await box.boundingBox();
    expect(Math.abs(first.y - final.y)).toBeLessThan(2);
  } finally {
    release();
  }
});

// The production build folds the module graph into a content-hashed entry.
const builtIndex = (url) => /\/assets\/index-[\w-]+\.js$/.test(url.pathname);
for (const file of ['src/main.js', 'assets/js/status-guidance.js', 'assets/js/civic-search.js']) {
  test('a broken ' + file + ' keeps PDF links and a working retry on bookmarked results', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.name));
    const blocked = (url) => url.pathname.endsWith('/' + file) || (file === 'src/main.js' && builtIndex(url));
    await page.route(blocked, (r) => r.abort());
    await page.goto('/index.html?q=D-2');
    const notice = page.locator('#csBootRecovery');
    await expect(notice).toBeInViewport();
    await expect(notice).toHaveAttribute('role', 'alert');
    await expect(notice.getByRole('link', { name: /PDF/ })).toHaveCount(2);
    if (file.includes('status-guidance')) {
      await expect(page.locator('#rlist article.vc').first()).toBeVisible();
      await expect(page.locator('#sgAnswerTitle')).toHaveCount(0);
    }
    await page.unroute(blocked);
    await notice.getByRole('button').press('Enter');
    await expect(page.locator('#sgQuestionTitle')).toContainText('D-2');
    await expect(notice).toHaveCount(0);
    await expect(page.locator('#q')).toHaveValue('D-2');
    expect(errors).toEqual([]);
  });
}

test('a cold module failure does not submit the search form or block direct tools', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.name));
  await page.route((url) => url.pathname.endsWith('/src/boot.js') || builtIndex(url), (r) => r.abort());
  await page.goto('/index.html');
  await expect(page.locator('#civicQuery')).not.toBeEditable();
  await expect(page.locator('#civicSearchForm .cs-submit')).toBeDisabled();
  const notice = page.locator('#civicLanding .cs-boot-failed');
  await expect(notice).toBeInViewport();
  const retry = notice.getByRole('button');
  await expect(retry).toBeEnabled();
  expect((await retry.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await notice.locator('[href="form-helper.html"]').click();
  await expect(page).toHaveURL(/form-helper\.html/);
  expect(errors).toEqual([]);
});

test('only the selected language is used for a translated recovery notice when main is unavailable', async ({
  page,
}) => {
  await page.route((url) => url.pathname.endsWith('/src/main.js') || builtIndex(url), (r) => r.abort());
  const packs = [];
  page.on('request', (r) => {
    const path = new URL(r.url()).pathname;
    if (path.includes('/data/i18n/')) packs.push(path);
  });
  await page.goto('/index.html?lang=ar&q=D-2');
  const notice = page.locator('#csBootRecovery');
  await expect(notice).toHaveAttribute('lang', 'ar');
  await expect(notice).toHaveAttribute('dir', 'rtl');
  await expect(notice.getByRole('button')).toHaveText('إعادة التحميل');
  await expect(notice.getByRole('link', { name: /PDF/ })).toHaveCount(2);
  expect(packs).toEqual(['/data/i18n/ar.json']);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
