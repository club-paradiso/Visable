import { openGuidance } from './helpers/open-guidance.mjs';
import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' && !url.pathname.startsWith('/api/')) return route.continue();
    return route.abort();
  });
});

test('address search defers manual text, opens evidence and restores focus after reading', async ({page}) => {
  const requests = [];
  page.on('request', r => { if (/manual-corpus\/.+_pdf\.json/.test(r.url())) requests.push(r.url()); });
  await page.goto('/index.html');
  await page.locator('#civicQuery').fill('주소 변경 신고');
  await page.locator('#civicQuery').press('Enter');
  await expect(page.locator('[data-result=guide]')).toBeVisible();
  await openGuidance(page);
  const task = page.locator('.cs-start-prep');
  await expect(task).toHaveAttribute('href', /^prepare\.html\?procedure=address&from=search$/);
  await expect(page.locator('.sg-next a[href^="form-helper"]')).toHaveAttribute('href', /procedure=residence_report/);
  expect(requests).toEqual([]);
  await page.locator('#sgEvidence > summary').click();
  await page.locator('#civicRawSources > summary').click();
  const source = page.locator('.cs-result-title').first();
  await expect(source).toBeVisible();
  expect(requests.length).toBeGreaterThan(0);
  await source.click();
  await expect(page.locator('#civicPageDialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(source).toBeFocused();
  await task.click();
  await expect(page.getByRole('heading', { name: '체류지 변경 신고', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: '검색으로' }).click();
  await expect(task).toBeVisible();
  await expect(task).toBeFocused();
});

test('the task list resumes only active work and bilingual labels do not change the UI language', async ({ page }) => {
  await page.goto('/index.html?lang=vi');
  if (page.viewportSize().width <= 680) await page.locator('#csTools summary').click();
  const bilingual = page.locator('[data-cs-bilingual]');
  await expect(bilingual).toHaveAttribute('aria-pressed', 'false');
  await bilingual.click();
  await expect(page.locator('.cs-prepare small:visible')).toHaveCount(3);
  await expect(page.locator('html')).toHaveAttribute('lang','vi');
  await page.evaluate(() => window.VisablePrep.add('extension','D-2-1'));
  await page.reload();
  await expect(page.locator('.cs-resume')).toBeVisible();
  await expect(page.locator('.cs-resume')).toContainText('D-2-1');
  if (page.viewportSize().width <= 680) await page.locator('#csTools summary').click();
  await expect(page.locator('.cs-prepare small:visible')).toHaveCount(3);
  await page.evaluate(() => {
    const { task } = window.VisablePrep.get();
    window.VisablePrep.put({ ...task, stage: 'archived' });
  });
  await page.reload();
  await expect(page.locator('.cs-resume')).toBeHidden();
});

for (const [hash, modal] of [['office', 'jurisdictionModalOverlay'], ['visit', 'hikoreaGuideOverlay']]) {
  test('preparation deep link opens ' + hash, async ({page}) => {
    await page.goto('/index.html#prepare-' + hash);
    await expect(page.locator('#' + modal)).toBeVisible();
  });
}

test('address form handoff opens the mapped form and returns to its action', async ({page}) => {
  await page.goto('/index.html');
  await page.locator('#civicQuery').fill('주소 변경 신고');
  await page.locator('#civicQuery').press('Enter');
  await expect(page.locator('[data-result=guide]')).toBeVisible();
  await openGuidance(page);
  const form = page.locator('.sg-next a[href^="form-helper"]');
  await form.click();
  await expect(page.locator('#fhReturn')).toBeVisible();
  await expect(page.locator('body')).toContainText('통합신청서');
  expect(await page.evaluate(() => history.state.formId)).toBe('F08');
  await page.locator('#fhReturn').click();
  await expect(form).toBeFocused();
  await expect(page.locator('#q')).toHaveValue('주소 변경 신고');
});

test('cited pages fetch one edition, reject unknown pages, and reuse it', async ({page}) => {
  const requests = [];
  page.on('request', r => { if (/manual-corpus\/.+_pdf\.json/.test(r.url())) requests.push(r.url()); });
  await page.goto('/index.html');
  const state = await page.evaluate(async () => {
    const source = 'stay_manual_2026_11_02_pdf';
    const {pageRow} = window.VisableCivicSearch;
    return Promise.all([pageRow(source,43),pageRow(source,44),pageRow(source,0),pageRow('missing',1)]);
  });
  expect(state.map(x => x && x.page)).toEqual([43,44,null,null]);
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatch(/stay_manual/);
});

test('mock local dictation waits for user action, permits cancellation, and never submits', async ({page}) => {
  await page.addInitScript(() => {
    // Simulate a supported device. Some headless Chromium builds expose an
    // unusable speech API. No microphone or speech service is invoked here.
    Object.defineProperty(navigator,'userAgent',{value:'Synthetic mobile voice test'});
    window.voiceLog = [];
    window.SpeechRecognition = class {
      static async available(options) { return options.processLocally ? 'available' : 'unavailable'; }
      get processLocally() { return this.local; }
      set processLocally(value) { this.local = value; }
      start() { window.voiceLog.push([this.lang,this.local]); window.mockMic = this; }
      abort() { window.voiceLog.push('aborted'); }
    };
  });
  await page.goto('/index.html');
  const button = page.locator('[data-cs-dictate]');
  await expect(button).toBeVisible();
  expect(await page.evaluate(() => window.voiceLog)).toEqual([]);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed','true');
  await button.click();
  await page.evaluate(() => window.mockMic.onresult({results:[[{ transcript:'discard' }]]}));
  await expect(page.locator('#civicQuery')).toHaveValue('');
  expect(await page.evaluate(() => window.voiceLog)).toEqual([['ko', true], 'aborted']);
  await button.click();
  await page.evaluate(() => window.mockMic.onresult({results:[[{ transcript:'주소 변경 신고' }]]}));
  await expect(page.locator('#civicQuery')).toHaveValue('주소 변경 신고');
  await expect(page.locator('body')).toHaveClass(/landing/);
});

test('directories stay out of startup, recover from failure and load once per successful open', async ({page}) => {
  const fetched = [];
  page.on('request', r => {
    if (/agent_registry_|designated_medical_institutions_/.test(r.url())) fetched.push(r.url());
  });
  await page.route('**/agent_registry_*.json', r => r.fulfill({status:503}), {times:1});
  await page.goto('/index.html?lang=ko');
  await page.locator('#csTools summary').click();
  expect(fetched).toEqual([]);
  const open = page.locator('#csTools [data-action="open-agent-finder"]').first();
  await open.click();
  await expect(page.locator('#agentFinderError')).toBeVisible();
  await page.locator('#agentFinderRetry').click();
  await expect(page.locator('#agentFinderRegion option')).not.toHaveCount(1);
  await page.keyboard.press('Escape');
  await open.click();
  await expect(page.locator('#agentFinderRegion')).toBeVisible();
  expect(fetched).toHaveLength(2);
  expect(fetched[0]).toBe(fetched[1]);
});

test('late or failed translations do not replace a newer choice and can be retried', async ({page}) => {
  const packs = [];
  page.on('request', r => { if (/i18n\/(vi|ar|uk)\.json/.test(r.url())) packs.push(r.url()); });
  await page.goto('/index.html?lang=ko');
  await page.locator('#csTools summary').waitFor();
  await page.waitForFunction(() => document.querySelector('#languageMenu [data-lang="vi"]'));
  expect(packs).toEqual([]);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/i18n/vi.json', async r => { await gate; await r.continue(); });
  const delayed = page.evaluate(() => applyLanguage('vi'));
  await expect.poll(() => packs.length).toBe(1);
  await page.evaluate(() => applyLanguage('ar'));
  release();
  await delayed;
  await expect(page.locator('html')).toHaveAttribute('dir','rtl');
  await page.route('**/i18n/uk.json', r => r.fulfill({status:503}), {times:1});
  await page.evaluate(() => applyLanguage('uk'));
  await expect(page.locator('html')).toHaveAttribute('lang','ar');
  await page.evaluate(() => applyLanguage('uk'));
  await expect(page.locator('html')).toHaveAttribute('lang','uk');
  expect(packs).toHaveLength(4);
});

test('open the address form directly from filtered matches and return to the same row', async ({ page }) => {
  await page.goto('/index.html?lang=ko');
  await page.fill('#civicQuery', '이사했어요');
  await page.press('#civicQuery', 'Enter');
  const filter = page.locator('#sgMatches select');
  await filter.selectOption('tool');
  const form = page.locator('[data-result=form]');
  await expect(form).toHaveAttribute('href', /procedure=residence_report/);
  await expect(page.locator('.sg-answer')).toHaveCount(0);
  await form.click();
  await expect(page.locator('#fhReturn')).toBeVisible();
  expect(await page.evaluate(() => history.state.formId)).toBe('F08');
  await page.click('#fhReturn');
  await expect(filter).toHaveValue('tool');
  await expect(form).toBeFocused();
  await expect(page.locator('#q')).toHaveValue('이사했어요');
});
