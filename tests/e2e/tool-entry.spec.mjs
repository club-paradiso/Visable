import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const civic = JSON.parse(readFileSync(new URL('../../data/i18n/ko.json', import.meta.url))).civic;
const tools = {
  paperwork: 'form-helper.html',
  address: 'address-helper.html',
  e7guide: 'e7-guide.html',
  checklists: 'immigration-checklists.html',
  browse: '#civicBrowsePanel',
  short: '#shortStayModalOverlay',
  reservation: '#hikoreaGuideOverlay',
  reader: 'manual.html',
  office: '#jurisdictionModalOverlay',
  agencies: '#agentFinderModalOverlay',
  hospitals: '#medFinderModalOverlay',
  jobs: '#jobCodeModalOverlay',
  pathways: '#pathwaySection',
  reminders: '#reminderDialog',
  naturalization: 'new-home.html',
  enforcement: 'enforcement.html',
  waymaker: 'ai.html',
  prepTitle: 'prepare.html'
};

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin !== new URL(baseURL).origin || url.pathname.startsWith('/api/') ? route.abort() : route.continue();
  });
});
async function search(page, text, language = 'ko') {
  await page.goto('/index.html?lang=' + language, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.VisableCivicSearch && typeof dataReady !== 'undefined' && dataReady);
  const input = page.locator('#civicQuery');
  await input.fill(text);
  return input;
}

// A title is read from the same public locale as the directory, not from the
// suggestion ranking implementation. Exercise both the option and Enter route.
for (const [key, destination] of Object.entries(tools)) {
  // Use an independent browser page per path. A destination can still be
  // loading its resources when WebKit starts the next navigation.
  for (const method of ['option', 'enter']) {
    test('tool discovery · ' + key + ' · ' + method, async ({ page }) => {
      const input = await search(page, civic[key]);
      if (method === 'option') {
        const option = page.locator('#civicSuggest [role="option"]').first();
        await expect(option.locator('.cs-sug-label')).toHaveText(civic[key]);
        await option.click();
      } else {
        await input.press('Enter');
        const first = page.locator('#csToolMatch .cs-service').first();
        await expect(first.locator('strong')).toHaveText(civic[key]);
        if (key === 'hospitals') {
          // A late guidance render must not replace a focused tool button.
          await first.focus();
          await page.evaluate(q => document.dispatchEvent(new CustomEvent('paradiso:results-rendered', {
            detail: { query: q }
          })), civic[key]);
          await expect(first).toBeFocused();
        }
        await first.click();
      }
      if (destination.startsWith('#')) {
        await expect(page.locator(destination), method).toBeVisible();
        await expect(page.locator('body')).not.toHaveClass(/cs-sheet/);
        if (key === 'reminders') {
          await page.locator('[data-vs-reminder-close]').click();
          await expect(page.locator(method === 'option' ? '#civicSearchForm .cs-submit' : '#csToolMatch .cs-service').first()).toBeFocused();
          await expect(page.locator('body')).not.toHaveClass(/cs-sheet/);
        }
        if (method === 'enter' && ['browse', 'pathways'].includes(key)) {
          await page.goBack();
          await expect(page.locator('#csToolMatch strong').first()).toHaveText(civic[key]);
        }
      } else {
        await expect.poll(() => new URL(page.url()).pathname, { message: method }).toBe('/' + destination);
        await expect(page.locator('body')).toBeVisible();
      }
    });
  }
}

test('the visible tool title still works when the suggestions file fails', async ({ page }) => {
  await page.route('**/data/search-suggest-index.json', route => route.abort());
  const input = await search(page, 'Hướng dẫn visa lao động E-7', 'vi');
  const first = page.locator('#civicSuggest [role="option"]').first();
  await expect(first.locator('.cs-sug-label')).toHaveText('Hướng dẫn visa lao động E-7');
  await input.press('Enter');
  await page.locator('#csToolMatch a').first().click();
  await expect(page).toHaveURL(/e7-guide\.html\?lang=vi$/);
});

test('a question opens a draft only, in the selected language', async ({ page }) => {
  const query = 'What is the next step after I have moved?';
  await search(page, query, 'en');
  await page.locator('#civicSuggest [role=option]').filter({ hasText: 'Waymaker' }).click();
  await expect(page).toHaveURL(/ai\.html\?handoff=search&lang=en$/);
  await expect(page.locator('#aiQ')).toHaveValue(query);
  expect(await page.evaluate(() => sessionStorage.getItem('visable.search-handoff'))).toBeNull();
});

test('a blocked handoff leaves the draft and a manual route', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === 'visable.search-handoff') throw new DOMException('', 'QuotaExceededError');
      return set.call(this, k, v);
    };
  });
  const query = 'What is the next step after I have moved?';
  const input = await search(page, query, 'en');
  await page.locator('#civicSuggest [role=option]').filter({ hasText: 'Waymaker' }).click();
  await expect(page.locator('.cs-home-status a[href="ai.html?lang=en"]')).toBeFocused();
  await expect(input).toHaveValue(query);
  await input.focus();
  await expect(page.locator('.cs-home-status a')).toHaveCount(0);
});

test('an everyday job change suggestion asks what is changing and keeps the parent code', async ({ page }) => {
  await search(page, '현재 E-7 직장을 바꾸려고 해요');
  const first = page.locator('#civicSuggest [role=option]').first();
  await expect(first).toContainText('직장에서 무엇이 달라지나요?');
  await first.click();
  await expect(page.locator('#easyStart [data-choice=switch]')).toBeVisible();
  await page.locator('#easyStart [data-choice=switch]').click();
  await expect(page.locator('#es-current')).toHaveValue('E-7');
});

test('a slow status lookup never displaces an exact tool or asks for a visa code', async ({ page }) => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/data/status-guidance-202609.json', async route => {
    await pending;
    await route.continue();
  });
  const input = await search(page, civic.prepTitle);
  await input.press('Enter');
  const tool = page.locator('#csToolMatch a[href="prepare.html"]');
  await expect(tool).toBeVisible();
  await expect(page.locator('#statusGuidance')).toHaveAttribute('aria-busy','true');
  await expect(page.locator('#f4gStickyCta')).toBeHidden();
  await tool.focus();
  const top = await tool.evaluate(el => el.getBoundingClientRect().top);
  release();
  await expect(page.locator('#statusGuidance')).toHaveAttribute('aria-busy','false');
  await expect(tool).toBeFocused();
  expect(Math.abs(await tool.evaluate(el => el.getBoundingClientRect().top) - top)).toBeLessThanOrEqual(1);
  await expect(page.locator('#statusGuidance .sg-no-status, #sgCodeInput')).toHaveCount(0);
  await expect(page.locator('#statusGuidance [data-guide-start]')).toBeVisible();
  await tool.press('Enter');
  await expect(page).toHaveURL(/prepare\.html$/);
});

test('partial tool names work from autocomplete and Enter without a visa code', async ({ page }) => {
  const input = await search(page, '신청');
  const first = page.locator('#civicSuggest [role="option"]').first();
  await expect(first.locator('.cs-sug-label')).toHaveText(civic.paperwork);
  await expect(page.locator('#civicSuggest [role="option"]')).toHaveCount(1);
  await input.fill('신 청');
  await expect(first.locator('.cs-sug-label')).toHaveText(civic.paperwork);
  await first.click();
  await expect(page).toHaveURL(/form-helper\.html/);
  await page.goBack();
  await expect(input).toBeVisible();
  await input.fill('웨이');
  await expect(first.locator('.cs-sug-label')).toHaveText('Waymaker');
  await input.press('Enter');
  const go = page.locator('#csToolMatch a[href^="ai.html"]');
  await expect(go).toBeVisible();
  await go.click();
  await expect(page).toHaveURL(/ai\.html$/);
});

test('the catalogue itself can be searched for, with a failed suggestion index', async ({ page }) => {
  await page.route('**/search-suggest-index.json*', r => r.abort());
  const input = await search(page, '도구');
  const option = page.locator('#civicSuggest [role="option"]').first();
  await expect(option.locator('.cs-sug-label')).toHaveText(civic.allTools);
  await option.click();
  const summary = page.locator('#csTools summary');
  await expect(summary).toBeFocused();
  await expect(page.locator('#csTools .cs-service').first()).toBeVisible();
  await summary.click();
  await input.fill('all tools');
  await input.press('Enter');
  await expect(page.locator('#csTools .cs-service[href="ai.html"]')).toBeVisible();
  await expect(page.locator('body')).not.toHaveClass(/cs-sheet/);
});

test('a fast document dictionary cannot mask a partial tool after the search index arrives', async ({ page }) => {
  let release;
  const held = new Promise(done => { release = done; });
  await page.route('**/search-suggest-index.json*', async route => {
    await held;
    await route.continue();
  });
  try {
    const input = await search(page, '');
    await page.evaluate(() => window.VisableDocuments.load().then(() => true));
    await input.fill('신청');
    const options = page.locator('#civicSuggest [role="option"]');
    await expect(options.first().locator('.cs-sug-label')).toHaveText(civic.paperwork);
    expect(await page.evaluate(() => window.VisableCivicSearch.suggestions.state().ready)).toBe(false);
    release();
    await page.waitForFunction(() => window.VisableCivicSearch.suggestions.state().ready);
    await expect(options.first().locator('.cs-sug-label')).toHaveText(civic.paperwork);
    await expect(options).toHaveCount(1);
    await input.press('ArrowDown');
    await input.press('Enter');
    await expect(page).toHaveURL(/form-helper\.html/);
  } finally {
    release();
  }
});

for (const mode of ['untouched', 'keyboard', 'pointer', 'composition', 'dismissed']) {
  test('late procedure ranking with a faster document lookup: ' + mode, async ({ page }) => {
    let release;
    const held = new Promise(done => { release = done; });
    await page.route('**/search-suggest-index.json*', async route => {
      await held;
      await route.continue();
    });
    try {
      const input = await search(page, '');
      await page.evaluate(() => window.VisableDocuments.load().then(() => true));
      await input.fill('연장');
      const first = page.locator('#civicSuggest [role="option"]').first().locator('.cs-sug-label');
      const doc = '체류기간 연장 수수료';
      await expect(first).toHaveText(doc);
      if (mode === 'keyboard') await input.press('ArrowDown');
      if (mode === 'pointer') {
        await first.hover();
        await page.mouse.down();
      }
      if (mode === 'composition') await input.dispatchEvent('compositionstart');
      if (mode === 'dismissed') await input.press('Escape');
      release();
      await page.waitForFunction(() => window.VisableCivicSearch.suggestions.state().ready);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (mode === 'keyboard') {
        await expect(first).toHaveText(doc);
        await expect(input).toHaveAttribute('aria-activedescendant', 'civicSuggest-0');
        await input.press('Enter');
        await expect(page.locator('#documentLibrary')).toBeVisible();
      } else if (mode === 'pointer') {
        await page.mouse.up();
        await expect(page.locator('#documentLibrary')).toBeVisible();
        await expect(page.locator('#documentLibrary')).toContainText(doc);
      } else if (mode === 'dismissed') {
        await expect(input).toHaveAttribute('aria-expanded', 'false');
        await expect(first).not.toBeVisible();
      } else {
        if (mode === 'composition') {
          await expect(first).toHaveText(doc);
          await input.dispatchEvent('compositionend');
        }
        await expect(first).toHaveText('체류기간 연장');
      }
    } finally {
      release();
    }
  });
}
