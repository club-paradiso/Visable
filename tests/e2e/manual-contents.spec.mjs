import { test, expect } from '@playwright/test';

const extension = '#c-E-7.s.11.h8-20261204';
const filter = '.mr-contents-filter input';

test('filter headings locally and open the exact section by keyboard, including after reload', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=ko#c-E-7.s');
  await page.locator('.mr-contents').click();
  const input = page.locator(filter);
  await input.fill('붙임 ３  연장');
  const visible = page.locator('#mr-toc a:visible');
  await expect(visible).toHaveCount(1);
  await expect(visible).toHaveAttribute('href', extension);
  await input.press('Enter');
  await expect(page.locator('#secs :focus')).toContainText('붙임3');
  const active = page.locator('#mr-toc a[aria-current=location]');
  await expect(active).toHaveAttribute('href', extension);
  expect(new URL(page.url()).hash).toBe(extension);
  await page.locator('.mr-contents').click();
  await expect(active).toBeFocused();
  await expect(input).toHaveValue('붙임 ３  연장');
  await page.reload();
  await expect(page.locator('#secs :focus')).toContainText('체류기간 연장 시');
  await expect(active).toHaveAttribute('href', extension);
  await expect(input).toHaveValue('');
});

test('long chapter has no 60-heading cutoff, maintains filter on translation and handles no results', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=en#c-dongpo.v');
  await page.locator('.mr-contents').click();
  const input = page.locator(filter);
  await expect(input).toHaveAccessibleName('Find in contents');
  const links = page.locator('#mr-toc a.sub');
  await expect(links).toHaveCount(111);
  const term = 'noResults-111';
  await input.fill(term);
  await expect(page.locator('.mr-toc-empty')).toContainText('No headings');
  await expect(page.locator('.mr-contents-filter output')).toHaveText('0 / 112');
  await page.selectOption('#mr-lang', 'ar');
  await expect(input).toHaveAccessibleName('ابحث في الفهرس');
  await expect(input).toHaveValue(term);
  await expect(page.locator('.mr-toc-empty')).toBeVisible();
  expect(
    await page.evaluate(() => [location.href, history.state, { ...localStorage }, { ...sessionStorage }]),
  ).not.toEqual(expect.stringContaining(term));
  expect(
    await page.evaluate(() =>
      JSON.stringify([location.href, history.state, { ...localStorage }, { ...sessionStorage }]),
    ),
  ).not.toContain(term);
  await input.press('Escape');
  await expect(input).toHaveValue('');
  await expect(page.locator('.mr-toc-empty')).toBeHidden();
  await expect(page.locator('.mr-contents-filter output')).toHaveText('112 / 112');
  await input.fill('test');
  await page.locator('.mr-contents-filter button').click();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
  const last = links.last();
  const label = await last.textContent();
  await last.click();
  await expect(page.locator('#secs :focus')).toHaveText(label);
  await expect(last).toHaveAttribute('aria-current', 'location');
  await expect(page.locator('#secs :focus')).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('older editions, unknown or absent subheadings never jump to another procedure', async ({ page }) => {
  for (const hash of [
    '#c-E-7.s.11.h8-20261102',
    '#c-E-7.s.11.h99-20261204',
    '#c-E-7.s.11.h00-20261204',
    '#c-E-7.s.999.h8-20261204',
  ]) {
    await page.goto('/manual.html?lang=en' + hash);
    await expect(page.locator('.mr-toc-missing')).toContainText('this edition');
    await expect(page.locator('.mr-toc-missing')).toBeInViewport();
    await expect(page.locator('#secs :focus')).toHaveCount(0);
  }
  await page.locator('.mr-contents').click();
  await page.locator(filter).fill('붙임 2 전환');
  await page.locator(filter).press('Enter');
  await expect(page.locator('#secs :focus')).toContainText('전환 시');
  await expect(page.locator('.mr-toc-missing')).toHaveCount(0);
});

test('E-7-4 guides link to the conversion, self-assessment and renewal originals', async ({ page }) => {
  await page.goto('/e7-guide.html?lang=ko#check');
  const set = (name, value) => page.locator(`#cl-form [name=${name}][value=${value}]`).check();
  await set('type', 'e74');
  await set('apply', 'change');
  await expect(page.locator('[data-appendix=change]')).toHaveAttribute(
    'href',
    'manual.html?lang=ko#c-E-7.s.11.h7-20261204',
  );
  await expect(page.locator('[data-appendix=self]')).toHaveAttribute(
    'href',
    'manual.html?lang=ko#c-E-7.s.11.h9-20261204',
  );
  await set('apply', 'extend');
  await expect(page.locator('[data-appendix=change]')).toHaveCount(0);
  const worker = page.locator('[data-annex=worker]');
  await worker.locator('summary').click();
  const open = worker.locator('[data-appendix=extend]');
  await expect(open).toHaveAttribute('href', 'manual.html?lang=ko' + extension);
  await open.click();
  await expect(page.locator('#secs :focus')).toContainText('붙임3 제출 서류 목록(체류기간 연장 시)');
  await page.goBack();
  await expect(page.locator('#cl-form')).toBeVisible();
});

test('the supplemental accommodation form opens from a source list without offering an unchecked version', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=ko#c-C-4.s');
  const doc = page.locator('[data-library=doc_form_f06]').first();
  await doc.evaluate((node) => {
    for (let el = node.parentElement; el; el = el.parentElement) if (el.tagName === 'DETAILS') el.open = true;
  });
  await doc.click();
  const panel = page.locator('#documentLibrary');
  await expect(panel).toContainText('거주·숙소제공확인서');
  await expect(panel).toContainText('공식 서식의 판본을 확인');
  await expect(panel.locator('[data-dl-form]')).toHaveCount(0);
});

test('switching language keeps the body, document index and active heading open', async ({ page }) => {
  await page.goto('/manual.html?lang=ko#c-E-7.s');
  const body = page.locator('.mr-long').first();
  const docs = page.locator('.mr-terms').first();
  await body.locator(':scope > summary').click();
  await docs.locator('summary').click();
  await page.locator('.mr-contents').click();
  await page.locator(filter).fill('붙임 3 연장');
  await page.locator(filter).press('Enter');
  await expect(page.locator('#secs :focus')).toContainText('붙임3');
  await page.selectOption('#mr-lang', 'vi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('#mr-app')).toHaveAttribute('data-chapter', 'E-7.s');
  await expect(body).toHaveJSProperty('open', true);
  await expect(docs).toHaveJSProperty('open', true);
  await expect(page.locator('#mr-toc a[aria-current]')).toHaveAttribute('href', extension);
  await expect(page.locator(filter)).toHaveValue('붙임 3 연장');
});

test('rotating from a closed mobile contents cannot leave the desktop summary inaccessible', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/manual.html?lang=en#c-E-7.v');
  const label = page.locator('#mr-toc summary');
  await label.focus();
  await expect(label).toBeVisible();
  await expect(page.locator(filter)).toBeHidden();
  await page.setViewportSize({ width: 1024, height: 760 });
  await expect(page.locator(filter)).toBeVisible();
  await page.locator(filter).fill('test');
  await page.setViewportSize({ width: 375, height: 720 });
  await expect(page.locator(filter)).toBeVisible();
  await expect(page.locator(filter)).toHaveValue('test');
});
