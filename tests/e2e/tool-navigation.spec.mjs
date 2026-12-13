import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const directory = '/index.html?lang=ko#tools';
const routes = [
  ['office', 'prepare-office', 'jurisdictionModalOverlay'],
  ['reservation', 'prepare-visit', 'hikoreaGuideOverlay'],
  ['reminders', 'prepare-reminders', 'reminderDialog'],
  ['jobs', 'job-codes', 'jobCodeModalOverlay'],
  ['agencies', 'agencies', 'agentFinderModalOverlay'],
  ['hospitals', 'designated-hospitals', 'medFinderModalOverlay'],
  ['short', 'short-stay', 'shortStayModalOverlay'],
  ['docs', 'document-library', 'documentLibrary'],
  ['faq', 'questions', 'faqModalOverlay'],
];
const item = (id) => '#csTools [data-tool-id="' + id + '"]';
const overlays = 'dialog[open],.modal-overlay.active';
const panelState = (page) => page.evaluate(() => history.state?.vsTool || '');
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
for (const [id, hash, panel] of routes) {
  test(
    id + ' restores its directory button on Back, reopens on Forward and consumes a direct bookmark on close',
    async ({ page }) => {
      await page.goto(directory);
      const trigger = page.locator(item(id));
      const box = page.locator('#' + panel);
      await trigger.click();
      await expect(box).toBeVisible();
      await expect.poll(() => panelState(page)).toBe(id);
      await expect.poll(() => box.evaluate((e) => e.contains(document.activeElement))).toBe(true);
      await page.goBack();
      await expect(box).toBeHidden();
      await expect(page.locator(overlays)).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await expect(trigger).toBeInViewport();
      await expect(page).toHaveURL(/#tools$/);
      await page.goForward();
      await expect(box).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(box).toBeHidden();
      await expect.poll(() => panelState(page)).toBe('');
      await expect(trigger).toBeFocused();

      await page.goto('/index.html?lang=ko#' + hash);
      await expect(box).toBeVisible();
      await expect(page.locator(overlays)).toHaveCount(1);
      await page.keyboard.press('Escape');
      await expect(page).toHaveURL(/\/index\.html\?lang=ko$/);
      await expect(page.locator('#civicSearchForm .cs-submit')).toBeFocused();
      await page.reload();
      await expect(page.locator('#civicQuery')).toBeVisible();
      await expect(page.locator(overlays)).toHaveCount(0);
      await expect(page.locator('#csTools')).toHaveJSProperty('open', false);
    },
  );
}

test('legacy reminder and an in-page hash change reuse the same modal and release the scroll lock', async ({
  page,
}) => {
  await page.goto('/index.html#reminderSection');
  await expect(page.locator('#reminderDialog[open]')).toBeVisible();
  await page.click('[data-vs-reminder-close]');
  await expect(page).toHaveURL(/\/index\.html$/);
  await expect(page.locator('html')).not.toHaveClass(/vs-reminder-open/);
  await page.evaluate(() => {
    location.hash = 'agencies';
  });
  await expect(page.locator('#agentFinderModalOverlay')).toBeVisible();
  await page.evaluate(() => {
    location.hash = 'questions';
  });
  await expect(page.locator('#faqModalOverlay')).toBeVisible();
  await expect(page.locator(overlays)).toHaveCount(1);
  await page.goBack();
  await expect(page.locator('#agentFinderModalOverlay')).toBeVisible();
  await page.goBack();
  await expect(page.locator(overlays)).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/vs-overlay-open/);
});

test('the office to appointment handoff keeps each screen in history without personal fields', async ({
  page,
}) => {
  await page.goto(directory);
  await page.click(item('office'));
  await page.fill('#jurArea', 'Mapo-gu');
  await page.locator('#jurAreas button').first().click();
  await page.click('#jurVisit');
  await expect(page.locator('#hikoreaGuideOverlay')).toBeVisible();
  await expect.poll(() => panelState(page)).toBe('reservation');
  expect(await page.evaluate(() => JSON.stringify([location.href, history.state]))).not.toContain('Mapo');
  await page.goBack();
  await expect(page.locator('#jurisdictionModalOverlay')).toBeVisible();
  await expect(page.locator(overlays)).toHaveCount(1);
  await expect.poll(() => panelState(page)).toBe('office');
  await page.goBack();
  await expect(page.locator(overlays)).toHaveCount(0);
  await expect(page.locator(item('office'))).toBeFocused();
});
test('a search-triggered modal preserves the result, the keyword and return focus', async ({ page }) => {
  const q = JSON.parse(readFileSync(new URL('../../data/i18n/ko.json', import.meta.url))).civic.hospitals;
  await page.goto('/index.html?lang=ko');
  await page.fill('#civicQuery', q);
  await page.press('#civicQuery', 'Enter');
  const match = page.locator('#csToolMatch [data-cs-tool-match="hospitals"]');
  await match.click();
  await expect(page.locator('#medFinderModalOverlay')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#medFinderModalOverlay')).toBeHidden();
  await expect(match).toBeFocused();
  await expect(page.locator('#q')).toHaveValue(q);
  await expect(page.locator('body')).toHaveClass(/\bsearched\b/);
  await page.goBack();
  await expect(page.locator('#civicQuery')).toBeVisible();
});

test('focus stays inside a secondary utility and returns to its parent on Back and Escape', async ({
  page,
}) => {
  await page.goto('/index.html');
  await page.waitForFunction(() => typeof dataReady !== 'undefined' && dataReady);
  await page.evaluate(() => {
    document.querySelector('#civicSearchForm .cs-submit').focus();
    openAiModal('E-7');
  });
  const parent = page.locator('#aiModalOverlay');
  const launch = page.locator('#btnJurisdiction');
  for (const exit of ['Back', 'Escape']) {
    await launch.click();
    const child = page.locator('#jurisdictionModalOverlay');
    await expect(child).toBeVisible();
    await expect(parent).toHaveAttribute('inert', '');
    await expect(parent).toHaveAttribute('aria-hidden', 'true');
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await page.keyboard.press('Shift+Tab');
    await expect.poll(() => child.evaluate((el) => el.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Tab');
    await expect(child.locator('.modal-close')).toBeFocused();
    if (exit === 'Back') await page.goBack();
    else await page.keyboard.press('Escape');
    await expect.poll(() => panelState(page)).toBe('');
    await expect(child).toBeHidden();
    await expect(parent).toHaveAttribute('aria-hidden', 'false');
    await expect(parent).not.toHaveAttribute('inert', '');
    await expect(launch).toBeFocused();
  }
  await page.keyboard.press('Escape');
  await expect(page.locator(overlays)).toHaveCount(0);
  await expect(page.locator('#civicSearchForm .cs-submit')).toBeFocused();
});

test('document help and a native library each close one layer at a time, even from a keyboard', async ({
  page,
}) => {
  await page.goto('/index.html');
  await page.waitForFunction(() => typeof dataReady !== 'undefined' && dataReady);
  await page.evaluate(() => openDocModal('D-2', 'ext'));
  const parent = page.locator('#docModalOverlay');
  const trigger = parent.locator('[data-action=open-document-help]').first();
  await trigger.click();
  const help = page.locator('#documentHelpOverlay');
  await expect(help).toBeVisible();
  await expect(help.locator('#documentHelpTitle')).toBeFocused();
  await expect(parent).toHaveAttribute('inert', '');
  await page.keyboard.press('Shift+Tab');
  await expect.poll(() => help.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Tab');
  await expect.poll(() => help.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
  await expect(trigger).toBeFocused();
  const library = parent.locator('[data-library=""]').first();
  await library.click();
  await expect(page.locator('#documentLibrary input')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#documentLibrary')).not.toBeVisible();
  await expect(library).toBeFocused();
  await expect.poll(() => panelState(page)).toBe('');
  await page.keyboard.press('Escape');
  await expect(parent).toBeHidden();
  await expect(page.locator('html')).not.toHaveClass(/vs-overlay-open/);
});

test('the active tool can reload safely without keeping a district in history', async ({ page }) => {
  await page.goto(directory);
  await page.click(item('office'));
  await page.fill('#jurArea', 'Mapo-gu');
  await expect(page.locator('#jurAreas button').first()).toBeVisible();
  await page.reload();
  await expect(page.locator('#jurisdictionModalOverlay')).toBeVisible();
  await expect(page.locator('#jurArea')).toHaveValue('');
  expect(await page.evaluate(() => JSON.stringify([location.href, history.state]))).not.toContain('Mapo-gu');
  await page.click('[data-action=close-jurisdiction-modal]');
  await expect.poll(() => panelState(page)).toBe('');
  await expect(page.locator('#csTools')).toBeVisible();
  await page.reload();
  await expect(page.locator('#csTools')).toBeVisible();
  await expect(page.locator(overlays)).toHaveCount(0);
});

for (const backFirst of [true, false]) {
  test('opening a search match before the status catalogue arrives preserves the ' +
    (backFirst ? 'return to search' : 'open tool'), async ({ page }) => {
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await page.route('**/visa_data.json*', async route => {
      await gate;
      await route.continue().catch(() => {});
    });
    const q = JSON.parse(readFileSync(new URL('../../data/i18n/ko.json', import.meta.url))).civic.hospitals;
    await page.goto('/index.html?lang=ko', {waitUntil:'domcontentloaded'});
    try {
      await page.fill('#civicQuery', q);
      await page.press('#civicQuery', 'Enter');
      const match = page.locator('#csToolMatch [data-cs-tool-match="hospitals"]');
      const layer = page.locator('#medFinderModalOverlay');
      await match.click();
      await expect(layer).toBeVisible();
      expect(await page.evaluate(()=>dataReady)).toBe(false);
      if (backFirst) {
        await page.goBack({waitUntil:'commit'});
        await expect(layer).toBeHidden();
        await expect(match).toBeFocused();
      }
      release();
      await page.waitForFunction(() => dataReady);
      await expect(page.locator('#statusGuidance')).toBeAttached();
      if (!backFirst) {
        await expect(layer).toBeVisible();
        await expect.poll(() => panelState(page)).toBe('hospitals');
        await page.goBack();
      }
      await expect(match).toBeFocused();
      await expect(page.locator('#q')).toHaveValue(q);
      expect(page.url()).not.toContain(encodeURIComponent(q));
      await page.goBack();
      await expect(page.locator('#civicQuery')).toBeVisible();
    } finally {
      release();
    }
  });
}

test('the first keystroke after closing FAQ keeps focus and the new query', async ({ page }) => {
  await page.goto('/index.html?lang=ko');
  await page.waitForFunction(
    () =>
      typeof dataReady !== 'undefined' && dataReady && window.VisableCivicSearch?.suggestions.state().ready,
  );
  const search = page.locator('#civicQuery');
  await search.fill('자주 묻는 질문');
  await page.locator('#civicSuggest [data-kind=destination]').first().click();
  await expect(page.locator('#faqModalOverlay')).toBeVisible();
  await page.evaluate(async () => {
    // Reactivate the field in the same frame. A delayed focus callback
    // from the dialog must not send the next key to the submit button.
    window.closeModal('faqModalOverlay');
    const field = document.getElementById('civicQuery');
    field.focus();
    field.value = '내 ';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await expect.poll(() => panelState(page)).toBe('');
  const state = await search.evaluate((el) => [el === document.activeElement, el.value]);
  expect(state).toEqual([true, '내 ']);
  await page.keyboard.insertText('체류');
  await page.keyboard.press('Enter');
  await expect(page.locator('#q')).toHaveValue('내 체류');
  await expect(page.locator('#csToolMatch a[href^="prepare.html"]')).toBeVisible();
});

test('closing an old reminder bookmark before translations finish must not reopen the panel',async({page})=>{
  let resume;
  const delay = new Promise(resolve=>{ resume=resolve; });
  await page.addInitScript(()=>{
    window.reminderOpens=0;
    document.addEventListener('visable:open',event=>{
      if (event.target.id==='reminderDialog') window.reminderOpens++;
    },true);
    document.addEventListener('visable:landing-actions-ready',()=>{window.navigationReady=true;});
  });
  await page.route('**/data/i18n/**',async route=>{
    await delay;
    await route.continue();
  });
  try {
    await page.goto('/index.html?lang=ko#reminderSection',{waitUntil:'domcontentloaded'});
    const dialog=page.locator('#reminderDialog');
    await expect(dialog).toBeVisible();
    expect(await page.evaluate(()=>!!window.navigationReady)).toBe(false);
    await page.click('[data-vs-reminder-close]');
    await expect(dialog).toBeHidden();
    const before = await page.evaluate(()=>[location.search,location.hash]);
    resume();
    await page.waitForFunction(()=>window.navigationReady);
    await expect(dialog).toBeHidden();
    expect(before).toEqual(['?lang=ko','']);
    await expect(page).toHaveURL(/index\.html\?lang=ko$/);
    await expect(page.locator('html')).not.toHaveClass(/vs-reminder-open/);
    expect(await page.evaluate(()=>window.reminderOpens)).toBe(1);
  }finally{resume();}
});

test('the standalone legacy dialog clears only its own fragment even without the main module',async({page})=>{
  await page.route('**/src/main.js*',route=>route.abort());
  await page.goto('/index.html?lang=en#reminderSection');
  const dialog=page.locator('#reminderDialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/index\.html\?lang=en$/);
  await expect(page.locator('html')).not.toHaveClass(/vs-reminder-open/);
  await page.reload();
  await expect(dialog).toBeHidden();
});

test('without a native modal a legacy reminder link reaches the local schedule without a URL loop',async({page})=>{
  await page.addInitScript(()=>{
    if(window.HTMLDialogElement) Object.defineProperty(HTMLDialogElement.prototype,'showModal',{value:undefined});
  });
  await page.goto('/index.html?lang=de#tools');
  await expect(page.locator('#csTools')).toBeVisible();
  await page.evaluate(()=>{location.hash='reminderSection';});
  await expect(page).toHaveURL(/prepare\.html\?lang=de#stay-schedule$/);
  await expect(page.locator('#stay-schedule')).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('#stay-panel')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/index\.html\?lang=de#tools$/);
});
