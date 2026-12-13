import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

async function search(page, term, lang = 'ko') {
  await page.goto('/index.html?lang=' + lang);
  const input = page.locator('#civicQuery');
  await input.fill(term);
  await input.press('Enter');
  const note = page.locator('#sgScopeNote');
  await expect(note).toBeVisible({ timeout: 20000 });
  return note;
}

test('unconfirmed codes keep their sources without inheriting a direct application', async ({ page }) => {
  const note = await search(page, 'F-4-11 연장');
  await expect(note).toContainText('현재 쓰이는 세부코드인지 확인되지');
  await expect(page.locator('#sgMatchesTitle')).toHaveAttribute('aria-describedby', 'sgScopeNote');
  await expect(page.locator('[data-result=source]')).toBeVisible();
  const direct = page.locator('[data-result=docs],[data-result=fee],[data-result=form],[data-result=visit]');
  await expect(direct).toHaveCount(0);
  await page.click('[data-result=guide]');
  await expect(note).toBeVisible();
  await expect(page.locator('#sgAnswerTitle')).toHaveAttribute('aria-describedby', 'sgScopeNote');
  await expect(page.locator('.sg-lead').first()).toContainText('참고용');
  await expect(page.locator('#sgDocs')).toBeVisible();
  await expect(page.locator('#sgEvidence')).toBeVisible();
  const shortcuts =
    '.cs-start-prep, .sg-doc-deep-link, [data-action=open-hikorea-guide], a[href^="form-helper.html?"]';
  await expect(page.locator('#statusGuidance').locator(shortcuts)).toHaveCount(0);
});

test('an abolished code links to the stated replacement without switching to it', async ({ page }) => {
  const note = await search(page, 'F-2-6');
  await expect(note).toContainText('2019-10-01');
  await expect(note).toContainText('F-2-99');
  await expect(page.locator('#q')).toHaveValue('F-2-6');
  const alternative = page.locator('#sb-panel-guide [data-sg-value="F-2-99"]');
  await alternative.click();
  await expect(page.locator('#q')).toHaveValue('F-2-99');
  await expect(note).toHaveCount(0);
  await page.goBack();
  await expect(alternative).toBeFocused();
  await expect(note).toContainText('폐지');
});

test('the family restriction reaches children and applies to acquisition, not all work', async ({ page }) => {
  const note = await search(page, 'H-2-7', 'en');
  await expect(note).toContainText('2026-02-12');
  await expect(note).toContainText('existing holders');
  const choices = await page.evaluate(() => window.VisableStatusGuidance.pathChoices());
  for (const code of ['H-2', 'H-2-7', 'D-3-1'])
    expect(choices.find((x) => x.code === code)?.goal).toBe(false);
  for (const code of ['F-2-6', 'E-9-R']) expect(choices.some((x) => x.code === code)).toBe(false);
  expect(choices.find((x) => x.code === 'D-2-2')?.goal).toBe(true);
  await page.click('#sb-panel-guide [data-sg-value=extension]');
  await expect(note).toContainText('existing holders');
  await expect(page.locator('#sgAnswerTitle')).toBeVisible();
  await expect(page.locator('.cs-start-prep')).toBeVisible();
});

test('the D-3 registration cutoff is distinct from the H-2 issuance stop', async ({ page }) => {
  const note = await search(page, 'D-3-1', 'ar');
  await expect(note).toContainText('2006-12-31');
  await expect(note).toContainText('سجلوا');
  await expect(note.locator('.sg-warn')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#sb-tab-source')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
