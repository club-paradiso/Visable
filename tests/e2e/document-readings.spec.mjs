import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const phrases = (locale) =>
  JSON.parse(readFileSync(`data/document_terms/${locale}.json`, 'utf8')).reading.terms;
const row = (page, label) =>
  page.locator('#baseline-docs-list .checklist-item').filter({ hasText: label }).first();
const dialog = '#documentLibrary[open]';
test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('the same drug test wording opens a reading in search and the checklist, never a guessed form or requirement', async ({
  page,
}) => {
  const word = phrases('en').drugTest;
  await page.goto('/index.html?lang=en');
  const q = page.locator('#civicQuery');
  await q.fill(word.title);
  await q.press('Enter');
  await page.locator('.vs-hits [data-library=term_drugTest]').click();
  const sheet = page.locator(dialog);
  await expect(sheet.locator('.dl-meaning')).toHaveText(word.meaning);
  await expect(sheet.locator('.dl-canonical')).toHaveText('마약검사확인서');
  await expect(sheet.locator('[data-dl-form],.dl-rule,input[type=checkbox]')).toHaveCount(0);
  const example = sheet.locator('a[href*="immigration-checklists.html"]');
  await expect(example).toHaveAttribute(
    'href',
    'immigration-checklists.html?procedure=registration&scenario=r-0404&lang=en',
  );
  await expect(example).toHaveText(/2026\.09/);
  const [popup] = await Promise.all([page.waitForEvent('popup'), example.click()]);
  try {
    const check = row(popup, '마약검사확인서');
    await expect(check.locator('.ic-doc-translation')).toHaveText(word.title);
    await expect(check.getByRole('button')).toHaveAttribute('data-library', '');
    await check.getByRole('button').click();
    const detail = popup.locator(dialog);
    await expect(detail.locator('.dl-meaning')).toHaveText(word.meaning);
    await expect(detail.locator('.dl-source')).toHaveAttribute('open', /.*/);
    await expect(detail.locator('.dl-source')).toContainText('마약검사확인서');
    await expect(detail.locator('.dl-list button,[data-dl-form]')).toHaveCount(0);
  } finally {
    await popup.close();
  }
  await expect(sheet.locator('.dl-meaning')).toHaveText(word.meaning);
  await page.goto('/immigration-checklists.html?procedure=registration&scenario=r-0413&lang=en');
  await row(page, '법무부 지정 의료기관 마약검사확인서').getByRole('button').click();
  await expect(sheet.locator('.dl-meaning')).toHaveText(phrases('en').designatedDrugTest.meaning);
});

test('full translated choices stay one line item, with its own conditions, accessible name and stored checkbox', async ({
  page,
}) => {
  await page.goto('/immigration-checklists.html?procedure=extension&scenario=e-0713&lang=en');
  const item = row(page, '임신 시 임신진단서 또는 산모수첩');
  await expect(item.locator('.ic-doc-translation')).toHaveText(phrases('en').pregnancy.title);
  await expect(item.getByRole('checkbox')).toHaveCount(1);
  await item.getByRole('checkbox').check();
  await page.selectOption('#lang-select', 'ar');
  await expect(item.locator('.ic-doc-translation')).toHaveText(phrases('ar').pregnancy.title);
  await expect(item.getByRole('checkbox')).toBeChecked();
  const trigger = item.getByRole('button');
  await expect(trigger).toHaveAttribute('data-library', '');
  await trigger.click();
  const sheet = page.locator(dialog);
  await expect(sheet.locator('.dl-meaning')).toHaveText(phrases('ar').pregnancy.meaning);
  await expect(sheet.locator('.dl-source')).toContainText('임신 시 임신진단서 또는 산모수첩');
  expect(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(page.locator('#baseline-docs-list input:checked')).toHaveCount(1);
});

test('authored Traditional Chinese keeps its script and both spellings find the same term', async ({
  page,
}) => {
  await page.goto('/index.html?lang=zh-TW#document-library');
  const data = phrases('zh-TW').employerIdentity;
  const d = page.locator(dialog);
  const input = d.locator('input[type=search]');
  for (const word of ['雇主的身分證件', '僱主的身分證件']) {
    await input.fill(word);
    const choice = d.locator('.dl-list button').first();
    await expect(choice).toContainText(data.title);
    await choice.click();
    await expect(d.locator('.dl-title')).toHaveText(data.title);
    await expect(d.locator('.dl-meaning')).toHaveText(data.meaning);
    await d.locator('header button').first().click();
    await expect(choice).toBeFocused();
  }
});

test('if a reading is missing the checklist still opens the complete original with official links', async ({
  page,
}) => {
  await page.route('**/document_terms/en.json', (r) => r.abort());
  await page.goto('/immigration-checklists.html?procedure=extension&scenario=e-0640&lang=en');
  const item = row(page, '신분증 사본');
  await item.getByRole('button').click();
  const sheet = page.locator(dialog);
  await expect(sheet.locator('.dl-source')).toHaveAttribute('open', /.*/);
  await expect(sheet.locator('.dl-source')).toContainText('신분증 사본');
  await expect(sheet.locator('.dl-meaning,.dl-list button,[data-dl-form]')).toHaveCount(0);
  await expect(sheet.locator('.dl-note').first()).toContainText('unavailable');
  await expect(sheet.locator('a[href="tel:1345"]')).toBeVisible();
});
