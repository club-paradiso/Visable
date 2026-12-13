import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const base = '/agency-directory/';
const live = 'https://visable-mu.vercel.app/agency-directory/index.html?mode=field';

test('the directory carries its language to the field poster and editor but leaves searches behind', async ({
  page,
}) => {
  await page.goto(base + 'index.html?lang=en');
  await page.fill('#q', 'local lookup');
  await page.selectOption('#locale', 'vi');
  await page.click('[data-label=poster]');
  expect(page.url()).toMatch(/poster\.html\?lang=vi$/);
  await expect(page.locator('#who')).toHaveText(live + '&lang=vi');
  await expect(page.locator('#pUrl')).toHaveText(live + '&lang=vi');
  await expect(page.locator('#poster time')).toHaveText('2026-04-30');
  await page.selectOption('#locale', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.click('#edit');
  await expect(page.locator('#locale')).toHaveValue('ar');
  await page.click('#presets [data-i="0"]');
  await expect(page.locator('#pUrl')).toHaveText(live + '&lang=ar');
  await page.click('#back');
  await expect(page.locator('#locale')).toHaveValue('ar');
  await expect(page.locator('#q')).toHaveValue('');
});

test('an invalid or private destination clears every previous export, valid text is inert and stays local', async ({
  page,
}) => {
  const sent = [];
  await page.route('https://**', (r) => {
    sent.push(r.request().url());
    return r.abort();
  });
  await page.goto(base + 'qr.html?lang=ko');
  const url = page.locator('#url');
  await expect(page.locator('#qrbox svg')).toBeVisible();
  for (const bad of [
    '',
    'bad link',
    'javascript:alert(1)',
    'https://user:password@example.invalid/',
    'https://example.invalid/?query=010-0000-0000',
    'https://example.invalid/?token=abc',
    'https://example.invalid?contact=test%40example.invalid',
    'https://example.invalid/' + 'a'.repeat(2600),
  ]) {
    await url.fill(bad);
    await expect(page.locator('#err')).toBeVisible();
    await expect(url).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#poster')).not.toBeVisible();
    await expect(page.locator('#qrbox svg')).toHaveCount(0);
    await expect(page.locator('.btns button:disabled')).toHaveCount(3);
  }
  const custom = 'https://example.invalid/방문?lang=ko';
  await url.fill(custom);
  await page.fill('#headline', '<img onerror=alert(1)>');
  await page.fill('#subline', 'A test poster');
  await page.selectOption('#locale', 'en');
  await expect(url).toHaveValue(custom);
  await expect(page.locator('#pUrl')).toHaveText(new URL(custom).href);
  await expect(page.locator('#pHeadline')).toHaveText('<img onerror=alert(1)>');
  await expect(page.locator('#pHeadline img')).toHaveCount(0);
  await expect(page.locator('#pSub')).toHaveText('A test poster');
  await expect(page.locator('#err')).not.toBeVisible();
  await expect(page.locator('.btns button:enabled')).toHaveCount(3);
  expect(sent).toEqual([]);
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href])),
  ).not.toMatch(/example\.invalid|A test poster/);
  await page.click('#presets [data-i="1"]');
  await expect(url).toHaveValue(new URL(base + 'index.html?mode=field&lang=en', page.url()).href);
});

test('QR print is local and both image formats include a four-module margin', async ({ page }) => {
  await page.goto(base + 'poster.html?lang=ko');
  await expect(page.locator('#pUrl')).toHaveText(live);
  expect(await page.locator('#qrbox path').getAttribute('d')).toMatch(/^M24,24l6/);
  await page.evaluate(() => {
    window.print = () => {
      window.called = true;
    };
  });
  await page.click('#print');
  expect(await page.evaluate(() => window.called)).toBe(true);
  for (const ext of ['svg', 'png']) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#' + ext)]);
    expect(download.suggestedFilename()).toMatch(new RegExp('\\.' + ext + '$'));
    const bytes = await readFile(await download.path());
    if (ext === 'svg') {
      expect(bytes.toString()).toContain('M32,32l8,0');
      expect(bytes.toString()).not.toMatch(/<script|onload|foreignObject/);
    } else {
      expect(bytes.toString('ascii', 1, 4)).toBe('PNG');
      expect(bytes.readUInt32BE(16)).toBe(bytes.readUInt32BE(20));
      expect(bytes.readUInt32BE(16)).toBeGreaterThanOrEqual(700);
    }
  }
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.controls')).not.toBeVisible();
  await expect(page.locator('#qrbox')).toBeVisible();
  await expect(page.locator('#pUrl')).toBeVisible();
});

test('a missing QR encoder cannot leave a working-looking print button', async ({ page }) => {
  await page.route('**/vendor/qrcode.js', (r) => r.abort());
  await page.goto(base + 'poster.html');
  await expect(page.locator('#err')).toBeVisible();
  await expect(page.locator('.btns button:disabled')).toHaveCount(3);
  await expect(page.locator('#poster')).not.toBeVisible();
  await expect(page.locator('#back')).toBeVisible();
});
