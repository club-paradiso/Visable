import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const catalog = JSON.parse(readFileSync('data/manual-reader/catalog.json', 'utf8'));
const pdf = JSON.parse(readFileSync('data/manual-corpus/catalog.json', 'utf8'));
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
async function status(page, q, lang = 'ko') {
  await page.goto('/index.html?lang=' + lang);
  await page.fill('#civicQuery', q);
  await page.press('#civicQuery', 'Enter');
  await expect(page.locator('#sb-tab-source')).toBeVisible();
  return page.locator('#sb-panel-source');
}
test('the reader and the numbered citation open their own editions without eager requests', async ({
  page,
}) => {
  const dates = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/manual-reader/catalog.json')) dates.push(r.url());
  });
  const panel = await status(page, 'D-2');
  expect(dates).toHaveLength(0);
  await page.locator('#sb-tab-source').click();
  for (const [tab, domain] of [
    ['s', 'stay'],
    ['v', 'visa_issuance'],
  ]) {
    const reader = panel.locator('a[href$="#c-D-2.' + tab + '"]');
    await expect(reader).toContainText('HWP ' + catalog.sources[tab].date);
    await expect(reader).not.toContainText('PDF');
    if (catalog.sources[tab].approval_state === 'needs_review')
      await expect(reader).toContainText('내용 검토 중');
    const edition = pdf.sources.find((s) => s.domain === domain);
    const book = panel.locator('a[data-edition=pdf][href^="' + edition.file + '"]');
    await expect(book).toContainText(edition.date);
    await expect(book).not.toContainText(catalog.sources[tab].date);
    await expect(book).toHaveAttribute('rel', /noopener/);
    const pp = await book.getAttribute('href');
    const range = Number(pp.split('#page=')[1]);
    expect(range).toBeGreaterThan(0);
    expect(range).toBeLessThanOrEqual(edition.pages);
    await expect(book).toContainText('PDF ' + range + '–');
  }
  expect(dates).toHaveLength(1);
  await panel.locator('a[href$=".s"]').click();
  await expect(page.locator('#mr-app')).toHaveAttribute('data-chapter', 'D-2.s');
  await page.goBack();
  await expect(panel).toBeVisible();
  await expect(panel.locator('a[href$=".s"]')).toBeFocused();
});

test('a failed reader index keeps both PDFs and no made-up edition, reopening retries', async ({ page }) => {
  let count = 0;
  await page.route('**/data/manual-reader/catalog.json', (r) => (++count === 1 ? r.abort() : r.continue()));
  const panel = await status(page, 'F-4');
  await page.locator('#sb-tab-source').click();
  await expect(panel.locator('a[data-edition=pdf]')).toHaveCount(2);
  const reader = panel.locator('a[href$="dongpo.s"]');
  await expect(reader).toContainText('매뉴얼 확인 필요');
  await expect(reader).not.toContainText('2026-11-02');
  await expect(reader).not.toContainText('HWP');
  await page.locator('#sb-tab-tool').click();
  await page.locator('#sb-tab-source').click();
  await expect(reader).toContainText(catalog.sources.s.date);
  expect(count).toBe(2);
});

test('a regional status keeps the stay-only chapter and both parent sources in the current language', async ({
  page,
}) => {
  const panel = await status(page, 'E-7-4R', 'ja');
  await page.locator('#sb-tab-source').click();
  const reader = panel.locator('a[data-edition=reader]');
  await expect(reader).toHaveCount(3);
  await expect(panel.locator('a[href$="regional.v"]')).toHaveCount(0);
  await expect(panel.locator('a[href$="E-7.v"]')).toContainText(catalog.sources.v.date);
  await panel.locator('a[href$="regional.s"]').click();
  await expect(page.locator('#mr-app')).toHaveAttribute('data-chapter', 'regional.s');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
});
