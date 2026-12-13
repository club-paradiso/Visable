import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});

test('the direct checklist looks up complete codes, grouped notations and localized status names', async ({
  page,
}) => {
  await page.goto('/immigration-checklists.html?lang=en');
  await page.click('#jump-search-btn');
  const results = page.locator('#cards .code-pill');
  for (const [query, expected] of [
    ['D-1', 'D-1'],
    ['Ｄ１', 'D-1'],
    ['E1', 'E-1'],
    ['Ｅ－７―４', 'E-7-4'],
    ['C-3-1', 'C-3-1'],
    ['E-7-S', 'E-7-S'],
    ['F-2-1', 'F-2-1·F-2-10'],
    ['F2-10', 'F-2-1·F-2-10'],
    ['G 1 13', 'G-1-8·G-1-13·G-1-14'],
    ['F5', 'F-5 전체'],
    ['D23', 'D-2-3'],
    ['D-2-3 passport', 'D-2-3'],
    ['여권 D-2-3', 'D-2-3'],
    ['Master’s degree', 'D-2-3'],
  ]) {
    await page.fill('#query', query);
    await expect(results, query).toHaveText([expected]);
  }
  for (const query of ['F-21', 'D-2-99', 'D-2-99 passport', 'E-7-4 QQQQQQ', 'D-2-3 E-7-4']) {
    await page.fill('#query', query);
    await expect(results, query).toHaveCount(0);
    await expect(page.locator('#cards .empty')).toBeVisible();
  }
  await page.fill('#query', 'E7');
  await expect(results).toContainText(['E-7-1', 'E-7-4R']);
  await expect(page.locator('#cards')).toContainText('D-2·E-7');
  await page.fill('#query', '여권');
  const matches = await page.locator('#count').textContent();
  await page.fill('#query', 'passport');
  await expect(page.locator('#count')).toHaveText(matches);
  await page.fill('#query', '');
  await expect(page.locator('#count')).toContainText('224');
  await expect(page).toHaveURL(/lang=en(?:#search-section)?$/);
});

test('direct and guided lookup return the complete reference sets for all published rows', async ({
  page,
}) => {
  await page.goto('/immigration-checklists.html');
  await expect(page.locator('#count')).toContainText('224');
  const stats = await page.evaluate(() => {
    const { filterStatusCandidatesByQuery: picker, searchChecklistsByDocQuery: lookup } =
      window.VisableChecklistSearch;
    const report = { rows: 0, groups: 0, comparisons: 0, errors: [] };
    for (const { items } of Object.values(window.__VISABLE_INTERNALS.state.datasets)) {
      const catalogue = new Map();
      report.rows += items.length;
      for (const row of items) {
        const codes = row.status_code.replace(' 전체', '').split('·');
        if (codes.length > 1 || row.status_code.includes('전체')) report.groups++;
        for (const id of new Set(codes.flatMap((code) => [code, code.split('-').slice(0, 2).join('-')]))) {
          if (!catalogue.has(id)) catalogue.set(id, []);
          catalogue.get(id).push(row);
        }
      }
      const candidates = Array.from(new Set(items.map((row) => row.status_code)));
      for (const [code, rows] of catalogue) {
        const ids = rows.map((row) => row.id).join(',');
        const labels = Array.from(new Set(rows.map((row) => row.status_code))).join(',');
        for (const query of [code, code.replace(/-/g, '').toLowerCase()]) {
          report.comparisons++;
          const matches = lookup(query, items)
            .map((row) => row.id)
            .join(',');
          const guided = picker(candidates, query, 'en').join(',');
          if (matches !== ids || guided !== labels)
            report.errors.push({ query, ids, matches, labels, guided });
        }
      }
    }
    return report;
  });
  expect(stats.rows).toBe(647);
  expect(stats.groups).toBe(9);
  expect(stats.comparisons).toBe(1186);
  expect(stats.errors).toEqual([]);
});

test('compact links retain a choice for a family or group and never pick the closest unknown code', async ({
  page,
}) => {
  const link = (code) => '/immigration-checklists.html?procedure=extension&code=' + encodeURIComponent(code);
  await page.goto(link('e7'));
  await expect(page.locator('#step-3-code-pill')).toHaveText('E-7');
  await expect(page.locator('#scenario-selection-grid')).toContainText('E-7-4');
  await expect(page.locator('#guided-step-4')).toBeHidden();
  await page.goto(link('Ｆ２－１０'));
  await expect(page.locator('#status-candidate-grid .code-pill')).toHaveText(['F-2-1·F-2-10']);
  await expect(page.locator('#guided-step-4')).toBeHidden();
  await page.locator('#status-candidate-grid .candidate-item-btn').first().click();
  await expect(page.locator('#step-3-code-pill')).toHaveText('F-2-1·F-2-10');
  await page.goto(link('F-21'));
  await expect(page.locator('#status-candidate-grid .empty')).toBeVisible();
  await page.goto(link('D23'));
  await expect(page.locator('#summary-code-tag')).toContainText('D-2-3');
});
