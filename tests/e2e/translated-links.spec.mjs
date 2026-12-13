import { test, expect } from '@playwright/test';

const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on('pageerror', (e) => errors.get(page).push(e.message));
  await page.route(/^https:/, (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.setViewportSize({ width: 320, height: 650 });
});
test.afterEach(({ page }) => expect(errors.get(page)).toEqual([]));

test('small form headers keep their workflow and language when rotating, continuing and going back', async ({
  page,
}) => {
  await page.goto('/form-helper.html?form=F08&lang=fr&from=prepare');
  const check = page.locator('.fh-checklist-link');
  await expect(check).toHaveText('Documents');
  await expect(page.locator('#fhLinks #fhReturn')).toBeVisible();
  const bounds = await page.locator('#fhLang').boundingBox();
  expect(bounds.width).toBeGreaterThan(90);
  expect(bounds.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await page.locator('#fhStart').click();
  await expect(page.locator('#fhEdit')).toBeVisible();
  await expect(page.locator('[data-vs-service-nav] .fh-checklist-link')).toBeVisible();
  await page.locator('#fhLang').selectOption('ar');
  await expect(check).toHaveText('قائمة الوثائق');
  await page.setViewportSize({ width: 1024, height: 720 });
  await expect(page.locator('.fh-top .fh-checklist-link')).toBeVisible();
  await expect(page.locator('.fh-top #fhTheme')).toBeVisible();
  await expect(page.locator('#fhEdit')).toBeVisible();
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(page.locator('[data-vs-service-nav] .fh-checklist-link')).toHaveCount(1);
  await expect(check).toHaveCount(1);
  await expect(page.locator('#fhAppearance #fhTheme')).toBeVisible();
  await expect(check).toHaveAttribute('href', 'immigration-checklists.html?lang=ar');
  await check.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('#guided-step-1')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#fhEdit')).toBeVisible();
  await expect(check).toHaveCount(1);
});

test('manual to My Stay uses the selected language and retains the separate registration label', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=de#c-D-2.s.reg');
  const link = page.locator('.mr-source-line a[href*="procedure=registration"]').first();
  await expect(link).toHaveText('Ausländerregistrierung oder Wohnsitzmeldung · Aufenthalt');
  await expect(link).toHaveAttribute('href', /current=D-2&lang=de/);
  await expect(page.locator('.sec-body').first()).toHaveAttribute('lang', 'ko');
  await page.selectOption('#mr-lang', 'fr');
  await expect(link).toContainText('déclaration de résidence · Mon séjour');
  const input = page.locator('#mr-q');
  await input.fill('D2 déclaration de résidence');
  await input.press('Enter');
  const row = page.locator('a.res').first();
  await expect(row).toHaveAttribute('data-key', 'D-2');
  await expect(row.locator('b').last()).toHaveText('외국인등록하기');
  await row.click();
  await link.click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
  await expect(page).toHaveURL(/prepare\.html/);
  await page.goto('/manual.html?from=prepare&return=compare&lang=ar#c-D-2.s.extend');
  const back = page.locator('.mr-return');
  await expect(back).toContainText('إقامتي');
  await expect(back).toHaveAttribute('href', 'prepare.html?lang=ar#compare');
});

test('published procedure names and common links are complete in every active interface language', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=uk');
  const result = await page.evaluate(() =>
    VisableI18n.getAvailableLocales().map(({ code }) => {
      const copy = VisableJourneyText(code);
      return {
        code,
        words: [
          copy.myStay,
          copy.checklists,
          ...['extension', 'registration', 'change'].map((key) => VisableI18n.getProcedureName(key, code)),
        ],
      };
    }),
  );
  expect(result).toHaveLength(15);
  for (const { code, words } of result) {
    for (const word of words) {
      expect(word, code).toBeTruthy();
      expect(word).not.toMatch(/\((Extension|Registration|Change of Status|Change)\)$/);
      if (code !== 'ko') expect(word).not.toMatch(/[가-힣]/);
    }
  }
});
