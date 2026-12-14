import { test, expect } from '@playwright/test';

test('changing tasks preserves disclosures and back reaches the same focused chapter link', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=en');
  const list = page.locator('.mu-register');
  await list.locator(':scope > summary').click();
  await list.locator('.mu-lines summary').first().click();
  await page.locator('.mr-quick summary').click();
  const task = page.locator('[data-task=extend]');
  await task.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const top = (el) => el.getBoundingClientRect().top;
  // WebKit may scroll a link again while bringing it into view for a tap.
  // Measure the actual activation point, including that native adjustment.
  const capture = (el) =>
    el.addEventListener(
      'click',
      () => {
        window.activationY = el.getBoundingClientRect().top;
      },
      { once: true, capture: true },
    );
  await task.evaluate(capture);
  await task.click();
  const start = await page.evaluate(() => window.activationY);
  await expect(task).toHaveAttribute('aria-pressed', 'true');
  expect(Math.abs((await task.evaluate(top)) - start)).toBeLessThanOrEqual(2);
  await expect(list.locator('.mu-lines ul').first()).toBeVisible();
  await expect(page.locator('.quick a').first()).toBeVisible();
  const group = page.locator('details.group[data-group=study]');
  await group.locator('summary').click();
  const status = group.locator('a.card[href="#c-D-2.s.8"]');
  await status.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await status.evaluate(capture);
  await status.click();
  const y = await page.evaluate(() => window.activationY);
  await expect(page.locator('#s8 h2')).toBeFocused();
  await page.goBack();
  await expect(status).toBeFocused();
  expect(Math.abs((await status.evaluate(top)) - y)).toBeLessThanOrEqual(2);
  await expect(task).toHaveAttribute('aria-pressed', 'true');
  await expect(list.locator('.mu-lines ul').first()).toBeVisible();
  await page.locator('#clr').click();
  await expect(task).toHaveAttribute('aria-pressed', 'false');
  await expect(task).toBeFocused();
  await expect(group.locator('a[href="#c-D-2"]')).toBeVisible();
  await expect(list.locator('.mu-lines ul').first()).toBeVisible();
});
test('language change preserves open groups and editions and a quick source remains reachable', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=ko');
  await page.locator('.mr-pending-source summary').click();
  await page.locator('.group[data-group=study] summary').click();
  await page.locator('.mr-quick summary').click();
  await page.locator('[data-task=change]').click();
  await page.locator('#mr-lang').selectOption('vi');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.locator('.mr-pending-source__links')).toBeVisible();
  await expect(page.locator('.group[data-group=study] .cards')).toBeVisible();
  await expect(page.locator('[data-task=change]')).toHaveAttribute('aria-pressed', 'true');
  const anchor = page.locator('.quick a[href="#c-F-6.v.2"]');
  await expect(anchor).toBeVisible();
  await anchor.click();
  await expect(page.locator('#s2 h2')).toBeFocused();
  await page.locator('.crumb a[href="#home"]').click();
  await expect(anchor).toBeFocused();
  await expect(page.locator('.group[data-group=study] .cards')).toBeVisible();
});
