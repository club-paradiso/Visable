import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

const route = '/index.html#eligibility-path';
const ready = async (page) => {
  await page.goto(route);
  await expect(page.locator('#path-from')).toBeVisible();
  await expect(page.locator('#pathPicker')).toHaveAttribute('aria-busy', 'false');
};

test('changing status uses the local resolver, never a decision, and Back preserves the selections', async ({
  page,
}) => {
  const sent = [];
  page.on('request', (r) => sent.push(decodeURIComponent(r.url()) + r.postData()));
  await ready(page);
  await expect(page.locator('#path-from option[value=H-2]')).toHaveCount(1);
  await expect(page.locator('#path-to option[value=H-2]')).toHaveCount(0);
  await page.selectOption('#path-from', 'D-2');
  await page.selectOption('#path-fromSub', 'D-2-2');
  await page.selectOption('#path-to', 'E-7');
  await page.selectOption('#path-toSub', 'E-7-1');
  await page.evaluate(() => window.applyLanguage('en'));
  await expect(page.locator('#path-toSub')).toHaveValue('E-7-1');
  await expect(page.locator('#path-submit')).toHaveText('Check requirements');
  await page.click('#path-submit');
  await expect(page.locator('#q')).toHaveValue('D-2-2 → E-7-1 체류자격 변경');
  await expect(page.locator('#statusGuidance .sg-interp')).toContainText('E-7-1');
  expect(page.url()).not.toMatch(/D-2|E-7|2032/);
  expect(sent.join(' ')).not.toContain('D-2-2');
  await page.goBack();
  await expect(page.locator('#path-fromSub')).toHaveValue('D-2-2');
  await expect(page.locator('#path-toSub')).toHaveValue('E-7-1');
  await expect(page.locator('#pathwaySection')).toBeInViewport();
  await page.selectOption('#path-from', 'F-6');
  await expect(page.locator('#path-fromSub option[value=D-2-2]')).toHaveCount(0);
});

test('unknown status and matching status offer safe alternatives, keeping even a single goal private', async ({
  page,
}) => {
  await ready(page);
  await page.click('#path-submit');
  await expect(page.locator('#path-to')).toBeFocused();
  await expect(page.locator('#path-note')).toContainText('목표');
  await page.selectOption('#path-to', 'D-2');
  await page.selectOption('#path-from', 'D-2');
  await page.click('#path-submit');
  await expect(page.locator('#path-note')).toContainText('같은 자격');
  await expect(page.locator('#pPathwayTitle')).toBeVisible();
  await page.selectOption('#path-from', '');
  await page.click('#path-submit');
  await expect(page.locator('#q')).toHaveValue('D-2 체류자격 변경');
  await expect(page.locator('#statusGuidance .sg-interp')).toContainText('D-2');
  expect(page.url()).not.toContain('D-2');
  await page.reload();
  await expect(page.locator('#statusGuidance .sg-interp')).toContainText('D-2');
  await expect(page.locator('#pathwaySection')).toBeHidden();
});

test('missing status guidance offers a retry and keeps all eight existing starting points', async ({
  page,
}) => {
  const unavailable = (r) => r.fulfill({ status: 503 });
  await page.route('**/data/status-picker-202609.json', unavailable);
  await page.route('**/data/status-guidance-202609.json', unavailable);
  await page.goto(route);
  await expect(page.locator('#pathPicker [role=alert]')).toBeVisible();
  await expect(page.locator('#pathwaySection [data-query]')).toHaveCount(8);
  await page.unroute('**/data/status-guidance-202609.json', unavailable);
  await page.locator('#pathPicker button').click();
  await expect(page.locator('#path-from')).toBeVisible();
  await page.click('[data-path-close]');
  await expect(page.locator('#pathwaySection')).toBeHidden();
  expect(page.url()).not.toContain('eligibility-path');
});

test('a late catalogue does not move the preset controls under a finger', async ({ page }) => {
  let resume;
  const wait = new Promise((resolve) => {
    resume = resolve;
  });
  await page.route('**/data/status-picker-202609.json', (route) => route.abort());
  await page.route('**/status-guidance-202609.json*', async (route) => {
    await wait;
    return route.continue();
  });
  const button = page.locator('#pathwaySection [data-query="D-8"]');
  const position = () => button.evaluate((el) => el.getBoundingClientRect().top + scrollY);
  let before;
  try {
    await page.goto(route);
    await expect(page.locator('#path-from')).toBeDisabled();
    await expect(page.locator('#pathPicker')).toHaveAttribute('aria-busy', 'true');
    await page.evaluate(() => document.fonts.ready);
    before = await position();
  } finally {
    resume();
  }
  await expect(page.locator('#path-from')).toBeEnabled();
  expect(Math.abs((await position()) - before)).toBeLessThan(2);
  await button.click();
  await expect(page.locator('#q')).toHaveValue('D-8');
  await expect(page.locator('#statusGuidance[data-sg-kind]')).toBeVisible();
});

test('the catalogue can list names but only the full source can give change guidance', async ({ page }) => {
  const requests = [];
  page.on('request', (req) => {
    const file = new URL(req.url()).pathname.split('/').pop();
    if (/^status-(picker|guidance)-/.test(file)) requests.push(file);
  });
  await ready(page);
  await page.selectOption('#path-from', 'D-2');
  await page.selectOption('#path-to', 'E-7');
  expect(requests).toEqual(['status-picker-202609.json']);
  await page.click('#path-submit');
  await expect(page.locator('#statusGuidance .sg-interp')).toContainText('E-7');
  expect(requests).toEqual(['status-picker-202609.json', 'status-guidance-202609.json']);
});

test('native selectors show full localized names, including subtypes and RTL at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await ready(page);
  await page.selectOption('#path-from', 'D-2');
  await page.selectOption('#path-fromSub', 'D-2-2');
  await page.selectOption('#path-to', 'E-7');
  await page.selectOption('#path-toSub', 'E-7-1');
  for (const [language, title, degree] of [
    ['ja', '詳細区分（任意）', '学士課程'],
    ['de', 'Unterart (optional)', 'Bachelorstudium'],
    ['ar', 'النوع الفرعي (اختياري)', 'برنامج البكالوريوس'],
  ]) {
    await page.evaluate((lang) => window.applyLanguage(lang), language);
    const field = page.locator('#path-fromSub');
    await expect(field).toHaveValue('D-2-2');
    await expect(field).toHaveAccessibleName(title);
    await expect(page.locator('#path-fromSub option:checked')).toHaveText('D-2-2 · ' + degree);
    await expect(page.locator('#path-fromSub + .path-value')).toHaveText('D-2-2 · ' + degree);
    await expect(page.locator('#path-toSub')).toHaveValue('E-7-1');
    await expect(page.locator('#pPathwayCopy')).toHaveCSS('font-size', '16px');
    const values = await page.locator('#pathPicker select').evaluateAll((fields) =>
      fields.map((s) => {
        const value = s.nextElementSibling;
        const box = s.getBoundingClientRect();
        return {
          same: value.textContent === s.selectedOptions[0].textContent,
          fits: value.scrollWidth <= value.clientWidth + 1 && value.scrollHeight <= value.clientHeight + 1,
          native:
            box.height >= 48 && box.height >= value.offsetHeight && box.left >= 0 && box.right <= innerWidth,
          direction: getComputedStyle(value).direction,
        };
      }),
    );
    expect(values).toEqual(
      Array(4).fill({
        same: true,
        fits: true,
        native: true,
        direction: language === 'ar' ? 'rtl' : 'ltr',
      }),
    );
    if (language === 'de') expect((await page.locator('#path-to').boundingBox()).height).toBeGreaterThan(48);
  }
});
