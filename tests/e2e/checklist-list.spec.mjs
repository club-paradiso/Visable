import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('**/api/**', (r) => r.abort());
  await page.route('https://**', (r) => r.abort());
});

test('the result list keeps filters reachable and exposes a whole condition, individual controls and original source', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/immigration-checklists.html?lang=ko#search-section');
  const first = page.locator('#cards .doc-card').first();
  await expect(first).toBeVisible();
  await page.fill('#query', '여권 사본');
  await expect(page.locator('#count')).toHaveText('13건의 상황별 항목');
  await expect(page.locator('#results h2')).toHaveCount(1);
  await expect(first.locator('.ic-excerpt q[lang=ko]')).toHaveText('여권 사본');
  await expect(first.locator('.card-body')).toBeHidden();
  const summary = first.locator('summary');
  await expect(summary).toHaveAccessibleName(/D-10-1/);
  const bounds = await first.evaluate((el) => {
    const form = document.querySelector('#search-section').getBoundingClientRect();
    const card = el.getBoundingClientRect();
    return {
      offset: card.top - form.top,
      heights: Array.from(
        document.querySelectorAll('.segmented label,#cards .doc-card:first-child :is(button,summary)'),
      ).map((n) => n.getBoundingClientRect().height),
      font: parseFloat(getComputedStyle(el.querySelector('h3')).fontSize),
    };
  });
  expect(bounds.offset).toBeLessThan(725);
  expect(bounds.heights).toHaveLength(6);
  expect(Math.min(...bounds.heights)).toBeGreaterThanOrEqual(44);
  expect(bounds.font).toBeGreaterThanOrEqual(16);
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(first.locator('.card-body ul[lang=ko]')).toContainText('여권 사본');
  await expect(first.locator('.card-provenance')).toContainText('640');
  await first.locator('.ic-edit').click();
  await expect(page.locator('#edit-dialog')).toBeVisible();
  await expect(page.locator('#edit-context')).toContainText('D-10-1');
  await page.keyboard.press('Escape');
  await expect(first.locator('.ic-edit')).toBeFocused();
});

test('the same registration exception and primary links appear before and inside a checklist at 320px', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/immigration-checklists.html?lang=fr#search-section');
  await expect(page.locator('#count')).toContainText('224');
  const group = page.locator('fieldset.segmented');
  await expect(group).toHaveAccessibleName(await group.locator('legend').innerText());
  await group.locator('[value=change]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(group.locator('[value=registration]')).toBeChecked();
  await expect(page.locator('#count')).toContainText('172');
  const first = page.locator('#cards .doc-card').first();
  await expect(first.locator('.card-key bdi')).toHaveText('Diplomatie');
  await expect(first.locator('h3[lang=ko]')).toHaveText('외교');
  const warning = first.locator('.ic-result-alert');
  await expect(warning).toContainText('dispense');
  await expect(warning).toBeVisible();
  await first.locator('summary').click();
  const urls = (links) => links.evaluateAll((nodes) => nodes.map((a) => a.href));
  const primary = await urls(first.locator('.ic-law a'));
  expect(primary).toHaveLength(3);
  await expect(first.locator('.ic-law a').first()).toHaveAttribute('rel', 'noopener noreferrer');
  await expect(first.locator('.card-body p[lang=ko]').last()).toContainText('외국인등록 면제대상');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await first.locator('.card-quick-cta').click();
  await expect(page.locator('#summary-exception')).toHaveText(await warning.innerText());
  expect(await urls(page.locator('#application-docs-content .ic-law a'))).toEqual(primary);
});
