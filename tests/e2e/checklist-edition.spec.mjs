import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const start = '/immigration-checklists.html?procedure=registration&scenario=r-0348&lang=en';
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('direct registration and filters agree across reset, language, reload and changing the task', async ({
  page,
}) => {
  await page.goto(start);
  await expect(page.locator('#summary-code-tag')).toContainText('D-2-1');
  await expect(page.locator('[name=procedure]:checked')).toHaveValue('registration');
  await expect(page.locator('#count')).toContainText('172');
  await expect(page.locator('.footer-meta')).toHaveText(
    'Manual edition 2026.09 · Compiled 2026.10.19 · 647 scenarios',
  );
  const checkbox = page.locator('#baseline-docs-list input').first();
  await checkbox.check();
  await page.click('#reset');
  await expect(page.locator('#count')).toContainText('224');
  await expect(page.locator('#query')).toBeFocused();
  await expect(page.locator('#guided-step-4')).toBeHidden();
  await expect(page.locator('#baseline-docs-list input')).toHaveCount(0);
  await expect(page).not.toHaveURL(/registration|r-0348/);
  await page.selectOption('#lang-select', 'ko');
  await expect(page.locator('#guided-step-1')).toBeVisible();
  await page.check('[name=procedure][value=change]');
  await expect(page.locator('#count')).toContainText('251');
  await page.reload();
  await expect(page.locator('[name=procedure]:checked')).toHaveValue('change');
  await expect(page.locator('#count')).toContainText('251');
  await page.goto(start);
  await expect(checkbox).toBeChecked();
  await page.check('[name=procedure][value=extension]');
  await expect(page.locator('#guided-step-1')).toBeVisible();
  await expect(page.locator('#count')).toContainText('224');
  await expect(page.locator('#baseline-docs-list input')).toHaveCount(0);
  await expect(page.locator('[name=procedure]:checked')).toBeInViewport();
});

test('a supplied release carries its own edition to every part of the active view and leaves the archive dated', async ({
  page,
}) => {
  const release = Object.fromEntries(
    ['change', 'extension', 'registration'].map((p) => [
      p,
      JSON.parse(readFileSync('data/immigration-checklists/' + p + '-202609.json')),
    ]),
  );
  delete release.registration.source_document_date;
  release.registration.compiled_date = '2026-02-30';
  release.change.source_document_date = '2026-12';
  release.change.compiled_date = '2026-12-09';
  await page.route('**/api/checklists/published*', (r) => r.fulfill({ json: release }));
  await page.goto(start);
  const selectors = [
    '#summary-provenance',
    '#results .notice strong',
    '.cautions-content .caution-item:nth-child(2) p',
    '.footer-meta',
  ];
  for (const selector of selectors) {
    await expect(page.locator(selector)).toContainText('Manual edition unconfirmed');
    await expect(page.locator(selector)).not.toContainText(
      /2026\.09|September|COMPILED_NEEDS_REVIEW|2026\.02\.30/,
    );
  }
  const snapshot = page.locator('a[href$="snapshot-202609.md"]');
  await expect(snapshot).toHaveCount(2);
  await expect(snapshot.first()).toContainText('Baseline table · 2026.09');
  await page.check('[name=procedure][value=change]');
  await expect(page.locator('#count')).toContainText('251');
  await expect(page.locator('#results .notice strong')).toContainText('Manual edition 2026.12');
  await expect(page.locator('.footer-meta')).toContainText('Compiled 2026.12.09');
  await page.locator('#cards .card-quick-cta').first().click();
  for (const selector of selectors) await expect(page.locator(selector)).toContainText('2026.12');
  await page.selectOption('#lang-select', 'ko');
  await expect(page.locator('.footer-meta')).toContainText('매뉴얼 기준월 2026.12 · 편집일 2026.12.09');
});
