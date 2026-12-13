import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const guide = JSON.parse(readFileSync('data/doc_guide.json', 'utf8'));
const numbers = new Map([
  ['doc_app_form', '34호'],
  ['doc_unified_application_form', '34호의3'],
  ['doc_health', '21호의3'],
  ['doc_id', '67호'],
  ['doc_guarantee', '129호'],
  ['doc_address_change', '34호의8'],
]);
const hash = (image) => createHash('sha256').update(image).digest('hex');

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

test('only explicitly opened statutory references fetch their reviewed blank page', async ({ page }) => {
  const loaded = [];
  page.on('response', (r) => {
    if (r.url().includes('source-manuals/law/')) loaded.push(r);
  });
  await page.goto('/index.html?lang=ko&q=D-2');
  await page.waitForFunction(() => !!docGuideData);
  await page.evaluate(
    (ids) => {
      const host = document.createElement('section');
      host.id = 'annexProbe';
      for (const id of ids) {
        host.insertAdjacentHTML(
          'beforeend',
          Visable.modals.buildDocGuideDrawer(id, id === 'doc_health' ? 'E-2' : 'D-2'),
        );
      }
      document.body.prepend(host);
      for (const row of host.children) row.hidden = false;
    },
    [...numbers.keys()],
  );
  const all = page.locator('#annexProbe .dl-annex');
  await expect(all).toHaveCount(6);
  expect(loaded).toHaveLength(0);
  for (const [id, number] of numbers) {
    const annex = page.locator('#annexProbe [data-annex="' + id + '"]');
    await expect(annex.locator('p').first()).toContainText('별지 제' + number + '서식');
    await expect(annex).toContainText('2026-01-23');
    const summary = annex.locator('summary');
    await summary.click();
    const image = annex.locator('img');
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((i) => i.naturalWidth)).toBe(1240);
    const response = loaded.at(-1);
    expect(response.ok()).toBeTruthy();
    const path = guide[id].image_url;
    expect(decodeURIComponent(new URL(response.url()).pathname)).toBe('/' + path);
    expect(hash(await response.body())).toBe(hash(readFileSync(path)));
    await summary.click();
    await summary.click();
    await expect(image).toHaveCount(1);
    await summary.click();
  }
  expect(loaded).toHaveLength(6);
});

test('edition and procedure limits also apply when an old card requests a document', async ({ page }) => {
  await page.goto('/index.html?lang=en');
  await page.waitForFunction(() => !!docGuideData);
  const checks = await page.evaluate(() => {
    const drawer = Visable.modals.buildDocGuideDrawer;
    const image = (...args) => drawer(...args).includes('data-annex=');
    const raw = docGuideData.doc_address_change;
    const view = VisableDocuments.guideForDisplay('doc_address_change', raw);
    const source = VisableDocuments.annexPreview('doc_id', {
      ...docGuideData.doc_id,
      image_url: 'https://invalid.example/one.jpg',
    });
    return {
      source: !!source,
      unchanged: raw.source.includes('34호의9'),
      corrected: view.source.includes('34호의8'),
      address: drawer('doc_address_change', 'D-2').includes('34호의9'),
      denied: [
        image('doc_health', 'E-7'),
        image('doc_health', 'E-2', 'extension'),
        image('doc_health', ''),
        image('doc_app_form', 'F-4-1'),
        image('doc_app_form', 'C-3', 'visaIssuance'),
        image('doc_unified_application_form', 'D-2', 'visa_issuance_confirmation'),
        image('doc_address_change', 'F-4'),
      ],
      allowed: image('doc_health', 'E-2', 'visaIssuance'),
      visa: VisableDocuments.id('app_form', { procedure: 'visaIssuance', status: 'C-3' }),
    };
  });
  expect(checks).toEqual({
    source: false,
    unchanged: true,
    corrected: true,
    address: false,
    denied: Array(7).fill(false),
    allowed: true,
    visa: '',
  });
});

test('the address form, address evidence and archived Russian example stay distinct and recover after failure', async ({
  page,
}) => {
  let fail = true;
  await page.route('**/source-manuals/law/forms/*.jpg*', (r) => (fail ? r.abort() : r.continue()));
  await page.goto('/index.html?lang=ko#document-library');
  const dialog = page.locator('#documentLibrary');
  await dialog.getByRole('searchbox').fill('체류지 변경');
  await dialog.getByRole('button', { name: /체류지 변경 신고서류/ }).click();
  await expect(dialog.locator('.dl-tip')).toContainText('작성 전에');
  await expect(
    dialog.getByText('체류지 입증서류', { exact: true }).filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(dialog).toContainText('별지 제34호의4서식');
  await expect(dialog).not.toContainText('제34호의9');
  const fill = dialog.locator('[data-dl-form]');
  await expect(fill).toHaveAttribute('href', /form=F08/);
  const notes = dialog.locator('.dl-notes').filter({ has: page.locator('[data-annex=doc_address_change]') });
  await notes.locator(':scope > summary').click();
  const annex = dialog.locator('.dl-annex');
  await expect(annex).toContainText('별지 제34호의8서식');
  await annex.locator('summary').click();
  await expect(annex.getByRole('status')).toBeVisible();
  await expect(notes).toContainText('전입');
  fail = false;
  await annex.getByRole('button', { name: '다시 시도' }).click();
  const zoom = annex.getByRole('button', { name: '확대' });
  await expect(zoom).toBeEnabled();
  await zoom.click();
  const pane = annex.locator('.vs-sheets');
  expect(await pane.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
  await annex.getByRole('button', { name: '화면에 맞추기' }).click();
  expect(await pane.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThan(2);
});

test('a failed editable-form sheet can also be fetched again in place', async ({ page }) => {
  let requests = 0;
  await page.route('**/assets/forms/preview/F08-1.png*', (route) =>
    ++requests === 1 ? route.abort() : route.continue(),
  );
  await page.goto('/index.html?lang=ko#document-library');
  const dialog = page.locator('#documentLibrary');
  await dialog.getByRole('searchbox').fill('체류지 변경');
  await dialog.getByRole('button', { name: /체류지 변경 신고서류/ }).click();
  const blank = dialog.locator('.vs-blank');
  await blank.locator('summary').click();
  await blank.getByRole('button', { name: /다시 시도/ }).click();
  const img = blank.locator('.vs-sheets img').first();
  await expect.poll(() => img.evaluate((el) => el.naturalWidth)).toBeGreaterThan(0);
  expect(requests).toBe(2);
  await expect(dialog.locator('[data-dl-form]')).toHaveAttribute('href', /form=F08/);
});
