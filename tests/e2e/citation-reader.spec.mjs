import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { openGuidance } from './helpers/open-guidance.mjs';

const stay = 'stay_manual_2026_11_02_pdf';
const visa = 'visa_manual_2026_10_19_pdf';
const passage = '학사일정을 고려한 체류기간 부여';
const readPages = (id) => JSON.parse(readFileSync('data/manual-corpus/' + id + '.json', 'utf8'));
const pages = readPages(stay);
const modal = '#civicPageDialog[open]';
const next = '[data-cs-shift="1"]',
  prev = '[data-cs-shift="-1"]';
test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
async function fromSearch(page) {
  await page.goto('/index.html?lang=ko');
  const box = page.locator('#civicQuery');
  await box.fill('D-2-6 연장');
  await box.press('Enter');
  await expect(page.locator('#sgMatches')).toBeVisible();
  const guide = await openGuidance(page);
  const button = guide.locator('.sg-course-source button');
  await button.click();
  return button;
}
async function open(page, id, number) {
  await page.evaluate(([id, n]) => window.VisableCivicSearch.openPage(id, n), [id, number]);
}
async function checkStay(page, n) {
  const dialog = page.locator(modal);
  await expect(dialog.locator('.cs-page-nav bdi')).toHaveText(n + ' / 813');
  await expect(dialog.locator('.cs-pdf-link')).toHaveAttribute(
    'href',
    'docs/source-manuals/2026-11-02/stay_manual_261102.pdf#page=' + n,
  );
  await expect(dialog.locator('pre')).toHaveAttribute('dir', 'ltr');
  expect(await dialog.locator('pre').textContent()).toBe(pages[n - 1].text);
  await expect(dialog.locator('.cs-page-body')).toHaveJSProperty('scrollTop', 0);
}
test('the D-2 source lands on its literal passage, reads onto p.43, and returns to the invoking button', async ({
  page,
}) => {
  const loads = [];
  page.on('request', (r) => {
    if (r.url().includes('manual-corpus/')) loads.push(r.url().split('/').pop());
  });
  const button = await fromSearch(page);
  const dialog = page.locator(modal);
  await checkStay(page, 42);
  await expect(dialog.locator('mark')).toHaveText(passage);
  await expect(dialog.locator('#civicPageTitle')).toHaveText(passage);
  await expect(dialog.locator('#csPagePrefix')).toBeHidden();
  const more = dialog.getByRole('button', { name: '이 쪽의 앞부분' });
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.locator('#csPagePrefix')).toBeVisible();
  await expect(dialog.locator('#csPagePrefix')).toContainText('한국어 능력');
  await dialog.locator('.cs-page-body').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await dialog.getByRole('button', { name: '다음 쪽' }).click();
  await checkStay(page, 43);
  await expect(dialog.locator(next)).toBeFocused();
  await expect(dialog.locator('mark')).toHaveCount(0);
  await expect(dialog.locator('pre')).toContainText('1월 말, 7월말로 조정하여 허가');
  await expect(dialog.locator('pre')).toContainText('야간');
  await dialog.locator(prev).press('Enter');
  await checkStay(page, 42);
  await expect(dialog.locator('mark')).toHaveText(passage);
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  expect(loads).toEqual(['catalog.json', stay + '.json']);
  await open(page, stay, 42);
  await expect(dialog.locator('mark')).toHaveCount(0);
  await expect(dialog.locator('#civicPageTitle')).toHaveText(pages[41].heading);
});
test('at the first and last pages of both editions, tab focus and arrows stay inside the same book', async ({
  page,
}) => {
  await page.goto('/index.html?lang=en');
  const dialog = page.locator(modal);
  for (const [id, last] of [
    [visa, 519],
    [stay, 813],
  ]) {
    await open(page, id, 2);
    await dialog.getByRole('button', { name: 'Previous page' }).click();
    await expect(dialog.locator(prev)).toBeDisabled();
    await expect(dialog.locator(next)).toBeFocused();
    await expect(dialog.locator('.cs-page-nav bdi')).toHaveText('1 / ' + last);
    await expect(dialog.locator('[role="status"]')).toContainText('page 1');
    await open(page, id, last - 1);
    await dialog.locator(next).press('Enter');
    await expect(dialog.locator(next)).toBeDisabled();
    await expect(dialog.locator(prev)).toBeFocused();
    await expect(dialog.locator('.cs-page-nav bdi')).toHaveText(last + ' / ' + last);
    await expect(dialog.locator('.cs-pdf-link')).toHaveAttribute(
      'href',
      new RegExp('manual_.*pdf#page=' + last + '$'),
    );
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(dialog).not.toBeVisible();
  }
});
test('failed or malformed source data can be retried and do not remove the PDF route', async ({ page }) => {
  let attempt = 0;
  await page.route('**/manual-corpus/' + stay + '.json', (r) => {
    attempt++;
    if (attempt === 1) return r.abort();
    if (attempt === 2)
      return r.fulfill({ json: [{ source_id: stay, page: 1, text: 'Unverified', heading: 'Invalid' }] });
    return r.continue();
  });
  const opener = await fromSearch(page);
  const dialog = page.locator(modal);
  for (let i = 0; i < 2; i++) {
    await expect(dialog.getByRole('alert')).toContainText('불러오지 못했습니다');
    await expect(dialog.locator('pre')).toHaveCount(0);
    await expect(dialog.locator('.cs-pdf-link')).toHaveAttribute('href', /261102\.pdf#page=42$/);
    await dialog.getByRole('button', { name: '다시 시도' }).click();
  }
  await checkStay(page, 42);
  expect(attempt).toBe(3);
  await expect(dialog.locator('mark')).toHaveText(passage);
  await dialog.locator('[data-cs-close]').click();
  await expect(opener).toBeFocused();
});
test('a slow first book cannot reopen the dialog or replace a newer citation', async ({ page }) => {
  let resume;
  const gate = new Promise((resolve) => {
    resume = resolve;
  });
  const path = '**/manual-corpus/' + stay + '.json';
  await page.route(path, async (r) => {
    await gate;
    await r.continue();
  });
  await page.goto('/index.html?lang=ko');
  const dialog = page.locator(modal);
  const pending = page.waitForRequest(path);
  await page.evaluate((id) => {
    window.delayedReader = window.VisableCivicSearch.openPage(id, 42);
  }, stay);
  try {
    await pending;
    await expect(dialog.locator('[aria-busy=true]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await open(page, visa, 2);
  } finally {
    resume();
  }
  await page.evaluate(() => window.delayedReader);
  await expect(dialog.locator('.cs-pdf-link')).toHaveAttribute('href', /261019\.pdf#page=2$/);
  await expect(dialog.locator('pre')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});
test('RTL, narrow and landscape retain Korean source direction, native text selection and focus targets', async ({
  page,
}) => {
  await page.goto('/index.html?lang=ar');
  const dialog = page.locator(modal);
  await open(page, stay, 813);
  await expect(dialog.locator(prev)).toHaveAccessibleName('الصفحة السابقة');
  await expect(dialog.locator('pre')).toHaveAttribute('lang', 'ko');
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await expect(dialog.locator('.cs-page-body')).toBeInViewport();
    const measures = await dialog.evaluate((d) => {
      const bar = d.querySelector('.cs-page-bar'),
        body = d.querySelector('.cs-page-body');
      const buttons = [...bar.querySelectorAll('button,a')].map((a) => a.getBoundingClientRect());
      return {
        overflow: [d, body, bar].map((e) => e.scrollWidth - e.clientWidth),
        row: Math.max(...buttons.map((r) => r.top)) - Math.min(...buttons.map((r) => r.top)),
        min: Math.min(...buttons.flatMap((r) => [r.height, r.width])),
        usable: body.clientHeight,
      };
    });
    expect(Math.max(...measures.overflow)).toBeLessThanOrEqual(1);
    expect(measures.row).toBeLessThanOrEqual(1);
    expect(measures.min).toBeGreaterThanOrEqual(44);
    expect(measures.usable).toBeGreaterThan(128);
  }
});

test('Back closes the reader before leaving the answer and Forward restores page and scroll without saving them', async ({
  page,
}) => {
  const opener = await fromSearch(page);
  const dialog = page.locator(modal);
  await checkStay(page, 42);
  const entry = await page.evaluate(() => ({
    count: history.length,
    url: location.href,
    state: history.state,
  }));
  expect(entry.state.vsTool).toBe('citation');
  await dialog.locator(next).click();
  await checkStay(page, 43);
  const offset = await dialog.locator('.cs-page-body').evaluate(async (area) => {
    area.scrollTop = 240;
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return area.scrollTop;
  });
  expect(offset).toBeGreaterThan(150);
  expect(
    await page.evaluate(() => ({ count: history.length, url: location.href, state: history.state })),
  ).toEqual(entry);
  expect(JSON.stringify(entry.state)).not.toContain(stay);
  await page.goBack();
  await expect(dialog).toBeHidden();
  await expect(opener).toBeFocused();
  await expect(page.locator('#statusGuidance')).toHaveAttribute('data-sg-view', 'guide');
  expect(await page.evaluate(() => ({ ...history.state, vsTool: 'citation' }))).toEqual(entry.state);
  await page.goForward();
  await expect(dialog.locator('.cs-page-nav bdi')).toHaveText('43 / 813');
  await expect(dialog.locator('.cs-page-body')).toHaveJSProperty('scrollTop', offset);
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect.poll(() => page.evaluate(() => history.state?.vsTool || '')).toBe('');
  await page.goBack();
  await expect(page.locator('#sgMatches')).toBeVisible();
  await expect(dialog).toHaveCount(0);
});

test('reload or disabled history never creates a stale source route', async ({ page }) => {
  const opener = await fromSearch(page);
  const dialog = page.locator(modal);
  await checkStay(page, 42);
  await page.reload();
  await expect(opener).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => history.state?.vsTool || '')).toBe('');
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const entry = await page.evaluate(() => {
    history.replaceState = function () {
      throw new DOMException('History unavailable', 'SecurityError');
    };
    const push = history.pushState;
    history.pushState = function (...args) {
      if (args[0]?.vsTool === 'citation') throw new DOMException('History unavailable', 'SecurityError');
      return push.apply(this, args);
    };
    return history.length;
  });
  await opener.click();
  await checkStay(page, 42);
  await dialog.locator('[data-cs-close]').click();
  await expect(opener).toBeFocused();
  expect(await page.evaluate(() => history.length)).toBe(entry);
  expect(errors).toEqual([]);
  await expect(page.locator('#statusGuidance')).toHaveAttribute('data-sg-view', 'guide');
});

test('the earlier part of a cited page stays expanded on same-tab Forward', async ({ page }) => {
  await fromSearch(page);
  const dialog = page.locator(modal);
  await dialog.locator('[aria-controls=csPagePrefix]').click();
  await expect(dialog.locator('#csPagePrefix')).toBeVisible();
  await page.goBack();
  await expect(dialog).toBeHidden();
  await page.goForward();
  await expect(dialog.locator('#csPagePrefix')).toBeVisible();
  await expect(dialog.locator('[aria-controls=csPagePrefix]')).toHaveAttribute('aria-expanded', 'true');
  await expect(dialog.locator('mark')).toHaveText(passage);
});
