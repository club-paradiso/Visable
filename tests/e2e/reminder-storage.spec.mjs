import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

const key = 'paradisoReminders';
const route = '/index.html#prepare-reminders';
const sample = { id: 'r_old', type: 'arc', date: '2030-03-23', memo: 'Original', extra: 'retain' };
const stored = (page) => page.evaluate((key) => localStorage.getItem(key), key);
async function open(page, raw) {
  if (raw !== undefined) await page.addInitScript(([key, raw]) => localStorage.setItem(key, raw), [key, raw]);
  await page.goto(route);
  await expect(page.locator('#reminderDialog')).toBeVisible();
}

async function write(page, date, memo) {
  await page.selectOption('#reminderType', 'visa');
  await page.fill('#reminderDate', date);
  await page.fill('#reminderMemo', memo);
  await page.click('#reminderForm [type=submit]');
}

test('a new note is private on the home screen and included only in a local calendar download', async ({
  page,
}) => {
  const sent = [];
  page.on('request', (r) => sent.push(r.url()));
  await open(page);
  await page.click('#reminderForm [type=submit]');
  await expect(page.locator('#reminderType')).toHaveAttribute('aria-invalid', 'true');
  await write(page, '2030-03-02', '010 0000 0000');
  await expect(page.locator('#reminderMemo')).toHaveAttribute('aria-invalid', 'true');
  expect(await stored(page)).toBeNull();
  await page.selectOption('#reminderAlarm', '14');
  const date = await page.evaluate(() =>
    window.VisableCalendar.create(
      () => '',
      () => '',
    ).localDay(),
  );
  await write(page, date, 'Review papers');
  await expect(page.locator('#reminderBannerText')).toContainText('오늘');
  await expect(page.locator('#reminderBannerText')).not.toContainText('Review papers');
  expect(JSON.parse(await stored(page))[0]).toMatchObject({ date, showMemo: false, alarm: 14 });
  await expect(page.locator('#reminderItems a[href*="dates="]')).toHaveCount(0);
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.locator('#reminderItems .p-reminder-item__btn--primary').click(),
  ]);
  const content = await readFile(await file.path(), 'utf8');
  expect(file.suggestedFilename()).toBe('visable-calendar.ics');
  expect(content).toContain('TRIGGER:-P14D');
  expect(content).toContain('Review papers');
  expect(content.match(/BEGIN:VALARM/g)).toHaveLength(1);
  await page.locator('#reminderStay').click();
  await expect(page.locator('#stay-content')).toContainText(date);
  await expect(page.locator('#stay-content')).not.toContainText('Review papers');
  expect(JSON.stringify(sent)).not.toMatch(/Review|0000-0000|calendar\.google\.com/);
});

test('legacy edit preserves fields and the draft cannot overwrite a newer version from another tab', async ({
  page,
}) => {
  await open(page, JSON.stringify([sample]));
  const edit = page.locator('#reminderItems').getByRole('button', { name: '수정', exact: true });
  await edit.click();
  await page.fill('#reminderMemo', 'New note');
  await page.selectOption('#reminderAlarm', '0');
  await page.evaluate(() => window.applyLanguage('en'));
  await expect(page.locator('#reminderType')).toHaveValue('arc');
  await expect(page.locator('#reminderMemo')).toHaveValue('New note');
  await expect(page.locator('#reminderAlarm')).toHaveValue('0');
  await page.click('#reminderForm [type=submit]');
  expect(JSON.parse(await stored(page))[0]).toMatchObject({ ...sample, memo: 'New note', alarm: 0 });
  await page.locator('#reminderItems').getByRole('button', { name: 'Edit', exact: true }).click();
  const newer = JSON.stringify([{ ...sample, date: '2031-04-12' }]);
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [key, newer]);
  await page.click('#reminderForm [type=submit]');
  await expect(page.locator('#reminderFormError')).toContainText('overwritten');
  await expect(page.locator('#reminderSaveStatus')).toBeHidden();
  expect(await stored(page)).toBe(newer);
});

test('unreadable or invalid stored data survives a failed save', async ({ page }) => {
  const raw = JSON.stringify([sample, null, { ...sample, date: '2030-02-29' }]);
  await open(page, raw);
  await expect(page.locator('#reminderItems > li')).toHaveCount(1);
  await write(page, '2032-03-21', 'Sample');
  await expect(page.locator('#reminderFormError')).toBeVisible();
  await expect(page.locator('#reminderSaveStatus')).toBeHidden();
  expect(await stored(page)).toBe(raw);
  await page.evaluate((key) => localStorage.setItem(key, '{'), key);
  await write(page, '2032-03-21', 'Sample');
  expect(await stored(page)).toBe('{');
});

test('failed device writes keep the entered values and report failure', async ({ page }) => {
  await page.addInitScript((key) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === key) throw new DOMException('full', 'QuotaExceededError');
      return write.call(this, k, v);
    };
  }, key);
  await open(page);
  await write(page, '2030-01-30', 'New note');
  await expect(page.locator('#reminderFormError')).toBeVisible();
  await expect(page.locator('#reminderMemo')).toHaveValue('New note');
  await expect(page.locator('#reminderSaveStatus')).toBeHidden();
  expect(await stored(page)).toBeNull();
});
