import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const picker = '**/data/status-picker-202609.json';
const rules = '**/data/status-guidance-202609.json';
const extension = '#statusGuidance button[data-sg-dim="__procedure"][data-sg-value="extension"]';
const menu = '#sb-tab-guide';
const bundle = JSON.parse(
  readFileSync(new URL('../../data/status-picker-202609.json', import.meta.url), 'utf8'),
);

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

function requests(page) {
  const urls = [];
  page.on('request', (r) => {
    if (/\/data\/status-(guidance|picker)-/.test(r.url())) urls.push(r.url().split('/').pop());
  });
  return urls;
}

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

test('one shared request opens a family and subtype, full guidance follows an explicit procedure', async ({
  page,
}) => {
  const urls = requests(page);
  const release = await hold(page, picker);
  const box = page.locator('#statusGuidance');
  let top;
  try {
    await page.goto('/index.html?lang=ko');
    await page.waitForFunction(() => typeof dataReady !== 'undefined' && dataReady);
    expect(urls).toHaveLength(0);
    await page.fill('#civicQuery', 'D2');
    await page.press('#civicQuery', 'Enter');
    await expect(box).toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#civicRawSources')).not.toBeInViewport();
    top = (await box.boundingBox()).y;
  } finally {
    release();
  }
  await expect(page.locator(menu)).toBeVisible();
  await expect(box).toHaveAttribute('aria-busy', 'false');
  expect(Math.abs((await box.boundingBox()).y - top)).toBeLessThan(2);
  await page.locator('#sb-tab-types').click();
  await page.locator('#sbTypeRows [data-sg-value="D-2-2"]').click();
  await expect(page.locator('.sg-interp-code')).toHaveText('D-2-2');
  await expect(page.locator(extension)).toBeVisible();
  expect(urls).toEqual(['status-picker-202609.json']);
  await page.locator(extension).click();
  await expect(box).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#sgAnswerTitle,#sgMatchesTitle,#sgQuestionTitle').first()).toBeVisible();
  await expect(page.locator(menu)).toHaveCount(0);
  expect(urls).toEqual(['status-picker-202609.json', 'status-guidance-202609.json']);
  await page.goBack();
  await expect(page.locator(menu)).toBeVisible();
  await expect(page.locator(extension)).toBeFocused();
  await page.goForward();
  await expect(page.locator(menu)).toHaveCount(0);
  await expect(box).toHaveAttribute('aria-busy', 'false');
  expect(urls).toHaveLength(2);
});

test('incomplete and out-of-date picker data yield to full guidance', async ({ page }) => {
  const urls = requests(page);
  for (const replacement of [
    { ...bundle, source_sha256: 'a'.repeat(64) },
    { ...bundle, procedure_sets: [] },
  ]) {
    await page.route(picker, (r) => r.fulfill({ json: replacement }));
    await page.goto('/index.html?lang=ko');
    await page.waitForFunction(() => window.VisableCivicSearch?.suggestions.state().ready);
    await page.fill('#civicQuery', 'F-6');
    await page.press('#civicQuery', 'Enter');
    await expect(page.locator(menu)).toBeVisible();
    await expect(page.locator('.sg-interp-code')).toHaveText('F-6');
    expect(urls.splice(0)).toEqual(['status-picker-202609.json', 'status-guidance-202609.json']);
    await page.unroute(picker);
  }
});

test('a picker cannot supply fees or required documents after a failed full load and retry keeps the task', async ({
  page,
}) => {
  const unavailable = (r) => r.fulfill({ status: 503, body: 'private test marker' });
  await page.route(rules, unavailable);
  await page.goto('/index.html?lang=en&q=D-2-2');
  await page.locator(extension).click();
  const h = page.locator('#statusGuidance');
  await expect(h.locator('[data-sg-action=retry]')).toBeVisible();
  await expect(h.locator('#sgHeading')).toHaveText('D-2-2 · Extension of stay');
  await expect(h.locator('[data-sg-action=back]')).toBeVisible();
  await expect(h).toHaveAttribute('aria-busy', 'false');
  await expect(h).not.toContainText(/private test marker|HTTP|KRW|passport/i);
  await expect(h.locator('#sgAnswerTitle,#sgQuestionTitle,#sgMatchesTitle,.sg-doc')).toHaveCount(0);
  await page.unroute(rules, unavailable);
  await h.locator('[data-sg-action=retry]').click();
  await expect(h).toContainText(/extension/i);
  await expect(h).toHaveAttribute('aria-busy', 'false');
  await expect(h.locator(menu)).toHaveCount(0);
  await expect(h).toContainText('D-2-2');
});

test('Back during a slow task cannot be undone by a late response', async ({ page }) => {
  const release = await hold(page, rules);
  try {
    await page.goto('/index.html?q=D-2');
    await page.locator(extension).click();
    await expect(page.locator('#statusGuidance')).toHaveAttribute('aria-busy', 'true');
    await page.goBack();
    await expect(page.locator(menu)).toBeVisible();
  } finally {
    release();
  }
  await page.waitForFunction(() =>
    performance.getEntriesByType('resource').some((x) => x.name.endsWith('status-guidance-202609.json')),
  );
  await page.waitForFunction(() => document.body.dataset.sgState === 'ready');
  await expect(page.locator(menu)).toBeVisible();
  await expect(page.locator(extension)).toBeFocused();
});

test('a task in the query always uses full guidance, never the status picker', async ({ page }) => {
  const urls = requests(page);
  await page.goto('/index.html?lang=ko&q=' + encodeURIComponent('D-2-2 연장'));
  await expect(page.locator('body')).toHaveAttribute('data-sg-state', 'ready');
  await expect(page.locator('#statusGuidance')).toContainText('연장');
  expect(urls).toEqual(['status-guidance-202609.json']);
});

test('the task stays readable and can be left during loading when tab storage rejects writes', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (String(key).startsWith('visable.sg.')) throw new DOMException('denied', 'SecurityError');
      return set.call(this, key, value);
    };
  });
  await page.setViewportSize({ width: 320, height: 568 });
  const release = await hold(page, rules);
  try {
    await page.goto('/index.html?lang=de&q=D-2');
    await page.locator(extension).click();
    const h = page.locator('#statusGuidance');
    await expect(h.locator('#sgHeading')).toHaveText('D-2 · Aufenthaltsverlängerung');
    await expect(h.locator('[role=status]')).toHaveText('Hinweise werden geladen…');
    await page.evaluate(() => window.applyLanguage('ar'));
    await expect(h).toHaveAttribute('lang', 'ar');
    await expect(h).toHaveAttribute('dir', 'rtl');
    await expect(h.locator('#sgHeading')).toContainText('تمديد مدة الإقامة');
    await expect(h.locator('[role=status]')).toHaveText('جارٍ تحميل الإرشادات…');
    const back = h.locator('[data-sg-action=back]');
    await expect(back).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      0,
    );
    await back.click();
    await expect(page.locator(menu)).toBeVisible();
    await expect(page.locator(extension)).toBeFocused();
  } finally {
    release();
  }
  await page.waitForFunction(() =>
    performance.getEntriesByType('resource').some((x) => x.name.endsWith('status-guidance-202609.json')),
  );
  await expect(page.locator(menu)).toBeVisible();
  await expect(page.locator(extension)).toBeFocused();
});
