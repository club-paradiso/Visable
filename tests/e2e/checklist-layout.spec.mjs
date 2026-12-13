import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const start = (id, lang) => {
  const procedure = id.startsWith('e-') ? 'extension' : 'registration';
  return `/immigration-checklists.html?procedure=${procedure}&scenario=${id}&lang=${lang}`;
};

test('progress and the first document fit common phones without losing scope, edition or original text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [id, lang] of [
    ['e-0666', 'ko'],
    ['r-0350', 'en'],
    ['r-0495', 'fr'],
  ]) {
    await page.goto(start(id, lang));
    await expect(page.locator('#guided-step-4 .step-desc')).toBeInViewport();
    await expect(page.locator('#summary-provenance')).toBeInViewport();
    await expect(page.locator('#ic-save')).toBeInViewport();
    await expect(page.locator('#summary-review-tag')).toBeInViewport();
    await expect(page.locator('#baseline-docs-list input').first()).toBeInViewport({ ratio: 1 });
    const proc = page.locator('#summary-proc-tag');
    expect(
      await proc.evaluate((el) => {
        const style = getComputedStyle(el);
        return style.color !== style.backgroundColor;
      }),
    ).toBe(true);
    await page.locator('#ic-raw summary').click();
    await expect(page.locator('#ic-raw [lang=ko]').first()).toBeVisible();
  }
});

test('a keyboard user can visit the office notes and return to the same progress without sharing an office', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(start('e-0666', 'ko'));
  const initial = page.url();
  const first = page.locator('#baseline-docs-list input').first();
  await first.check();
  await page.locator('#ic-office').press('Enter');
  const office = page.locator('#office-group-sec #checklist-office-select');
  await expect(office).toBeFocused();
  await expect(office).toBeInViewport();
  await office.selectOption('incheon');
  await expect(page.locator('#office-docs-content')).toContainText('인천출입국');
  await page.locator('#ic-back-to-items').press('Enter');
  await expect(page.locator('#progress-title')).toBeFocused();
  await expect(page.locator('#progress-title')).toBeInViewport();
  await expect(page.locator('#ic-office')).toContainText('인천출입국');
  await expect(first).toBeChecked();
  await expect(office).toHaveValue('incheon');
  await expect(page).toHaveURL(initial);
  await expect(page.locator('#progress-fraction')).toContainText('1 /');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('small screens retain the registration exemption and issuance warning before the checklist', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [id, lang, notice] of [
    ['r-0337', 'vi', '#summary-exception'],
    ['r-0494', 'ar', '#summary-publication'],
  ]) {
    await page.goto(start(id, lang));
    await expect(page.locator(notice)).toBeInViewport();
    await expect(page.locator(notice)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});
