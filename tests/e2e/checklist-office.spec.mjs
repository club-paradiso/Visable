import { test, expect } from '@playwright/test';
const route = '/immigration-checklists.html?procedure=extension&scenario=e-0666';
const picker = '#checklist-office-select';
test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

test('a branch is distinct from its parent, with bilingual names and localised fallback on language change', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto(route + '&lang=de');
  const first = page.locator('#baseline-docs-list input').first();
  await first.check();
  await page.locator('#ic-office').press('Enter');
  await expect(page.locator(picker)).toBeFocused();
  const note = page.locator('#office-docs-content');
  await expect(page.locator(picker + ' option')).toHaveCount(27);
  await page.selectOption(picker, 'chuncheon-sokcho');
  await expect(page.locator(picker + ' option:checked')).toHaveText('Sokcho · Außenstelle (Chuncheon)');
  await expect(note.locator('[lang=ko]')).toHaveText('춘천출입국·외국인사무소 속초출장소');
  await expect(note.locator('[lang=en]')).toHaveText('Chuncheon Immigration Office — Sokcho Branch');
  await expect(note.locator('p')).toContainText('keine bestätigten Abweichungen');
  await expect(page.locator('#office-status-badge')).toHaveText('Landesweite Hinweise');
  await expect(page.locator('#ic-office')).toContainText('Sokcho');
  await expect(page.locator('#office')).toHaveValue('chuncheon-sokcho');
  await page.selectOption('#lang-select', 'ar');
  await expect(page.locator(picker)).toHaveValue('chuncheon-sokcho');
  await expect(page.locator(picker + ' option:checked')).toContainText('فرع');
  await expect(note.locator('p')).toContainText('وثائق إضافية');
  await expect(page.locator('#office-status-badge')).toHaveText('إرشادات عامة لكوريا');
  await expect(first).toBeChecked();
  await expect(page).not.toHaveURL(/sokcho|office/);
  await expect(note.locator('a').first()).toHaveAttribute('href', 'index.html?lang=ar#prepare-office');
  await expect(note.locator('a').last()).toHaveAttribute('href', 'tel:1345');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await note.locator('a').first().click();
  await expect(page).toHaveURL(/index\.html\?lang=ar#prepare-office$/);
  await expect(page.locator('#jurArea')).toBeVisible();
  await page.goBack();
  await expect(first).toBeChecked();
});

test('local notes are evidence-scoped, limited to one office and never overwrite national documents', async ({
  page,
}) => {
  const record = {
    procedure: 'extension',
    item_id: 'e-0666',
    office_id: 'chuncheon',
    review_state: 'OFFICIAL_LOCAL_GUIDANCE',
    editor_note: 'PRIVATE_REVIEW_COMMENT',
    evidence: [{ type: 'office_notice', url: 'https://www.immigration.go.kr/' }],
  };
  const fixture = (id, change = {}) => ({ ...record, id, changes: { note_text: id }, ...change });
  const practice = (count) => ({
    review_state: 'VERIFIED_LOCAL_PRACTICE',
    evidence: [{ type: 'corroborated_reports', count }],
  });
  const link = (url) => ({ evidence: [{ type: 'office_notice', url }] });
  const overrides = [
    fixture('TEST_NOTICE', { evidence: [null, ...record.evidence] }),
    fixture('TEST_PRACTICE', practice(2)),
    fixture('REJECT_DRAFT', { review_state: 'DRAFT' }),
    fixture('REJECT_PENDING', { review_state: 'UNDER_REVIEW' }),
    fixture('REJECT_STATUS', { review_state: 'CONFLICTING_REPORTS' }),
    fixture('REJECT_OTHER', { procedure: 'registration' }),
    fixture('REJECT_EMPTY', { evidence: [] }),
    fixture('REJECT_EXPIRED', { expires_on: '2000-01-01' }),
    fixture('REJECT_DATE', { expires_on: '2099-02-30' }),
    fixture('REJECT_SINGLE', practice(1)),
    fixture('REJECT_FRACTION', practice(2.5)),
    fixture('REJECT_ORIGIN', link('https://example.invalid/')),
    fixture('REJECT_SCHEME', link('http://www.immigration.go.kr/')),
    fixture('REJECT_SYNTAX', link('not a link')),
    null,
  ];
  await page.route('**/data/immigration-checklists/local-overrides.json', (r) =>
    r.fulfill({ json: { overrides } }),
  );
  await page.goto(route + '&lang=en');
  const master = page.locator('#baseline-docs-list');
  await expect(master.locator('input').first()).toBeVisible();
  const national = await master.innerText();
  await page.selectOption(picker, 'chuncheon');
  const note = page.locator('#office-docs-content');
  await expect(note).toContainText('TEST_NOTICE');
  await expect(note).toContainText('TEST_PRACTICE');
  await expect(note).not.toContainText('REJECT');
  await expect(note).not.toContainText('PRIVATE_REVIEW');
  const source = note.locator('a.evidence');
  await expect(source).toHaveCount(1);
  await expect(source).toHaveAttribute('href', 'https://www.immigration.go.kr/');
  await expect(source).toHaveAttribute('rel', /noreferrer/);
  await expect(note.locator('.office-specific')).toHaveCount(2);
  expect(await master.innerText()).toBe(national);
  await page.selectOption(picker, 'chuncheon-sokcho');
  await expect(note.locator('.office-specific')).toHaveCount(0);
  await expect(note).toContainText('no verified differences');
  await expect(note).not.toContainText('TEST_');
  await expect(note).toContainText('may ask for additional documents');
  expect(await master.innerText()).toBe(national);
});
