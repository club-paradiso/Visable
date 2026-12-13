import { test, expect } from '@playwright/test';
const input = '#status-picker-input';
const first = '#status-candidate-grid .candidate-item-btn';
async function picker(page, lang) {
  await page.route('https://**', (route) => route.abort());
  await page.route('**/api/**', (route) => route.abort());
  await page.goto('/immigration-checklists.html?lang=' + lang);
  await page.click('.task-card[data-procedure="extension"]');
  await expect(page.locator(input)).toBeVisible();
}
test('status candidates follow the manual when an old checklist nickname points at a different population', async ({
  page,
}) => {
  await picker(page, 'ko');
  for (const [code, name, old] of [
    ['D-2-7', '일-학습연계 유학', ['정부초청 장학생', 'Govt Scholarship Student', '政府奖学金生']],
    ['D-2-8', '방문학생', ['1년 이하', 'Short-term Study']],
    ['E-7-Y', '국내성장인력', ['Global Youth Talent', '세계 유수대학 졸업 청년']],
  ]) {
    await page.fill(input, code);
    const row = page.locator(first).first();
    await expect(row).toContainText(name);
    const actual = await page.evaluate(
      ({ code, old }) => {
        const { filterStatusCandidatesByQuery } = window.VisableChecklistSearch;
        return old.filter((q) => filterStatusCandidatesByQuery([code], q, 'ko').length);
      },
      { code, old },
    );
    expect(actual).toEqual([]);
    await page.fill(input, name);
    await expect(page.locator(first).first()).toContainText(code);
  }
});
test('320px picker leads with matches, keeps the official spelling and restores shortcuts on clear', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await picker(page, 'de');
  const chips = page.locator('.popular-chips-wrap');
  await expect(chips).toBeVisible();
  await page.fill(input, 'D-2');
  await expect(chips).toBeHidden();
  const rows = page.locator(first);
  await expect(rows.first().locator('[lang=ko]')).toHaveText('유학');
  await expect(rows.first().locator('[lang=de]')).toContainText('Studium');
  await expect(rows.first().locator('.ic-count')).toHaveText('Situationen · 18');
  await expect(rows.first()).toContainText('Beispiel');
  await page.fill(input, 'Masterstudium');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText('D-2-3');
  await expect(rows.first().locator('.ic-count')).toHaveText('Situationen · 1');
  await page.selectOption('#lang-select', 'ar');
  await expect(page.locator(input)).toHaveValue('Masterstudium');
  await expect(rows.first().locator('[lang=ar]')).toContainText('الماجستير');
  await expect(rows.first().locator('.ic-count')).not.toContainText('개');
  await page.fill(input, '');
  await expect(chips).toBeVisible();
  const example = page.locator('.popular-chip[data-code="D-2"]');
  await example.focus();
  await example.press('Enter');
  await expect(rows.first()).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('an exact family ranks before a multi-code programme and both remain actionable', async ({ page }) => {
  await picker(page, 'ko');
  for (const query of ['E-7', 'E7', 'Ｅ７']) {
    await page.fill(input, query);
    const family = page.locator(first).first();
    await expect(family.locator('.code-pill')).toHaveText('E-7');
    await expect(family).not.toContainText('87개 직종');
  }
  const pilot = page.locator(first).filter({ hasText: 'D-2·E-7' });
  await expect(pilot).toContainText('광역형 시범사업');
  await pilot.click();
  await expect(page.locator('#step-3-code-pill')).toHaveText('D-2·E-7');
  const items = page.locator('#scenario-selection-grid .scenario-choice-card');
  await expect(items).toHaveCount(1);
  await expect(items).toContainText('광역형 시범사업');
  await expect(page.locator('#guided-step-4')).toBeHidden();
});
