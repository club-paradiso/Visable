import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const json = (file) =>
  JSON.parse(readFileSync(new URL('../../data/e7-guide/' + file + '.json', import.meta.url), 'utf8'));
const guide = json('moj_e7guide').ALL_OCC;
const { codes } = json('manual_code_check');

test('every guide, handbook or former code keeps all relevant choices above partial matches', async ({
  page,
}) => {
  const candidates = {};
  for (const row of guide) {
    const source = codes[row.code];
    for (const code of new Set([row.code, ...source.manual_codes, source.manual_old_code].filter(Boolean))) {
      const group = (candidates[code] ||= []);
      group.push(row.code);
    }
  }
  await page.goto('/e7-guide.html?lang=ko#occ');
  const input = page.locator('[data-q=occ]');
  await expect(input).toBeVisible();
  const failures = await input.evaluate((field, mapping) => {
    const list = document.querySelector('[data-list=occ]');
    const errors = [];
    for (const [code, expected] of Object.entries(mapping)) {
      field.value = code;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      const rows = [...list.querySelectorAll('[data-act=pick]')];
      const first = rows.slice(0, expected.length);
      const above = first.map((x) => x.dataset.code);
      if (
        above.sort().join() !== expected.sort().join() ||
        first.some((x) => !x.dataset.codeMatch || !x.textContent.includes(code)) ||
        list.textContent.includes('다른 직종에도') !== expected.length > 1
      )
        errors.push({ code, expected, above });
    }
    return errors;
  }, candidates);
  expect(failures).toEqual([]);
  expect(Object.keys(candidates)).toHaveLength(134);
  expect(Object.values(candidates).filter((x) => x.length > 1)).toHaveLength(12);
});

test('when codes collide one can compare roles, check the manual, and choose without an automated match', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/e7-guide.html?lang=en#occ');
  const field = page.locator('[data-q=occ]');
  const options = page.locator('[data-list=occ]');
  await field.fill('２２３１');
  await expect(options.locator('[data-code-match=manual]')).toContainText('데이터 전문가');
  await expect(options.locator('[data-code-match=guide]')).toContainText('네트워크시스템 개발자');
  await expect(options.locator('.count')).toContainText('different jobs');
  await expect(page.locator('#occ-detail-title')).toHaveCount(0);
  await field.fill('2224');
  await expect(options.locator('[data-code-match=former]')).toContainText('Former code 2224');
  await expect(options.locator('[data-code-match=guide]')).toContainText('웹 개발자');
  await options.locator('[data-code-match=former]').click();
  const detail = page.locator('#occ-detail');
  await expect(detail.locator('#occ-detail-title')).toContainText('데이터 전문가');
  await expect(detail.locator('[role=note]')).toContainText('Manual 2231');
  await expect(detail.locator('[role=note] a')).toHaveAttribute('href', 'manual.html?lang=en#c-E-7.v');
  await expect(detail.locator('[role=note]')).toContainText('1345');
  await detail.locator('[data-to=check]').click();
  await expect(page.locator('#cl-out .cl')).toContainText('Former code 2224');
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
  ).toBe(0);
});

test('alternate job names and references with multiple numbers remain visible in the job and worker views', async ({
  page,
}) => {
  await page.goto('/e7-guide.html?lang=ko#occ');
  const field = page.locator('[data-q=occ]');
  await field.fill('사회과학 연구원');
  await page.locator('[data-act=pick][data-code="2122"]').click();
  await expect(page.locator('#occ-detail-title')).toContainText('사회과학 전문가');
  await expect(page.locator('#occ-detail [role=note]')).toContainText('직종명 확인 필요');
  await page.click('[data-act=unpick][data-key=occ]');
  await field.fill('2430');
  await page.locator('[data-act=pick][data-code="2440"]').click();
  await expect(page.locator('#occ-detail [role=note]')).toContainText('2430 / 2440');
  await page.click('#occ-detail [data-to=foreigner]');
  await expect(page.locator('#p-foreigner [data-chosen]')).toContainText('2430 / 2440');
  await expect(page.locator('#p-foreigner [role=note]').first()).toContainText('직종코드 확인 필요');
});

test('the detail, checklist and matching list cooperate with Back, Forward and refresh without persisting a query', async ({
  page,
}) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/e7-guide.html?lang=en');
  const field = page.locator('[data-q=occ]');
  await field.fill('developer');
  const group = page.locator('[data-picker=occ] [data-g=E-7-1]');
  await group.click();
  const pick = page.locator('[data-list=occ] [data-code="2224"]');
  await pick.click();
  const detail = page.locator('#occ-detail-title');
  await expect(detail).toBeFocused();
  await expect(detail).toContainText('웹 개발자');
  await expect(field).toBeHidden();
  await expect(page.locator('[data-act=unpick]:visible')).toHaveCount(1);
  await page.click('#occ-detail [data-to=check]');
  await expect(page.locator('#cl-out .cl')).toContainText('웹 개발자');
  await page.goBack();
  await expect(detail).toBeVisible();
  await page.goBack();
  await expect(field).toHaveValue('developer');
  await expect(group).toHaveAttribute('aria-pressed', 'true');
  await expect(pick).toBeVisible();
  await page.goForward();
  await expect(detail).toContainText('웹 개발자');
  await expect(field).toBeHidden();
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state, location.href])),
  ).not.toMatch(/developer/);
  await page.reload();
  await expect(detail).toContainText('웹 개발자');
  await page.click('[data-key=occ][data-act=unpick]');
  await expect(field).toBeVisible();
  expect(errors).toEqual([]);
});

test('a bookmarked job can be changed without leaving the guide or restoring the old job on reload', async ({
  page,
}) => {
  await page.goto('/e7-guide.html?lang=ko#occ?code=2241');
  await page.click('[data-key=occ][data-act=unpick]');
  await expect(page).toHaveURL(/e7-guide\.html\?lang=ko#occ$/);
  await page.fill('[data-q=occ]', '451');
  await page.click('[data-key=occ][data-code="451"]');
  await expect(page.locator('#occ-detail-title')).toContainText('주방장 및 조리사');
  await page.reload();
  await expect(page.locator('#occ-detail-title')).toContainText('주방장 및 조리사');
  await page.goBack();
  await expect(page.locator('[data-q=occ]')).toBeVisible();
  await expect(page.locator('#occ-detail-title')).toHaveCount(0);
});
