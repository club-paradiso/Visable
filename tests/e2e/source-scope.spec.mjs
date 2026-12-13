import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (route) => route.abort());
  await page.route('**/api/**', (route) => route.abort());
});

test('an index heading must not become the subject of a different checklist', async ({ page }) => {
  await page.goto('/immigration-checklists.html?lang=ko&procedure=extension&code=F-1-22');
  await expect(page.locator('#guided-step-3')).toBeVisible();
  await expect(page.locator('#step-3-review')).toContainText('1345');
  const choice = page.locator('#scenario-selection-grid button');
  await expect(choice).toHaveCount(1);
  await expect(choice).toContainText('고액투자자 가사보조인');
  await expect(choice).not.toContainText('가족');
  await choice.click();
  await expect(page.locator('#summary-code-tag')).toHaveText('F-1-22');
  await expect(page.locator('#summary-scenario-title')).toContainText('고액투자자 가사보조인');
  await expect(page.locator('#summary-review-scope')).toContainText('1345');
  await page.locator('#lang-select').selectOption('en');
  await expect(page.locator('#summary-review-scope')).toContainText('1345');
  await expect(page.locator('#summary-scenario-title')).not.toContainText('Family of a high-value investor');
  await expect(page.locator('#ic-raw')).toBeVisible();
  await page.goto('/immigration-checklists.html?lang=de&procedure=change&scenario=c-0211');
  await expect(page.locator('#summary-scenario-title')).toContainText('F-2-99');
  await expect(page.locator('#summary-review-scope')).toContainText('1345');
});

test('an old code stays readable, without proposing a new application', async ({ page }) => {
  await page.goto('/index.html?lang=ko');
  await page.fill('#civicQuery', 'F-1-72 연장');
  await page.press('#civicQuery', 'Enter');
  await expect(page.locator('#sgScopeNote')).toContainText('1345');
  await expect(page.locator('.sg-interp-name')).toHaveCount(0);
  // Global navigation may still open the My Stay home page.
  const stay = page.locator('#statusGuidance a[href^="prepare.html"]');
  for (const link of await stay.all()) await expect(link).toHaveAttribute('href', 'prepare.html');
  await expect(
    page.locator(
      '#statusGuidance a[href*="visa_code="],#statusGuidance a[href*="procedure="],#statusGuidance a[href*="selected_procedure_key="]',
    ),
  ).toHaveCount(0);
  await page.goto('/prepare.html?lang=en&procedure=status_change&current=F-1-72');
  await expect(page.locator('#current')).toHaveValue('F-1-72');
  await expect(page.locator('#current-note')).toContainText('1345');
  for (const value of ['C-3-11', 'F-1-72', 'F-2-1', 'F-2-10']) {
    await expect(page.locator(`#target option[value="${value}"]`)).toHaveCount(0);
    await expect(page.locator(`#current option[value="${value}"]`)).toHaveCount(1);
  }
  await expect(page.locator('#target option[value="F-1-22"]')).toHaveCount(1);
  await page.goto('/immigration-checklists.html?procedure=extension&lang=ar&scenario=e-0733');
  await expect(page.locator('#ic-raw')).toBeVisible();
  await expect(page.locator('#summary-review-scope')).toContainText('1345');
  await expect(page.locator('#summary-review-scope')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('#summary-scenario-title')).toContainText('구 영주신청자 가족');
  await expect(page.locator('#summary-code-tag')).toHaveText('F-1-72');
});

test('review notes preserve all personal records and are scoped to known headings', async ({ page }) => {
  await page.goto('/prepare.html?lang=ko');
  const checks = await page.evaluate(() => {
    const {
      PrepCodePicker: picker,
      VisableStatusLabels: labels,
      PrepStatusCodes: { codes, copy },
    } = window;
    const failed = [],
      reviewed = [];
    for (const [code, row] of Object.entries(codes)) {
      const original = row.names.ko;
      if (!labels.review(code, 'ko', original)) continue;
      reviewed.push(code);
      for (const locale of Object.keys(copy)) {
        const note = labels.review(code, locale, original);
        if (
          !note.message.includes('1345') ||
          (locale !== 'ko' && /[가-힣]/.test(note.message)) ||
          labels.review(code, locale, 'New edition') ||
          !picker.allowed(code, 'code') ||
          !picker.allowed(code, 'current') ||
          picker.allowed(code, 'target') === note.older ||
          picker.usable(code, 'current') === note.older ||
          picker.caution(code, locale) !== note.message ||
          !new Map(picker.options('target', code, locale)).has(code)
        )
          failed.push([locale, code]);
      }
    }
    return { failed, reviewed };
  });
  expect(checks.failed).toEqual([]);
  expect(checks.reviewed.sort()).toEqual(
    [
      'C-3-11',
      'F-1-1',
      'F-1-72',
      'F-2-1',
      'F-2-10',
      'G-1-19',
      'F-1-21',
      'F-1-22',
      'C-4-5',
      'D-3-12',
      'D-4-2',
      'F-1-12',
      'F-1-15',
      'F-1-23',
      'F-1-24',
      'F-2-7S',
      'F-2-71',
      'F-3-18',
    ].sort(),
  );
});
