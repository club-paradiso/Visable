import { test, expect } from '@playwright/test';
const base = '/immigration-checklists.html?lang=';
const step = '#scenario-selection-grid';
const picker = '#status-picker-input';
const results = '#status-candidate-grid .candidate-item-btn';
const title = '#summary-scenario-title';
const caption = title + ' .ic-case-caption';
const direct = '#cards .code-pill';
const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on('pageerror', (e) => errors.get(page).push(e.message));
  await page.route(/^https:/, (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.setViewportSize({ width: 320, height: 650 });
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

test('case terms find the actual applicant, including cross-references, without weakening code filters', async ({
  page,
}) => {
  await page.goto(base + 'en#search-section');
  for (const [query, code] of [
    ['Divorce proceedings in court', 'F-6-1'],
    ['Domestic worker for a high-value investor', 'F-1-22'],
    ['Family accompanying an F-2-99 long-term resident', 'F-3-18'],
    ['F-6-1 divorce proceedings', 'F-6-1'],
    ['D-2-3 passport', 'D-2-3'],
  ]) {
    await page.fill('#query', query);
    await expect(page.locator(direct), query).toHaveText([code]);
    await expect(page.locator('#cards h3[lang=ko]')).toBeVisible();
    expect(page.url()).not.toContain(encodeURIComponent(query));
  }
  for (const query of [
    'F-2-99 divorce proceedings',
    'D-2-3 E-7-4',
    'D-2-99 passport',
    'Family of a high-value investor',
  ]) {
    await page.fill('#query', query);
    await expect(page.locator(direct), query).toHaveCount(0);
  }
  await page.fill('#query', 'Domestic worker for a high-value investor');
  await expect(page.locator('#cards')).toContainText('고액투자자 가사보조인');
  await expect(page.locator('#cards')).toContainText('1345');
  await expect(page.locator('#cards')).not.toContainText('Family of a high-value investor');
});

test('a match leads to that situation with all other choices still accessible and no auto-selection', async ({
  page,
}) => {
  await page.goto(base + 'en');
  await page.click('.task-card[data-procedure=extension]');
  await page.fill(picker, 'Divorce proceedings');
  await expect(page.locator(results)).toHaveCount(1);
  await expect(page.locator(results)).toContainText('이혼소송');
  await expect(page.locator(results)).toContainText('Divorce proceedings');
  await page.click(results);
  const choices = page.locator(step + ' button');
  await expect(choices).toHaveCount(5);
  await expect(page.locator('#guided-step-4')).toBeHidden();
  await expect(choices.first()).toContainText('이혼소송');
  await expect(choices.first()).toContainText('Divorce proceedings');
  await choices.first().click();
  await expect(page.locator(title)).toContainText('이혼소송');
  await expect(page.locator('#summary-code-tag')).toContainText('F-6-1');
  await expect(page.locator(caption)).toHaveText('Divorce proceedings in court');
  await page.selectOption('#lang-select', 'de');
  await expect(page.locator(caption)).toHaveText('Scheidungsverfahren vor Gericht');
  await expect(page.locator(title)).toContainText('이혼소송');
});

test('a heading repeated across subtypes is grouped without merging the underlying document rows', async ({
  page,
}) => {
  await page.goto(base + 'de&procedure=change&code=D-2');
  const group = page.locator(step + ' .ic-common');
  await expect(group.locator('.ic-case-source')).toHaveText('유학 공통 변경');
  await expect(group.locator('button')).toHaveCount(8);
  await expect(page.locator(step + ' button')).toHaveCount(9);
  await expect(group).toContainText('Bachelorstudium');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(1);
  await group.locator('button').filter({ hasText: 'D-2-2' }).click();
  await expect(page.locator('#summary-code-tag')).toContainText('D-2-2');
  await expect(page.locator(title)).toContainText('유학 공통 변경');
  await expect(page.locator(title)).toContainText('Wechsel zum Studienaufenthalt');
  await page.goto(base + 'en&procedure=change&code=C-3');
  await expect(page.locator(step + ' button').first()).toContainText('No standalone list confirmed');
  await page
    .locator(step + ' button')
    .first()
    .click();
  await expect(page.locator('.unlisted-card')).toBeVisible();
  await expect(page.locator('#baseline-docs-list input')).toHaveCount(0);
});

test('lazy captions keep the actual checkbox, focus, original text and an open disclosure', async ({
  page,
}) => {
  let release;
  const wait = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/checklist-cases/en.json', async (r) => {
    await wait;
    await r.continue();
  });
  try {
    await page.goto(base + 'en&procedure=extension&scenario=e-0775', { waitUntil: 'domcontentloaded' });
    await expect(page.locator(title)).toContainText('이혼소송');
    await expect(page.locator(caption)).toBeHidden();
    const box = page.locator('#baseline-docs-list input[type=checkbox]').first();
    await box.check();
    await page.click('#ic-raw summary');
    const original = await page.locator('#ic-raw').textContent();
    await box.focus();
    const before = await box.elementHandle();
    release();
    await expect(page.locator(caption)).toHaveText('Divorce proceedings in court');
    await expect(box).toBeChecked();
    await expect(box).toBeFocused();
    expect(await before.evaluate((el) => el.isConnected)).toBe(true);
    await expect(page.locator('#ic-raw[open]')).toBeVisible();
    expect(await page.locator('#ic-raw').textContent()).toBe(original);
    await page.selectOption('#lang-select', 'ar');
    await expect(page.locator(caption)).toHaveAttribute('lang', 'ar');
    await expect(page.locator(caption)).toHaveAttribute('dir', 'rtl');
    await expect(box).toBeChecked();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(1);
  } finally {
    release();
  }
});

test('a missing translation preserves choice, review flags and source language without showing a wrong heading', async ({
  page,
}) => {
  await page.route('**/checklist-cases/en.json', (r) => r.abort());
  await page.goto(base + 'en&procedure=extension&code=F-1-22');
  await expect(page.locator('#step-3-review')).toContainText('1345');
  const only = page.locator(step + ' button');
  await expect(only).toHaveCount(1);
  await expect(only).toContainText('고액투자자 가사보조인');
  await expect(only).not.toContainText('Family of a high-value investor');
  await only.click();
  await expect(page.locator(title)).toContainText('고액투자자 가사보조인');
  await expect(page.locator(caption)).toBeHidden();
  await expect(page.locator('#summary-review-scope')).toContainText('1345');
  await page.selectOption('#lang-select', 'de');
  await expect(page.locator(caption)).toHaveText('Haushaltshilfe eines Großinvestors');
});

test('a code inside a full heading is searchable under the same family and under a different sponsor', async ({
  page,
}) => {
  await page.goto(base + 'en');
  await page.click('.task-card[data-procedure=extension]');
  await page.fill(picker, 'Short visits · common C-3 extension documents');
  await expect(page.locator(results)).toHaveCount(12);
  await expect(page.locator(results).first()).toContainText('단기방문: C-3 공통 연장서류');
  await page.fill(picker, 'Family accompanying an F-2-99 long-term resident');
  await expect(page.locator(results)).toHaveCount(1);
  await expect(page.locator(results)).toContainText('F-3-18');
  await page.fill(picker, 'F-2-99');
  await expect(page.locator(results)).not.toContainText('F-3-18');
  await expect(page.locator(results).first()).toContainText('F-2-99');
  await page.selectOption('#lang-select', 'ko');
  await page.fill(picker, '단기취업: C-4 공통 연장서류');
  await expect(page.locator(results)).toHaveCount(5);
});
