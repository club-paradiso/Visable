import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const { E74 } = JSON.parse(readFileSync('data/e7-guide/moj_e7guide.json'));

async function openInformation(page) {
  await page.goto('/e7-guide.html?lang=ko#e74');
  const control = page.locator('[data-group=e74][data-v=i]');
  await expect(control).toBeVisible();
  await expect(page.locator('.skill-panel')).toHaveCount(0);
  await control.click();
  await expect(page.locator('.skill-panel')).toHaveCount(11);
  const originals = page.locator('.skilled-reading a[href^="manual.html"]');
  await expect(originals).toHaveCount(2);
  await expect(originals.first()).toHaveAttribute('href', /#c-E-7\.s$/);
  await expect(originals.last()).toHaveAttribute('href', /#c-E-7\.s\.11\.h6-20261204$/);
}

test('E-7-4 tables retain complete qualifications and the dated exception expires in Seoul', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-31T14:59:57Z'));
  await openInformation(page);
  const section = page.locator('[data-skill=siWhole]');
  await section.locator('summary').click();
  await expect(section).toContainText('한국어 요건 한시 유예');
  await expect(section).toContainText('유예 중에는 가족을 초청할 수 없습니다');
  await expect(section.locator('tbody tr')).toHaveCount(24);
  for (const { t } of [...E74.bonus, ...E74.penalty]) await expect(section).toContainText(t);
  for (const [, value] of E74.weekday) await expect(page.locator('[data-skill=siDay]')).toContainText(value);
  await page.clock.setFixedTime(new Date('2026-12-31T15:00:01Z'));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(section.locator('table').first()).toBeVisible();
  await expect(section).toContainText('유예가 끝난 날짜 · 2026-12-31 KST');
  await expect(section).not.toContainText('유예 중에는 가족을 초청할 수 없습니다');
});

test('E-7-4 contacts and regions filter locally without storing or sharing a search', async ({ page }) => {
  await openInformation(page);
  const local = page.locator('[data-skill=siLocal]');
  await local.locator('summary').click();
  const query = local.getByRole('searchbox');
  await query.fill('02 2133 5068');
  await expect(local.locator('dl>div:visible')).toHaveCount(1);
  await expect(local.locator('a:visible')).toHaveAttribute('href', 'tel:0221335068');
  await page.selectOption('#language', 'ar');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(query).toHaveValue('02 2133 5068');
  await expect(local.getByRole('status')).toHaveText('1 / 17');
  await query.fill('٠٢٢١٣٣٥٠٦٨');
  await expect(local.locator('a:visible')).toHaveText('02-2133-5068');
  const region = page.locator('[data-skill=siPlaces]');
  await region.locator('summary').click();
  const input = region.getByRole('searchbox');
  await input.fill('고성군');
  await expect(region.locator('dl>div:visible')).toHaveCount(2);
  await input.fill('강원 고성군');
  await expect(region.locator('dl>div:visible')).toHaveCount(1);
  const marker = 'Local-Search-Q8042';
  const sent = [];
  page.on('request', (r) => {
    if ((r.url() + (r.postData() || '')).includes(marker)) sent.push(r.url());
  });
  await input.fill(marker);
  await expect(region.getByRole('status')).toHaveText('0 / 89');
  await expect(region.locator('dl>div:visible')).toHaveCount(0);
  await region.getByRole('button', { name: 'مسح البحث' }).click();
  await expect(input).toBeFocused();
  await expect(region.locator('dl>div:visible')).toHaveCount(89);
  expect(
    await page.evaluate(() => JSON.stringify([location.href, history.state, sessionStorage, localStorage])),
  ).not.toContain(marker);
  await page.reload();
  await expect(page.locator('[data-group=e74][data-v=i]')).toBeVisible();
  expect(sent).toEqual([]);
});
