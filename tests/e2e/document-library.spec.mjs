import { test, expect } from '@playwright/test';
import { pendingF06, interceptF06 } from './helpers/hikorea.mjs';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const catalogue = JSON.parse(readFileSync('data/document_forms.json')).forms;
const schemas = JSON.parse(readFileSync('data/form_schemas.json')).forms;
const library = '#documentLibrary';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

async function directory(page) {
  await page.goto('/index.html?lang=ko#document-library');
  const dialog = page.locator(library);
  await expect(dialog).toBeVisible();
  return dialog;
}

test('all 15 verified sheets and their PDFs use the selected edition', async ({
  page,
}) => {
  const dialog = await directory(page);
  await expect(dialog.getByRole('searchbox')).toBeVisible();
  const keys = await page.evaluate(async () => {
    const docs = await window.VisableDocuments.load();
    return docs.filter((x) => x.family).map((x) => x.family.id);
  });
  expect(keys.sort()).toEqual(catalogue.map((x) => x.id).sort());
  const seen = [];
  for (const group of catalogue) {
    const find = dialog.getByRole('searchbox');
    await find.fill(group.name.ko);
    const first = dialog.locator('.dl-list button').first();
    await first.click();
    await expect(dialog.locator('a[data-dl-form]')).toBeVisible();
    for (const { id } of group.editions) {
      const schema = schemas[id];
      if (group.editions.length > 1) await dialog.locator('select').selectOption(id);
      const blank = dialog.locator('.vs-blank');
      if (!(await blank.evaluate((d) => d.open))) await blank.locator('summary').click();
      await expect(dialog.locator('a[data-dl-form]')).toHaveAttribute(
        'href',
        new RegExp('[?&]form=' + id + '(?:&|$)'),
      );
      await expect(blank.locator('a')).toHaveAttribute('href', schema.pdf);
      const file = await page.request.get('/' + schema.pdf);
      expect(file.ok()).toBe(true);
      expect(
        createHash('sha256')
          .update(await file.body())
          .digest('hex'),
      ).toBe(schema.template.sha256);
      await file.dispose();
      const imgs = blank.locator('img');
      await expect(imgs).toHaveCount(schema.pages);
      await expect
        .poll(() =>
          imgs.evaluateAll(
            (list, i) =>
              list.every(
                (img, n) => img.naturalWidth > 0 && img.src.endsWith('/' + i + '-' + (n + 1) + '.png'),
              ),
            id,
          ),
        )
        .toBe(true);
      expect(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1)).toBe(true);
      seen.push(id);
    }
    await dialog.getByRole('button', { name: '뒤로' }).click();
    await expect(find).toHaveValue(group.name.ko);
    await expect(first).toBeFocused();
  }
  expect(seen.sort()).toEqual(Object.keys(schemas).sort());
});

for (const state of ['pending catalogue', 'pending schema', 'different file', 'statute claim', 'missing date']) {
  test('F06 retains official handoff without a blank or fill link for a ' + state, async ({page}) => {
    if (state === 'pending catalogue') {
      await page.route('**/data/document_forms.json*', async route => {
        const response = await route.fetch();
        const json = await response.json();
        json.forms.find(f=>f.id==='F06').editions = [];
        await route.fulfill({response,json});
      });
    } else if (state === 'pending schema') {
      await pendingF06(page);
    } else {
      await interceptF06(page, form => {
        const checked = form.template.verifiedAgainst;
        if (state === 'different file') checked.sha256 = '0'.repeat(64);
        if (state === 'statute claim') checked.law = 'example';
        if (state === 'missing date') delete checked.checkedOn;
      });
    }
    const requests = [];
    page.on('request', req => {
      if (/F06.*\.(?:pdf|png)|hikorea\.go\.kr/i.test(req.url())) requests.push(req.url());
    });
    const dialog = await directory(page);
    const name = catalogue.find(f=>f.id==='F06').name.ko;
    await dialog.getByRole('searchbox').fill(name);
    await dialog.locator('.dl-list button').first().click();
    await expect(dialog.locator('.dl-condition')).toBeVisible();
    await expect(dialog.locator('.vs-blank,[data-dl-form]')).toHaveCount(0);
    await expect(dialog.locator('.dl-links a[href="https://www.hikorea.go.kr/board/BoardApplicationListR.pt"]')).toBeVisible();
    await expect(dialog.locator('a[href="tel:1345"]')).toBeVisible();
    expect(requests).toEqual([]);
    await dialog.getByRole('button', { name: '뒤로' }).click();
    await expect(dialog.getByRole('searchbox')).toHaveValue(name);
  });
}

for (const id of ['F03', 'F05']) {
  test(
    'opening ' + id + ' in the form helper preserves the edition and never copies applicant data',
    async ({ page }) => {
      const group = catalogue.find((x) => x.editions.some((e) => e.id === id));
      const dialog = await directory(page);
      await dialog.getByRole('searchbox').fill(group.name.ko);
      await dialog.locator('.dl-list button').first().click();
      await dialog.locator('select').selectOption(id);
      await dialog.locator('a[data-dl-form]').click();
      await page.locator('#fhExplain .vs-blank summary').click();
      await expect(page.locator('#fhExplain .vs-blank a')).toHaveAttribute('href', schemas[id].pdf);
      await page.locator('#fhExplain [data-library]').click();
      await expect(dialog.locator('select')).toHaveValue(id);
      await expect(dialog.locator('[data-dl-form]')).toHaveCount(0);
      await expect(dialog.locator('.dl-rule')).toContainText(schemas[id].nameKo);
      expect([...new URL(page.url()).searchParams.keys()].sort()).toEqual(['form', 'lang']);
    },
  );
}

test('a long document list restores the focused row, expanded count and scroll position', async ({
  page,
}) => {
  const dialog = await directory(page);
  for (let i = 0; i < 2; i++) await dialog.getByRole('button', { name: '더 보기' }).click();
  const row = dialog.locator('.dl-list button').nth(33);
  await row.focus();
  const top = await dialog.evaluate((el) => el.scrollTop);
  expect(top).toBeGreaterThan(0);
  await row.click();
  await expect(dialog.locator('h3').first()).toBeFocused();
  await dialog.getByRole('button', { name: '뒤로' }).click();
  await expect(row).toBeFocused();
  expect(Math.abs((await dialog.evaluate((el) => el.scrollTop)) - top)).toBeLessThan(3);
});

test('a missing catalogue and optional edition data can be retried without reloading the page', async ({
  page,
}) => {
  let failBase = true,
    failForms = true;
  await page.route('**/doc_master.json*', (r) => (failBase ? r.abort() : r.continue()));
  await page.route('**/document_forms.json*', (r) =>
    failForms
      ? r.fulfill({ json: { version: 1, forms: [{ id: 'F07', ref: 'doc_app_form' }] } })
      : r.continue(),
  );
  const dialog = await directory(page);
  await expect(dialog.locator('[role=alert]')).toBeVisible();
  failBase = false;
  await dialog.getByRole('button', { name: '다시 시도' }).click();
  await expect(dialog.getByRole('searchbox')).toBeVisible();
  await expect(dialog.locator('.dl-condition')).toBeVisible();
  failForms = false;
  await dialog.locator('.dl-condition button').click();
  await expect(dialog.getByRole('searchbox')).toBeVisible();
  await expect(dialog.locator('.dl-condition')).toHaveCount(0);
  await dialog.getByRole('searchbox').fill('재외동포 통합신청서');
  await dialog.locator('.dl-list button').first().click();
  await expect(dialog.locator('a[data-dl-form]')).toHaveAttribute('href', /form=F04/);
});

test('a reference cannot turn a consular procedure or an alternative into a domestic form', async ({
  page,
}) => {
  const dialog = await directory(page);
  await expect(dialog.getByRole('searchbox')).toBeVisible();
  const found = await page.evaluate(() => {
    const { id, reference } = VisableDocuments;
    const refs = ['app_form', 'app_form_34', 'app_form_dongpo', 'residence_change_form', ''];
    return {
      visa: ['visa_issuance', 'visa_issuance_confirmation'].flatMap((procedure) =>
        refs.map((ref) => id(ref, { procedure, label: '통합신청서', status: 'D-2' })),
      ),
      stay: ['D-2', 'F-4', 'F-4-1'].map((status) => id('app_form', { procedure: 'extension', status })),
      specific: reference('재외동포 통합신청서(별지 제1호)', 'F-4-41'),
      other: reference('재외동포 통합신청서(별지 제1호)', 'D-2'),
      alternative: reference('여권 또는 외국인등록증', 'D-2'),
    };
  });
  expect(found).toEqual({
    visa: Array(10).fill(''),
    stay: ['doc_app_form', 'doc_form_f04', 'doc_form_f04'],
    specific: 'doc_form_f04',
    other: '',
    alternative: '',
  });
});

test('an edition switch retains only the task preset of the same form family', async ({ page }) => {
  await page.goto('/prepare.html?procedure=extension&current=D-2-1&lang=ko');
  await page.locator('#checklist .vs-doc-open').first().click();
  const dialog = page.locator(library);
  await expect(dialog.locator('h3').first()).toContainText('통합신청서');
  await dialog.locator('select').selectOption('F03');
  const link = dialog.locator('a[data-dl-form]');
  await expect(link).toHaveAttribute('href', /form=F03&procedure=extension&lang=ko&from=prepare/);
  await link.click();
  await page.locator('#fhStart').click();
  await expect(page.locator('input[name=f_app_type][value=sojourn_extension]')).toBeChecked();
  await page.goto('/form-helper.html?form=F05&type=extension');
  await page.locator('#fhStart').click();
  await expect(page.locator('input[name=f_app_type][value=extension]')).toBeChecked();
  await page.goto('/form-helper.html?form=F05&procedure=extension&type=sojourn_extension');
  await page.locator('#fhStart').click();
  await expect(page.locator('input[name=f_app_type]')).not.toHaveCount(0);
  await expect(page.locator('input[name=f_app_type]:checked')).toHaveCount(0);
});
