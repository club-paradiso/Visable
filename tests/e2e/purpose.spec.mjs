import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
const go = async (page) => {
  await page.goto('/index.html#purpose');
  await expect(page.locator('#civicBrowsePanel')).toBeVisible();
};
const choose = async (page, key) => {
  await page.locator('[data-track-choice="' + key + '"]').click();
  await expect(page.locator('[data-selected-purpose="' + key + '"]')).toBeVisible();
};
test('separate short stay, existing holders and special programs, keep every original record reachable', async ({
  page,
}) => {
  await go(page);
  const found = new Set();
  for (const category of ['visit', 'work', 'family', 'study', 'other']) {
    await choose(page, category);
    const grid = page.locator('#civicBrowsePanel .visa-results-grid');
    await expect(grid).toBeVisible();
    const controls = grid.locator('.purpose-option');
    expect(await controls.count()).toBeLessThanOrEqual(5);
    const more = page.locator('[data-purpose-more]');
    for (let i = 0; i < 4 && (await more.count()); i++) await more.click();
    const codes = await grid.locator('bdi').allTextContents();
    codes.forEach((code) => found.add(code));
    if (category === 'visit') {
      expect(codes).toEqual(['B-1', 'B-2', 'C-3', 'C-4']);
      await page.locator('#civicBrowsePanel [data-action=open-short-stay]').click();
      await expect(page.locator('#shortStayModalOverlay')).toBeVisible();
      await page.keyboard.press('Escape');
    }
    if (category === 'work') expect(codes).toEqual(expect.arrayContaining(['C-4', 'E-7', 'D-8']));
    if (category === 'study') {
      for (const [code, form] of [
        ['D-4-1', '사증발급(인정)신청서'],
        ['D-4-2K', '신청서(별지 제21호 서식)'],
      ]) {
        await grid.locator('[data-action="open-doc-modal"][data-vcode="' + code + '"]').click();
        await expect(page.locator('#docModalChecklist')).toContainText(form);
        await expect(page.locator('#docModalChecklist .stage-source')).toContainText('2026-05-21');
        await page.keyboard.press('Escape');
      }
    }
    if (category === 'other') {
      await expect(grid).toContainText('기존 체류자 안내');
      await expect(grid.locator('a[href*="#c-kstar"]')).not.toHaveCount(0);
    }
    for (const code of ['H-2', 'F-5', 'B-1', 'B-2']) {
      await expect(grid.locator('[data-action="open-doc-modal"][data-vcode="' + code + '"]')).toHaveCount(0);
    }
    await page.locator('[data-purpose-back]').click();
  }
  const source = await page.evaluate(() =>
    VISA_DATA.filter((v) =>
      ['study', 'short', 'work', 'invest', 'family', 'other', 'diplo', 'etc'].includes(v.cat),
    ).map((v) => v.code),
  );
  expect([...found].sort()).toEqual(source.sort());
});

test('progressive results and language selection survive returning from a scoped detail with Back', async ({
  page,
}) => {
  await go(page);
  await choose(page, 'work');
  await page.locator('[data-purpose-more]').click();
  await expect(page.locator('.purpose-option')).toHaveCount(10);
  await page.evaluate(() => applyLanguage('en'));
  await expect(page.locator('[data-selected-purpose] h3')).toHaveText('Work · Investment');
  await expect(page.locator('.purpose-option')).toHaveCount(10);
  const row = page.locator('[data-purpose-lookup^="E-2 "]');
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(page.locator('#q')).toHaveValue('E-2 사증발급');
  await expect(page.locator('#statusGuidance')).toBeVisible();
  expect(page.url()).not.toContain('E-2');
  await page.goBack();
  await expect(row).toBeFocused();
  await expect(row).toBeInViewport();
  await expect(page.locator('.purpose-option')).toHaveCount(10);
  await page.keyboard.press('Escape');
  await expect(page.locator('#civicBrowsePanel')).toBeHidden();
  expect(page.url()).not.toContain('#purpose');
});

test('after-entry quick actions go to the shared workflow and a visit opens a guide', async ({ page }) => {
  await go(page);
  await page.locator('#civicBrowsePanel [data-cs-journey=post]').click();
  for (const key of ['address', 'lost']) {
    const button = page.locator('[data-track-choice=' + key + ']');
    await button.click();
    await expect(page.locator('#q')).toHaveValue(
      key === 'address' ? '체류지 변경신고' : '외국인등록증 분실 재발급',
    );
    await expect(page.locator('#statusGuidance')).toBeVisible();
    await page.goBack();
    await expect(button).toBeFocused();
  }
  await page.locator('#civicBrowsePanel [data-action=open-hikorea-guide]').click();
  await expect(page.locator('#hikoreaGuideOverlay')).toBeVisible();
});
test('a data outage permits retry without starting over or displaying a fake recommendation', async ({
  page,
}) => {
  const broken = (r) => r.fulfill({ json: [] });
  await page.route('**/visa_data.json', broken);
  await go(page);
  await choose(page, 'study');
  await expect(page.locator('.purpose-option')).toHaveCount(0);
  await expect(page.locator('[data-purpose-retry]')).toBeVisible();
  await page.unroute('**/visa_data.json', broken);
  await page.locator('[data-purpose-retry]').click();
  await expect(page.locator('.visa-results-grid')).toContainText('D-2');
});
