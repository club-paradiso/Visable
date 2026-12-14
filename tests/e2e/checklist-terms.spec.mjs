import { test, expect } from '@playwright/test';
const visit = (page, scenario, lang = 'en') =>
  page.goto(
    `/immigration-checklists.html?procedure=${scenario[0] === 'e' ? 'extension' : 'change'}&scenario=${scenario}&lang=${lang}`,
  );
const field = (page, n) => page.locator('#baseline-docs-list .checklist-item').nth(n - 1);

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.setViewportSize({ width: 320, height: 568 });
});

test('a compound line stays one choice and its complete source remains open when following related terms', async ({
  page,
}) => {
  await visit(page, 'c-0146');
  const row = field(page, 7);
  const label = '학위 원본·사본 또는 경력';
  await expect(row).toContainText(label);
  const checkbox = row.getByRole('checkbox');
  await expect(checkbox).toHaveCount(1);
  await checkbox.check();
  const button = row.getByRole('button');
  await expect(button).toHaveAttribute('data-library', '');
  await button.click();
  const sheet = page.locator('#documentLibrary');
  const terms = sheet.locator('.dl-list button');
  await expect(terms).toHaveCount(2);
  await expect(terms.first()).toContainText('Degree certificate');
  await expect(terms.last()).toContainText('Certificate of work experience');
  await expect(sheet.locator('.dl-source')).toHaveAttribute('open', /.*/);
  await expect(sheet.locator('.dl-source')).toContainText(label);
  await terms.last().click();
  await expect(sheet.locator('.dl-title')).toHaveText('Certificate of work experience');
  await expect(sheet.locator('.dl-rule,[data-dl-form]')).toHaveCount(0);
  await sheet.locator('header button').first().click();
  await expect(terms.last()).toBeFocused();
  await expect(sheet.locator('.dl-source')).toHaveAttribute('open', /.*/);
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
  await expect(checkbox).toBeChecked();
  await expect(page.locator('#baseline-docs-list input:checked')).toHaveCount(1);
});

test('specific contract wording retains copy instructions and regional and wage evidence stay in context', async ({
  page,
}) => {
  for (const [id, n, key, translation] of [
    ['e-0654', 7, 'doc_emp_contract', 'Employment contract · Original and copy'],
    ['e-0660', 7, 'doc_emp_contract', 'Employment contract · Copy'],
    ['c-0142', 6, 'doc_emp_contract', 'Employment contract · Copy'],
    ['c-0256', 5, 'doc_labor_complaint', 'Copy of complaint to the labor office'],
    ['e-0819', 1, 'doc_local_recommendation', 'Recommendation from a local government'],
  ]) {
    await visit(page, id);
    const row = field(page, n);
    await expect(row.locator('.ic-doc-translation')).toHaveText(translation);
    const open = row.getByRole('button');
    await expect(open).toHaveAttribute('data-library', key);
    const raw = await row.locator('bdi[lang=ko]').textContent();
    await open.click();
    await expect(page.locator('#documentLibrary .dl-rule')).toContainText(raw);
    await expect(page.locator('#documentLibrary [data-dl-form]')).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  expect(
    await page.evaluate(() =>
      ['노동관서 진정서 사본', '지자체 추천서'].map((x) => VisableDocuments.reference(x, 'D-2')),
    ),
  ).toEqual(['', '']);
});

test('losing the optional reading list leaves the exact printed requirement and source controls', async ({
  page,
}) => {
  await page.route('**/checklist-terms.js*', (r) => r.abort());
  await visit(page, 'c-0146', 'ko');
  const row = field(page, 7);
  await row.getByRole('button').click();
  await expect(page.locator('#documentLibrary .dl-list button')).toHaveCount(0);
  await expect(page.locator('#documentLibrary .dl-source')).toHaveAttribute('open', /.*/);
  await expect(page.locator('#documentLibrary .dl-source')).toContainText('학위 원본·사본 또는 경력');
});
