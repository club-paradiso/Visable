import { test, expect } from '@playwright/test';

const key = 'visable.my-stay.v1';
const tab = key + '.tab';
const plan = (page) => page.evaluate((key) => JSON.parse(sessionStorage.getItem(key)), tab);
const choose = (page, item) => page.selectOption('#stay-record-kind', item);
const day = '#stay-event-date',
  apply = '#stay-apply',
  rows = '#stay-panel .stay-row';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (route) => route.abort());
  await page.route('**/api/**', (route) => route.abort());
});
test.afterEach(async ({ page }) => {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('manual visits and tasks survive language changes and never become deadlines or current status', async ({
  page,
}) => {
  const requests = [];
  await page.goto('/prepare.html?lang=ko#stay-history');
  await expect(page.locator('#stay-history')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#stay-panel')).toContainText('직접 입력한 기록');
  await expect(page.locator('#stay-record-kind option')).toHaveCount(8);
  page.on('request', (req) => requests.push(req.url() + ' ' + (req.postData() || '')));
  await page.selectOption('#stay-code', 'D-2-2');
  await page.fill(day, '2016-03-21');
  await choose(page, 'visit');
  await expect(page.locator('#stay-code')).toHaveCount(0);
  await expect(page.locator('#stay-alarm')).toHaveCount(0);
  await expect(page.locator(day)).toHaveValue('2016-03-21');
  await page.selectOption('#language', 'en');
  await expect(page.locator('#stay-record-kind')).toHaveValue('visit');
  await expect(page.locator(day)).toHaveValue('2016-03-21');
  expect(await plan(page)).toBeNull();
  await page.click(apply);
  await expect(page.locator(rows)).toContainText('Immigration office visit');
  const saved = await plan(page);
  expect(saved.current).toBe('');
  expect(saved.expiry).toBe('');
  expect(saved.events).toEqual([
    { id: expect.any(String), date: '2016-03-21', kind: 'activity', procedure: 'visit', alarm: 0 },
  ]);
  expect(JSON.stringify(saved)).not.toContain('D-2-2');
  await page.reload();
  await expect(page.locator(rows)).toContainText('2016-03-21');
  await choose(page, 'address');
  await page.fill(day, '2016-03-21');
  await page.click(apply);
  await expect(page.locator(rows)).toHaveCount(2);
  const visit = page.locator(rows).filter({ hasText: 'Immigration office visit' });
  await expect(visit.getByRole('button').first()).toHaveAccessibleDescription('Immigration office visit');
  await visit.getByRole('button').first().click();
  await choose(page, 'card_reissue');
  await page.fill(day, '2018-05-19');
  await page.click(apply);
  expect((await plan(page)).events[0]).toMatchObject({
    id: saved.events[0].id,
    date: '2018-05-19',
    procedure: 'card_reissue',
  });
  await expect(page.locator(rows).first()).toContainText('2018-05-19');
  await page.click('#stay-schedule');
  await expect(page.locator('#stay-panel')).not.toContainText(/2018-05-19|2016-03-21/);
  await expect(page.locator('#stay-panel button').filter({ hasText: '.ics' })).toHaveCount(0);
  await expect(page.locator('#stay-head')).not.toContainText(/2018-05-19|2016-03-21|D-2-2/);
  await page.click('#stay-history');
  await choose(page, 'extension');
  await page.fill(day, '2020-02-29');
  page.once('dialog', (d) => d.accept());
  await page.locator(rows).last().getByRole('button').last().click();
  await expect(page.locator(rows)).toHaveCount(1);
  await expect(page.locator('#stay-record-kind')).toHaveValue('extension');
  await expect(page.locator(day)).toHaveValue('2020-02-29');
  expect(await page.evaluate(() => JSON.stringify([localStorage, location.href, history.state]))).not.toMatch(
    /2018-05-19|2016-03-21|2020-02-29|D-2-2|card_reissue/,
  );
  expect(requests.join(' ')).not.toMatch(/2018-05-19|2016-03-21|2020-02-29|D-2-2|card_reissue/);
});

test('an older code can be corrected without adding an alarm, and deleting the last entry clears this plan only', async ({
  page,
}) => {
  await page.goto('/prepare.html?lang=ko#stay-history');
  await choose(page, 'address');
  await page.fill(day, '9999-12-20');
  expect(await page.locator(day).evaluate((el) => el.validity.rangeOverflow)).toBe(true);
  await page.click(apply);
  expect(await plan(page)).toBeNull();
  await page.fill(day, '2019-01-02');
  await page.click(apply);
  const original = (await plan(page)).events[0];
  await page.locator(rows).getByRole('button').first().click();
  await choose(page, 'history');
  await page.click(apply);
  expect((await plan(page)).events).toEqual([original]);
  await page.selectOption('#stay-code', 'D-4');
  await page.click(apply);
  expect((await plan(page)).events).toEqual([
    { id: original.id, date: '2019-01-02', kind: 'history', code: 'D-4', alarm: 0 },
  ]);
  await page.click('#stay-storage');
  await page.click('#stay-persist');
  expect(await plan(page)).toBeNull();
  await page.reload();
  await expect(page.locator(rows)).toContainText('D-4');
  await page.evaluate(() => localStorage.setItem('unrelated-test-marker', 'unchanged'));
  page.once('dialog', (d) => d.dismiss());
  await page.locator(rows).getByRole('button').last().click();
  await expect(page.locator(rows)).toHaveCount(1);
  page.once('dialog', (d) => d.accept());
  await page.locator(rows).getByRole('button').last().click();
  await expect(page.locator(rows)).toHaveCount(0);
  expect(
    await page.evaluate((k) => [localStorage.getItem(k), localStorage.getItem('unrelated-test-marker')], key),
  ).toEqual([null, 'unchanged']);
});
