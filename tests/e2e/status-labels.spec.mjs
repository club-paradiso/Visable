import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
const expectFit = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

test('37 parent names per language have the same meaning in the status finder and the Search UI', async ({
  page,
}) => {
  await page.goto('/index.html?lang=de');
  await page.waitForFunction(() => window.VisableStatusLabels && localizedVisaNameFromPack('D-2', 'ja'));
  const crosswalk = await page.evaluate(() => {
    const pairs = {};
    const { codes } = VisableStatusLabels;
    const missing = [];
    for (const lang of ['de', 'es', 'fr', 'ru', 'tl', 'tr', 'uk']) {
      const labels = {};
      for (const code of codes) {
        const name = localizedVisaNameFromPack(code, lang);
        const match = VisableDiscovery.familyMatch(name, lang);
        if (!name || !VisableStatusLabels.get(code, lang)?.trim() || match?.code !== code)
          missing.push([code, lang]);
        labels[code] = name;
        if (VisableStatusLabels.get(code + '-99', lang)) missing.push([code + '-99', lang]);
      }
      pairs[lang] = labels;
    }
    return { pairs, missing, n: codes.length, traditional: localizedVisaNameFromPack('D-2', 'zh-TW') };
  });
  expect(crosswalk.n).toBe(37);
  expect(crosswalk.missing).toEqual([]);
  expect(crosswalk.traditional).toBe('留學');
  await page.goto('/prepare.html?lang=de');
  const differences = await page.evaluate((pairs) => {
    return Object.entries(pairs).flatMap(([locale, labels]) =>
      Object.entries(labels)
        .filter(([code, text]) => PrepCodePicker.name(code, locale) !== text)
        .map(([code]) => [locale, code]),
    );
  }, crosswalk.pairs);
  expect(differences).toEqual([]);
  await page.click('#stay-status');
  await page.click('#stay-current-find');
  const panel = page.locator('#prep-code-finder');
  await panel.locator('input').fill('Studium');
  const button = panel.locator('[data-family="D-2"]');
  await expect(button.locator('span[lang=de]')).toHaveText('Studium');
  await button.click();
  await panel.locator('[data-choice="D-2"]').click();
  await expect(page.locator('#stay-current')).toHaveValue('D-2');
  await page.selectOption('#language', 'fr');
  await expect(page.locator('#stay-current')).toHaveValue('D-2');
  await expect(page.locator('#stay-current option:checked')).toContainText('Études supérieures');
  await expectFit(page);
});

test('a translated label proposes a code, never assigns a status or fetches the parent requirements', async ({
  page,
}) => {
  await page.goto('/index.html?lang=de');
  const input = page.locator('#civicQuery');
  await input.fill('Studium');
  const option = page.locator('#civicSuggest [data-kind=status]').filter({ hasText: 'D-2' });
  await expect(option).toHaveCount(1);
  await expect(option.locator('.cs-sug-label[lang=de]')).toHaveText('D-2 Studium');
  await input.press('Enter');
  const hit = page.locator('.vs-hits [data-sg-value="D-2"]');
  await expect(hit).toHaveText('D-2 Studium');
  await expect(page.locator('.sg-doc-group-required,.sg-interp-code')).toHaveCount(0);
  await hit.click();
  await expect(page.locator('.sg-interp-name')).toHaveText('Studium');
  await expect(page.locator('#statusGuidance .sg-question')).toBeVisible();
  await expectFit(page);
});

test('the same translated search works when choosing the checklist procedure', async ({ page }) => {
  await page.goto('/immigration-checklists.html?lang=fr');
  await page.click('.task-card[data-procedure="extension"]');
  await page.fill('#status-picker-input', 'Études supérieures');
  const parent = page.locator('#status-candidate-grid button').first();
  await expect(parent).toContainText(/D-2.*유학.*Études supérieures/s);
  await parent.click();
  await expect(page.locator('#step-3-code-pill')).toHaveText('D-2');
  await expectFit(page);
});

test('source limits and Waymaker follow the selected language even in a bilingual result', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/index.html?lang=de');
  await page.fill('#civicQuery', 'Studium');
  await page.press('#civicQuery', 'Enter');
  const host = page.locator('#statusGuidance');
  const prompt = host.locator('.sg-wm');
  await expect(prompt).toHaveAttribute('lang', 'de');
  await expect(prompt.locator('a')).toHaveText('Waymaker fragen');
  const notice = host.locator('.sg-disclaimer');
  await expect(notice).toContainText('keine Rechtsberatung');
  await expect(host.locator('#sgHeading')).toHaveText('Suchergebnisse · \u2068Studium\u2069');
  for (const lang of ['de', 'ar', 'zh-TW']) {
    await page.evaluate((l) => window.applyLanguage(l), lang);
    await expect(notice).toHaveAttribute('lang', lang);
    await expect(notice).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    await expect(prompt).toHaveAttribute('lang', lang);
    if (lang === 'ar') {
      for (const node of [notice, prompt]) {
        expect(await node.evaluate((el) => getComputedStyle(el).textAlign)).toMatch(/^(start|right)$/);
      }
    }
    if (lang === 'zh-TW') await expect(notice).toContainText('本指南根據官方資料');
    if (!(await notice.locator('details').evaluate((node) => node.open)))
      await notice.locator('summary').click();
    await expect(notice.locator('li')).toHaveCount(4);
    for (const key of ['2026-10-19', '2026-11-02', '2026-09-22', '1345', 'hikorea.go.kr']) {
      await expect(notice.locator('ul')).toContainText(key);
    }
    await expect(notice).not.toContainText(/[{}]/);
    await expectFit(page);
  }
});

test('a code suggestion keeps the English catalogue name and identifies the translated label alongside it', async ({
  page,
}) => {
  await page.goto('/index.html?lang=ja');
  const input = page.locator('#civicQuery');
  for (const code of ['F-6', 'F6']) {
    await input.fill(code);
    const first = page.locator('#civicSuggest [role=option]').first();
    await expect(first).toHaveAttribute('data-kind', 'status');
    await expect(first.locator('.cs-sug-label[lang=en]')).toHaveText('F-6 Marriage Migrant', {
      timeout: 3000,
    });
    await expect(first.locator('.cs-sug-sub [lang=ja]')).toHaveText('結婚移民');
    await expect(page.locator('.cs-suggest-foot')).toContainText('韓国語・英語');
    await expectFit(page);
  }
  await input.fill('結婚移民');
  await expect(page.locator('#civicSuggest [data-kind=status] .cs-sug-label[lang=ja]').first()).toHaveText(
    'F-6 結婚移民',
  );
});

test('F-4-41 describes former nationality without editing the upstream labels or statement of requirements', async ({
  page,
}) => {
  const old = '재외동포 본인 (국적 보유자)';
  const current = '재외동포 본인 (출생 시 한국 국적, 이후 외국 국적 취득)';
  await page.goto('/index.html?lang=ko');
  const input = page.locator('#civicQuery');
  await input.fill('F-4-41');
  const option = page.locator('#civicSuggest [data-kind=substatus] .cs-sug-label').first();
  await expect(option).toContainText(current, { timeout: 4500 });
  await input.press('Enter');
  const guide = page.locator('#statusGuidance[data-sg-kind]');
  await expect(guide).toBeVisible();
  await expect(guide).toContainText(current);
  await expect(guide).not.toContainText(old);
  await expectFit(page);
  await page.goto('/prepare.html?lang=ko#my-stay');
  await page.click('#stay-status');
  await expect(page.locator('#stay-current option[value="F-4-41"]')).toContainText(current);
  expect(await page.evaluate(() => PrepStatusCodes.codes['F-4-41'].names.ko)).toBe(old);
  expect(await page.evaluate(() => VisableStatusLabels.display('F-4-41', 'ko', '원문 개정 후 명칭'))).toBe(
    '원문 개정 후 명칭',
  );
});

for (const [lang, query, name] of [
  ['ko', 'D-2', '안내 · D-2'],
  ['en', 'visa extension', 'Guidance · visa extension'],
  ['en', 'تأشيرة', 'Guidance · \u2068تأشيرة\u2069'],
]) {
  test(`the guidance landmark identifies the exact query in ${lang} (${query})`, async ({ page }) => {
    await page.goto('/index.html?lang=' + lang);
    await page.fill('#civicQuery', query);
    await page.press('#civicQuery', 'Enter');
    const region = page.locator('#statusGuidance');
    await expect(region.locator('#sgHeading')).toHaveText(name);
    await expect(region).toHaveAccessibleName(name);
    await expectFit(page);
  });
}
