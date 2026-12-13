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
        if (!name || !VisableStatusLabels.get(code,lang)?.trim() || match?.code !== code)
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
