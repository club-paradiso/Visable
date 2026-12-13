import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

const open = async (page, id) => {
  await page.locator('#' + id + '-find').click();
  const dialog = page.locator('#prep-code-finder');
  await expect(dialog).toBeVisible();
  const touch = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
  await expect(dialog.locator(touch ? '#prep-code-heading' : 'input')).toBeFocused();
  return dialog;
};
async function profile(page) {
  await page.goto('/prepare.html?lang=ko');
  await page.click('#stay-status');
}

test('a parent is enough. Subtype, family and unknown remain distinct across languages and private searches', async ({
  page,
}) => {
  const requests = [];
  page.on('request', (r) => requests.push(decodeURIComponent(r.url()) + ' ' + r.postData()));
  await profile(page);
  const current = page.locator('#stay-current'),
    target = page.locator('#stay-target');
  await expect(current.locator('option[value="D-2-2"]')).toHaveText(/학사과정/);
  await expect(current.locator('option[value=unknown]')).toBeAttached();
  const dialog = await open(page, 'stay-current');
  const text = dialog.locator('input');
  await text.fill('학교에서 <img data-private-test>');
  await expect(dialog.locator('a[href="tel:1345"]')).toBeVisible();
  await expect(page.locator('[data-private-test]')).toHaveCount(0);
  await text.fill('학위');
  const family = dialog.locator('[data-family="D-2"]');
  await expect(family).toContainText('대학원');
  await family.click();
  const parent = dialog.locator('[data-choice="D-2"]');
  await expect(parent).toBeFocused();
  await expect(parent).toHaveText(/\u2066D-2\u2069만 선택/);
  await parent.click();
  await expect(current).toHaveValue('D-2');
  await expect(current).toBeFocused();
  await open(page, 'stay-target');
  await text.fill('Ｅ７');
  await dialog.locator('[data-family="E-7"]').click();
  await dialog.locator('[data-choice="E-7-1"]').click();
  await expect(target).toHaveValue('E-7-1');
  await page.fill('#stay-expiry', '2032-02-29');
  await page.selectOption('#language', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(current).toHaveValue('D-2');
  await expect(target).toHaveValue('E-7-1');
  await expect(page.locator('#stay-expiry')).toHaveValue('2032-02-29');
  await open(page, 'stay-current');
  await text.fill('d 2 - 2');
  await dialog.locator('[data-choice="D-2-2"]').click();
  await expect(current).toHaveValue('D-2-2');
  await expect(current).toHaveCSS('direction', 'ltr');
  await open(page, 'stay-current');
  await text.fill('Bachelor');
  await expect(dialog.locator('[data-choice="D-2-2"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#stay-current-find')).toBeFocused();
  await page.selectOption('#stay-current', 'unknown');
  await page.click('#stay-apply');
  await expect(page.locator('#stay-head')).toContainText('2032-02-29');
  const state = await page.evaluate(() =>
    JSON.stringify([location.href, history.state, localStorage, sessionStorage]),
  );
  expect(state).not.toMatch(/학교에서|학위|data-private-test|Bachelor|d 2 - 2/);
  expect(requests.join('\n')).not.toMatch(/학교에서|data-private-test|학위|Bachelor|E-7-1|2032-02-29/);
});

test('a saved retired target survives, is never offered as a new path, and can be corrected', async ({
  page,
}) => {
  await profile(page);
  await page.evaluate(() => {
    const next = VisableStayStore.view().plan;
    next.current = 'H-2-7';
    next.target = 'F-2-6';
    VisableStayStore.write(next, true);
  });
  await page.reload();
  await expect(page.locator('.stay-info')).toContainText('2019-10-01');
  await page.click('#stay-status');
  await expect(page.locator('#stay-current-note')).toContainText('2026-02-12');
  await expect(page.locator('#stay-target')).toHaveValue('F-2-6');
  await expect(page.locator('#stay-target-note')).toContainText('F-2-99');
  await expect(
    page.locator('#stay-target option[value="H-2-7"],#stay-target option[value="E-7-M"]'),
  ).toHaveCount(0);
  await expect(page.locator('#stay-panel')).not.toContainText('경로 탐색');
  const dialog = await open(page, 'stay-target');
  await dialog.locator('input').fill('F-2-6');
  await expect(dialog.locator('[data-choice="F-2-6"]')).toHaveCount(0);
  await dialog.locator('input').fill('f 6');
  await dialog.locator('[data-family="F-6"]').click();
  await dialog.locator('[data-choice="F-6"]').click();
  await page.click('#stay-apply');
  await page.reload();
  await page.click('#stay-status');
  await expect(page.locator('#stay-current')).toHaveValue('H-2-7');
  await expect(page.locator('#stay-target')).toHaveValue('F-6');
  await expect(page.locator('#stay-target option[value="F-2-6"]')).toHaveCount(0);
  await page.click('#stay-history');
  await open(page, 'stay-code');
  await dialog.locator('input').fill('F26');
  await dialog.locator('[data-choice="F-2-6"]').click();
  await expect(page.locator('#stay-code-note')).toContainText('폐지');
  await page.fill('#stay-event-date', '2018-05-31');
  await page.click('#stay-apply');
  await expect(page.locator('.stay-row').filter({ hasText: 'F-2-6' })).toContainText('2018-05-31');
});

test('Back cancels only the finder, and its choice uses the same checklist reset guard as the native field', async ({
  page,
}) => {
  await page.goto('/prepare.html?lang=ko&procedure=extension&current=D-2-1');
  await page.click('#review');
  const check = page.locator('[id="check-extension.passport"]');
  await check.check();
  const dialog = await open(page, 'current');
  await dialog.locator('input').fill('d22');
  await page.goBack();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('#current-find')).toBeFocused();
  await expect(check).toBeChecked();
  await open(page, 'current');
  const option = dialog.locator('[data-choice="D-2-2"]');
  await dialog.locator('input').fill('학사과정');
  page.once('dialog', (d) => d.dismiss());
  await option.click();
  await expect(page.locator('#current')).toHaveValue('D-2-1');
  await expect(check).toBeChecked();
  await open(page, 'current');
  await dialog.locator('input').fill('D22');
  page.once('dialog', (d) => d.accept());
  await option.click();
  await expect(page.locator('#current')).toHaveValue('D-2-2');
  await expect(check).not.toBeChecked();
  await expect(page.locator('#current')).toBeFocused();
  expect(page.url()).not.toMatch(/D-2/);
});

test('a missing public catalogue preserves a saved code and the unknown option without suggesting targets', async ({
  page,
}) => {
  await page.route('**/assets/js/preparation-codes.js', (r) => r.abort());
  await page.goto('/prepare.html?lang=en&procedure=status_change&current=D-2&target=E-7-1');
  await expect(page.locator('#conditions')).toContainText(/Guidance unavailable/);
  await expect(page.locator('#current')).toHaveValue('D-2');
  await expect(page.locator('#target')).toHaveValue('E-7-1');
  await expect(page.locator('#target option')).toHaveCount(2);
  await expect(page.locator('#change-path')).toHaveCount(0);
  await page.selectOption('#current', 'unknown');
  await expect(page.locator('#current')).toHaveValue('unknown');
  await page.unroute('**/assets/js/preparation-codes.js');
  await page.reload();
  await expect(page.locator('#current')).toHaveValue('unknown');
  await expect(page.locator('#target')).toHaveValue('E-7-1');
  await open(page, 'target');
});

test('a phone without showModal can search and choose without submitting its profile or opening the keyboard twice', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (window.HTMLDialogElement) HTMLDialogElement.prototype.showModal = undefined;
  });
  await profile(page);
  const dialog = await open(page, 'stay-current');
  const input = dialog.locator('input');
  await input.fill('d2');
  await input.press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.locator('[data-family="D-2"]').click();
  await dialog.locator('[data-choice="D-2-2"]').click();
  await expect(page.locator('#stay-current')).toHaveValue('D-2-2');
  expect(await page.evaluate(() => VisableStayStore.view().plan.current)).toBe('');
});
