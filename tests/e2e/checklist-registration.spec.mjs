import { test, expect } from '@playwright/test';

const checklist = (id, lang = 'en') =>
  '/immigration-checklists.html?procedure=registration&scenario=' + id + '&lang=' + lang;

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort());
  await page.route('https://**', (r) => r.abort());
});

test('voluntary registration is excluded from the general biometric provision, without a decision based on a code', async ({
  page,
}) => {
  for (const id of ['r-0337', 'r-0338', 'r-0339', 'r-0340']) {
    await page.goto(checklist(id));
    await expect(page.locator('#summary-exception')).toContainText('whether it applies', { timeout: 3000 });
    const note = page.locator('#application-docs-content');
    await expect(note).toContainText('Voluntary registration under Article 31(2)');
    await expect(note).not.toContainText('mandatory regardless');
    await expect(note.locator('a')).toHaveCount(3);
    await expect(note.locator('a').first()).toHaveAttribute('href', /법령\/출입국관리법\/제31조$/);
    await expect(page.locator('#baseline-docs-list input').first()).toBeVisible();
    await expect(page.locator('#ic-raw')).toContainText('외국인등록 면제대상');
  }
});

test('ordinary registration and the overseas Korean report keep different scopes', async ({ page }) => {
  await page.goto(checklist('r-0350', 'ko'));
  await expect(page.locator('#summary-exception')).toBeHidden();
  const note = page.locator('#application-docs-content');
  await expect(note).toContainText('외국인등록 의무가 있는 17세 이상', { timeout: 3000 });
  await expect(note).toContainText('17세 미만');
  await page.goto(checklist('r-0495', 'ko'));
  await expect(note).toContainText('재외동포법 제6조');
  await expect(note).not.toContainText('17세 미만');
  await expect(note.locator('a')).toHaveCount(1);
  await expect(note.locator('a')).toHaveAttribute('href', /법령\/출입국관리법\/제38조$/);
  await expect(note.locator('a')).toHaveAttribute('rel', 'noopener noreferrer');
});
