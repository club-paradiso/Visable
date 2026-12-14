import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
const home = async (page, locale) => {
  await page.goto('/index.html?lang=' + locale);
  await page.waitForFunction(
    () => typeof dataReady !== 'undefined' && dataReady && VisableCivicSearch.suggestions.state().ready,
  );
};
const change = async (page, locale) => {
  await page.locator('[data-cs-lang-open]:visible').first().click();
  await page.locator('#csLangDialog [data-action=apply-language][data-lang="' + locale + '"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
};

test('document terms load on demand, follow a language change and stay local while typing', async ({
  page,
}) => {
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  await home(page, 'vi');
  expect(
    requests.filter((u) => u.includes('/document_terms/') || u.includes('/document_forms.json')),
  ).toEqual([]);
  const input = page.locator('#civicQuery'),
    first = page.locator('#civicSuggest [data-kind=document]').first();
  await input.fill('Ho chieu');
  await expect(first).toContainText('Hộ chiếu');
  await expect(first.locator('.cs-sug-label')).toHaveAttribute('lang', 'vi');
  await first.click();
  const d = page.locator('#documentLibrary[open]');
  await expect(d.locator('.dl-title')).toHaveText('Hộ chiếu');
  await expect(d.locator('.dl-canonical')).toHaveText('여권');
  await expect(d.locator('.dl-tip')).toContainText('quốc tịch');
  await page.keyboard.press('Escape');
  await expect(d).toBeHidden();
  await change(page, 'ar');
  await expect(input).toHaveValue('Ho chieu');
  await input.fill('جواز السفر');
  await expect(first).toContainText('جواز السفر');
  await expect(first.locator('.cs-sug-label')).toHaveAttribute('lang', 'ar');
  await input.press('Enter');
  const result = page.locator('.vs-hits [data-library=doc_passport]');
  await expect(result).toHaveAttribute('lang', 'ar');
  await expect(result.locator('small')).toHaveText('여권');
  await result.click();
  await expect(d.locator('.dl-tip')).toContainText('هويتك');
  await expect(d.locator('.dl-title')).toHaveText('جواز السفر');
  expect(
    await d.evaluate(
      (el) => el.scrollWidth <= el.clientWidth + 1 && getComputedStyle(el).direction === 'rtl',
    ),
  ).toBe(true);
  const observed = requests.map((u) => decodeURIComponent(u)).join(' ');
  expect(observed).not.toContain('Ho chieu');
  expect(observed).not.toContain('جواز السفر');
  expect(requests.filter((u) => u.includes('/document_terms/')).map((u) => u.split('/').at(-1))).toEqual([
    'vi.json',
    'ar.json',
  ]);
});

test('each translated name retrieves the same canonical article before weaker matches', async ({ page }) => {
  await home(page, 'ko');
  const report = await page.evaluate(async () => {
    const library = window.VisableDocuments,
      mismatches = [];
    let count = 0;
    const coverage = [];
    for (const lang of 'ko en zh-CN zh-TW ja vi id tl ar ru fr es tr uk de'.split(' ')) {
      document.documentElement.lang = lang;
      const entries = await library.load();
      const records = new Set(entries.filter((doc) => doc.id.startsWith('doc_')).map((doc) => doc.id));
      const readings = new Set(entries.filter((doc) => doc.id.startsWith('term_')).map((doc) => doc.id));
      coverage.push({ lang, records: records.size, readings: readings.size, total: entries.length });
      for (const doc of entries) {
        const title = library.title(doc);
        if (!title || library.language(doc) !== lang || library.matches(title)[0]?.id !== doc.id)
          mismatches.push([lang, doc.id, title]);
        if (doc.id.startsWith('doc_')) count++;
      }
    }
    return { mismatches, count, coverage };
  });
  expect(report.mismatches).toEqual([]);
  expect(report.count).toBe(107 * 15);
  expect(report.coverage).toHaveLength(15);
  for (const item of report.coverage) {
    expect(item, item.lang).toEqual({ lang: item.lang, records: 107, readings: 14, total: 121 });
  }
});

test('late dictionary data cannot reopen suggestions after Escape or displace keyboard selection', async ({
  page,
}) => {
  let release, started;
  const waiting = new Promise((resolve) => (release = resolve));
  const loading = new Promise((resolve) => (started = resolve));
  await page.route('**/document_terms/ko.json', async (r) => {
    started();
    await waiting;
    await r.continue();
  });
  await home(page, 'ko');
  const input = page.locator('#civicQuery');
  try {
    await input.fill('D-2');
    await loading;
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await input.press('Escape');
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    release();
    await page.evaluate(async () => {
      await VisableDocuments.load();
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    await expect(input).toHaveAttribute('aria-expanded', 'false');
    await input.press('ArrowDown');
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await expect(input).toHaveAttribute('aria-activedescendant', 'civicSuggest-0');
  } finally {
    release();
  }
});

test('a slow prior locale cannot replace a new catalogue and missing translations offer retry', async ({
  page,
}) => {
  let release, started;
  const ready = new Promise((resolve) => (started = resolve));
  const delayed = new Promise((resolve) => (release = resolve));
  await page.route('**/document_terms/vi.json', async (r) => {
    started();
    await delayed;
    await r.continue();
  });
  await home(page, 'vi');
  try {
    await page.evaluate(() => {
      window.oldLookup = window.VisableDocuments.load();
    });
    await ready;
    await change(page, 'fr');
    await page.evaluate(() => VisableDocuments.load().then(() => null));
    release();
    expect(
      await page.evaluate(async () => {
        await oldLookup;
        return VisableDocuments.title(VisableDocuments.matches('여권')[0]);
      }),
    ).toEqual('Passeport');
  } finally {
    release();
  }
  // Changing just the fragment keeps the existing in-memory French catalogue.
  await page.goto('about:blank');
  let fail = true,
    loads = 0;
  await page.route('**/document_terms/fr.json', (r) => {
    loads++;
    return fail ? r.abort() : r.continue();
  });
  await page.goto('/index.html?lang=fr#document-library');
  const d = page.locator('#documentLibrary');
  await expect(d.locator('.dl-condition button')).toBeVisible();
  expect(loads).toBe(1);
  await d.getByRole('searchbox').fill('여권');
  await expect(d.locator('.dl-list button').first()).toContainText('여권');
  fail = false;
  await d.locator('.dl-condition button').click();
  await expect(d.locator('.dl-condition')).toHaveCount(0);
  await expect(d.getByRole('searchbox')).toHaveValue('여권');
  expect(loads).toBe(2);
  await d.getByRole('searchbox').fill('Passeport');
  await expect(d.locator('.dl-list button').first()).toContainText('Passeport');
});
