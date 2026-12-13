// Synthetic markers only. Nothing typed is allowed onto a real service.
import { test, expect } from '@playwright/test';

const marker = 'SYNTHETIC_TOKEN@example.invalid';

async function observe(page) {
  const traffic = [], asks = [], errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('request', (req) => {
    if ([req.url(), req.postData(), JSON.stringify(req.headers())].some((v) => /SYNTHETIC_TOKEN|０１０|010-0000-|P123X4567/.test(v || ''))) traffic.push(req.url());
  });
  await page.route('**/api/**', (route) => route.abort());
  await page.route('**/api/ask', (route) => {
    asks.push(route.request().postDataJSON());
    return route.fulfill({ json: { answer: 'Check with the immigration office.' } });
  });
  return { traffic, asks, errors };
}
async function privateFootprint(page) {
  const content = await page.evaluate(() => JSON.stringify({
    session: { ...sessionStorage }, device: { ...localStorage }, history: history.state, url: location.href
  }));
  expect(content).not.toMatch(/SYNTHETIC_TOKEN|０１０|010-0000-|P123X4567/);
}
async function expectWarning(page, target) {
  const warning = page.locator(target + 'IdentifierWarning');
  await expect(warning).toBeVisible();
  await expect(warning).toHaveAttribute('role', 'alert');
  await expect(page.locator(target)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator(target)).toHaveAttribute('aria-describedby', /IdentifierWarning/);
  await expect(warning).not.toContainText(marker);
  await privateFootprint(page);
}

test('sensitive entries do not become a search, a URL, a handoff or a tab history entry', async ({page}) => {
  const { traffic, asks, errors } = await observe(page);
  await page.goto('/index.html');
  await page.waitForFunction(() => document.querySelector('[data-cs-hydrated]')?.dataset.csHydrated !== 'static' && window.VisableCivicSearch);
  const home = page.locator('#civicQuery');
  for (const text of [marker, '외국인등록증 ０１０-００００-４３２１', 'D-2 유학 P123X4567']) {
    await home.fill(text);
    await home.press('Enter');
    await expectWarning(page, '#civicQuery');
    await expect(page.locator('#statusGuidance')).not.toBeVisible();
  }
  await home.fill('D-2');
  await expect(home).not.toHaveAttribute('aria-invalid', 'true');
  await home.press('Enter');
  await expect(page.locator('#statusGuidance')).toBeVisible();
  const q = page.locator('#q');
  await q.fill('주소 변경 신고 ' + marker);
  // Debounced live suggestions must also respect the same boundary.
  await expectWarning(page, '#q');
  await q.press('Enter');
  await expectWarning(page, '#q');
  await expect(page.locator('#sgHeading')).toContainText('D-2');
  await q.fill('E-7');
  await q.press('Enter');
  await expect(page.locator('#sgHeading')).toContainText('E-7');
  await privateFootprint(page);
  expect([traffic, asks, errors]).toEqual([[], [], []]);
});

test('chat blocks identifying text before consent, after consent and from an old tab transfer', async ({page}) => {
  const { traffic, asks, errors } = await observe(page);
  await page.goto('/ai.html?lang=en');
  const input = page.locator('#aiQ');
  await input.fill(marker);
  await page.locator('#sendBtn').click();
  await expectWarning(page, '#aiQ');
  await expect(page.locator('#consentModal')).toBeHidden();
  await input.fill('How do I renew a student visa?');
  await expect(page.locator('#aiQIdentifierWarning')).toHaveCount(0);
  await page.click('#sendBtn');
  await expect(page.locator('#consentModal')).toBeVisible();
  expect(asks).toHaveLength(0);
  await page.click('#consentModal .btn-agree');
  await expect(page.locator('.answer-body')).toHaveCount(1);
  await input.fill('New passport P123X4567');
  await page.click('#sendBtn');
  await expectWarning(page, '#aiQ');
  expect(asks).toHaveLength(1);
  await page.evaluate((query) => sessionStorage.setItem('visable.search-handoff',
    JSON.stringify({ version:1, at:Date.now(), query })), marker);
  await page.goto('/ai.html?handoff=search&lang=en');
  await expect(input).toHaveValue('');
  await privateFootprint(page);
  expect([traffic, errors]).toEqual([[], []]);
});

test('FAQ review and analysis require a deliberate one-time opt-in for the current text', async ({page}) => {
  const { traffic, asks, errors } = await observe(page);
  await page.goto('/index.html#questions');
  const item = page.locator('.vs-faq-list details:has([data-action="verify-faq"])').first();
  await item.locator('summary').click();
  const verify = item.locator('[data-action="verify-faq"]');
  const question = await verify.getAttribute('data-q');
  await verify.click();
  const modal = page.locator('#aiModalOverlay');
  const field = modal.locator('#aiInput');
  const analyze = modal.locator('[data-type="analyze"]');
  const consent = modal.locator('#aiConsentOnce');
  await expect(modal).toBeVisible();
  expect((await field.inputValue()).startsWith(question)).toBe(true);
  await expect(consent).not.toBeChecked();
  await expect(page.locator('#aiConsentWarning')).toBeHidden();
  await analyze.click();
  await expect(page.locator('#aiConsentWarning')).toBeVisible();
  await expect(consent).toBeFocused();
  await consent.check();
  await field.fill(marker);
  await expect(consent).not.toBeChecked();
  await analyze.click();
  await expectWarning(page, '#aiInput');
  expect(asks).toHaveLength(0);
  await field.fill('학생 체류기간 연장을 신청하려면?');
  await consent.check();
  await analyze.click();
  await expect(page.locator('#aiResult')).toContainText('immigration office');
  expect(asks).toHaveLength(1);
  expect(asks[0]).toMatchObject({ consent:true, question:'학생 체류기간 연장을 신청하려면?' });
  await expect(consent).not.toBeChecked();
  await modal.locator('[data-type="doc_guide"]').click();
  await expect(page.locator('#aiConsentWarning')).toBeVisible();
  await modal.locator('[data-action="close-ai-modal"]').click();
  await expect(field).toHaveValue('');
  await privateFootprint(page);
  expect(asks).toHaveLength(1);
  expect([traffic, errors]).toEqual([[], []]);
});

test('a shared browser never reuses legacy consent, across reload, decline, or withdrawal mid-request', async ({page}) => {
  const saved = JSON.stringify({ agreed:true, at:Date.now() });
  await page.addInitScript((value) => {
    if (!localStorage.getItem('paradiso_ai_consent')) localStorage.setItem('paradiso_ai_consent', value);
  }, saved);
  const turns = [];
  let finish;
  const late = new Promise(resolve => { finish = resolve; });
  await page.route('**/api/ask', async route => {
    turns.push(route.request().postDataJSON());
    if (turns.length === 1) await late;
    await route.fulfill({ json:{ answer:'For reference only.' } });
  });
  await page.goto('/ai.html?lang=de');
  const modal = page.locator('#consentModal');
  const text = page.locator('#aiQ');
  const question = 'D-2 verlängern?';
  await text.fill(question);
  await page.click('#sendBtn');
  await expect(modal).toHaveAttribute('lang', 'de');
  await expect(modal).toContainText('externe KI');
  await expect(modal.locator('.btn-agree')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#consentNotice')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(text).toHaveValue(question);
  expect(turns).toHaveLength(0);
  await page.click('#sendBtn');
  await modal.locator('.btn-agree').click();
  await expect.poll(() => turns.length).toBe(1);
  await page.click('#wmWithdraw');
  finish();
  await expect(page.locator('.answer-body')).toHaveCount(1);
  await text.fill('E-7?');
  await page.click('#sendBtn');
  await expect(modal).toBeVisible();
  expect(turns).toHaveLength(1);
  await modal.locator('.btn-agree').click();
  await expect(page.locator('.answer-body')).toHaveCount(2);
  expect(turns[1].history).toEqual([]);
  expect(JSON.stringify(turns[1])).not.toContain(question);
  await page.reload();
  await text.fill('F-6?');
  await page.click('#sendBtn');
  await expect(modal).toBeVisible();
  expect(turns).toHaveLength(2);
  expect(await page.evaluate(() => localStorage.getItem('paradiso_ai_consent'))).toBe(saved);
});

test('short screens keep translated consent labels, errors and actions separate', async ({page}) => {
  await observe(page);
  await page.setViewportSize({width:320,height:568});
  await page.goto('/index.html?lang=en');
  await page.waitForFunction(() => typeof dataReady !== 'undefined' && dataReady);
  await page.evaluate(() => openAiModal('D-2'));
  await page.fill('#aiInput', 'D-2?');
  await page.click('#aiModalOverlay [data-type="analyze"]');
  const gap = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const warning = rect('#aiConsentWarning');
    return Math.min(warning.top - rect('.ai-share-choice span').bottom, rect('.ai-quick-actions').top - warning.bottom);
  });
  expect(gap).toBeGreaterThanOrEqual(4);
  const buttons = page.locator('#aiModalOverlay button:visible');
  for (const action of await buttons.all()) {
    await action.scrollIntoViewIfNeeded();
    await expect(action).toBeInViewport({ratio:.95});
  }
  expect(await page.evaluate(() => window.innerWidth)).toBe(320);
  expect(await page.evaluate(() => [document.documentElement, document.querySelector("#aiModalOverlay .modal-body")].every(el => el.scrollWidth <= el.clientWidth))).toBe(true);
});

test('old bookmarks never echo identifiers into the rendered page or leave an empty search', async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  const observed = await observe(page);
  await page.addInitScript(() => {
    let sawMarker = false;
    const inspect = (next) => {
      if (String(next).includes('SYNTHETIC_TOKEN')) sawMarker = true;
    };
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    Object.defineProperty(HTMLInputElement.prototype, 'value', {
      ...descriptor,
      set(value) {
        if (this.id === 'q' || this.id === 'civicQuery') inspect(value);
        descriptor.set.call(this, value);
      },
    });
    document.addEventListener('paradiso:results-rendered', (event) => inspect(event.detail.query));
    window.sawPrivateInput = () => sawMarker;
  });
  for (const raw of [marker, 'D-2 ' + 'x'.repeat(322) + ' ' + marker, 'D-2&q=' + marker]) {
    // The original externally supplied address necessarily reached this
    // server once. The browser must not propagate it on any later request.
    const start = observed.traffic.length;
    await page.goto('/index.html?lang=en&q=' + raw);
    await page.waitForFunction(() => dataReady);
    await expect(page).toHaveURL(/index\.html\?lang=en$/);
    await expect(page.locator('body')).toHaveClass(/landing/);
    await expect(page.locator('#civicQuery')).toHaveValue('');
    await expect(page.locator('#q')).toHaveValue('');
    await expect(page.locator('#statusGuidance')).toHaveCount(0);
    await expect(page.locator('#csHomeFeedback')).toContainText('Remove ID numbers');
    expect(await page.evaluate(() => window.sawPrivateInput())).toBe(false);
    await privateFootprint(page);
    expect(observed.traffic.length - start).toBe(1);
    await page.fill('#civicQuery', 'E-7');
    await expect(page.locator('#csHomeFeedback')).toBeHidden();
    await page.press('#civicQuery', 'Enter');
    await expect(page.locator('#sgQuestionTitle')).toContainText('E-7');
    expect(observed.traffic.length - start).toBe(1);
  }
  expect(observed.errors).toEqual([]);
});

test('a partial startup cannot bypass bookmark checks or prevent safe code lookups', async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  const observed = await observe(page);
  for (const missing of ['identifier-guard', 'unified-search', 'both']) {
    const drop = (r) => r.abort();
    const files = (url) => ['identifier-guard', 'unified-search'].some(
      (name) => (missing === 'both' || missing === name) && url.pathname.endsWith('/' + name + '.js'),
    );
    await page.route(files, drop);
    await page.goto('/index.html?q=' + marker);
    await page.waitForFunction(() => dataReady);
    await expect(page.locator('#civicQuery')).toBeVisible();
    await expect(page.locator('#q')).toHaveValue('');
    await privateFootprint(page);
    await page.goto('/index.html?q=D-2');
    await expect(page.locator('#sgQuestionTitle')).toContainText('D-2');
    await page.unroute(files, drop);
  }
  expect(observed.errors).toEqual([]);
});
