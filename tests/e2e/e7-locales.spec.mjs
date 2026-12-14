import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
const pack = (locale) =>
  JSON.parse(readFileSync(new URL('../../data/i18n/e7-guide/' + locale + '.json', import.meta.url), 'utf8'));
const locales = [
  'ko',
  'en',
  'zh-CN',
  'zh-TW',
  'vi',
  'id',
  'ja',
  'tl',
  'ru',
  'fr',
  'es',
  'ar',
  'de',
  'tr',
  'uk',
];
const current = (code) => (code === 'zh-CN' ? 'zh' : code);
const search = '[data-q=occ]';
const picks = '[data-list=occ] [data-act=pick]';
test.use({ locale: 'ko-KR' });

test('all fifteen editions keep the code example legible and the official title next to the search name', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/e7-guide.html?lang=ko');
  await expect(page.locator(search)).toBeVisible();
  for (const lang of locales) {
    const fresh = await page.evaluate(async (lang) => {
      const copy = window.VisableE7Copy;
      const data = await copy.load(lang);
      if (!data) return { loadError: lang };
      const select = document.getElementById('language');
      select.value = data.language;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      const html = document.documentElement,
        field = document.querySelector('[data-q=occ]');
      field.value = '';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      const choices = [...document.querySelectorAll('#p-occ [data-act=example]')];
      const legible = choices.every((node) => {
        const r = node.getBoundingClientRect();
        return (
          r.x >= 0 &&
          r.right <= html.clientWidth &&
          r.height >= 44 &&
          node.scrollWidth <= node.clientWidth + 1
        );
      });
      const example = choices[2]?.textContent;
      choices[2]?.click();
      const match = document.querySelector('[data-list=occ] [data-act=pick]');
      const result = {
        locale: html.lang,
        rtl: html.dir === 'rtl',
        visible: legible,
        example,
        code: match?.dataset.code,
        ko: match?.querySelector('[lang=ko]')?.textContent,
        translated: lang === 'ko' || match?.textContent.includes(data.jobs['2223']),
        focus: document.activeElement === match,
        overflow: html.scrollWidth - html.clientWidth,
      };
      field.value = '';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      return result;
    }, lang);
    expect(fresh, lang).toEqual({
      locale: lang,
      rtl: lang === 'ar',
      visible: true,
      example: '2223',
      code: '2223',
      ko: '응용 소프트웨어 개발자',
      translated: true,
      focus: true,
      overflow: 0,
    });
    await expect(page.locator('#language')).toHaveValue(current(lang));
  }
});

test('a diacritic-free job and an Arabic numeral find the same job and preserve the selected record on language change', async ({
  page,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('paradiso:language', 'vi');
    localStorage.setItem('visable.e7guide.lang', 'en');
  });
  await page.goto('/e7-guide.html');
  const field = page.locator(search);
  await field.fill('Lap trinh vien ung dung');
  await expect(page.locator(picks).first()).toHaveAttribute('data-code', '2223');
  await expect(page.locator(picks).first()).toContainText('Lập trình viên ứng dụng');
  await page.selectOption('#language', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(field).toHaveValue('Lap trinh vien ung dung');
  await expect(page.locator(picks).first()).toHaveAttribute('data-code','2223');
  await field.fill('٢٢٢٣');
  await page.locator(picks).first().click();
  await expect(page.locator('#occ-detail-title')).toContainText('مطور تطبيقات');
  await page.selectOption('#language', 'fr');
  const heading = page.locator('#occ-detail-title');
  await expect(heading).toContainText('Développeur d’applications');
  await expect(heading).toContainText('응용 소프트웨어 개발자');
  expect(await page.evaluate(() => history.state)).toEqual({ e7Occupation: '2223' });
  await expect(page.locator('[data-vs-service-nav] [data-destination="prepare.html"]')).toHaveAttribute(
    'href',
    /prepare\.html\?lang=fr/,
  );
  await page.goBack();
  await expect(field).toHaveValue('٢٢٢٣');
  await expect(page.locator(picks).first()).toHaveAttribute('data-code', '2223');
});

test('an incomplete language pack keeps the existing guide and query usable and supports retry', async ({
  page,
}) => {
  let failures = 0;
  await page.route('**/data/i18n/e7-guide/fr.json', (route) => {
    const data = pack('fr');
    if (!failures++) data.jobs['2223'] = '<button>wrong title</button>';
    return route.fulfill({ json: data });
  });
  await page.goto('/e7-guide.html?lang=en');
  await page.fill(search, '2223');
  await page.selectOption('#language', 'fr');
  const retry = page.locator('#languageNote button');
  await expect(retry).toBeVisible();
  await expect(page.locator('#language')).toHaveValue('en');
  await expect(page.locator(picks).first()).not.toContainText('wrong title');
  await expect(page.locator(search)).toHaveValue('2223');
  await retry.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page.locator(picks).first()).toContainText('Développeur d’applications');
  await expect(retry).toBeHidden();
  expect(failures).toBe(2);
});

test('a late optional pack cannot displace the latest selection or expose a questionnaire', async ({
  page,
}) => {
  let release;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const url = '**/data/i18n/e7-guide/tr.json';
  await page.route(url, async (route) => {
    await pending;
    await route.continue();
  });
  await page.goto('/e7-guide.html?lang=ko#foreigner?code=2223');
  const wage = page.locator('#f-form [name=wage]');
  await expect(wage).toBeVisible();
  await wage.fill('4123');
  const arrival = page.waitForRequest(url);
  try {
    await page.selectOption('#language', 'tr');
    await arrival;
    await page.selectOption('#language', 'zh-TW');
    await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
  } finally {
    release();
  }
  await page.waitForFunction(() => window.VisableE7Copy.present('tr'));
  await expect(wage).toHaveValue('4123');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-TW');
  await expect(page.locator('#language')).toHaveValue('zh-TW');
  expect(
    await page.evaluate(() =>
      [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].join(),
    ),
  ).not.toContain('4123');
});
test('failure to load the UI dictionary leaves a retry and the original government guide', async ({
  page,
}) => {
  await page.route('**/assets/js/e7-copy.js*', (r) => r.abort());
  await page.goto('/e7-guide.html');
  await expect(page.locator('#retryGuide')).toBeVisible();
  await expect(page.locator('#boot [href^="https://www.immigration.go.kr/"]')).toBeVisible();
  await expect(page.locator('[data-q=occ]')).toHaveCount(0);
});
