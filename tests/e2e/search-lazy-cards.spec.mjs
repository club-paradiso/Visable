// Broad procedure searches should not render every status's document tabs on
// the phone. These are integration assertions for the alternate ways of opening
// those tabs: selection, fallback after network failure and a direct drawer.
import { test, expect } from '@playwright/test';

async function search(page) {
  await page.goto('/index.html?lang=ko');
  await page.locator('#civicQuery').fill('체류기간 연장');
  await page.locator('#civicQuery').press('Enter');
}

const student = '#rlist article.vc[data-code="D-2"]';

test('broad search only builds selected details, keeping the matching guide live', async ({ page }) => {
  await search(page);
  const sg = page.locator('#statusGuidance');
  await expect(sg).toHaveAttribute('data-sg-kind', 'need-status');
  await expect(page.locator('#rlist .procedure-tab')).toHaveCount(0);
  await sg.locator('[data-sg-dim="__status"][data-sg-value="study"]').click();
  await sg.locator('[data-sg-dim="__status2"][data-sg-value="D-2"]').click();
  await sg.locator('[data-sg-action="legacy-card"]').click();
  const card = page.locator(student);
  await expect(card).toHaveClass(/\bopen\b/);
  await expect(card.locator('.procedure-tab[data-procedure="extension"]')).toBeVisible();
  await expect(card.locator('.external-guide-slot button').first()).toBeVisible();
  await expect(page.locator('#rlist article[data-code="F-6"] .procedure-tab')).toHaveCount(0);
  await card.locator('.vc-h').click();
  await card.locator('.vc-h').click();
  await expect(card.locator('.procedure-tab[data-procedure="extension"]')).toHaveCount(1);
});

test('a failed guidance request exposes usable fallback procedure tabs', async ({ page }) => {
  await page.route('**/data/status-guidance-*.json', route => route.abort());
  await search(page);
  await expect(page.locator('body')).toHaveAttribute('data-sg-state', 'failed');
  const card = page.locator(student);
  await expect(card).toBeVisible();
  if (!await card.evaluate(el => el.classList.contains('open'))) await card.locator('.vc-h').click();
  const tab = card.locator('.procedure-tab[data-procedure="extension"]');
  await expect(tab).toBeVisible();
  await tab.click();
  await expect(tab).toHaveClass(/\bactive\b/);
  await page.locator('#statusGuidance [data-guide-start]').click();
  await page.locator('#easyStart [data-choice=move]').click();
  await expect(page.locator('#easyStart a.es-primary')).toHaveAttribute('href', /procedure=address/);
});

test('drawer created from broad search includes the selected procedure', async ({ page }) => {
  await search(page);
  await expect(page.locator('#statusGuidance')).toHaveAttribute('data-sg-kind', 'need-status');
  expect(await page.evaluate(() => window.Visable.modals.openVisaDrawer('D-2'))).toBe(true);
  await expect(page.locator('#visaDrawerBody .procedure-tab[data-procedure="extension"]')).toBeVisible();
});

test('immediate submit cancels pending result-box search and cannot overwrite a newer choice', async ({ page }) => {
  await search(page);
  await expect(page.locator('#statusGuidance')).toHaveAttribute('data-sg-kind', 'need-status');
  const updates = await page.evaluate(async () => {
    const seen = [];
    document.addEventListener('paradiso:results-rendered', event => seen.push(event.detail.query));
    const input = document.querySelector('#q');
    input.value = 'E-7';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.value = 'D-2';
    input.form.requestSubmit();
    await new Promise(resolve => setTimeout(resolve, 350));
    return seen;
  });
  expect(updates).toEqual(['D-2']);
  await expect(page.locator(student)).toHaveCount(1);
});

test('Korean composition in the result bar does not search an unfinished syllable', async ({ page }) => {
  await search(page);
  await expect(page.locator('#statusGuidance')).toHaveAttribute('data-sg-kind', 'need-status');
  const updates = await page.evaluate(async () => {
    const seen = [];
    document.addEventListener('paradiso:results-rendered', event => seen.push(event.detail.query));
    const input = document.querySelector('#q');
    input.focus();
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    input.value = '주ㅅ';
    input.dispatchEvent(new InputEvent('input', { isComposing: true, bubbles: true }));
    input.form.requestSubmit();
    await new Promise(resolve => setTimeout(resolve, 300));
    input.value = '주소 변경 신고';
    input.dispatchEvent(new CompositionEvent('compositionend'));
    input.dispatchEvent(new InputEvent('input', { bubbles: true }));
    input.form.requestSubmit();
    await new Promise(resolve => setTimeout(resolve, 300));
    return seen;
  });
  expect(updates).toEqual(['주소 변경 신고']);
});

test('the results field warns about unrecognized subcodes without silently switching to a parent', async ({ page }) => {
  let records = 0;
  page.on('request', request => { if (new URL(request.url()).pathname === '/visa_data.json') records++; });
  await page.route('**/api/**', route => route.abort());
  await search(page);
  await expect(page.locator('#statusGuidance')).toHaveAttribute('data-sg-kind', 'need-status');
  expect(records).toBe(1);
  await page.locator('#q').fill('E-7-99');
  await page.locator('#q').press('Enter');
  await expect(page.locator('#statusGuidance')).toContainText('확인되지 않는 코드');
  await expect(page.locator('#q')).toHaveValue('E-7-99');
  expect(await page.evaluate(() => window.ParadisoUnifiedSearch.currentQuery())).toBe('E-7-99');
});

test('an ambiguous job change in the results field requests clarification on Enter', async ({ page }) => {
  await search(page);
  await expect(page.locator('#statusGuidance')).toHaveAttribute('data-sg-kind', 'need-status');
  const input = page.locator('#q');
  await input.fill('직장을 옮길 거예요');
  await expect(page.locator('#easyStart')).toBeHidden();
  await input.press('Enter');
  await expect(page.locator('#easyStart')).toHaveAttribute('data-step', 'branch');
  await expect(page.locator('#esTitle')).toContainText('직장');
  await page.goBack();
  await expect(page.locator('#easyStart')).toBeHidden();
  await expect(page.locator('#statusGuidance')).toBeVisible();
});
