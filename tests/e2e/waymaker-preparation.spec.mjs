// Intercept every model call. These are UI and request boundary tests, not
// model language quality tests. No provider account or real document needed.
import {test, expect} from '@playwright/test';
import fs from 'node:fs';

const languages = Object.keys(JSON.parse(fs.readFileSync('data/i18n/manifest.json','utf8')).localeLabels);

async function setup(page, handler) {
  const requests = [];
  await page.route('**/api/ask', async route => {
    requests.push(route.request().postDataJSON());
    if (handler) return handler(route, requests.length);
    return route.fulfill({json:{answer:'OK', actions:[{href:'https://example.invalid'}]}});
  });
  return requests;
}

async function agree(page) {
  const consent = page.locator('#consentModal');
  await expect(consent).toBeVisible();
  await consent.locator('.btn-agree').click();
}

test('language selector matches the locale registry and explicit choice overrides quoted terms', async ({page}) => {
  const requests = await setup(page);
  await page.goto('/ai.html?lang=zh-TW');
  const options = page.locator('#wmAnswerLanguage option');
  expect((await options.evaluateAll(nodes => nodes.map(n => n.value))).sort()).toEqual([...languages].sort());
  await page.fill('#aiQ','D-2-1 → E-7-1, 체류자격 변경?');
  await expect(page.locator('#wmContextStatus')).toHaveText('D-2-1 → E-7-1');
  await page.click('#sendBtn');
  expect(requests).toHaveLength(0);
  await agree(page);
  await expect(page.locator('.wm-task-links')).toHaveCount(1);
  expect(requests[0].lang).toBe('zh-TW');
  expect(requests[0].context).toContain('current=D-2-1, target=E-7-1');
  expect(requests[0].visa_data.detected_codes).toEqual(['D-2-1','E-7-1']);
  await page.selectOption('#wmAnswerLanguage', 'vi');
  await page.fill('#aiQ', 'D-2-1 vs E-7-T');
  await expect(page.locator('#wmContextStatus')).toHaveText('D-2-1 · E-7-T');
  await page.click('#sendBtn');
  await expect(page.locator('.wm-task-links')).toHaveCount(2);
  expect(requests[1].lang).toBe('vi');
  expect(requests[1].context).toContain('Do not assume a direction');
  await expect(page.locator('html')).toHaveAttribute('lang','zh-TW');
  await expect(page.locator('a[href*="example.invalid"]')).toHaveCount(0);
});

test('task data requires a separate opt-in and includes no checklist, dates or task IDs', async ({page}) => {
  const requests = await setup(page);
  await page.goto('/ai.html');
  const id = await page.evaluate(() => {
    VisablePrep.add('extension', 'D-2-1', 'D-10-1');
    const {task} = VisablePrep.get();
    task.date = '2033-02-25';
    task.items.private_marker = {checked:true, applies:'yes', revision:'ffffffffffff'};
    VisablePrep.put(task, false);
    return task.id;
  });
  await page.goto('/ai.html?from=prepare&lang=vi');
  await expect(page.locator('#wmShareTask')).not.toBeChecked();
  await page.fill('#aiQ','hello?');
  await page.click('#sendBtn');
  await agree(page);
  await expect(page.locator('.wm-task-links')).toHaveCount(1);
  expect(JSON.stringify(requests[0])).not.toContain('D-2-1');
  await page.check('#wmShareTask');
  await page.fill('#aiQ','What should I check?');
  await page.click('#sendBtn');
  await expect(page.locator('.wm-task-links')).toHaveCount(2);
  expect(requests[1]).toMatchObject({lang:'vi',visa_code:'D-2-1',selected_procedure_key:'extension',stream:false});
  expect(requests[1].context).toContain('D-10-1');
  expect(JSON.stringify(requests[1])).not.toContain(id);
  expect(JSON.stringify(requests[1])).not.toMatch(/private_marker|2033-02-25/);
  const links = page.locator('.wm-task-links').last();
  await expect(links.locator('a[href*="#schedule"]')).toHaveCount(1);
  await expect(links.locator('a[href*="form-helper.html"]')).toHaveAttribute('href',/procedure=extension&from=prepare/);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('What should I check?');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('cancel, interrupted stream and retry preserve draft, quota and history', async ({page}) => {
  const requests = await setup(page, async (route, n) => {
    if (n === 1) await new Promise(resolve => setTimeout(resolve, 800));
    if (n === 2) return route.fulfill({contentType:'text/event-stream',body:'event: delta\ndata: {"text":"incomplete"}\n\n'});
    return route.fulfill({json:{answer:n === 1 ? 'late answer' : 'Complete'}});
  });
  await page.goto('/ai.html?lang=en');
  const input = page.locator('#aiQ');
  await input.fill('What about extension?');
  await page.click('#sendBtn');
  await agree(page);
  await expect.poll(() => requests.length).toBe(1);
  await page.click('#wmCancel');
  await expect(input).toHaveValue('What about extension?');
  await page.click('#sendBtn');
  await expect(page.locator('.error-card')).toHaveCount(1);
  await expect(input).toHaveValue('What about extension?');
  await page.click('#sendBtn');
  await expect(page.locator('.wm-task-links')).toHaveCount(1);
  await expect(page.locator('#chatHistory')).not.toContainText(/incomplete|late answer/);
  expect(requests[2].history).toEqual([]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paradiso_ai_quota')).count)).toBe(1);
});

test('guided follow-up keeps the Traditional Chinese selection and omits check state', async ({page}) => {
  const requests = await setup(page);
  await page.route('**/api/procedure-packet*', route => route.fulfill({json:{
    statusCode:'D-2', packetType:'extension', documents:{}, coverageSummary:{isLimited:true}
  }}));
  await page.goto('/ai.html?nav=1&lang=zh-TW');
  await page.locator('.wm-intro .wm-btn-primary').click();
  await page.locator('.wm-chip').first().click();
  await page.fill('.wm-search','D-2');
  await page.locator('.wm-status-row').first().click();
  await page.locator('.wm-proc-row').filter({hasText:/延/}).first().click();
  await page.locator('.wm-status-special').first().click();
  await page.locator('.wm-ai-wrap > button').click();
  await page.fill('.wm-ai-input','D-2 체류기간 연장');
  await page.click('.wm-ai .wm-btn-primary');
  expect(requests).toHaveLength(0);
  await agree(page);
  await page.click('.wm-ai .wm-btn-primary');
  await expect(page.locator('.wm-ai-out')).toContainText('OK');
  expect(requests[0]).toMatchObject({lang:'zh-TW',stream:false,consent:true,selected_procedure_key:'extension'});
  expect(requests[0]).not.toHaveProperty('checklist');
});

test('locales keep input and language chooser inside viewport', async ({page}) => {
  const requests = await setup(page);
  for (const lang of languages) {
    await page.goto('/ai.html?lang=' + lang, {waitUntil:'domcontentloaded'});
    const channel = page.locator('#referenceDisclaimer a[href="tel:1345"]');
    await expect(channel, lang).toBeVisible();
    await expect(channel, lang).toHaveText('1345');
    await expect(page.locator('#referenceDisclaimer'), lang).toContainText('HiKorea');
    await page.fill('#aiQ','D-10-T vs E-7-91FTA, 체류지 변경');
    await expect(page.locator('#wmAnswerLanguage')).toHaveValue(lang);
    await expect(page.locator('#wmContextStatus')).toHaveText('D-10-T · E-7-91FTA');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),lang).toBeLessThanOrEqual(1);
  }
  expect(requests).toHaveLength(0);
});

test('address change offers the correct destination choices after explicit consent', async ({page}) => {
  const requests = await setup(page);
  await page.goto('/ai.html?lang=ko');
  await page.fill('#aiQ', 'D-2-1 주소 변경 신고 서식');
  await page.click('#sendBtn');
  await page.keyboard.press('Escape');
  expect(requests).toHaveLength(0);
  await expect(page.locator('#aiQ')).toHaveValue('D-2-1 주소 변경 신고 서식');
  await page.click('#sendBtn');
  await agree(page);
  await page.locator('.wm-task-links a[href*="#documents"]').click();
  await expect(page.locator('#documents a[href*="type=address_change"]')).toHaveCount(1);
  await expect(page.locator('#documents a[href*="procedure=residence_report"]')).toHaveCount(1);
  expect(page.url()).not.toContain('D-2-1');
});

test('a stalled optional font stylesheet does not block the composer', async ({page}) => {
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  await page.route('**/pretendardvariable-dynamic-subset.min.css', async route => {
    await blocked;
    await route.abort();
  });
  try {
    await page.goto('/ai.html?lang=en', {waitUntil:'domcontentloaded',timeout:10000});
    await page.fill('#aiQ','D-2-1 → E-7-1');
    await expect(page.locator('#wmContextStatus')).toHaveText('D-2-1 → E-7-1');
  } finally { release(); }
});
