import { readFile } from 'node:fs/promises';
// Golden: deadline reminders (localStorage-backed, exported to the user's own calendar).
// Expected labels come from data/i18n/ko.json; the seeded reminder is the test's own data.
// Storage key contract: paradisoReminders (phase0-inventory.md §B) — returning users keep them.
import { test, expect } from '@playwright/test';
import { pack } from '../helpers/data.mjs';
import { clickHomeTool, boot, bodyText, normalize } from '../helpers/page.mjs';

const ko = pack('ko');
const isoInDays = (n) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + n); return [d.getFullYear(), String(d.getMonth()+1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); };
const MEMO = '골든 테스트 메모';

test('a saved reminder within 30 days shows the banner and is listed in the reminders dialog with its type, memo and D-day', async ({ page }) => {
  const date = isoInDays(10);
  await page.addInitScript(([key, item]) => { try { localStorage.setItem(key, JSON.stringify([item])); } catch (e) {} },
    ['paradisoReminders', { id: 'r_golden', type: 'visa', date, memo: MEMO }]);
  const errors = await boot(page);
  // Banner: "<type label> (<memo>) — <days>일 남았어요."
  const bannerText = `${ko.reminderTypeLabels[0]} (${MEMO}) — ${ko.reminderBannerDaysLeft.replace('{days}', '10')}.`;
  await expect(page.getByText(bannerText, { exact: false }).first()).toBeVisible({ timeout: 30_000 });
  // Open the reminders tool from the home.
  await clickHomeTool(page, normalize(ko.civic.reminders));
  const dialog = page.getByRole('dialog').filter({ hasText: MEMO }).first();
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  const text = normalize(await dialog.innerText());
  expect(text).toContain(ko.reminderTypeLabels[0]);
  expect(text).toContain(MEMO);
  expect(text).toContain('D-10');
  expect(text).toContain(ko.reminderIcsBtn);
  expect(text).toContain(ko.reminderGcalBtn);
  expect(text).toContain(ko.reminderDeleteBtn);
  expect(errors).toEqual([]);
});

test('saving a new reminder stores it under the legacy key and renders it', async ({ page }) => {
  await boot(page);
  await clickHomeTool(page, normalize(ko.civic.reminders));
  const dialog = page.locator('#reminderDialog');
  await expect(dialog).toBeVisible({ timeout: 30_000 });
  await dialog.locator('#reminderType').selectOption('arc');
  await dialog.locator('#reminderDate').fill(isoInDays(45));
  await dialog.locator('#reminderMemo').fill('새 리마인더');
  await dialog.getByRole('button', { name: ko.reminderSubmit }).click();
  await expect(dialog.getByText('새 리마인더', { exact: false }).first()).toBeVisible();
  const text = normalize(await dialog.innerText());
  expect(text).toContain(ko.reminderTypeLabels[1]);
  expect(text).toContain('D-45');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('paradisoReminders') || '[]'));
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({ type: 'arc', memo: '새 리마인더' });
});

test.describe('all-day export in Korea', () => {
  test.use({ timezoneId: 'Asia/Seoul' });
  test('ICS bytes and the Google link share an exclusive end date', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('paradisoReminders', JSON.stringify([
      { id: 'r_leap', type: 'visa', date: '2032-02-29', memo: '검증,테스트' }
    ])));
    await boot(page);
    await clickHomeTool(page, normalize(ko.civic.reminders));
    const dialog = page.locator('#reminderDialog');
    await expect(dialog).toBeVisible({ timeout: 30000 });
    // Do not put a personal date in the DOM before consent. Preserve the
    // previous export assertions on the actual navigation target. Stub only
    // window.open so the calendar provider never receives a test record.
    await expect(dialog.locator('a[href*="calendar.google.com"]')).toHaveAttribute('href', 'https://calendar.google.com/');
    await page.evaluate(() => {
      window.calendarTargets = [];
      window.open = (...args) => { window.calendarTargets.push(args); return null; };
    });
    const exportButton = dialog.getByRole('link', { name: ko.reminderGcalBtn });
    page.once('dialog', prompt => prompt.dismiss());
    await exportButton.click();
    expect(await page.evaluate(() => window.calendarTargets.length)).toBe(0);
    page.once('dialog', prompt => prompt.accept());
    await exportButton.click();
    const [[href, target, flags]] = await page.evaluate(() => window.calendarTargets);
    expect(target).toBe('_blank');
    expect(flags).toContain('noreferrer');
    expect(new URL(href).origin).toBe('https://calendar.google.com');
    expect(decodeURIComponent(href)).not.toContain('검증,테스트');
    expect(new URL(href).searchParams.get('dates')).toBe('20320229/20320301');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      dialog.getByRole('button', { name: ko.reminderIcsBtn }).first().click()
    ]);
    const content = await readFile(await download.path(), 'utf8');
    expect(content).toContain('DTSTART;VALUE=DATE:20320229');
    expect(content).toContain('DTEND;VALUE=DATE:20320301');
    expect(content).toContain('검증\\,테스트');
  });
});
