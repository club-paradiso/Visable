import {test, expect} from '@playwright/test';

test('comparison restores a selected procedure, codes and reader link focus', async ({page}) => {
  await page.goto('/prepare.html?procedure=extension&current=D-2-1&target=D-10-1');
  await page.locator('#conditions details > summary').first().click();
  await page.locator('#compare select').selectOption('registration');
  const reader = page.locator('#compare a[href*="D-2.s.reg"]');
  await expect(reader).toBeVisible();
  await expect(page.locator('#compare a[href*="D-2.s.extend"]')).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await reader.click();
  await page.waitForURL(/manual\.html.*#c-D-2\.s\.reg/);
  await page.goBack();
  await expect(page.locator('#current')).toHaveValue('D-2-1');
  await expect(page.locator('#target')).toHaveValue('D-10-1');
  await expect(page.locator('#compare select')).toHaveValue('registration');
  await expect(reader).toBeFocused();
});

test('a reviewed item change reopens just that item on resume', async ({page}) => {
  await page.goto('/prepare.html?procedure=extension&current=D-2-2');
  await page.locator('#review').click();
  const passport = page.locator('[id="check-extension.passport"]');
  const arc = page.locator('[id="check-extension.arc"]');
  await passport.check();
  await arc.check();
  await page.evaluate(() => {
    const { task } = window.VisablePrep.get();
    task.items['extension.passport'].revision = '000000000000';
    if (!window.VisablePrep.put(task)) throw new Error('Unable to stage old source revision');
  });
  await page.reload();
  await expect(page.locator('#conditions .warning')).toContainText('여권');
  await expect(passport).not.toBeChecked();
  await expect(passport).toBeDisabled();
  await page.locator('#review').click();
  await expect(passport).toBeEnabled();
  await expect(arc).toBeChecked();
});
