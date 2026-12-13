import { test, expect } from '@playwright/test';

const visit = (id, lang = 'en') => {
  const procedure = { e: 'extension', r: 'registration', c: 'change' }[id[0]];
  return '/immigration-checklists.html?procedure=' + procedure + '&scenario=' + id + '&lang=' + lang;
};
const row = (page, n) => page.locator('#baseline-docs-list .checklist-item').nth(n - 1);
const translation = (page, n) => row(page, n).locator('.ic-doc-translation');

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

test('translations distinguish the document, original, copy and audience without replacing the source', async ({
  page,
}) => {
  const glossary = [];
  page.on('request', (r) => {
    if (r.url().includes('document_terms/')) glossary.push(r.url().split('/').at(-1));
  });
  await page.goto(visit('r-0348'));
  await expect(translation(page, 2)).toHaveText('Original passport');
  await expect(row(page, 2).locator('bdi[lang=ko]')).toHaveText('여권 원본');
  await expect(translation(page, 6)).toHaveText('Passport · One copy');
  await expect(translation(page, 7)).toHaveText('Certificate of enrollment (research student)');
  await expect(row(page, 2).getByRole('checkbox')).toHaveAccessibleName(/Original passport.*여권 원본/);
  await row(page, 2).getByRole('checkbox').check();
  await row(page, 2).getByRole('button').click();
  await expect(page.locator('#documentLibrary .dl-rule')).toContainText('여권 원본');
  await page.keyboard.press('Escape');
  expect(glossary).toEqual(['en.json']);
  await page.selectOption('#lang-select', 'fr');
  await expect(translation(page, 2)).toHaveAttribute('lang', 'fr');
  await expect(translation(page, 2)).toHaveText('Original du passeport');
  await expect(row(page, 2).getByRole('checkbox')).toBeChecked();
  await page.selectOption('#lang-select', 'ko');
  await expect(row(page, 2).locator('.checklist-doc-name')).toHaveText('여권 원본');
  await expect(row(page, 2).getByRole('checkbox')).toBeChecked();
  expect(glossary).toEqual(['en.json', 'fr.json']);
  for (const [id, index, wording] of [
    ['c-0093', 7, 'Standard certificate of admission'],
    ['e-0611', 6, 'Certificate of enrollment'],
    ['e-0604', 11, 'Letter of guarantee · Original'],
    ['e-0625', 7, 'Business registration certificate · Copy'],
    ['c-0137', 6, 'Employment contract · Original and copy'],
    ['e-0595', 3, 'Residence card (ARC) · Bring it if registered'],
  ]) {
    await page.goto(visit(id));
    await expect(translation(page, index)).toHaveText(wording);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  }
});

test('one ambiguous passport line keeps its source and both terms, without assuming that a copy is enough', async ({
  page,
}) => {
  await page.goto(visit('c-0271'));
  const item = row(page, 3);
  await expect(item.locator('.checklist-doc-name')).toHaveText('여권·사본');
  await expect(item.locator('[data-library]')).toHaveAttribute('data-library', '');
  await item.getByRole('button').click();
  const sheet = page.locator('#documentLibrary');
  await expect(sheet.locator('.dl-title')).toHaveText('여권·사본');
  await expect(sheet.locator('.dl-list button')).toHaveCount(2);
  await expect(sheet.locator('.dl-source')).toContainText('여권·사본');
  await page.keyboard.press('Escape');
  await expect(item.getByRole('checkbox')).not.toBeChecked();
  expect(
    await page.evaluate(() =>
      ['여권 사본', '여권·사본', '여권(사본)', '여권, 사본'].map((s) => VisableDocuments.reference(s)),
    ),
  ).toEqual(['doc_passport_copy', '', 'doc_passport_copy', '']);
});

test('a stalled or unavailable translation cannot block checks or overwrite a later language', async ({
  page,
}) => {
  let release, started;
  const pending = new Promise((resolve) => {
    release = resolve;
  });
  const ready = new Promise((resolve) => {
    started = resolve;
  });
  await page.route('**/document_terms/es.json', async (r) => {
    started();
    await pending;
    await r.continue();
  });
  await page.route('**/document_terms/fr.json', (r) => r.abort());
  try {
    await page.goto(visit('e-0596', 'es'), { waitUntil: 'domcontentloaded' });
    await expect(row(page, 2).getByRole('checkbox')).toBeVisible();
    await ready;
    await row(page, 2).getByRole('checkbox').check();
    const failed = page.waitForEvent('requestfailed', (r) => r.url().includes('/document_terms/fr.json'));
    await page.selectOption('#lang-select', 'fr');
    await failed;
    await expect(row(page, 2).locator('.checklist-doc-name')).toHaveText('여권');
    await page.selectOption('#lang-select', 'vi');
    await expect(translation(page, 2)).toHaveText('Hộ chiếu');
    const done = page.waitForResponse('**/document_terms/es.json');
    release();
    await (await done).finished();
    await page.evaluate(() => window.VisableDocuments.labels('es'));
    await expect(translation(page, 2)).toHaveText('Hộ chiếu');
    await expect(row(page, 2).getByRole('checkbox')).toBeChecked();
    await expect(page.locator('#progress-fraction')).toContainText('1');
  } finally {
    release();
  }
});
