import { test, expect } from '@playwright/test';
const open = (scenario, lang = 'en') =>
  '/immigration-checklists.html?procedure=registration&scenario=' + scenario + '&lang=' + lang;

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

test('the checklist reuses exact names without substituting the parent of an unknown or grouped code', async ({
  page,
}) => {
  await page.goto(open('r-0350', 'de'));
  const title = page.locator('#summary-scenario-title');
  await expect(title.locator('[lang=en]')).toHaveText("Master's degree", { timeout: 3000 });
  await expect(title.locator('[lang=ko]')).toHaveText('석사');
  await expect(page.locator('#summary-code-tag')).toContainText('D-2-3');
  await expect(page.locator('#summary-code-tag')).toContainText('석사과정');
  await page.locator('#lang-select').selectOption('ja');
  await expect(title.locator('[lang=ja]')).toContainText('修士');
  const { matched, unknown } = await page.evaluate(() => {
    const { getVisaInfo, state } = window.__VISABLE_INTERNALS;
    const matched = [],
      unknown = [];
    for (const pack of Object.values(state.datasets))
      for (const row of pack.items) {
        const code = row.status_code;
        const info = getVisaInfo(code, 'en');
        const names = window.PrepStatusCodes.codes[code]?.names;
        if (!names) {
          unknown.push([code, info.name_ko]);
          continue;
        }
        const display = VisableStatusLabels.display(code, 'ko', names.ko);
        if (info.name_ko === display && info.localized_name === (names.en || display)) matched.push(code);
      }
    return { matched, unknown };
  });
  expect(matched).toHaveLength(634);
  expect(unknown).toHaveLength(13);
  for (const [code, label] of unknown) {
    if (code === 'F-5 전체') expect(label).toBe('영주');
    else expect(label).toBe(code);
  }
});

test('H-2 parent limits and retired, unverified or grouped codes do not erase the checklist', async ({
  page,
}) => {
  for (const [id, code, hint] of [
    ['r-0494', 'H-2-7', '2026-02-12'],
    ['r-0506', 'F-2-6', 'F-2-99'],
    ['r-0356', 'D-3-1', '2006-12-31'],
    ['r-0489', 'G-1-14', '1345'],
  ]) {
    await page.goto(open(id));
    await expect(page.locator('#summary-code-tag')).toContainText(code);
    await expect(page.locator('#summary-publication')).toContainText(hint, { timeout: 3000 });
    await expect(page.locator('#ic-raw')).toBeVisible();
  }
  await page.goto(open('r-0507'));
  await expect(page.locator('#summary-code-tag')).toHaveText('F-2-1·F-2-10');
  await expect(page.locator('#summary-scenario-title')).toContainText('구 결혼이민 관련 약호');
  await expect(page.locator('#summary-publication')).toBeHidden();
});
