import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const GUIDE = '**/data/e7-guide/moj_e7guide.json*';
const CROSSWALK = '**/data/e7-guide/manual_code_check.json*';
const json = (name) =>
  JSON.parse(readFileSync(new URL('../../data/e7-guide/' + name + '.json', import.meta.url), 'utf8'));
test.use({ locale: 'ko-KR' });

test('changes of tab and language wait for the guide and use the latest destination', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(GUIDE, async (route) => {
    await wait;
    await route.continue();
  });
  await page.goto('/e7-guide.html?lang=ko', { waitUntil: 'domcontentloaded' });
  try {
    await page.evaluate(() => (location.hash = 'e74'));
    await expect(page).toHaveURL(/#e74$/);
    await page.selectOption('#language', 'en');
    await page.evaluate(() => (location.hash = 'foreigner?code=2224'));
    await expect(page).toHaveURL(/#foreigner\?code=2224$/);
    await expect(page.locator('#p-foreigner')).toBeHidden();
    await expect(page.locator('#p-e74')).toBeHidden();
    await expect(page.locator('#boot')).toBeVisible();
  } finally {
    release();
  }
  await expect(page.locator('#p-foreigner [data-chosen]')).toContainText('2224');
  await expect(page.locator('#tabs [aria-current]')).toHaveText('Worker check');
  expect(errors).toEqual([]);
});

test('a mixed snapshot is not used for wage advice and changing route cannot reveal a calculation', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const data = json('moj_e7guide');
  data.BASE.wageE71 = 1;
  await page.route(GUIDE, (route) => route.fulfill({ json: data }), { times: 1 });
  await page.goto('/e7-guide.html#foreigner?code=2224');
  await expect(page.locator('#boot [role=alert]')).toContainText('자료를 불러오지 못했어요');
  await expect(page.locator('#boot [role=alert]')).not.toContainText(/HTTP|Error|fetch|digest|sha256/i);
  await page.evaluate(() => (location.hash = 'e74'));
  await expect(page.locator('main .page:visible')).toHaveCount(0);
  await page.selectOption('#language', 'en');
  await expect(page.locator('#boot [role=alert]')).toContainText('1345');
  await expect(page.locator('#retryGuide')).toHaveAccessibleName(/Retry/i);
  await page.click('#retryGuide');
  await expect(page.locator('#p-e74')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a modified comparison cannot silently suppress an occupation code warning', async ({ page }) => {
  const crosswalk = json('manual_code_check');
  crosswalk.codes['2241'].status = 'match';
  await page.route(CROSSWALK, (route) => route.fulfill({ json: crosswalk }));
  await page.goto('/e7-guide.html#occ?code=2241');
  await expect(page.locator('#occ-detail-title')).toBeVisible();
  await expect(page.locator('#banners')).toContainText('매뉴얼 직종코드');
  await expect(page.locator('#banners a[href*="manual.html"]')).toBeVisible();
});

test('an unresponsive crosswalk does not lock out the guide and a late response cannot replace the notice', async ({
  page,
}) => {
  await page.clock.install();
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const request = page.waitForRequest(CROSSWALK);
  await page.route(CROSSWALK, async (route) => {
    await pending;
    await route.continue().catch(() => {});
  });
  await page.goto('/e7-guide.html?lang=en#occ?code=2241', { waitUntil: 'domcontentloaded' });
  await request;
  try {
    await page.clock.fastForward(10000);
    await expect(page.locator('#occ-detail-title')).toBeVisible();
    await expect(page.locator('#banners')).toContainText('code comparison');
  } finally {
    release();
  }
  await page.clock.fastForward(5000);
  await expect(page.locator('#banners')).toContainText('code comparison');
});
