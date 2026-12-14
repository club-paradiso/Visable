import { expect, test } from '@playwright/test';

test('the part-time flow matches the four original columns and preserves the original across a language change', async ({
  page,
}) => {
  await page.goto('/manual.html?lang=en#c-D-2.s.parttime');
  const section = page.locator('#s4');
  const steps = section.locator('.mr-steps');
  const toggle = section.locator('.mr-sequence-toggle');
  await expect(steps.locator('li')).toHaveCount(4);
  await expect(steps.locator('li').last()).toContainText('허가, 불허');
  const rows = await section
    .locator('table')
    .first()
    .evaluate((t) =>
      [...t.rows].map((r) =>
        [...r.cells].filter((c) => c.getAttribute('aria-hidden') !== 'true').map((c) => c.textContent),
      ),
    );
  expect(await steps.locator('li strong').allTextContents()).toEqual(rows[0]);
  expect(await steps.locator('li p').allTextContents()).toEqual(rows[1]);
  const raw = section.locator('.tw').first();
  await expect(raw).not.toBeVisible();
  await toggle.click();
  await expect(steps).not.toBeVisible();
  await expect(raw).toBeVisible();
  await expect(raw.locator('table tr').first().locator('th')).toHaveCount(7);
  await page.locator('#mr-lang').selectOption('ko');
  await expect(toggle).toHaveText('단계별 보기');
  await expect(raw).toBeVisible();
  await toggle.press('Enter');
  await expect(steps).toBeVisible();
  await expect(raw).toBeHidden();
  await expect(toggle).toBeFocused();
});

test('wide Korean tables have working controls at both edges, including in Arabic', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 620 });
  await page.goto('/manual.html?lang=ar#c-D-2.s.parttime');
  const box = page.locator('#s4 .tw').nth(1);
  await expect(box).toHaveAttribute('tabindex', '0');
  const row = box.locator('xpath=preceding-sibling::*[1]');
  const prev = row.locator('button').first(),
    next = row.locator('button').last();
  await expect(row).toHaveAttribute('dir', 'ltr');
  await expect(row).toHaveAttribute('lang', 'ar');
  await expect(next).toHaveAccessibleName(/اليمين/);
  await expect(prev).toBeDisabled();
  const left = () => box.evaluate((el) => el.scrollLeft);
  await next.click();
  await expect.poll(left).toBeGreaterThan(10);
  const x = await left();
  await expect(prev).toBeEnabled();
  await page.locator('#mr-lang').selectOption('en');
  await expect(next).toHaveAccessibleName(/right/);
  await expect.poll(async () => Math.abs((await left()) - x)).toBeLessThanOrEqual(2);
  await prev.press('Enter');
  await expect.poll(left).toBeLessThanOrEqual(1);
  await box.press('ArrowRight');
  await expect.poll(left).toBeGreaterThan(1);
  await box.evaluate((el) => (el.scrollLeft = el.scrollWidth));
  await expect(next).toBeDisabled();
  await expect(prev).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('a source glossary button still works in the ordered procedure and original table', async ({ page }) => {
  await page.goto('/manual.html?lang=ar#c-D-2.v.4');
  const section = page.locator('#s4');
  for (const container of ['.mr-steps', '.tw']) {
    const def = section
      .locator(container)
      .first()
      .locator('button.gl')
      .filter({ hasText: '재외공관' })
      .first();
    await def.press('Enter');
    const pop = page.getByRole('tooltip');
    await expect(pop).toBeVisible();
    await expect(def).toHaveAttribute('aria-describedby', 'mr-definition');
    await expect(pop).toHaveAttribute('lang', 'ko');
    await expect(pop).toContainText('재외공관');
    const inside = await pop.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    });
    expect(inside).toBe(true);
    await page.keyboard.press('Escape');
    await expect(pop).toHaveCount(0);
    await expect(def).not.toHaveAttribute('aria-describedby', /.+/);
    await section.locator('.mr-sequence-toggle').click();
  }
});

test('a branch or a changed source layout stays a table', async ({ page }) => {
  await page.route('**/data/manual-reader/chapters/s/D-2.json', async (r) => {
    const response = await r.fetch(),
      data = await response.json();
    data.blocks[4].h = data.blocks[4].h.replace('→', '↔');
    await r.fulfill({ response, json: data });
  });
  await page.goto('/manual.html?lang=ko#c-D-2.s.4');
  await expect(page.locator('#s4 .tw').first()).toContainText('↔');
  await expect(page.locator('#s4 .mr-steps')).toHaveCount(0);
  await page.goto('/manual.html?lang=en#c-toptier.s');
  await expect(page.locator('.doc .tw').first()).toBeVisible();
  await expect(page.locator('.doc .mr-sequence')).toHaveCount(0);
});
