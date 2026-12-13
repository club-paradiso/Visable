import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

for (const [language, query, prompt] of [
  ['ko', '여권 만료', '새 여권을 받으셨나요?'],
  ['en', 'renew my passport', 'Have you received your new passport?'],
  ['vi', 'hộ chiếu hết hạn', 'Bạn đã nhận hộ chiếu mới chưa?'],
  ['ru', 'замена паспорта', 'Уже получили новый паспорт?'],
]) {
  test(
    language + ' · renewal asks first, then scopes the deadline to registered foreigners',
    async ({ page }) => {
      await page.goto('/index.html?lang=' + language);
      await expect(page.locator('html')).toHaveAttribute('lang', language);
      const input = page.locator('#civicQuery');
      await input.fill(query);
      const first = page.locator('#civicSuggest [role=option]').first();
      await expect(first).toHaveAttribute('data-match', 'passport');
      await expect(first).toContainText(prompt);
      await first.click();
      const choice = page.locator('.sg-passport');
      await expect(choice.locator('h2')).toHaveText(prompt);
      await expect(choice.locator('.sg-passport-rule')).toContainText('31');
      await expect(choice.locator('.sg-passport-rule')).toContainText('35');
      await expect(choice.locator('.sg-passport-rule')).toContainText('15');
      await expect(choice.locator('a[href^="https://www.law.go.kr/"]')).toHaveCount(2);
      await expect(choice.locator('#sgCodeInput')).toHaveCount(0);
      await choice.locator('[data-sg-action=search]').click();
      const report = page.locator('.sg-common');
      await expect(report.locator('.sg-passport-rule')).toHaveAttribute('lang', language);
      await expect(report.locator('h2')).toHaveText(
        language === 'ko' ? '등록사항 변경신고' : 'Registration-information report',
      );
      const more = report.locator('.sg-basis');
      await more.locator('summary').click();
      await expect(more.locator('.sg-summary')).toBeVisible();
      await expect(more.locator('.sg-summary')).toContainText('15');
      await page.goBack();
      await expect(choice.locator('h2')).toHaveText(prompt);
      await expect(page.locator('#q')).toHaveValue(query);
      await choice.locator('[data-library=doc_passport]').click();
      await expect(page.locator('#documentLibrary .dl-title')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(choice.locator('[data-library=doc_passport]')).toBeFocused();
    },
  );
}

test('passport photo opens the appropriate reference without a change deadline', async ({ page }) => {
  await page.goto('/index.html?lang=ko');
  await page.fill('#civicQuery', '여권 사진');
  await page.press('#civicQuery', 'Enter');
  const choice = page.locator('.sg-passport');
  await expect(choice.locator('h2')).toContainText('어떤 사진');
  await expect(choice).not.toContainText('15일');
  await expect(choice.locator('[data-sg-action=search]')).toHaveCount(0);
  await choice.locator('[data-library=doc_photo]').click();
  await expect(page.locator('#documentLibrary .dl-title')).toContainText('사진');
  await page.keyboard.press('Escape');
  await expect(choice.locator('[data-library=doc_photo]')).toBeFocused();
});
