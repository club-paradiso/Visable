import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

async function picker(page, code = 'F-4', procedure = 'statusChange') {
  await page.goto('/index.html?lang=ko&q=' + encodeURIComponent(code + ' 연장'));
  if (code === 'G-1') await page.getByRole('button', { name: '소송 진행 중', exact: true }).click();
  await page.locator('#statusGuidance [data-sg-action="legacy-card"]').click();
  const card = page.locator('#rlist article.vc').first();
  await card.locator('.procedure-tab[data-procedure="' + procedure + '"]').click();
  const host = card.locator('[data-procedure-variant-selector="' + procedure + '"]').first();
  const trigger = host.locator('.scenario-picker-trigger');
  const panel = page.locator('.scenario-picker-panel[open]');
  const choices = panel.locator('.scenario-picker-choice');
  return { host, trigger, panel, choices };
}

for (const native of [true, false]) {
  test(
    'choices receive the pointer above the mobile backdrop and return focus (' +
      (native ? 'dialog' : 'fallback') +
      ')',
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      const { host, trigger, panel, choices } = await picker(page);
      if (!native)
        await host.locator('.scenario-picker-panel').evaluate((el) => {
          el.showModal = undefined;
        });
      await trigger.click();
      await expect(choices.first()).toBeFocused();
      await expect(trigger).toHaveAttribute('aria-expanded', 'true');
      const close = panel.locator('.scenario-picker-panel-x');
      expect((await close.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await page.keyboard.press('Shift+Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(choices.last()).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(close).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(trigger).toBeFocused();
      await expect(panel).toHaveCount(0);
      await expect(page.locator('#scenarioPickerBackdrop')).toBeHidden();
      await trigger.click();
      await page.mouse.click(10, 12);
      await expect(panel).toHaveCount(0);
      await expect(trigger).toBeFocused();
      await trigger.click();
      const id = await choices.first().getAttribute('data-variant-id');
      await choices.first().click();
      await expect(host).toHaveAttribute('data-selected-variant', id);
      await expect(trigger).toBeFocused();
      await trigger.click();
      await expect(choices.first()).toHaveAttribute('aria-pressed', 'true');
      await close.click();
      await expect(trigger).toBeFocused();
      await host.locator('.scenario-picker-clear').click();
      await expect(host).not.toHaveAttribute('data-selected-variant');
      await expect(trigger).toBeFocused();
    },
  );
}

test('rotation and desktop anchoring leave the last choice reachable in a long list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { host, trigger, panel, choices } = await picker(page, 'G-1');
  await trigger.click();
  expect(await choices.count()).toBeGreaterThan(4);
  for (const [width, height] of [
    [844, 390],
    [1280, 720],
    [360, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(() =>
        panel.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.x >= -1 &&
            r.right <= innerWidth + 1 &&
            r.y >= -1 &&
            r.bottom <= innerHeight + 1 &&
            r.height > 100
          );
        }),
      )
      .toBeTruthy();
    await choices.last().scrollIntoViewIfNeeded();
    await expect(choices.last()).toBeInViewport();
    await choices.last().click({ trial: true });
  }
  const id = await choices.last().getAttribute('data-variant-id');
  await choices.last().click();
  await expect(host).toHaveAttribute('data-selected-variant', id);
  await expect(host.locator('[data-procedure-variant-card].is-selected')).toHaveCount(1);
});

test('replacing the results cannot strand the backdrop or steal later clicks', async ({ page }) => {
  const { trigger, panel } = await picker(page);
  await trigger.click();
  await expect(panel).toBeVisible();
  await page.evaluate(() => {
    document.getElementById('rlist').replaceChildren();
  });
  await expect(panel).toHaveCount(0);
  await expect(page.locator('#scenarioPickerBackdrop')).not.toHaveClass(/is-active/);
  await page.locator('#q').fill('D-2');
  await page.locator('#q').press('Enter');
  await expect(page.locator('#rlist article.vc').first()).toBeAttached();
});
