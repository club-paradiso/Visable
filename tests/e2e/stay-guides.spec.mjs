import { openGuidance } from './helpers/open-guidance.mjs';
import { test, expect } from '@playwright/test';

const key = 'visable.preparation.v1';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
async function find(page, query) {
  await page.goto('/index.html?lang=ko');
  await page.fill('#civicQuery', query);
  await page.press('#civicQuery', 'Enter');
  await openGuidance(page);
  await page.click('.cs-start-prep');
  await expect(page.locator('#review')).toBeVisible();
}
async function fits(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test('lost card to replacement task, conditions and original on Form 34', async ({ page }) => {
  await find(page, '외국인등록증 잃어버렸어요');
  await expect(page.locator('main h1')).toHaveText('외국인등록증 재발급');
  await expect(page.locator('#conditions select')).toHaveCount(0);
  await expect(page.locator('#conditions')).toContainText('분실한 경우 기존 등록증은 해당하지 않습니다');
  await expect(page.locator('#sources a[href*="292177"]')).toContainText('제42조');
  await expect(page.locator('#sources')).toContainText('재검토 대기');
  await page.click('#review');
  const list = page.locator('#checklist');
  await expect(list.locator('.item')).toHaveCount(3);
  await expect(list.locator('progress')).toHaveAttribute('max', '2');
  await expect(list).toContainText('사진 1장');
  const original = list.locator('.conditional');
  await expect(original.locator('input')).toBeDisabled();
  await original.locator('select').selectOption('no');
  await expect(list).toContainText('확인 필요 0');
  await expect(list.locator('progress')).toHaveAttribute('max', '2');
  await original.locator('.vs-doc-open').click();
  await expect(page.locator('#documentLibrary .dl-rule')).toContainText('해당 없음');
  await expect(page.locator('#documentLibrary .dl-rule')).toContainText('분실이 아닌 사유');
  await page.keyboard.press('Escape');
  await expect(original.locator('.vs-doc-open')).toBeFocused();
  await original.locator('select').selectOption('yes');
  await expect(list.locator('progress')).toHaveAttribute('max', '3');
  await original.locator('input').check();
  await page.selectOption('#language', 'en');
  await expect(original.locator('input')).toBeChecked();
  await expect(original).toContainText('other than loss');
  await original.locator('select').selectOption('no');
  await expect(original.locator('input')).not.toBeChecked();
  await fits(page);
  await list.locator('.vs-doc-open').first().click();
  const link = page.locator('#documentLibrary a[href^="form-helper.html"]');
  await expect(link).toHaveAttribute('href', /procedure=card_reissue.*from=prepare/);
  await link.click();
  await expect(page.locator('#fhStart')).toBeVisible();
  await expect(page).toHaveURL(/F01/i);
  await page.click('#fhReturn');
  await expect(page.locator('.item.conditional select')).toHaveValue('no');
  const session = await page.evaluate((k) => sessionStorage.getItem(k + '.tab'), key);
  expect(session).not.toMatch(/잃어버렸어요|분실|address|passport|[?]procedure/);
  expect(JSON.parse(session).guides[0].current).toBe('');
});

test('change guide keeps the two roles separate, resets only after approval and uses local guidance', async ({
  page,
}) => {
  await find(page, 'D-2-2 → E-7-1 체류자격 변경');
  await expect(page.locator('#current')).toHaveValue('D-2-2');
  await expect(page.locator('#target')).toHaveValue('E-7-1');
  await page.click('#review');
  const first = page.locator('#checklist input').first();
  await first.check();
  await expect(page.locator('#checklist')).toContainText('개인 준비 순서');
  await expect(page.locator('#checklist .item')).toHaveCount(3);
  page.once('dialog', (d) => d.dismiss());
  await page.selectOption('#target', 'D-10-1');
  await expect(first).toBeChecked();
  await expect(page.locator('#target')).toHaveValue('E-7-1');
  page.once('dialog', (d) => d.accept());
  await page.selectOption('#target', 'E-7-2');
  await expect(first).toBeDisabled();
  await expect(first).not.toBeChecked();
  await page.click('#review');
  await fits(page);
  await page.click('#change-path');
  await expect(page.locator('#q')).toHaveValue(/D-2-2.*E-7-2/);
  expect(page.url()).not.toMatch(/D-2-2|E-7-2/);
  expect(await page.evaluate(() => sessionStorage.getItem('visable.path.once'))).toBeNull();
});

test('New Home opens a personal plan without pathfinder answers or an assumed status', async ({ page }) => {
  await page.goto('/new-home.html?lang=vi');
  await expect(page.locator('#nhPrepare')).toContainText('Chuẩn bị nhập tịch');
  await page.click('#nhPrepare');
  await expect(page.locator('main h1')).toHaveText('Chuẩn bị nhập tịch');
  await expect(page.locator('#conditions select')).toHaveCount(0);
  await page.click('#review');
  const steps = page.locator('.personal-step');
  await expect(steps).toHaveCount(4);
  await steps.first().locator('input').check();
  await page.selectOption('#language', 'ar');
  await expect(steps.first().locator('input')).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('#documents a[href*="#interview"]')).toBeVisible();
  await fits(page);
  const state = await page.evaluate(() => VisablePrep.get().task);
  expect([state.current, state.target]).toEqual(['', '']);
  expect(Object.values(state.items).every((i) => Object.keys(i).length === 3)).toBe(true);
  await page.click('#documents a[href*="#interview"]');
  await expect(page.locator('#interview')).toBeVisible();
  await page.goBack();
  await expect(steps.first().locator('input')).toBeChecked();
  await expect(page.locator('.task')).toHaveCount(1);
});

const once = 'visable.preparation.once.v1';
test('private roles transfer once with no status in requests, browser state or link address', async ({
  page,
}) => {
  await page.goto('/prepare.html?lang=ko');
  await page.click('#pick-status_change');
  await page.selectOption('#current', 'D-2-2');
  await page.selectOption('#target', 'E-7-1');
  const urls = [];
  page.on('request', (r) => urls.push(decodeURIComponent(r.url()) + ' ' + r.postData()));
  const catalog = page.locator('#documents a[href^="immigration-checklists.html"]');
  await expect(catalog).not.toHaveAttribute('href', /D-2|E-7/);
  await catalog.click();
  await expect(page.locator('#guided-step-3.active, #guided-step-4.active')).toBeVisible();
  expect(await page.evaluate(() => window.__VISABLE_INTERNALS.state.procedure)).toBe('change');
  expect(await page.evaluate(() => window.__VISABLE_INTERNALS.state.status_code)).toBe('E-7-1');
  expect(await page.evaluate((k) => sessionStorage.getItem(k), once)).toBeNull();
  await page.goBack();
  await page.click('#change-path');
  const start = page.locator('#statusGuidance .cs-start-prep');
  await expect(start).toBeVisible();
  await expect(page.locator('#sgMatches')).toHaveCount(0);
  await expect(start).not.toHaveAttribute('href', /D-2|E-7/);
  await start.click();
  await expect(page.locator('#current')).toHaveValue('D-2-2');
  await expect(page.locator('#target')).toHaveValue('E-7-1');
  await expect(page.locator('.task')).toHaveCount(1);
  expect(await page.evaluate((k) => sessionStorage.getItem(k), once)).toBeNull();
  expect(await page.evaluate(() => JSON.stringify([location.href, history.state]))).not.toMatch(
    /D-2|E-7|via/,
  );
  expect(urls.join(' ')).not.toMatch(/D-2-2|E-7-1/);
});

test('blocked transfer refuses to put the current status into the address or create a different task', async ({
  page,
}) => {
  await page.goto('/index.html?lang=ko');
  await page.fill('#civicQuery', 'D-2-2에서 E-7-1로 변경');
  await page.press('#civicQuery', 'Enter');
  await openGuidance(page);
  await expect(page.locator('.cs-start-prep')).toBeVisible();
  await page.evaluate((k) => {
    const setter = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === k) throw new DOMException('blocked', 'SecurityError');
      setter.call(this, name, value);
    };
  }, once);
  const urls = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.click('.cs-start-prep');
  await expect(page.locator('#work [role=alert]')).toBeVisible();
  await expect(page.locator('#pick-status_change')).toBeVisible();
  await expect(page.locator('.task')).toHaveCount(0);
  expect(page.url()).not.toMatch(/D-2|E-7|via/);
  expect(urls.join(' ')).not.toMatch(/D-2|E-7/);
});

test('expired, mismatched, unknown and tampered packets cannot create or overwrite a task', async ({
  page,
}) => {
  await page.goto('/prepare.html?lang=en');
  const packet = { to: 'prepare.html', at: Date.now(), values: { procedure: 'extension', current: 'D-2-2' } };
  for (const patch of [
    { to: 'immigration-checklists.html' },
    { at: 0 },
    { at: Date.now() + 3600000 },
    { values: { procedure: 'extension', current: 'Z-9' } },
    { values: { procedure: 'extension', current: 'D-2-2', extra: 'do not transfer' } },
    { values: { procedure: 'card_reissue', current: 'D-2-2' } },
  ]) {
    await page.evaluate(
      ([k, v]) => sessionStorage.setItem(k, JSON.stringify(v)),
      [once, { ...packet, ...patch }],
    );
    await page.goto('/prepare.html?lang=en&via=tab');
    await expect(page.locator('#work [role=alert]')).toBeVisible();
    await expect(page.locator('.task')).toHaveCount(0);
    expect(await page.evaluate((k) => sessionStorage.getItem(k), once)).toBeNull();
  }
});

test('legacy My Stay URLs still open by direct navigation and never save irrelevant status codes', async ({
  page,
}) => {
  await page.goto('/prepare.html?procedure=extension&current=F-6-1');
  await expect(page.locator('#current')).toHaveValue('F-6-1');
  await page.goto('/prepare.html?procedure=naturalization&current=D-2&target=E-7');
  expect(await page.evaluate(() => VisablePrep.get().task)).toMatchObject({
    current: '',
    target: '',
    procedure: 'naturalization',
  });
  await expect(page.locator('#current,#target')).toHaveCount(0);
  await page.click('.manage summary');
  await page.click('#storage');
  await page.reload();
  await expect(page.locator('.task')).toHaveCount(2);
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).tasks, key)).toEqual([]);
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)).guides[0].procedure, key)).toBe(
    'naturalization',
  );
  await fits(page);
});
