import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (route) => route.abort());
  await page.route('**/api/**', (route) => route.abort());
});

async function open(page, lang = 'de') {
  await page.goto('/index.html?lang=' + lang);
  const query = page.locator('#civicQuery');
  await expect(query).toBeVisible();
  await page.waitForFunction(
    (lang) =>
      typeof window.localizedVisaNameFromPack === 'function' && !!localizedVisaNameFromPack('D-2-3', lang),
    lang,
  );
  return query;
}
async function checkWidth(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}

test('a translated master’s course is a suggestion and a result, never a silent status assignment', async ({
  page,
}) => {
  const input = await open(page);
  await input.fill('Masterstudium');
  const option = page.locator('#civicSuggest [data-kind=substatus] .cs-sug-label[lang=de]').first();
  await expect(option).toHaveText('D-2-3 Masterstudium');
  await input.press('Enter');
  const hit = page.locator('.vs-hits [data-sg-value="D-2-3"]');
  await expect(hit).toHaveText('D-2-3 Masterstudium');
  await expect(page.locator('.sg-doc-group-required,.sg-interp-code')).toHaveCount(0);
  await hit.click();
  await expect(page.locator('.sg-interp-code')).toHaveText('D-2-3');
  await expect(page.locator('.sg-interp-name[lang=de]')).toHaveText('Masterstudium');
  await checkWidth(page);
});

test('both spouse statuses stay in the shortlist until the reader chooses a code', async ({ page }) => {
  const input = await open(page);
  const title = 'Ehepartner koreanischer Staatsangehöriger';
  await input.fill(title);
  const labels = page.locator('#civicSuggest [data-kind=substatus] .cs-sug-label[lang=de]');
  await expect(labels).toHaveCount(2);
  await input.press('Enter');
  for (const code of ['F-5-2', 'F-6-1']) {
    await expect(page.locator(`.vs-hits [data-sg-value="${code}"]`)).toHaveText(code + ' ' + title);
  }
  await expect(page.locator('.sg-doc-group-required,.sg-interp-code')).toHaveCount(0);
  await page.click('.vs-hits [data-sg-value="F-6-1"]');
  await expect(page.locator('.sg-interp-code')).toHaveText('F-6-1');
  await expect(page.locator('.sg-interp-name')).toHaveText(title);
  await checkWidth(page);
});

test('name matches agree with publication scope, including the parent, and never accept an unknown code', async ({
  page,
}) => {
  await open(page);
  const audit = await page.evaluate(async () => {
    const { codes } = await (await fetch('/data/search-suggest-index.json')).json();
    let count = 0;
    const errors = [];
    for (const [code, info] of Object.entries(codes)) {
      if (info.kind !== 'substatus') continue;
      const label = localizedVisaNameFromPack(code);
      const hits = VisableDiscovery.subtypeMatches(label, codes);
      const current = info.lifecycle === 'active' && codes[info.parent]?.lifecycle === 'active';
      if (!label || hits.some((hit) => !codes[hit.code]) || hits.some((hit) => hit.code === code) !== current)
        errors.push(code);
      count++;
    }
    return { count, errors, unknown: VisableDiscovery.subtypeMatches('D-2-30777', codes) };
  });
  expect(audit).toEqual({ count: 221, errors: [], unknown: [] });
});

test('Arabic D-4 language filter includes both courses without assigning either status', async ({ page }) => {
  const input = await open(page, 'ar');
  await input.fill('D-4');
  await input.press('Enter');
  await page.click('#sb-tab-types');
  await expect(page.locator('#sb-panel-types h3')).toHaveAttribute('lang', 'ar');
  await page.selectOption('#sb-panel-types select', 'language');
  const visible = page.locator('#sbTypeRows button:visible');
  await expect(visible).toHaveCount(2);
  const row = page.locator('#sbTypeRows [data-sg-value="D-4-7"]');
  await expect(row).toHaveAttribute('lang', 'ar');
  await expect(row).toContainText('دراسة لغة أجنبية');
  await expect(page.locator('.sg-interp-code')).toHaveText('D-4');
  await expect(page.locator('#sbTypeRows [data-sg-value="D-4-1"]')).toBeVisible();
  const resolver = await page.evaluate(async () => {
    const data = await (await fetch('/data/status-guidance-202609.json')).json();
    return data.families['D-4'].dimensions[0].options.find((option) => option.id === 'language').targets;
  });
  expect(resolver).toEqual(['D-4-1']);
  await row.click();
  await expect(page.locator('.sg-interp-code')).toHaveText('D-4-7');
  await page.goBack();
  await expect(visible).toHaveCount(2);
  await expect(page.locator('#sb-panel-types select')).toHaveValue('language');
  await checkWidth(page);
});

test('a local status search stays available in My Stay even after disconnecting', async ({
  page,
  context,
}) => {
  await page.goto('/prepare.html?lang=de#my-stay');
  await page.click('#stay-status');
  await context.setOffline(true);
  await page.click('#stay-current-find');
  const panel = page.locator('#prep-code-finder');
  await panel.locator('input').fill('Masterstudium');
  const match = panel.locator('[data-choice="D-2-3"]');
  await expect(match).toContainText('Masterstudium');
  await match.click();
  await expect(page.locator('#stay-current')).toHaveValue('D-2-3');
  await expect(page.locator('#stay-current option:checked')).toContainText('Masterstudium');
  await expect(page).not.toHaveURL(/Masterstudium|D-2-3/);
  await checkWidth(page);
});

test('a long list can be narrowed by a translated term and Back restores it in memory', async ({ page }) => {
  const input = await open(page);
  await input.fill('F-5');
  await input.press('Enter');
  await page.click('#sb-tab-types');
  const filter = page.locator('#sbTypeFilter');
  await filter.fill('Technologie-Start-ups');
  const visible = page.locator('#sbTypeRows button:visible');
  await expect(visible).toHaveCount(1);
  await expect(visible).toHaveAttribute('data-sg-value', 'F-5-24');
  await visible.click();
  await expect(page.locator('.sg-interp-code')).toHaveText('F-5-24');
  await expect(page.locator('.sg-interp-name')).toHaveText('Investoren in Technologie-Start-ups');
  await page.goBack();
  await expect(filter).toHaveValue('Technologie-Start-ups');
  await expect(visible).toHaveCount(1);
  await expect(visible).toBeFocused();
  await expect(page).not.toHaveURL(/Technologie/);
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('Technologie');
  await checkWidth(page);
});

test('Chinese course names accept either writing system and keep the reader’s chosen script', async ({
  page,
}) => {
  for (const [lang, query, title] of [
    ['zh-TW', '硕士学位课程', '碩士學位課程'],
    ['zh-CN', '碩士學位課程', '硕士学位课程'],
  ]) {
    const input = await open(page, lang);
    await input.fill(query);
    const result = page.locator('#civicSuggest [data-kind=substatus] .cs-sug-label').first();
    await expect(result).toHaveText('D-2-3 ' + title);
    await expect(result).toHaveAttribute('lang', lang);
    await input.press('Enter');
    const hit = page.locator('.vs-hits [data-sg-value="D-2-3"]');
    await expect(hit).toHaveText('D-2-3 ' + title);
    await hit.click();
    await expect(page.locator('.sg-interp-name')).toHaveText(title);
    await checkWidth(page);
  }
});
