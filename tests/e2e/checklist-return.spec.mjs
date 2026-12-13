import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

const url = '/immigration-checklists.html?lang=en';
const card = (page, index) => page.locator('#cards .doc-card').nth(index);

test('an expanded second page returns to the same item, including through the search anchor and Forward', async ({
  page,
}) => {
  await page.goto(url);
  await page.click('#jump-search-btn');
  await card(page, 1).locator('summary').click();
  await page.click('#show-more');
  await expect(card(page, 1).locator('details')).toHaveAttribute('open', '');
  await expect(card(page, 30).locator('summary')).toBeFocused();
  await expect(card(page, 30).locator('summary')).toBeInViewport();
  const target = card(page, 39);
  await target.locator('summary').click();
  const button = target.locator('.card-quick-cta');
  await button.evaluate((el) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    window.sourceButton = el;
    el.addEventListener('click', () => (window.lastPosition = el.getBoundingClientRect().top), true);
  });
  await button.click();
  await expect(page.locator('#summary-code-tag')).toContainText('D-4-1');
  await expect(page.locator('#step-4-title')).toBeFocused();
  await expect(page.locator('#ic-list-back')).toHaveAccessibleName(/Back to results/);
  await page.goBack();
  await expect(page).toHaveURL(/#search-section$/);
  await expect(button).toBeFocused();
  // A fragment jump can follow popstate and even the initial animation frame in WebKit.
  const delta = () => button.evaluate((el) => Math.abs(el.getBoundingClientRect().top - window.lastPosition));
  await page.waitForFunction(() => document.activeElement === window.sourceButton);
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  expect(await delta()).toBeLessThan(3);
  await expect(target.locator('details')).toHaveAttribute('open', '');
  await expect(card(page, 1).locator('details')).toHaveAttribute('open', '');
  await page.goForward();
  await expect(page.locator('#summary-code-tag')).toContainText('D-4-1');
  await page.click('#ic-list-back');
  await expect(button).toBeFocused();
  await expect(button).toBeInViewport();
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toMatch(/D-4-1|e-0608/);
});

test('another direct opening from an existing task updates the scenario picker and leaves the old task accessible', async ({
  page,
}) => {
  await page.goto(url + '&procedure=extension&scenario=e-0596');
  await expect(page.locator('#summary-code-tag')).toContainText('D-2-1');
  await expect(page.locator('#ic-list-back')).toBeHidden();
  await page.click('#jump-search-btn');
  await page.fill('#query', 'D 4 1');
  const button = card(page, 0).locator('.card-quick-cta');
  await button.click();
  await expect(page.locator('#summary-code-tag')).toContainText('D-4-1');
  await page.selectOption('#lang-select', 'ko');
  await expect(page.locator('#ic-list-back')).toHaveAccessibleName(/검색 결과로/);
  await page.click('#ic-list-back');
  await expect(button).toBeFocused();
  await expect(page.locator('#query')).toHaveValue('D 4 1');
  await expect(page.locator('#lang-select')).toHaveValue('ko');
  expect(new URL(page.url()).searchParams.get('lang')).toBe('ko');
  await expect(page.locator('#summary-code-tag')).toContainText('D-2-1');
  await page.goForward();
  await expect(page.locator('#summary-code-tag')).toContainText('D-4-1');
  expect(
    await page.evaluate(() =>
      [
        location.href,
        JSON.stringify(history.state),
        JSON.stringify(sessionStorage),
        JSON.stringify(localStorage),
      ].join('|'),
    ),
  ).not.toMatch(/D 4 1|D%204%201|D\+4\+1/);
  await page.click('#step-4-back');
  await expect(page.locator('#step-3-code-pill')).toHaveText('D-4-1');
  await expect(page.locator('#step-3-title')).toContainText('D-4-1');
  await expect(page.locator('#ic-list-back')).toBeHidden();
});

test('this document keeps list navigation usable with sessionStorage blocked and clears old choices on reset', async ({
  page,
}) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new Error('unavailable');
      },
    }),
  );
  await page.goto(url);
  await page.click('#jump-search-btn');
  await page.fill('#query', 'E-7-4R');
  await expect(page.locator('#cards .code-pill')).toHaveText(['E-7-4R']);
  const button = card(page, 0).locator('.card-quick-cta');
  await button.click();
  await expect(page.locator('#step-4-title')).toBeFocused();
  await page.goBack();
  await expect(button).toBeFocused();
  await expect(button).toBeInViewport();
  await page.goForward();
  await expect(page.locator('#summary-code-tag')).toContainText('E-7-4R');
  await page.click('#ic-list-back');
  await expect(button).toBeFocused();
  await page.click('#reset');
  await expect(page.locator('#query')).toHaveValue('');
  await expect(page.locator('#cards .doc-card')).toHaveCount(30);
  await page.goForward();
  await expect(page.locator('#ic-list-back')).toBeHidden();
  await page.goBack();
  await expect(page.locator('#query')).toHaveValue('');
});
