import { test, expect } from '@playwright/test';

test('the Korean-spouse shortcut opens the actual F-6-1 consular list and keeps the excluded route readable', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=ko');
  await page.locator('.mr-quick summary').click();
  const shortcut = page.locator('.quick a').filter({ hasText: '한국인 배우자 결혼비자 서류' });
  await expect(shortcut).toHaveAttribute('href', '#c-F-6.v.2');
  await shortcut.click();
  const source = page.locator('#s2');
  await expect(source.locator('h2')).toBeFocused();
  await expect(source.locator('.sec-body')).toContainText('국민의 배우자(F-6-1)');
  await expect(source.locator('.sec-body')).toContainText('제출 서류');
  await expect(source.locator('.mr-scope-note')).toHaveCount(0);
  await expect(page.locator('#s3 [data-scope=noConfirmation]')).toContainText('인정서 발급 제외');
  await expect(page.locator('#s3 .sec-body')).toContainText('발급 대상 아님');
  await expect(page.locator('#s3 h2')).not.toContainText('초청자');
});

test('the F-5 extension is not offered as preparation on a not-applicable source', async ({ page }) => {
  await page.goto('/manual.html?lang=en#c-F-5.s.extend');
  const view = page.locator('#s7');
  await expect(view.locator('[data-scope=none]')).toContainText('not applicable');
  await expect(view.locator('.sec-body')).toContainText('해당사항 없음');
  await expect(view.locator('a[href*="procedure=extension"]')).toHaveCount(0);
  await expect(page.locator('#s9 .mr-source-line a')).toHaveAttribute(
    'href',
    /procedure=registration&current=F-5/,
  );
  await page.locator('.mr-contents').click();
  await expect(page.locator('.toc a[data-i="7"] [data-scope=none]')).toBeVisible();
  const input = page.locator('#mr-q');
  await input.fill('F-5 extension');
  await input.press('Enter');
  await expect(page.locator('a.res').first()).toHaveAttribute('href', '#c-F-5.s.7');
  await expect(page.locator('a.res').first().locator('[data-scope=none]')).toContainText('not applicable');
  await expect(page.locator('.mr-status-hits a [data-scope=none]')).toBeVisible();
  await page.goto('/manual.html?from=prepare&return=compare&lang=en#c-F-5.s.extend');
  await expect(view.locator('.mr-source-line a')).toHaveAttribute('href', 'prepare.html?lang=en#compare');
  await expect(view.locator('[data-scope=none]')).toBeVisible();
});

test('task selection keeps access to the original while distinguishing a restriction from a blank section', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=ko');
  await page.locator('[data-task=change]').click();
  const restricted = page.locator('a.card[href^="#c-D-3.s."]');
  await expect(restricted.locator('[data-scope=restriction]')).toContainText('제한');
  await expect(page.locator('a.card[href^="#c-E-10.s."] [data-scope=none]')).toContainText('해당사항 없음');
  await expect(page.locator('a.card[href^="#c-D-2.s."] .go')).toHaveCount(1);
  await page.locator('.group[data-group=study] summary').click();
  await restricted.click();
  const current = page.locator('.sec:has(h2:focus)');
  await expect(current.locator('[data-scope=restriction]')).toBeVisible();
  await expect(current.locator('.sec-body')).toContainText('체류자격 변경 불가 원칙');
  await expect(current.locator('[data-scope=none]')).toHaveCount(0);
});

test('cues cannot be borrowed from an older edition and do not apply to individual conditions', async ({
  page,
}) => {
  await page.route('**/data/manual-reader/editorial.json', async (r) => {
    const response = await r.fetch();
    const data = await response.json();
    data.section_notes.v.date = '2026-10-19';
    await r.fulfill({ response, json: data });
  });
  await page.goto('/manual.html?lang=fr#c-F-6.v.cert');
  await expect(page.locator('#s3 .sec-body')).toContainText('발급 대상 아님');
  await expect(page.locator('#s3 .mr-scope-note')).toHaveCount(0);
  await page.goto('/manual.html?lang=fr#c-C-4.s.work');
  await expect(page.locator('#s2 .sec-body')).toContainText('근무처의 추가는 불가');
  await expect(page.locator('#s2 [data-scope]')).toHaveCount(0);
});
