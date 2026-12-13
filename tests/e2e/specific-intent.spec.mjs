import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.goto('/index.html?lang=ko');
  await page.waitForFunction(() => typeof dataReady !== 'undefined' && dataReady);
});

const first = '#civicSuggest [role=option]';

test('specific study task ranks before the broad nationality hub, on click and Enter', async ({ page }) => {
  await page.fill('#civicQuery', '귀화 면접');
  const top = page.locator(first).first();
  await expect(top).toHaveText(/귀화 면접 연습/);
  await page.press('#civicQuery', 'Enter');
  await expect(page.locator('.vs-hits a').first()).toHaveAttribute(
    'href',
    /nationality-interview-hub\.html#interview/,
  );
  const visible = await page
    .locator('.vs-hits a')
    .first()
    .evaluate((a) => {
      const parent = document.querySelector('#csToolMatch [data-cs-tool-match=newhome]');
      return !parent || parent.getBoundingClientRect().y > a.getBoundingClientRect().y;
    });
  expect(visible).toBe(true);
  await page.goBack();
  await page.fill('#civicQuery', '귀화 면접 연습');
  await page.locator(first).first().click();
  await expect(page).toHaveURL(/nationality-interview-hub\.html#interview/);
});

test('FAQ with a known parent, a subtype with its own FAQ and one without, keeps the correct scope', async ({
  page,
}) => {
  for (const [query, code] of [
    ['F-6 FAQ', 'F-6'],
    ['faq D4-1', 'D-4-1'],
    ['D-2-2 자주 묻는 질문', 'D-2'],
  ]) {
    await page.fill('#civicQuery', query);
    const row = page.locator(first).first();
    await expect(row).toHaveAttribute('data-match', 'faq');
    await expect(row).toContainText(code + ' · ');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('#faqModalTitle')).toContainText(code + ' · ');
    await expect(page.locator('.vs-faq-list details').first()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#faqModalOverlay')).toBeHidden();
  }
  await page.fill('#civicQuery', 'F-6 FAQ');
  await page.press('#civicQuery', 'Enter');
  const source = page.locator('#statusGuidance .sb-row:visible').first();
  await expect(source).toHaveText('F-6 · FAQ');
  await source.click();
  await expect(page.locator('#faqModalTitle')).toContainText('F-6 · ');
});

test('ambiguous family and residence card queries start with a question and keep the typed wording', async ({
  page,
}) => {
  for (const [query, prompt] of [
    ['남편과 한국에서 살고 싶어요', '배우자'],
    ['residence card', '등록증'],
  ]) {
    await page.fill('#civicQuery', query);
    const row = page.locator(first).first();
    await expect(row).toHaveAttribute('data-match', 'clarify');
    await expect(row).toContainText(prompt);
    await row.click();
    await expect(page.locator('#q')).toHaveValue(query);
    await expect(page.locator('.sg-question')).toBeVisible();
    await expect(page.locator('.sg-question .sg-option').first()).toBeVisible();
    await expect(page.locator('.sg-common,.sg-answer')).toHaveCount(0);
    await page.goBack();
    await expect(page.locator('#civicQuery')).toBeVisible();
  }
});

test('work and unknown-status suggestions stay in the local guide, explicit procedures keep their own ranking', async ({
  page,
}) => {
  for (const [query, label] of [
    ['한국에서 취업하고 싶어요', '지금 어디에'],
    ['비자 종류를 모르겠어요', '무엇을 하고'],
  ]) {
    await page.fill('#civicQuery', query);
    const row = page.locator(first).first();
    await expect(row).toHaveAttribute('data-match', 'guide');
    await expect(row).toContainText(label);
    await row.click();
    await expect(page.locator('body')).toHaveClass(/\bcs-guiding\b/);
    await page.goBack();
    await expect(page.locator('#civicQuery')).toBeVisible();
  }
  for (const [query, wanted] of [
    ['F6', 'F-6 결혼이민'],
    ['외국인등록증 잃어버렸어요', '외국인등록증 재발급'],
    ['residence card reissue', '외국인등록증 재발급'],
    ['귀화', '국적·귀화 안내'],
  ]) {
    await page.fill('#civicQuery', query);
    await expect(page.locator(first).first()).toContainText(wanted);
  }
  await page.fill('#civicQuery', 'F-6-99 FAQ');
  await expect(page.locator('.cs-suggest .cs-suggest-note')).toContainText('F-6-99');
  await expect(page.locator('#civicSuggest [data-match="faq"]')).toHaveCount(0);
  await page.fill('#civicQuery', 'X-1 비자 서류');
  await page.press('#civicQuery', 'Enter');
  await expect(page.locator('#statusGuidance .sg-warn').first()).toContainText('X-1');
  await expect(page.locator('#statusGuidance .sg-warn').first()).toContainText('확인되지 않는 코드');
});

test('no-match recovery asks once and links to a source without inventing a status', async ({ page }) => {
  await page.fill('#civicQuery', '까치XYZ');
  await page.press('#civicQuery', 'Enter');
  const host = page.locator('#statusGuidance');
  await expect(host.locator('.sg-no-status')).toBeVisible();
  const title = await host.locator('#sgAnswerTitle').textContent();
  expect((await host.innerText()).split(title)).toHaveLength(2);
  await expect(host.locator('[data-guide-start]')).toBeVisible();
  await expect(host.locator('a[href^="https://www.hikorea.go.kr/"]').first()).toBeVisible();
  await expect(host.locator('.sg-wm')).toBeVisible();
});
