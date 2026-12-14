// Correcting a search is optional. It must not summon a keyboard, jump past
// the choices or imply that the user holds a particular status.
import { test, expect } from '@playwright/test';

async function search(page, text, lang = 'ko') {
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/index.html?lang=' + lang);
  await expect(page.locator('#civicLanding')).toHaveAttribute('data-cs-hydrated', /rendered|reused/);
  const field = page.locator('#civicQuery');
  await field.fill(text);
  await field.press('Enter');
  const guide = page.locator('#statusGuidance[aria-busy="false"]');
  await expect(guide.locator('.sg-interp')).toBeVisible();
  return guide;
}

for (const [query, task] of [
  ['비자가 곧 끝나요', '체류기간 연장'],
  ['외국인등록증 잃어버렸어요', '외국인등록증 재발급'],
]) {
  test(
    query + ' · read the interpretation, open and close corrections without a keyboard',
    async ({ page }) => {
      const guide = await search(page, query);
      const strip = guide.locator('.sg-interp');
      await expect(strip).toHaveAttribute('data-sg-match', /^(NATURAL_HIGH|AMBIGUOUS)$/);
      await expect(strip.locator('.sg-interp-text')).toHaveText(task + ' 문의로 이해했어요');
      await expect(strip.locator('.sg-interp-code')).toHaveCount(0);
      const edit = strip.getByRole('button', { name: '수정', exact: true });
      await edit.click();
      await expect(strip.locator('[aria-expanded=true]')).toBeFocused();
      await expect(strip).toBeInViewport();
      await expect(guide.locator('#sgEditor')).toBeVisible();
      await expect(guide.locator('#sgEditedCode')).not.toBeFocused();
      await page.keyboard.press('Enter');
      await expect(edit).toBeFocused();
      await expect(edit).toHaveAttribute('aria-expanded', 'false');
      await expect(guide.locator('#sgEditor')).not.toBeVisible();
      await expect(strip.locator('.sg-interp-text')).toHaveText(task + ' 문의로 이해했어요');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(1);
    },
  );
}

test('correction keeps the original task, supports a task alone and waits for submission', async ({
  page,
}) => {
  const guide = await search(page, '외국인등록증 잃어버렸어요');
  const edit = guide.locator('[data-sg-action=edit]');
  await edit.focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  const task = guide.getByLabel('찾는 업무', { exact: true });
  await expect(task).toBeFocused();
  await expect(task).toHaveValue('card_reissue');
  const submit = guide.getByRole('button', { name: '안내 보기', exact: true });
  await expect(submit).toBeInViewport();
  expect(
    await submit.evaluate((e) => getComputedStyle(e).color !== getComputedStyle(e).backgroundColor),
  ).toBe(true);
  await task.selectOption('residence_report');
  await expect(guide.locator('.sg-interp-text')).toContainText('외국인등록증 재발급');
  await submit.click();
  await expect(guide.locator('.sg-interp')).toHaveAttribute('data-sg-match', 'CONFIRMED');
  await expect(guide.locator('.sg-interp-proc')).toHaveText('체류지 변경 신고');
  await expect(guide.locator('.sg-interp-code')).toHaveCount(0);
  await expect(guide.locator('#sgEditor')).not.toBeVisible();
});

test('one submit for task and code, invalid input stays local through a language switch', async ({
  page,
}) => {
  const guide = await search(page, 'D-2');
  await guide.locator('[data-sg-action=edit]').click();
  const form = guide.locator('form#sgEditor');
  const task = form.locator('select');
  await expect(task).toHaveValue('');
  await form.locator('button').click();
  await expect(form.getByRole('alert')).toContainText('업무를 선택');
  await expect(task).toHaveAttribute('aria-invalid', 'true');
  await task.selectOption('extension');
  await expect(form.getByRole('alert')).toHaveCount(0);
  const code = form.locator('input');
  await code.fill('D-2-99');
  await code.press('Enter');
  await expect(code).toHaveAttribute('aria-invalid', 'true');
  await expect(guide.locator('.sg-interp-proc')).toHaveCount(0);
  await expect(guide.locator('.sg-docs,.sg-fee')).toHaveCount(0);
  await page.locator('[data-cs-lang-open]:visible').first().click();
  await page.locator('#csLangDialog [data-action="apply-language"][data-lang="en"]').click();
  await expect(form).toHaveAttribute('lang', 'en');
  await expect(task).toHaveValue('extension');
  await expect(task).toHaveAccessibleName('What do you need to do?');
  await expect(code).toHaveValue('D-2-99');
  await expect(code).toHaveAccessibleName('Status code (optional)');
  await expect(code).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByRole('alert')).toHaveText(
    await page.evaluate(() => window.tx('statusCheckInvalid')),
  );
  expect(
    await page.evaluate(() => JSON.stringify([location.href, history.state, sessionStorage, localStorage])),
  ).not.toContain('D-2-99');
  await code.fill('F-1-13');
  await expect(form.getByRole('alert')).toHaveCount(0);
  await code.press('Enter');
  await expect(guide.locator('.sg-interp-code')).toHaveText('F-1-13');
  await expect(guide.locator('.sg-interp-proc')).toContainText(/extension/i);
  await expect(guide.locator('#sgAnswerTitle')).toContainText('F-1-13');
  expect(page.url()).not.toContain('F-1-13');
  await page.reload();
  await expect(guide.locator('.sg-interp-code')).toHaveText('F-1-13');
  await expect(guide.locator('.sg-interp-proc')).toContainText(/extension/i);
});

test('dark native controls and transient success feedback stay readable while editing', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('paradiso:brightness', 'dark'));
  const guide = await search(page, '이사했어요');
  await expect(page.locator('body')).toHaveAttribute('data-theme', 'dark');
  await expect(guide.locator('#sgMatches select')).toHaveCSS('color-scheme', 'dark');
  await guide.locator('[data-sg-action=edit]').click();
  await expect(guide.locator('#sgEditedTask')).toHaveCSS('color-scheme', 'dark');
  const toast = page.locator('.toast-success.show');
  await page.evaluate(() => window.applyLanguage('ar'));
  await expect(toast).toBeVisible();
  expect(
    await toast.evaluate((el) => {
      const { color, backgroundColor } = getComputedStyle(el);
      const luminance = (value) => {
        const [r, g, b] = value
          .match(/\d+/g)
          .map((n) => Number(n) / 255)
          .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const a = luminance(color),
        b = luminance(backgroundColor);
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }),
  ).toBeGreaterThanOrEqual(4.5);
  await page.keyboard.press('Tab');
  await expect(toast).toHaveCount(0);
  await page.evaluate(() => window.applyLanguage('ko'));
  await expect(toast).toBeVisible();
  await guide.locator('#sgEditedCode').click();
  await expect(toast).toHaveCount(0);
  await page.evaluate(() => window.showToast('Check', 'warning'));
  await page.keyboard.press('Tab');
  await expect(page.locator('.toast-warning.show')).toHaveText('Check');
});

test('Back after correcting a filtered result restores the original reading and filter', async ({ page }) => {
  const guide = await search(page, '이사했어요');
  const filter = guide.locator('#sgMatches select');
  await filter.selectOption('tool');
  await guide.locator('[data-sg-action=edit]').click();
  await guide.locator('#sgEditedTask').selectOption('card_reissue');
  await guide.locator('#sgEditor button').click();
  await expect(guide.locator('.sg-interp-proc')).toHaveText('외국인등록증 재발급');
  await page.goBack();
  await expect(filter).toHaveValue('tool');
  await expect(guide.locator('.sg-interp-text')).toHaveText('체류지 변경 신고 문의로 이해했어요');
  await expect(guide.locator('form#sgEditor')).toHaveCount(0);
  await expect(page.locator('#q')).toHaveValue('이사했어요');
  await page.goForward();
  await expect(guide.locator('.sg-interp-proc')).toHaveText('외국인등록증 재발급');
  await guide.locator('[data-sg-action=back]').first().click();
  await expect(filter).toHaveValue('tool');
});

test('Back after switching code restores the documents in their own reading context', async ({ page }) => {
  const guide = await search(page, 'D-2 연장');
  const documents = guide.locator('#sgMatches [data-result=docs]');
  await documents.click();
  await expect(guide.locator('#sgDocsTitle')).toBeFocused();
  await guide.locator('[data-sg-action=edit]').click();
  await guide.locator('#sgEditedCode').fill('F-1-13');
  await guide.locator('#sgEditor button').click();
  await expect(guide.locator('.sg-interp-code')).toHaveText('F-1-13');
  await expect(guide.locator('.sr-return')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.stringify([location.href, history.state]))).not.toContain('F-1-13');
  await guide.locator('[data-sg-action=back]').first().click();
  await expect(guide.locator('.sg-interp-code')).toHaveText('D-2');
  await expect(guide.locator('#sgDocsTitle')).toBeFocused();
  await guide.locator('.sr-return').click();
  await expect(documents).toBeFocused();
});

test('Back after successive corrections still works when tab writes are denied', async ({ page }) => {
  await page.addInitScript(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (...args) {
      if (this === sessionStorage) throw new DOMException('Storage unavailable', 'QuotaExceededError');
      return set.apply(this, args);
    };
  });
  const guide = await search(page, '비자가 곧 끝나요');
  for (const code of ['D-2', 'F-1-13']) {
    await guide.locator('[data-sg-action=edit]').click();
    await guide.locator('#sgEditedCode').fill(code);
    await guide.locator('#sgEditor button').click();
    await expect(guide.locator('.sg-interp-code')).toHaveText(code);
    expect(
      await page.evaluate(() => JSON.stringify([location.href, history.state, localStorage, sessionStorage])),
    ).not.toContain(code);
  }
  await page.goBack();
  await expect(guide.locator('.sg-interp-code')).toHaveText('D-2');
  await page.goBack();
  await expect(guide.locator('.sg-interp-text')).toHaveText('체류기간 연장 문의로 이해했어요');
  await expect(guide.locator('.sg-interp-code')).toHaveCount(0);
  await page.goForward();
  await expect(guide.locator('.sg-interp-code')).toHaveText('D-2');
  await page.goForward();
  await expect(guide.locator('.sg-interp-code')).toHaveText('F-1-13');
});
