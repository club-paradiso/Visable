import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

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
  // Keep the coverage matrix tied to the actual public tools, including
  // dynamically mounted destinations which are absent from the static shell.
  const matrix = readFileSync(new URL('../../docs/simplicity/COVERAGE.md',import.meta.url),'utf8');
  const entries = [...matrix.matchAll(/^\| [^|]*?`([^`]+)`[^|]*?<!-- tool=(\w+) -->/gm)];
  const targets = await matched.evaluateAll(items => items.map(node => {
    const route = node.getAttribute('href');
    return [node.dataset.toolId, route ? new URL(route,location.href).href : null];
  }));
  expect(targets.map(([id])=>id).sort()).toEqual(entries.map(row=>row[2]).sort());
  for (const [id,href] of targets) {
    if (href) expect(href,'matrix link for '+id).toBe(new URL(entries.find(row=>row[2]===id)[1],page.url()).href);
  }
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

test('a bookmarked FAQ keeps typing and updates once when its source finally arrives',async({page})=>{
  let resume;
  const wait=new Promise(resolve=>{resume=resolve;});
  await page.route('**/visa_data.json',async r=>{await wait;await r.continue();});
  await page.goto('/index.html#questions');
  const field=page.locator('.vs-faq-input');
  await expect(page.locator('.vs-faq-list')).toHaveAttribute('aria-busy','true');
  await field.fill('D-4-1');
  resume();
  await expect(page.locator('.vs-faq-list summary').first()).toContainText('D-4-1');
  await expect(field).toHaveValue('D-4-1');
  await expect(field).toBeFocused();
  await page.evaluate(()=>window.applyLanguage('en'));
  await expect(field).toHaveValue('D-4-1');
  await expect(page.locator('.vs-faq-list summary').first()).toContainText('D-4-1');
  await field.fill('unmatched question');
  await expect(page.locator('.vs-faq-total')).toHaveText('No matching results');
  await expect(page.locator('#faqModalBody button:visible')).toHaveCount(0);
  await field.fill('');
  const entries=page.locator('.vs-faq-list summary');
  await expect(entries).toHaveCount(12);
  await page.locator('#faqModalBody > button:visible').click();
  await expect(entries).toHaveCount(24);
  await expect(entries.nth(12)).toBeFocused();
});

test('an empty status table does not masquerade as a working FAQ and retry recovers',async({page})=>{
  const broken=r=>r.fulfill({json:{data:[]}});
  await page.route('**/visa_data.json',broken);
  await page.goto('/index.html#questions');
  await expect(page.locator('.vs-faq-total')).toContainText('불러오지 못했습니다');
  await page.fill('.vs-faq-input','B-1과 B-2');
  await page.unroute('**/visa_data.json',broken);
  await page.locator('#faqModalBody > button:visible').click();
  await expect(page.locator('.vs-faq-list summary')).toHaveCount(1);
  await expect(page.locator('.vs-faq-input')).toHaveValue('B-1과 B-2');
});

test('document search keeps the extra procedure disclosure touchable and keyboard operable',async({page})=>{
  await page.setViewportSize({width:320,height:640});
  await ready(page);
  for(const [input,q] of [['#civicQuery','여권'],['#q','신청서']]){
    await page.fill(input,q);
    await page.press(input,'Enter');
    await expect(page.locator('#sgHeading')).toContainText(q);
    const more=page.locator('#statusGuidance > details > summary');
    await expect(more).toBeVisible();
    await expect(more).toContainText('절차');
    const box=await more.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThanOrEqual(44);
    const content=page.locator('#statusGuidance > details .sg-answer');
    await expect(content).toBeHidden();
    await more.press('Enter');
    await expect(content).toBeVisible();
    await more.press('Space');
    await expect(content).toBeHidden();
    await expect(more).toBeFocused();
  }
});
