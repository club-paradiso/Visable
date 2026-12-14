import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { interceptF06 } from './helpers/hikorea.mjs';

const proof = JSON.parse(readFileSync('docs/forms_official/HIKOREA_F06_20261214.json'));
const strings = (lang) => JSON.parse(readFileSync('data/i18n/' + lang + '.json')).fh;
const next = (page) => page.locator('#fhNext:visible, #fhMobileBar .fh-btn-primary:visible').first();

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (route) => route.abort());
  await page.route('**/api/**', (route) => route.abort());
});

test('F06 from library to edited bilingual PDF uses the dated HiKorea form and keeps fields local', async ({
  page,
}) => {
  const sent = [];
  page.on('request', (request) => {
    if (
      /^https:|TEST RESIDENT|TEST PROVIDER|HALL 77/i.test(
        decodeURIComponent(request.url()) + ' ' + (request.postData() || ''),
      )
    )
      sent.push(request.resourceType());
  });
  await page.goto('/index.html?lang=ko#document-library');
  const library = page.locator('#documentLibrary');
  await library.getByRole('searchbox').fill('거주·숙소제공확인서');
  await library.locator('.dl-list button').first().click();
  const blank = library.locator('.vs-blank');
  await blank.locator('summary').click();
  await expect(blank).toContainText(proof.attachments.en.filename);
  await expect(blank).toContainText(proof.checkedOn);
  await expect(blank.locator('a')).toHaveAttribute('href', proof.preview.template);
  await blank.locator('button').first().click();
  await expect(blank.locator('.vs-sheets')).toHaveClass(/magnify/);
  await expect(library.locator('a[href="tel:1345"]')).toBeVisible();
  await library.locator('a[data-dl-form]').click();
  const source = page.locator('#fhExplain .fh-hikorea');
  await expect(source).toContainText(strings('ko').verificationHiKorea.replace('{date}', proof.checkedOn));
  await expect(source).not.toContainText('법령');
  await expect(source.locator('[href="' + proof.board + '"]')).toHaveAttribute('rel', 'noopener noreferrer');
  await page.locator('#fhExplain .vs-blank summary').click();
  await expect(page.locator('#fhExplain .vs-blank img')).toHaveAttribute('src', proof.preview.path);
  await page.click('#fhStart');
  for (const key of ['res_type', 'holder', 'res_form']) await page.click('label[for="f_' + key + '_0"]');
  await next(page).click();
  await page.fill('#f_r_name', 'TEST RESIDENT');
  await page.fill('#f_r_nat', 'EXAMPLE');
  await page.fill('#f_r_addr', 'HALL 77');
  await next(page).click();
  await page.fill('#f_p_name', 'TEST PROVIDER');
  await page.goBack();
  await expect(page.locator('#f_r_name')).toHaveValue('TEST RESIDENT');
  await page.fill('#f_r_addr', 'HALL 77 A');
  await next(page).click();
  await expect(page.locator('#f_p_name')).toHaveValue('TEST PROVIDER');
  await next(page).click();
  await page.fill('#f_start_date', '2025-07-07');
  await next(page).click();
  await expect(page.locator('#fhReview .fh-allgood')).toBeVisible();
  await page.click('#fhToPreview');
  const final = page.locator('#fhPreview .fh-hikorea');
  await expect(final).toContainText(proof.checkedOn);
  await expect(final).toContainText('개정 2024. 5.');
  await expect(final.locator('a[href="tel:1345"]')).toBeVisible();
  expect(
    await final.evaluate(
      (el) =>
        el.getBoundingClientRect().bottom <= document.querySelector('#fhExport').getBoundingClientRect().top,
    ),
  ).toBe(true);
  const output = await page.evaluate(() => window.VisableFormHelper.state.ops);
  const ops = output.map((o) => o.key);
  const years = output.filter((o) => o.key === 'start_y' || o.key === 'conf_y');
  expect(years.map((o) => o.size)).toEqual([8, 8]);
  expect(years.every((o) => o.w <= o.maxWidth && !o.overflow)).toBe(true);
  expect(output.find((o) => o.key === 'rcpt_address').text).toBe('HALL 77 A');
  expect(ops).toEqual(
    expect.arrayContaining(['rcpt_name', 'prov_name', 'rcpt_address', 'own_self', 'rel_family', 'res_house']),
  );
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#fhExport')]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const pdf = readFileSync(await download.path());
  expect(pdf.subarray(0, 5).toString()).toEqual('%PDF-');
  await expect(page.locator('#fhExportStatus')).toContainText('PDF를 만들었어요');
  const exported = await page.evaluate(() => window.VisableFormHelper.lastExport);
  expect(exported.bytes).toBe(pdf.length);
  expect(exported.bytes).toBeGreaterThan(50000);
  expect(exported.ops).toBe(ops.length);
  expect(sent).toEqual([]);
  expect(page.url()).not.toMatch(/RESIDENT|PROVIDER|HALL/);
});

test('HiKorea publication keeps its date, site and phone across languages at 320px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/form-helper.html?form=F06&lang=ko');
  const source = page.locator('#fhExplain .fh-hikorea');
  await expect(source).toBeVisible();
  for (const locale of [
    'ko',
    'en',
    'fr',
    'ru',
    'ja',
    'de',
    'vi',
    'uk',
    'ar',
    'tl',
    'tr',
    'es',
    'id',
    'zh-CN',
    'zh-TW',
  ]) {
    await page.selectOption('#fhLang', locale);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    if (locale !== 'zh-TW')
      await expect(source).toContainText(
        strings(locale).verificationHiKorea.replace('{date}', proof.checkedOn),
      );
    await expect(source).toContainText(proof.checkedOn);
    if (locale === 'ar') {
      const checked = source.locator('time');
      await expect(checked).toHaveAttribute('datetime', proof.checkedOn);
      await expect(page.locator('.fh-form-head time')).toHaveText('2024-05');
      for (const el of [checked, page.locator('.fh-form-head time')]) {
        const leftToRight = await el.evaluate((node) => {
          const chars = node.firstChild;
          const range = new Range();
          const left = (i) => {
            range.setStart(chars, i);
            range.setEnd(chars, i + 1);
            return range.getBoundingClientRect().left;
          };
          return left(0) < left(5) && left(5) < left(chars.length - 1);
        });
        expect(leftToRight).toBe(true);
      }
    }
    await expect(source.locator('a[href="' + proof.board + '"]')).toBeVisible();
    await expect(source.locator('a[href="tel:1345"]')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), locale).toBe(
      true,
    );
  }
});

test('a still marked supported but mismatched form becomes partial and carries the original warning', async ({
  page,
}) => {
  await interceptF06(page, (form) => {
    form.template.verifiedAgainst.previewSHA256 = '';
  });
  await page.goto('/form-helper.html?form=F06&lang=en');
  await expect(page.locator('#fhExplain .fh-unconfirmed')).toContainText(strings('en').verificationPending);
  await expect(page.locator('#fhExplain .fh-chip-mid')).toBeVisible();
  await expect(page.locator('#fhExplain .vs-blank')).toHaveCount(0);
  await page.locator('#fhExplain [data-library]').click();
  await expect(page.locator('#documentLibrary .dl-condition')).toBeVisible();
  await expect(page.locator('#documentLibrary .vs-blank')).toHaveCount(0);
});

test('failed confirmation schema offers a local retry and never hides the official link', async ({
  page,
}) => {
  let requests = 0;
  await page.route('**/data/form_schemas.json*', (route) => {
    requests += 1;
    return requests === 1 ? route.abort() : route.continue();
  });
  await page.goto('/index.html?lang=ko#document-library');
  const library = page.locator('#documentLibrary');
  await library.getByRole('searchbox').fill('거주·숙소제공확인서');
  expect(requests).toBe(0);
  await library.locator('.dl-list button').first().click();
  await expect(library.locator('.dl-links a[href="' + proof.board + '"]')).toBeVisible();
  const retry = library.locator('.dl-check-edition > button');
  await expect(retry).toBeVisible();
  await expect(library.locator('.vs-blank, [data-dl-form]')).toHaveCount(0);
  await retry.focus();
  await retry.press('Enter');
  await expect(library.locator('.vs-blank summary')).toBeFocused();
  await expect(library.locator('[data-dl-form]')).toHaveAttribute('href', /form=F06/);
  await library.locator('.vs-blank summary').click();
  await expect(library.locator('.vs-blank a')).toHaveAttribute('href', proof.preview.template);
  expect(requests).toBe(2);
});
