import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

for (const [procedure, type, lang] of [
  ['extension', 'extension', 'en'],
  ['registration', 'overseas_reg', 'ko'],
  ['statusChange', 'status_change', 'tr'],
]) {
  test(
    'F-4 ' + procedure + ' keeps the correct form through the older reader and editor (' + lang + ')',
    async ({ page }) => {
      await page.goto('/index.html?lang=' + lang + '&q=' + encodeURIComponent('F-4 연장'));
      await page.locator('#statusGuidance [data-sg-action="legacy-card"]').click();
      const card = page.locator('#rlist article.vc').first();
      const tab = card.locator('.procedure-tab[data-procedure="' + procedure + '"]');
      await tab.click();
      const rows = card.locator('[data-procedure-panel="' + procedure + '"]');
      if (procedure === 'registration') {
        const fee = rows.locator('.procedure-fee-title').first();
        await expect(fee).toBeVisible();
        const dimensions = await fee.evaluate((el) => [
          el.scrollWidth - el.clientWidth,
          el.firstElementChild.offsetHeight / parseFloat(getComputedStyle(el).lineHeight),
        ]);
        expect(dimensions[0]).toBeLessThanOrEqual(1);
        expect(dimensions[1]).toBeLessThan(2.1);
      }
      if (procedure !== 'extension') {
        await rows.locator('.scenario-picker-trigger').click();
        await rows.locator('.scenario-picker-choice').first().click();
      }
      const link = rows.locator('.doc-chk-item button[data-library="doc_form_f04"]:visible').first();
      await expect(link).toBeVisible();
      await expect(link.locator('..')).not.toContainText(/34/);
      expect(await card.locator('[data-document-help-id=integrated_application_form]').count()).toBe(0);
      await link.click();
      const library = page.locator('#documentLibrary');
      const open = library.locator('a[data-dl-form]');
      await expect(open).toHaveAttribute('href', new RegExp('form=F04&type=' + type + '&lang=' + lang));
      await expect(library.locator('.dl-rule')).toHaveCount(0);
      await library.locator('.vs-blank summary').click();
      await expect(library.locator('.vs-blank a')).toHaveAttribute('href', 'assets/forms/pdf/F04.pdf');
      await page.keyboard.press('Escape');
      await expect(link).toBeFocused();
      await link.click();
      await open.click();
      await page.locator('#fhStart').click();
      await expect(page.locator('input[type="radio"][value="' + type + '"]')).toBeChecked();
    },
  );
}

test('raw C-3 form identifier resolves to consular Annex 17 without a domestic edition or action', async ({
  page,
}) => {
  await page.goto('/index.html?lang=en&q=C-3');
  await page.waitForFunction(() => !!docGuideData && !!document.querySelector('#rlist article.vc'));
  const list = page.locator('#rlist [data-procedure-panel=visaIssuance]');
  await expect(list.first()).toBeAttached();
  await expect(list.first()).not.toContainText(/제34호|Annex Form No\. 34/);
  await page.evaluate(() => {
    const host = document.createElement('aside');
    host.id = 'issuanceProbe';
    host.innerHTML = renderDocTags(['doc_app_form'], [], false, 'C-3', 'visaIssuance');
    document.body.prepend(host);
  });
  const probe = page.locator('#issuanceProbe');
  await expect(probe).toContainText('사증발급신청서');
  await expect(probe).not.toContainText(/통합신청서|34/);
  await probe.locator('button[data-library=doc_visa_application_form]').click();
  const dialog = page.locator('#documentLibrary');
  await expect(dialog.locator('h3').first()).toContainText('Annex 17');
  await expect(dialog.locator('[data-dl-form],.vs-blank,.dl-annex')).toHaveCount(0);
});
