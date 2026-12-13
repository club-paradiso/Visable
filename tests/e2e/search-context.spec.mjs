import { openGuidance } from './helpers/open-guidance.mjs';
import { test, expect } from '@playwright/test';

test.beforeEach(async ({page}) => {
  await page.route('**/api/**', route=>route.abort());
  await page.goto('/index.html');
  await page.waitForFunction(()=>window.VisableCivicSearch?.suggestions.state().ready);
});

test('a suggested status change keeps both subcodes and the direction', async ({page}) => {
  await page.locator('#civicQuery').fill('E-7-1에서 E-7-4로 변경');
  const first = page.locator('#civicSuggest [role="option"]').first();
  await expect(first).toContainText('E-7-1 → E-7-4');
  await first.click();
  await expect(page.locator('#statusGuidance .sg-interp-code')).toContainText('E-7-1 → E-7-4');
});

test('free text stays out of the URL and restores after back, forward and reload', async ({page}) => {
  const urls = [];
  page.on('request', req=>urls.push(req.url()));
  const input = page.locator('#civicQuery');
  const q = '주소 변경 신고 SYNTHETIC_TOKEN';
  await input.fill(q);
  await input.press('Enter');
  await expect(page.locator('#sgMatches [data-result=form]')).toHaveAttribute('href','form-helper.html?procedure=residence_report&from=search');
  await openGuidance(page);
  const form = page.locator('#statusGuidance .sg-next a[href^="form-helper"]');
  await expect(form).toHaveAttribute('href', 'form-helper.html?procedure=residence_report&from=search');
  expect(page.url()).not.toContain('SYNTHETIC_TOKEN');
  await page.goBack();
  await expect(page.locator('#sgMatches')).toBeVisible();
  await expect(page.locator('#q')).toHaveValue(q);
  await page.goBack();
  await expect(input).toBeVisible();
  await page.goForward();
  await expect(page.locator('#q')).toHaveValue(q);
  await expect(page.locator('#sgMatches')).toBeVisible();
  await page.goForward();
  await expect(form).toBeVisible();
  await page.reload();
  await expect(page.locator('#q')).toHaveValue(q);
  expect(urls.some(url=>url.includes('SYNTHETIC_TOKEN'))).toBe(false);
  expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('SYNTHETIC_TOKEN');
});

test('an unmarked pair asks which status to check first', async ({page}) => {
  const input = page.locator('#civicQuery');
  await input.fill('D-2 D-10');
  await input.press('Enter');
  await expect(page.locator('#sgQuestionTitle')).toContainText('어떤 자격부터');
  await page.evaluate(() => document.addEventListener('visable:guidance-rendered', event => {
    window.searchRoute = event.detail.route;
  }));
  await page.locator('[data-sg-value="D-10"]').first().click();
  await expect(page.locator('.sg-interp-code').first()).toContainText('D-10');
  expect(await page.evaluate(()=>window.searchRoute)).toMatchObject({currentStatus:'D-10',needsRoleConfirmation:false});
});

test('a fresh navigation to the same home URL does not reapply a private search', async ({page}) => {
  const input = page.locator('#civicQuery');
  await input.fill('E-9 호텔');
  await input.press('Enter');
  await expect(page.locator('#sgQuestionTitle')).toBeVisible();
  await page.goto('/index.html', {waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.VisableCivicSearch?.suggestions.state().ready);
  await expect(input).toBeVisible();
  await input.fill('D-2 연장');
  await input.press('Enter');
  await openGuidance(page);
  await expect(page.locator('#sgAnswerTitle')).toContainText('D-2');
  await expect(page.locator('#q')).toHaveValue('D-2 연장');
});
