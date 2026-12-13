// Supplemental dictionary coverage for older surfaces with inline Korean labels.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const copy = (code) =>
  JSON.parse(readFileSync(new URL('../../data/i18n/index-extra/' + code + '.json', import.meta.url)));
const dictionaries = '**/data/i18n/index-extra/**';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
const go = async (page, lang = 'ko') => {
  await page.goto('/index.html?lang=' + lang);
  await page.waitForFunction(() => dataReady && window.ParadisoIndexFallback);
};
async function choose(page, lang) {
  await page.evaluate((code) => applyLanguage(code), lang);
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
}

test('only languages with legacy text request one supplement, leaving canonical region keys alone', async ({
  page,
}) => {
  const extra = [];
  await page.route(dictionaries, (r) => {
    extra.push(new URL(r.request().url()).pathname.split('/').pop());
    return r.continue();
  });
  await go(page);
  for (const lang of ['en', 'zh-CN', 'zh-TW', 'ko']) await choose(page, lang);
  expect(extra).toEqual([]);
  const region = page.locator('#jejuRegionFilter [data-region="서울특별시"]');
  for (const lang of ['ja', 'fr', 'ja']) {
    await choose(page, lang);
    await expect(region).toHaveText(copy(lang)['서울특별시']);
    await expect(region).toHaveAttribute('data-region', '서울특별시');
  }
  await choose(page, 'ko');
  await expect(region).toHaveText('서울특별시');
  expect(extra).toEqual(['ja.json', 'fr.json']);
});

test('delayed supplemental labels cannot replace a later language, private input or official text', async ({
  page,
}) => {
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  await page.route('**/data/i18n/index-extra/ja.json', async (r) => {
    await gate;
    await r.continue();
  });
  try {
    await go(page, 'ja');
    await page.fill('#civicQuery', '직종');
    await page.evaluate(() => {
      const node = document.createElement('span');
      node.id = 'persistentLabel';
      node.textContent = '직종';
      const official = node.cloneNode(true);
      official.id = 'officialLabel';
      official.setAttribute('data-i18n-keep', '');
      document.body.append(node, official);
    });
    expect(await page.evaluate(() => window.ParadisoIndexFallback.DICT.ja)).toBeUndefined();
    await choose(page, 'vi');
    const text = page.locator('#persistentLabel');
    await expect(text).toHaveText(copy('vi')['직종']);
    release();
    await page.waitForFunction(() => !!window.ParadisoIndexFallback.DICT.ja);
    await expect(text).toHaveText(copy('vi')['직종']);
    await choose(page, 'ja');
    await expect(text).toHaveText(copy('ja')['직종']);
    await expect(page.locator('#officialLabel')).toHaveText('직종');
    await expect(page.locator('#civicQuery')).toHaveValue('직종');
    await text.evaluate((el) => (el.firstChild.nodeValue = 'Updated label'));
    await choose(page, 'ko');
    await expect(text).toHaveText('Updated label');
  } finally {
    release();
  }
});

test('a corrupt optional supplement leaves the main language usable and can be requested again', async ({
  page,
}) => {
  let reads = 0;
  await page.route(dictionaries, (r) => (++reads === 1 ? r.fulfill({ json: { 직종: {} } }) : r.continue()));
  await go(page, 'ja');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.locator('#civicQuery')).toBeEditable();
  expect(await page.evaluate(() => window.ParadisoIndexFallback.DICT.ja)).toBeUndefined();
  await choose(page, 'vi');
  await choose(page, 'ja');
  await expect(page.locator('#jejuRegionFilter [data-region="서울특별시"]')).toHaveText(
    copy('ja')['서울특별시'],
  );
  expect(reads).toBe(3);
});
