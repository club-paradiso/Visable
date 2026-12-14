import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

async function hasRing(node) {
  await expect
    .poll(() =>
      node.evaluate((el) => {
        const s = getComputedStyle(el);
        return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2;
      }),
    )
    .toBe(true);
}

test('keyboard focus remains visible on native selectors and primary actions', async ({ page }) => {
  await page.goto('/index.html#eligibility-path');
  const current = page.locator('#path-from:enabled');
  const goal = page.locator('#path-to');
  await current.focus();
  await page.keyboard.press('Tab');
  await expect(goal).toBeFocused();
  await hasRing(goal);
  await page.keyboard.press('Tab');
  const submit = page.locator('#path-submit');
  await expect(submit).toBeFocused();
  await hasRing(submit);
  const ring = await submit.evaluate((el) => {
    const color = getComputedStyle(el).outlineColor;
    let bg = '';
    for (let node = el.parentElement; node; node = node.parentElement) {
      const fill = getComputedStyle(node).backgroundColor;
      if (fill.startsWith('rgb(')) {
        bg = fill;
        break;
      }
    }
    return { color, bg };
  });
  expect(ring.color).not.toBe(ring.bg);
});

test('home and result fields show a single focus ring around the search bar', async ({ page }) => {
  await page.goto('/index.html');
  for (const [field, bar] of [
    ['#civicQuery', '.cs-searchbar'],
    ['#q', '.sbar'],
  ]) {
    const input = page.locator(field);
    await input.focus();
    await expect(input).toBeFocused();
    await expect(input).toHaveCSS('outline-style', 'none');
    const frame = page.locator(bar).first();
    await hasRing(frame);
    if (field === '#q') {
      const edge = await frame.evaluate(el => {
        const style = getComputedStyle(el);
        return parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
      });
      expect(edge).toBeLessThanOrEqual(0);
      const go = frame.locator('.sbar-go');
      await go.focus();
      await hasRing(go);
      const inset = await go.evaluate(el => parseFloat(getComputedStyle(el).outlineOffset));
      expect(inset).toBeLessThanOrEqual(-2);
    }
    if (field === '#civicQuery') {
      await input.fill('D-2');
      await input.press('Enter');
      await expect(page.locator('#statusGuidance[data-sg-kind]')).toBeVisible();
    }
  }
});
