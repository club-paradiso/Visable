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
  test(query + ' · read the interpretation, open and close corrections without a keyboard', async ({ page }) => {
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
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  });
}
