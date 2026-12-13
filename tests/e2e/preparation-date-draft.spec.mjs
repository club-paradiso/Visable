import { test, expect } from '@playwright/test';
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.goto('/prepare.html?lang=ko&procedure=extension&current=D-2-2');
});
const fill = async (page, kind, date) => {
  await page.selectOption('#kind', kind);
  await page.fill('#date', date);
};
const where = (page) =>
  page.evaluate(() => JSON.stringify([sessionStorage, localStorage, location.href, history.state]));
test('draft dates belong to a task, survive language and checklist edits and are never persisted by Save task', async ({
  page,
}) => {
  const pending = page.locator('#pending-date');
  await expect(page.locator('#undo-date')).toBeHidden();
  await fill(page, 'appointment', '2031-12-12');
  await expect(pending).toContainText('아직');
  await page.selectOption('#language', 'de');
  await expect(page.locator('#date')).toHaveValue('2031-12-12');
  await expect(page.locator('#kind')).toHaveValue('appointment');
  await expect(pending).toContainText('Termin');
  await page.selectOption('#language', 'ko');
  await page.click('#review');
  await page.locator('[id="check-extension.passport"]').check();
  await page.click('.manage summary');
  await page.click('#storage');
  await expect(page.locator('#date')).toHaveValue('2031-12-12');
  await page.click('#new');
  await page.click('#pick-registration');
  await expect(page.locator('#date')).toHaveValue('');
  await expect(page.locator('#kind')).toHaveValue('prepare');
  await fill(page, 'visa', '2032-04-10');
  await page.locator('button.task', { hasText: '체류기간 연장' }).click();
  await expect(page.locator('#date')).toHaveValue('2031-12-12');
  expect(await where(page)).not.toMatch(/2031-12-12|2032-04-10/);
  await page.click('#apply-date');
  await expect(page.locator('#schedule .date')).toContainText('2031-12-12');
  await expect(pending).toBeEmpty();
  await page.locator('button.task', { hasText: '외국인등록' }).click();
  await expect(page.locator('#date')).toHaveValue('2032-04-10');
  await expect(page.locator('#kind')).toHaveValue('visa');
  await page.reload();
  await expect(page.locator('#date')).toHaveValue('');
  expect(await where(page)).not.toContain('2032-04-10');
  await page.locator('button.task', { hasText: '체류기간 연장' }).click();
  await expect(page.locator('#date')).toHaveValue('2031-12-12');
  await expect(page.locator('#kind')).toHaveValue('appointment');
});
test('cancelling a draft restores the saved kind and date. Calendar and print use the confirmed date only', async ({
  page,
}) => {
  await fill(page, 'prepare', '2031-04-13');
  await page.click('#apply-date');
  await fill(page, 'appointment', '2031-08-27');
  await page.selectOption('#language', 'ar');
  await expect(page.locator('#date')).toHaveValue('2031-08-27');
  const calendar = page.locator('#schedule details p');
  await expect(calendar).toContainText('2031-04-13');
  await expect(calendar).not.toContainText('2031-08-27');
  expect(await where(page)).not.toContain('2031-08-27');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#pending-date')).toBeHidden();
  await expect(page.locator('#schedule .date')).toContainText('2031-04-13');
  await page.emulateMedia({ media: 'screen' });
  await page.click('#undo-date');
  await expect(page.locator('#date')).toBeFocused();
  await expect(page.locator('#kind')).toHaveValue('prepare');
  await expect(page.locator('#date')).toHaveValue('2031-04-13');
  await expect(page.locator('#pending-date')).toBeEmpty();
  await page.selectOption('#language', 'en');
  await fill(page, 'visa', '2031-09-19');
  await page.getByRole('button', { name: 'Clear date', exact: true }).click();
  await expect(page.locator('#date')).toHaveValue('');
  await expect(page.locator('#schedule .date')).toHaveCount(0);
  await expect(page.locator('#undo-date')).toBeHidden();
  expect(await where(page)).not.toMatch(/2031-04-13|2031-09-19/);
});
test('a blocked update never shows the draft as a saved date or discards it before a deliberate retry', async ({
  page,
}) => {
  await fill(page, 'prepare', '2031-06-14');
  await page.click('#apply-date');
  await page.click('.manage summary');
  await page.click('#storage');
  await page.evaluate(() => {
    window.releaseWrites = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, data) {
      if (key === 'visable.preparation.v1') throw new DOMException('full', 'QuotaExceededError');
      return window.releaseWrites.call(this, key, data);
    };
  });
  await fill(page, 'visa', '2032-08-29');
  await page.click('#apply-date');
  await expect(page.locator('#notice')).toContainText(/저장/);
  await expect(page.locator('#date')).toHaveValue('2032-08-29');
  await expect(page.locator('#schedule .date')).toContainText('2031-06-14');
  expect(await where(page)).not.toContain('2032-08-29');
  await page.evaluate(() => {
    Storage.prototype.setItem = window.releaseWrites;
  });
  await page.click('#apply-date');
  await expect(page.locator('#schedule .date')).toContainText('2032-08-29');
  await expect(page.locator('#pending-date')).toBeEmpty();
});
