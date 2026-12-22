// Test actual same-tab consumption, controls and request boundaries. Provider
// responses are intercepted. No user question leaves this test browser.
import {test, expect} from '@playwright/test';

const parent = {goal:'stay', branch:'same', current:'E-7', target:'', status:'parent', forOther:false};

async function handoff(page, guide, {query='', lang='ko', age=0, failFirst=false} = {}) {
  const requests = [];
  await page.route('**/api/ask', route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    if (failFirst && requests.length === 1) return route.fulfill({status:503, json:{detail:{error:'no_llm_provider_configured'}}});
    return route.fulfill({json:{
      guide_accepted:Boolean(body.guide), answer:'Public reference only.',
      source_panel_status: body.guide?.target ? 'guide_change' : ['unknown','parent'].includes(body.guide?.status) ? 'guide_needs_status' : '',
      actions:[{href:'https://example.invalid/'}]
    }});
  });
  // ai-main consumes the packet on DOMContentLoaded. A slow font CDN or
  // image must not hold either navigation open after that event.
  await page.goto('/ai.html?lang=' + lang, {waitUntil:'domcontentloaded'});
  await page.evaluate(({guide, query, age, lang}) => {
    sessionStorage.setItem('visable.search-handoff', JSON.stringify({guide, version:1, at:Date.now()-age, lang, query}));
  }, {guide, query, age, lang});
  await page.goto('/ai.html?handoff=search&lang=' + lang, {waitUntil:'domcontentloaded'});
  expect(await page.evaluate(() => sessionStorage.getItem('visable.search-handoff'))).toBeNull();
  return requests;
}

async function consent(page, requests) {
  await page.click('#sendBtn');
  await expect(page.locator('#consentModal')).toBeVisible();
  expect(requests).toHaveLength(0);
  await page.click('#consentModal .btn-agree');
}

test('parent remains a family, opted in once, no guide data enters later questions', async ({page}) => {
  const requests = await handoff(page, {...parent, forOther:true, privateExtra:'do not send'}, {query:'E-7 연장 준비'});
  await expect(page.locator('#wmGuideSummary')).toContainText(/다른 사람.*E-7.*세부코드 미확인/s);
  await expect(page.locator('#wmShareTask')).not.toBeChecked();
  await expect(page.locator('#aiQ')).toHaveValue('E-7 연장 준비');
  await expect(page.locator('#aiQ')).not.toBeFocused();
  await page.check('#wmShareTask');
  await consent(page, requests);
  await expect(page.locator('.answer-body')).toContainText('1345');
  await expect(page.locator('.wm-task-links')).toHaveCount(1);
  expect(requests[0].guide).toEqual({...parent,forOther:true});
  expect(requests[0]).not.toHaveProperty('visa_code');
  expect(requests[0]).not.toHaveProperty('visa_data');
  expect(JSON.stringify(requests[0])).not.toMatch(/E-7-[0-9]|do not send/);
  await expect(page.locator('a[href*="example.invalid"]')).toHaveCount(0);
  await expect(page.locator('#wmShareTask')).not.toBeChecked();
  await page.fill('#aiQ','귀화 상담');
  await page.click('#sendBtn');
  await expect(page.locator('.wm-task-links')).toHaveCount(2);
  expect(requests[1]).not.toHaveProperty('guide');
  expect(requests[1].history).toEqual([]);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(/E-7|privateExtra|연장 준비/);
});

test('unknown is distinct from unset, target is not current, and editing is possible after failure', async ({page}) => {
  const guide = {goal:'stay',branch:'change',status:'unknown',current:'',target:'E-7',forOther:false};
  const requests = await handoff(page, guide, {lang:'vi',query:'Đổi sang E-7',failFirst:true});
  await expect(page.locator('#wmGuideSummary')).toContainText('E-7');
  await page.check('#wmShareTask');
  await consent(page, requests);
  await expect(page.locator('.error-card')).toHaveCount(1);
  await expect(page.locator('#aiQ')).toHaveValue('Đổi sang E-7');
  await expect(page.locator('#wmShareTask')).toBeChecked();
  await page.fill('#aiQ','Tôi muốn đổi sang E-7');
  await page.click('#sendBtn');
  await expect(page.locator('.wm-task-links')).toHaveCount(1);
  await expect(page.locator('.answer-body').last()).toContainText('1345');
  await expect(page.locator('.answer-body').last()).not.toContainText('Public reference');
  expect(requests[1]).toMatchObject({guide, lang:'vi', question:'Tôi muốn đổi sang E-7', history:[]});
  expect(requests[1]).not.toHaveProperty('visa_code');
  await expect(page.locator('#wmGuideEdit')).toBeVisible();
  expect(page.url()).not.toContain('E-7');
});

test('an unchecked guide sends only the reviewed question and ordinary consent metadata', async ({page}) => {
  const requests = await handoff(page, parent, {query:'질문', lang:'zh-TW'});
  await consent(page, requests);
  await expect(page.locator('.wm-task-links')).toHaveCount(1);
  expect(requests[0]).not.toHaveProperty('guide');
  expect(JSON.stringify(requests[0])).not.toContain('E-7');
});

// Use fresh session storage and consent for each locale.
for (const [lang, current, status] of [['ar','E-7-2','exact'], ['zh-TW','E-7-1','exact'], ['vi','','unknown'], ['ko','','unset']]) {
  test('exact subtypes, unknown and no answer remain distinct across locales · '+lang, async ({page}) => {
    const guide = {...parent, current, status};
    const requests = await handoff(page, guide, {lang});
    await expect(page.locator('#wmGuideSummary')).toBeVisible();
    await expect(page.locator('#aiQ')).not.toHaveValue('');
    await page.check('#wmShareTask');
    await consent(page, requests);
    await expect(page.locator('.wm-task-links')).toHaveCount(1);
    expect(requests[0]).toMatchObject({guide, lang});
    expect(await page.evaluate(() => document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  });
}

test('invalid state cannot turn into a selected subtype or inject a link or prompt', async ({page}) => {
  for (const guide of [{...parent, status:'unknown'}, {...parent, current:'E-7-1'}, {...parent,branch:'https://example.invalid'}]) {
    await handoff(page, guide, {query:'질문'});
    await expect(page.locator('#wmShareTask')).not.toBeVisible();
    await expect(page.locator('#wmGuide')).not.toBeVisible();
    await expect(page.locator('#aiQ')).toHaveValue('질문');
  }
  await handoff(page, parent, {query:'stale', age:31*60*1000});
  await expect(page.locator('#aiQ')).toHaveValue('');
  await expect(page.locator('#wmShareTask')).not.toBeVisible();
});

test('a legacy response cannot pretend to have taken reviewed answers into account', async ({page}) => {
  await handoff(page, parent, {query:'E-7 연장'});
  const requests = [];
  await page.route('**/api/ask', route => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({json:{answer:'old unscoped response'}});
  });
  await page.check('#wmShareTask');
  await consent(page, requests);
  await expect(page.locator('.error-card')).toContainText('전달하지 못했어요');
  await expect(page.locator('#chatHistory')).not.toContainText('old unscoped response');
  await expect(page.locator('#aiQ')).toHaveValue('E-7 연장');
  await expect(page.locator('#wmShareTask')).toBeChecked();
});

test('a pending image cannot prevent same-tab handoff', async ({page}) => {
  const pending = [];
  await page.route('**/assets/brand/*.svg*', route => { pending.push(route); });
  try {
    await handoff(page, parent, {query:'E-7 연장'});
    await expect(page.locator('#aiQ')).toHaveValue('E-7 연장');
    await expect(page.locator('#wmGuideSummary')).toContainText('E-7');
    expect(pending.length).toBeGreaterThan(0);
  } finally {
    await Promise.all(pending.map(route => route.abort()));
  }
});
