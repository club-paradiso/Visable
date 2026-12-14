import { test, expect } from '@playwright/test';

test('shortcut titles and source labels follow the active language while source links remain stable', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=en');
  const quick = page.locator('.mr-quick');
  await quick.locator('summary').click();
  const links = quick.locator('a');
  const d2 = quick.locator('a[href="#c-D-2.s.4"]');
  await expect(d2).toContainText('part-time work');
  await expect(quick.locator('a[href="#c-F-6.v.2"]')).toContainText('spouse');
  const ids = (els) => els.map((el) => el.hash);
  const source = await links.evaluateAll(ids);
  expect(source).toHaveLength(10);
  await page.locator('.mr-how summary').click();
  await expect(page.locator('.mr-how p')).toContainText('documents');
  await page.locator('#mr-lang').selectOption('de');
  await expect(d2).toBeVisible();
  await expect(d2).toContainText('Nebenjob');
  await expect(page.locator('.mr-how p')).toContainText('Dokumente');
  expect(await links.evaluateAll(ids)).toEqual(source);
  await d2.click();
  await expect(page.locator('#s4 h2')).toBeFocused();
  await expect(page.locator('#s4 .sec-body')).toHaveAttribute('lang', 'ko');
  const current = page.locator('.disc a[href*="hikorea.go.kr"]');
  await expect(current).toContainText('2026-12-04');
  await expect(current).toContainText('HWP');
  const previous = page.locator('.disc a[href$=".pdf"]');
  await expect(previous).toContainText('Frühere Ausgabe');
  await expect(previous).toContainText('2026-11-02');
});
