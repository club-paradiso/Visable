import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const revisions = JSON.parse(readFileSync('data/manual-updates/pending_revisions.json', 'utf8')).revisions;

test('the review warning and editions stay visible above a compact register of all source links', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=ko');
  const updates = page.locator('.mu-notice');
  await expect(updates.locator('.mu-body')).toBeVisible();
  await expect(updates.locator('.mu-body')).toContainText('검토 전');
  await expect(updates.locator('.mu-body')).toContainText('이전 판');
  const register = updates.locator('.mu-register');
  await expect(register.locator(':scope > summary')).toContainText(String(revisions.length));
  await expect(register.locator('.mu-list')).not.toBeVisible();
  const first = page.locator('.tasks button').first();
  await expect(first).toBeVisible();
  expect(await first.evaluate((el) => el.getBoundingClientRect().top)).toBeLessThan(940);
  const sources = page.locator('.mr-pending-source');
  await expect(sources.locator('summary')).toContainText('2026-12-04');
  await expect(sources.locator('summary')).toContainText('2026-11-06');
  await sources.locator('summary').click();
  await expect(sources.locator('a[href$=".pdf"]')).toHaveCount(2);
  await expect(sources.locator('a[href*="hikorea.go.kr"]')).toBeVisible();
  await register.locator(':scope > summary').click();
  const links = register.locator('.mu-item-src a');
  await expect(links).toHaveCount(revisions.length);
  expect(await links.evaluateAll((list) => list.map((a) => a.hash.slice(1)))).toEqual(
    revisions.map((r) => r.reader_hash),
  );
  const d2 = register.locator('.mu-item').filter({ has: page.locator('a[href="#c-D-2.s.parttime"]') });
  await d2.locator('.mu-lines summary').click();
  await expect(d2.locator('li').first()).toBeVisible();
  await d2.locator('a').click();
  await expect(page.locator('#secs h2:focus')).toBeVisible();
  await expect(page.locator('.doc .mu-item')).toHaveCount(1);
  await expect(page.locator('.doc .mu-item')).toBeVisible();
  await expect(page.locator('.doc .mu-register')).toHaveCount(0);
  await page.locator('button[data-tab="v"]').click();
  await expect(page.locator('button[data-tab="v"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.mu-notice')).toHaveCount(0);
});

test('navigation retains the compare return and Arabic controls without clipping the original Korean notice', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=ar');
  const nav = page.locator('.vs-service-nav a[data-preparation]');
  await expect(nav).toBeVisible();
  await expect(nav).toHaveAttribute('href', /prepare.html\?lang=ar/);
  await expect(page.locator('.mr-access > a')).not.toBeVisible();
  await expect(page.locator('.mu-register > summary')).toContainText('تغييرات');
  await page.locator('.mu-register > summary').click();
  await expect(page.locator('.mu-list')).toBeVisible();
  await expect(page.locator('.mu-item-sum').first()).toHaveAttribute('lang', 'ko');
  await expect(page.locator('.mu-item-sum').first()).toHaveAttribute('dir', 'ltr');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.goto('/manual.html?from=prepare&return=compare&lang=de#c-regional.s');
  await expect(page.locator('.mr-return')).toHaveAttribute('href', 'prepare.html?lang=de#compare');
  await expect(page.locator('.doc .mu-item')).toHaveCount(6);
  await expect(page.locator('.doc .mu-item').last()).toBeVisible();
  await expect(page.locator('.doc .mu-body')).toContainText('Original');
});

for (const reason of ['unavailable', 'older', 'damaged']) {
  test(`Source changes ${reason} — the manual remains readable with an explicit warning`, async ({
    page,
  }) => {
    await page.route('**/data/manual-updates/pending_revisions.json', async (r) => {
      if (reason === 'unavailable') return r.abort();
      const response = await r.fetch();
      const data = await response.json();
      if (reason === 'older') data.editions.stay.source_date = '2026-11-02';
      else data.revisions[0].manual_lines = null;
      await r.fulfill({ response, json: data });
    });
    await page.goto('/manual.html?lang=en');
    await expect(page.locator('.mu-body')).toContainText('could not be loaded');
    await expect(page.locator('.mu-register')).toHaveCount(0);
    await page.goto('/manual.html?lang=en#c-D-2.s.parttime');
    await expect(page.locator('#secs h2:focus')).toBeVisible();
    await expect(page.locator('.doc .mu-body')).toContainText('could not be loaded');
    await expect(page.locator('.doc .mu-notice a')).toHaveAttribute(
      'href',
      /^https:\/\/www\.hikorea\.go\.kr\//,
    );
    await expect(page.locator('.mu-item')).toHaveCount(0);
    await page.locator('#mr-lang').selectOption('ko');
    await expect(page.locator('.doc .mu-body')).toContainText('변경 사항을 불러오지 못했습니다');
  });
}
