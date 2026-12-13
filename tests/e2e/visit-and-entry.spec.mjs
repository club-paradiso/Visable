import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

test('short stay uses local names, keeps input across languages and drops stale results on edit', async ({
  page,
}) => {
  await page.goto('/index.html?lang=fr#short-stay');
  const form = page.locator('[data-ssc-form]');
  const days = form.locator('[name=stayDays]');
  const country = form.locator('[name=country]');
  const submit = form.locator('[type=submit]');
  const result = page.locator('[data-ssc-result]');
  await country.fill('Japon');
  await days.fill('8');
  await form.locator('[name=age]').selectOption('18_to_64');
  await submit.click();
  await expect(result.locator('.ssc-verdict')).toContainText('일본');
  await expect(result.locator(':scope > .ssc-badges .ssc-badge-refresh')).toBeVisible();
  await expect(result.locator(':scope > .ssc-badges')).toContainText('2026-10-01');
  await expect(result.locator('.ssc-confirm')).toBeVisible();
  await expect(result.locator('.ssc-must')).toBeVisible();
  await page.evaluate(() => window.applyLanguage('en'));
  await expect(country).toHaveValue('Japan');
  await expect(days).toHaveValue('8');
  await expect(form.locator('[name=age]')).toHaveValue('18_to_64');
  await expect(result.locator('.ssc-verdict')).toBeVisible();
  await form.locator('[name=destination]').selectOption('jeju_only');
  await expect(result).toBeHidden();
  await country.fill('Vietnam');
  await submit.click();
  await expect(result.locator('.ssc-route')).toContainText('B-2-2');
  await expect(result.locator('.ssc-must')).toContainText('제주');
  await form.locator('[name=destination]').selectOption('jeju_then_mainland');
  await submit.click();
  await expect(result.locator('.ssc-route')).toBeVisible();
  await expect(result.locator('.ssc-route')).not.toContainText('B-2-2');
  await country.fill('unknown country not listed');
  await expect(result).toBeHidden();
  await submit.click();
  await expect(country).toHaveAttribute('aria-invalid', 'true');
  await expect(result.locator('.ssc-verdict')).toHaveCount(0);
  expect(
    await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage])),
  ).not.toMatch(/Vietnam|Japon|18_to_64|jeju_only/);
});

test('short stay validates duration before lookup and rejects responses after edits', async ({ page }) => {
  let unblock;
  const waitForRelease = new Promise((resolve) => {
    unblock = resolve;
  });
  await page.route('**/data/short-stay/rules.json', async (route) => {
    await waitForRelease;
    await route.continue();
  });
  await page.goto('/index.html#short-stay');
  const form = page.locator('[data-ssc-form]');
  const days = form.locator('[name=stayDays]');
  const country = form.locator('[name=country]');
  await country.fill('일본');
  for (const value of ['-1', '0', '1.5', '366']) {
    await days.fill(value);
    await form.locator('[type=submit]').click();
    await expect(days).toHaveAttribute('aria-invalid', 'true');
    await expect(days).toBeFocused();
    await expect(form.locator('#ssc-problem')).toBeVisible();
  }
  await days.fill('5');
  await form.locator('[type=submit]').click();
  await expect(page.locator('[data-ssc-result]')).toHaveAttribute('aria-busy', 'true');
  await form.locator('[name=purpose]').selectOption('work_or_profit');
  unblock();
  await expect(page.locator('[data-ssc-badges] .ssc-badge-date')).toBeVisible();
  await expect(page.locator('[data-ssc-result]')).toBeHidden();
  await form.locator('[type=submit]').click();
  await expect(page.locator('.ssc-verdict')).toBeVisible();
  await expect(page.locator('.ssc-verdict-go')).toHaveCount(0);
});

test('short stay keeps official checks and a retry available on missing data', async ({ page }) => {
  const offline = (route) => route.fulfill({ status: 503 });
  await page.route('**/data/short-stay/rules.json', offline);
  await page.goto('/index.html#short-stay');
  const form = page.locator('[data-ssc-form]');
  await form.locator('[name=country]').fill('JP');
  await form.locator('[type=submit]').click();
  const result = page.locator('[data-ssc-result]');
  await expect(result.locator('.ssc-error')).toBeVisible();
  await expect(result.locator('a[href*="visa.go.kr"]').first()).toBeVisible();
  await expect(result.locator('.ssc-verdict')).toHaveCount(0);
  await page.unroute('**/data/short-stay/rules.json', offline);
  await result.locator('button').click();
  await expect(result.locator('.ssc-verdict')).toBeVisible();
  await form.locator('[type=reset]').click();
  await expect(form.locator('[name=country]')).toHaveValue('');
  await expect(result).toBeHidden();
});

test('visit guide saves only checked steps after opt-in and restores keyboard focus after zoom', async ({
  page,
}) => {
  const key = 'paradiso_hikorea_steps_done';
  await page.goto('/index.html#prepare-visit');
  await page.locator('#prhtab-reservation').click();
  const step = page.locator('[data-prh-step=rs1]');
  const keep = page.locator('[data-prh-keep]');
  const shot = page.locator('.prh-shot-open').first();
  await shot.press('Enter');
  const dialog = page.locator('.prh-lightbox');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.prh-lightbox-close')).toBeFocused();
  await dialog.locator('[aria-pressed]').press('Enter');
  await expect(dialog.locator('.prh-image-pane')).toHaveClass(/magnified/);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(shot).toBeFocused();
  await step.click();
  await expect(step).toHaveAttribute('aria-pressed', 'true');
  expect(
    await page.evaluate((key) => [JSON.parse(sessionStorage.getItem(key)), localStorage.getItem(key)], key),
  ).toEqual([{ rs1: true }, null]);
  await keep.check();
  expect(
    await page.evaluate((key) => [sessionStorage.getItem(key), JSON.parse(localStorage.getItem(key))], key),
  ).toEqual([null, { rs1: true }]);
  await page.reload();
  await page.locator('#prhtab-reservation').click();
  await expect(keep).toBeChecked();
  await expect(step).toHaveAttribute('aria-pressed', 'true');
  page.once('dialog', (dialog) => dialog.accept());
  await keep.uncheck();
  await expect(keep).not.toBeChecked();
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBeNull();
  await page.locator('#prhtab-manage').click();
  await page.locator('.prh-next-visit a').click();
  await expect(page.locator('#stay-kind')).toHaveValue('appointment');
  const form = page.locator('.stay-form');
  await expect(form.locator('[type=date]')).toHaveValue('');
  await form.locator('[type=date]').fill('2027-02-20');
  await form.locator('[type=submit]').click();
  await expect(page.locator('#stay-content')).toContainText('2027-02-20');
  await expect(page).not.toHaveURL(/2027/);
});

test('visit guide clears temporary credentials and recovers from an invalid status without sending data', async ({
  page,
}) => {
  await page.goto('/index.html#prepare-visit');
  await page.locator('[data-prh-tab=signup]').first().click();
  await page.locator('.prh-account-disclosure>summary').click();
  const id = 'SAMPLEtemporaryID';
  await page.locator('#prhAccountId').fill(id);
  await page.locator('button[data-prh-action=generate-password]').click();
  await expect(page.locator('#prhGeneratedPassword')).toBeVisible();
  expect(
    await page.evaluate(() =>
      [location.href, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].every(
        (v) =>
          !v.includes(document.getElementById('prhGeneratedPassword').value) &&
          !v.includes(document.getElementById('prhAccountId').value),
      ),
    ),
  ).toBeTruthy();
  await page.locator('[data-action=close-hikorea-guide]').click();
  await expect(page.locator('#prhGeneratedPassword,#prhAccountId')).toHaveCount(0);
  await page.goto('/index.html?lang=en#prepare-visit');
  const helper = page.locator('#hikoreaGuideBody');
  await helper.locator('[data-prh-action=start-finder]').click();
  for (const value of ['registration', 'unsure', 'in_korea'])
    await helper.locator('[data-prh-value=' + value + ']').click();
  const code = helper.locator('#prhCode');
  await code.fill('Z-9-9');
  await code.press('Enter');
  await expect(code).toHaveAttribute('aria-invalid', 'true');
  await expect(helper.locator('#prhCodeError')).toBeVisible();
  await code.fill('d-2-1');
  await page.evaluate(() => window.applyLanguage('ko'));
  await expect(code).toHaveValue(/d-2-1/i);
  await code.press('Enter');
  await expect(helper.locator('.prh-result-purpose')).toContainText('외국인등록');
  expect(
    await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage])),
  ).not.toContain(id);
});
