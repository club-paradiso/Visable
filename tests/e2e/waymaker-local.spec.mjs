// UI-only discovery. Never request an answer, change storage or spend quota.
import { test, expect } from '@playwright/test';

const seen = new WeakMap();
test.beforeEach(async ({ page }) => {
  const calls = [];
  seen.set(page, calls);
  page.on('pageerror', (err) => calls.push(err.message));
  page.on('request', (r) => {
    if (/\/api\/ask\b|WM_PRIVATE|PRIVATE_TOKEN/i.test(r.url() + ' ' + r.postData())) calls.push(r.url());
  });
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
test.afterEach(async ({ page }) => {
  expect(seen.get(page)).toEqual([]);
});
async function setup(page, locale = 'ko') {
  await page.goto('/ai.html?lang=' + locale);
  await expect(page.locator('.wm-situations')).toBeVisible();
  return {
    input: page.locator('#aiQ'),
    local: page.locator('#wmLocal'),
    toggle: page.locator('#wmLocal summary'),
  };
}
const fits = async (page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);

test('use a draft to find a checklist before consent. Discard the previous route on edit', async ({
  page,
}) => {
  const { input, local, toggle } = await setup(page);
  const draft = '한국에 더 오래 머물고 싶어요. WM_PRIVATE';
  const original = await page.evaluate(() => localStorage.getItem('paradiso_ai_quota'));
  await expect(local).toBeHidden();
  await input.fill(draft);
  await expect(toggle).toContainText('전송');
  await toggle.click();
  await expect(local.locator('.wm-local-note')).toContainText('이 기기');
  await expect(local.locator('.wm-suggestions p')).toHaveText('지금과 같은 일을 하며 더 머무르나요?');
  await expect(page.locator('.wm-situations')).toBeHidden();
  await local.locator('[data-wm-route=extension]').click();
  await expect(input).toHaveValue(draft);
  await expect(page.locator('.answer-card,#consentModal.active')).toHaveCount(0);
  await expect(local.locator('a[href*="prepare.html"]')).toContainText('체류기간 연장');
  await expect(local.locator('a[href="tel:1345"]')).toBeVisible();
  await input.fill('외국인등록증을 잃어버렸어요 WM_PRIVATE');
  await expect(local).not.toHaveAttribute('open', /.*/);
  await expect(local.locator('a')).toHaveCount(0);
  await toggle.click();
  const go = local.locator('a[href^="prepare.html"]');
  await expect(go).toHaveText(/외국인등록증 재발급/);
  await expect(go).toHaveAttribute('href', 'prepare.html?lang=ko');
  await fits(page);
  await go.click();
  await expect(page.locator('#checklist [id="check-card_reissue.app_form_34"]')).toHaveCount(1);
  expect(await page.evaluate(() => localStorage.getItem('paradiso_ai_quota'))).toEqual(original);
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state, location.href])),
  ).not.toContain('WM_PRIVATE');
});

test('a choice made in this draft is not asked again. Escape, editing and private input invalidate local options', async ({
  page,
}) => {
  const { input, local, toggle } = await setup(page);
  await page.locator('[data-wm-choice=work]').click();
  await page.locator('[data-wm-choice=abroad]').click();
  const draft = await input.inputValue();
  await toggle.press('Enter');
  await expect(local.locator('.wm-suggestions p')).toHaveText(/입국 전에/);
  await expect(local.locator('[data-wm-route=here]')).toHaveCount(0);
  await expect(local.locator('a[href*="nav=1"]')).toHaveCount(1);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  await expect(toggle).toBeFocused();
  await expect(local.locator('a')).toHaveCount(0);
  await expect(input).toHaveValue(draft);
  await input.fill('한국에서 일하고 싶어요.');
  await toggle.click();
  await expect(local.locator('[data-wm-route=abroad]')).toBeVisible();
  await input.fill('개인정보 확인 PRIVATE_TOKEN@example.invalid');
  await expect(local).toBeHidden();
  await expect(local.locator('a,button')).toHaveCount(0);
  await input.fill('x'.repeat(501));
  await expect(local).toBeHidden();
  await input.fill('주소 변경');
  await toggle.click();
  await expect(local.locator('a[href^="prepare.html"]')).toContainText('체류지 변경');
  await input.fill('');
  await expect(local).toBeHidden();
  await expect(page.locator('.wm-situations')).toBeVisible();
  await fits(page);
});
