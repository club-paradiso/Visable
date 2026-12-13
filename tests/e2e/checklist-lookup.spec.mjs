import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const open = (lang) => '/immigration-checklists.html?lang=' + lang + '#search-section';
const original = JSON.parse(readFileSync('data/immigration-checklists/extension-202609.json', 'utf8')).items;
const sample = original.filter((row) => row.required_text.includes('여권 사본'));
const input = '#query';
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('translated names narrow the actual records, show whose copy it is, and never leave the browser', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(open('fr'));
  await page.fill(input, 'Copie du passeport');
  const excerpts = page.locator('#cards .ic-excerpt q');
  expect(sample).toHaveLength(13);
  await expect(page.locator('#cards .code-pill')).toHaveText(sample.map((row) => row.status_code));
  // These 13 source records have 14 separate mentions. F-3-18 has both.
  await expect(excerpts).toHaveCount(14);
  await expect(excerpts).toHaveText(
    sample.flatMap((row) =>
      row.required_text
        .split(/[;,]/)
        .map((s) => s.trim())
        .filter((s) => s.includes('여권 사본')),
    ),
  );
  await expect(page.locator('.doc-card').filter({ hasText: 'F-3-18' }).locator('q')).toHaveText([
    '여권 사본',
    '주체류자 여권 사본·외국인등록증',
  ]);
  await expect(excerpts.last()).toHaveAttribute('lang', 'ko');
  await expect(excerpts.last()).toHaveText('주체류자 여권 사본·외국인등록증');
  const outbound = [];
  page.on('request', (r) => outbound.push(r.url()));
  const start = page.url();
  for (const [q, total] of [
    ['Passeport', 198],
    ['Copie du passeport', 13],
    ['D10-1 Copie du passeport', 6],
    ['F-2-T1 Copie du passeport', 1],
    ['F-2-T1 여권 사본', 1],
    ['D-1 Copie du passeport', 0],
    ['여권 사본', 13],
  ]) {
    await page.fill(input, q);
    await expect(page.locator('#count')).toHaveText('Listes par situation · ' + total);
  }
  expect(outbound).toEqual([]);
  await expect(page).toHaveURL(start);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.locator('#cards .card-quick-cta').last().click();
  await expect(page.locator('#summary-code-tag')).toContainText('F-2-T1');
  await expect(page.locator('#baseline-docs-list')).toContainText('주체류자 여권 사본·외국인등록증');
});

test('a delayed label pack updates an empty result without losing a typed term or focus', async ({
  page,
}) => {
  let start, release;
  const ready = new Promise((r) => (start = r)),
    waiting = new Promise((r) => (release = r));
  await page.route('**/document_terms/de.json', async (route) => {
    start();
    await waiting;
    await route.continue();
  });
  try {
    await page.goto(open('de'), { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#count')).toContainText('224');
    await ready;
    await page.fill(input, 'Kopie des Reisepasses');
    await expect(page.locator('#cards .empty')).toBeVisible();
    release();
    await expect(page.locator('#cards .doc-card')).toHaveCount(13);
    await expect(page.locator(input)).toBeFocused();
    await expect(page.locator(input)).toHaveValue('Kopie des Reisepasses');
    await page.fill(input, 'E7');
    await expect(page.locator('#cards .doc-card')).toHaveCount(15);
    await page.selectOption('#lang-select', 'vi');
    await expect(page.locator(input)).toHaveValue('E7');
    await page.fill(input, 'ban sao ho chieu');
    await expect(page.locator('#cards .doc-card')).toHaveCount(13);
  } finally {
    release();
  }
});

test('a missing title pack leaves Korean, code, English aliases and the original text usable', async ({
  page,
}) => {
  await page.route('**/document_terms/es.json', (r) => r.abort());
  await page.goto(open('es'));
  for (const q of ['D-2-3 여권', 'D-2-3 passport', 'D-2-3']) {
    await page.fill(input, q);
    await expect(page.locator('.doc-card .code-pill')).toHaveText(['D-2-3']);
  }
  await page.locator('.ic-reference summary').first().click();
  await expect(page.locator('.ic-reference .doc-block').first()).toContainText('여권');
  await expect(page.locator('#cards')).not.toContainText('undefined');
});
