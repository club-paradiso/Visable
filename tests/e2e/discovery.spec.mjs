import {test,expect} from '@playwright/test';

test.beforeEach(async({page})=>{
  await page.route('https://**',r=>r.abort());
  await page.route('**/api/**',r=>r.abort());
});

async function ready(page,hash='') {
  await page.goto('/index.html?lang=ko'+hash);
  await page.waitForFunction(()=>typeof dataReady!=='undefined' && dataReady && window.VisableCivicSearch?.suggestions.state().ready);
}

test('all public destinations are operable, and only opt-in recent IDs and known filters are remembered',async({page})=>{
  await ready(page,'#tools');
  const input=page.locator('[data-cs-tool-filter]');
  const matched=page.locator('#csTools [data-tool-id]:visible');
  const key='visable.tools.recent.tab';
  const recent=()=>page.evaluate(k=>sessionStorage.getItem(k),key);
  await expect(matched).toHaveCount(24);
  await expect(page.locator('#csTools .cs-result-count')).toHaveText('24개 도구');
  await expect(page.locator('#csTools .cs-service-grid section:visible')).toHaveCount(7);
  expect(await recent()).toBeNull();
  await input.fill('서류사전');
  await expect(matched).toHaveCount(1);
  await input.press('Enter');
  await expect(page.locator('.vs-library input')).toBeVisible();
  await page.keyboard.press('Escape');
  expect(await recent()).toBeNull();
  await page.check('.vs-tool-pref input');
  await input.fill('FAQ');
  await input.press('Enter');
  await page.fill('.vs-faq-input','D-4-1');
  await expect(page.locator('.vs-faq-list')).toContainText('D-4-1');
  await page.locator('.vs-faq-input').fill('B-1과 B-2');
  await page.locator('.vs-faq-list summary').first().click();
  await expect(page.locator('.vs-faq-list details[open] .faq-a')).toContainText('사증면제');
  await page.keyboard.press('Escape');
  expect(await recent()).toBe('["faq"]');
  await input.fill('서울시 가상로 123-456');
  expect(await page.evaluate(()=>JSON.parse(sessionStorage.getItem('visable.tools-directory')).q)).toBe('');
  await page.reload();
  await expect(page.locator('.vs-recent button')).toHaveCount(1);
  await page.uncheck('.vs-tool-pref input');
  expect(await recent()).toBeNull();
  await expect(page.locator('.vs-recent button')).toHaveCount(0);
});

test('a spelling suggestion is optional and ambiguous daily language asks a question',async({page})=>{
  await ready(page);
  await page.fill('#civicQuery','비자 연잔');
  await page.press('#civicQuery','Enter');
  await expect(page.locator('#q')).toHaveValue('비자 연잔');
  await page.locator('.vs-hits [data-sg-action="search"]').click();
  await expect(page.locator('.sg-need-status')).toBeVisible();
  await page.fill('#q','결혼했어요');
  await page.press('#q','Enter');
  await expect(page.locator('.sg-question')).toContainText('배우자');
  await expect(page.locator('.sg-doc-group-required')).toHaveCount(0);
  await expect(page.locator('#statusGuidance .vs-service-nav a')).toHaveCount(4);
});

test('search opens FAQ and My Stay without an invented status requirement',async({page})=>{
  await ready(page);
  await page.fill('#civicQuery','자주 묻는 질문');
  await page.locator('#civicSuggest [data-kind="destination"]').first().click();
  await expect(page.locator('#faqModalOverlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.fill('#civicQuery','내 체류');
  await page.press('#civicQuery','Enter');
  await expect(page.locator('#sgCodeInput')).toBeHidden();
  await page.locator('#csToolMatch a[href^="prepare.html"]').click();
  await expect(page.locator('#stay-head')).toBeVisible();
});
