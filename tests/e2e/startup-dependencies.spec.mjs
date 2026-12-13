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
