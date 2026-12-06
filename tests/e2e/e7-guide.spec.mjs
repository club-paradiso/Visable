// E-7 guide page: boots, every tab renders, the main flows produce verdicts,
// the fixes are visible in the UI, and nothing throws. Desktop + mobile projects.
import { test, expect } from '@playwright/test';

const PAGE = '/e7-guide.html';
test.use({ locale: 'ko-KR' });
async function open(page, hash = '') {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(PAGE + hash);
  await expect(page.locator('#boot')).toBeHidden();
  return errors;
}

test('boots and renders every tab without errors', async ({ page }) => {
  const errors = await open(page);
  for (const tab of ['occ', 'foreigner', 'company', 'e74', 'calc', 'check', 'help']) {
    await page.locator(`#tabs a[data-tab="${tab}"]`).click();
    await expect(page.locator(`#p-${tab}`)).toBeVisible();
    await expect(page.locator(`#tabs a[data-tab="${tab}"]`)).toHaveAttribute('aria-current', 'page');
  }
  expect(errors).toEqual([]);
});

test('occupation search shows a detail card', async ({ page }) => {
  await open(page);
  await page.fill('[data-q="occ"]', '웹 개발');
  await page.locator('[data-act="pick"][data-code="2224"]').click();
  await expect(page.locator('#occ-detail-title')).toContainText('웹 개발자');
  await expect(page.locator('#occ-detail')).toContainText('외국인 요건');
});

test('worker self-check gives a verdict and documents', async ({ page }) => {
  await open(page, '#foreigner?code=2223');
  await page.locator('#f-form [name=deg][value=bach]').check({ force: true });
  await page.locator('#f-form [name=where][value=kr]').check({ force: true });
  await page.locator('#f-form [name=rel][value=no]').check({ force: true });
  await page.locator('#f-form [name=wage]').fill('3300');
  await page.locator('#f-form button[type=submit]').click();
  await expect(page.locator('#f-result .verdict')).toHaveClass(/ok/);
  await expect(page.locator('#f-result')).toContainText('외국인이 준비할 서류');
});

test('F1 is visible: 45 × 70% = 32 in the quick table', async ({ page }) => {
  await open(page, '#calc');
  await page.locator('[name=qnat]').fill('45');
  const row = page.locator('#q-result tr', { hasText: '특수언어지역' });
  await expect(row).toContainText('32명');
});

test('E-7-4 score and checklist print layout', async ({ page }) => {
  await open(page, '#e74');
  const f = page.locator('#k-form');
  await f.locator('[name=stay]').fill('5');
  await f.locator('[name=working]').check();
  await f.locator('[name=cwage]').fill('2800');
  await f.locator('[name=cterm]').fill('2');
  await f.locator('[name=tenure]').fill('2');
  await f.locator('[name=companyRec]').check();
  await f.locator('[name=inc1]').fill('3000');
  await f.locator('[name=inc2]').fill('2900');
  await f.locator('[name=korean]').selectOption('3');
  await f.locator('[name=age]').fill('30');
  await f.locator('button[type=submit]').click();
  await expect(page.locator('#k-result .score .total')).toContainText('/ 기준 200');
  await page.goto(PAGE + '#check?code=451');
  await expect(page.locator('#cl-out .cl')).toContainText('주방장 및 조리사');
  const boxes = page.locator('#cl-out .cl input[type=checkbox]');
  expect(await boxes.count()).toBeGreaterThan(10);
  await boxes.first().check();
  await expect(boxes.first()).toBeChecked();
});

test('every form control has an accessible name', async ({ page }) => {
  await open(page, '#company?code=451');
  for (const tab of ['foreigner', 'company', 'e74', 'calc', 'check']) {
    await page.goto(PAGE + '#' + tab);
    const unnamed = await page.evaluate(() => [...document.querySelectorAll('main input:not([type=hidden]), main select')]
      .filter((el) => el.offsetParent !== null || el.type === 'radio')
      .filter((el) => !(el.labels && el.labels.length) && !el.getAttribute('aria-label'))
      .map((el) => el.name || el.id));
    expect(unnamed, tab).toEqual([]);
  }
});

test('language switch keeps Korean legal text and shows the notice', async ({ page }) => {
  await open(page);
  await page.locator('#language').selectOption('en');
  await expect(page.locator('#tabs a[data-tab="occ"]')).toHaveText('Find occupation');
  await expect(page.locator('#banners')).toContainText('official Korean wording');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('fails closed when the data cannot load', async ({ page }) => {
  await page.route('**/data/e7-guide/moj_e7guide.json*', (r) => r.fulfill({ status: 500, body: 'x' }));
  await page.goto(PAGE);
  await expect(page.locator('#boot [role=alert]')).toContainText('자료를 불러오지 못했어요');
  await expect(page.locator('#p-occ')).toBeHidden();
});

test('occupations whose code differs from the visa manual show both codes', async ({ page }) => {
  await open(page, '#occ?code=2241');
  await expect(page.locator('#occ-detail')).toContainText('직종코드 확인 필요');
  await expect(page.locator('#occ-detail')).toContainText('2231');
  await page.goto(PAGE + '#occ?code=2224');
  await expect(page.locator('#occ-detail-title')).toContainText('웹 개발자');
  await expect(page.locator('#occ-detail')).not.toContainText('직종코드 확인 필요');
});

test('checklist prints on white paper even in dark mode', async ({ page }) => {
  await page.addInitScript(() => { try { localStorage.setItem('paradiso:brightness', 'dark'); } catch (e) { /* ignore */ } });
  await open(page, '#check?code=451');
  await expect(page.locator('#cl-out .cl')).toBeVisible();
  await page.emulateMedia({ media: 'print' });
  const c = await page.evaluate(() => ({ cl: getComputedStyle(document.querySelector('.cl')).backgroundColor, body: getComputedStyle(document.body).backgroundColor, ink: getComputedStyle(document.querySelector('.cl')).color }));
  expect(c).toEqual({ cl: 'rgb(255, 255, 255)', body: 'rgb(255, 255, 255)', ink: 'rgb(23, 37, 33)' });
});

test('header controls never overlap the wordmark', async ({ page }) => {
  await open(page);
  const r = await page.evaluate(() => {
    const a = document.querySelector('.e7-brand img').getBoundingClientRect();
    const b = document.querySelector('.e7-lang').getBoundingClientRect();
    return { logoRight: a.right, langLeft: b.left, overflow: document.documentElement.scrollWidth - innerWidth };
  });
  expect(r.langLeft).toBeGreaterThanOrEqual(r.logoRight);
  expect(r.overflow).toBe(0);
});

test('deep links open at the tool, with the active tab chip in view', async ({ page }) => {
  await open(page, '#e74');
  await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBeGreaterThan(0);
  const box = await page.locator('#tabs a[data-tab="e74"]').boundingBox();
  const vw = page.viewportSize().width;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(vw + 1);
  await expect(page.locator('#h-e74')).toBeInViewport();
});
