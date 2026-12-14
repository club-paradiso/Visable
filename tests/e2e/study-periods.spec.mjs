import { test, expect } from '@playwright/test';
import { openGuidance } from './helpers/open-guidance.mjs';

test.beforeEach(async ({ page }) => {
  await page.route(/^https:/, (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
async function search(page, query, lang = 'ko') {
  await page.goto('/index.html?lang=' + lang);
  const input = page.locator('#civicQuery');
  await input.fill(query);
  await input.press('Enter');
  const guide = page.locator('#statusGuidance');
  await expect(guide.locator('#sgMatches')).toBeVisible();
  await expect(guide.locator('.sg-study,.sg-docs,.sg-course-list')).toHaveCount(0);
  return openGuidance(page);
}

test('D-2 family compares the three periods without inferring a course or losing common evidence', async ({
  page,
}) => {
  const guide = await search(page, 'D-2 연장');
  const groups = guide.locator('.sg-course-list');
  await expect(groups.locator('dt')).toHaveText(['D-2-1 ~ D-2-4, D-2-7', 'D-2-5', 'D-2-6, D-2-8']);
  await expect(groups.locator('dd').nth(1)).toContainText('한 번에 최대 1년, 총 2년');
  await expect(guide.locator('.sg-study')).toContainText('학점 미달');
  await expect(guide.locator('.sg-study')).toContainText('매뉴얼 확인 필요');
  await expect(guide.locator('.sg-course-source button')).toHaveAttribute('data-sg-page', '42');
  await expect(guide.locator('.sg-course-source a')).toHaveAttribute(
    'href',
    'docs/source-manuals/2026-11-02/stay_manual_261102.pdf#page=42',
  );
  const sources = guide.locator('#sgEvidence');
  await sources.locator(':scope > summary').click();
  await sources.locator('[data-sg-page="44"]').first().click();
  const documents = page.locator('#civicPageDialog[open]');
  await expect(documents.locator('pre')).toContainText('수료증명서');
  await expect(documents.locator('.cs-pdf-link')).toHaveAttribute('href', /261102\.pdf#page=44$/);
  await page.keyboard.press('Escape');
  await sources.locator(':scope > summary').click();
  await expect(guide.locator('.sg-course-all .sg-facts')).toBeHidden();
  await guide.locator('.sg-course-all summary').click();
  await expect(guide.locator('.sg-course-all .sg-facts')).toContainText('3월말');
  await expect(guide.locator('.sg-conditions')).toContainText('우수인증대학');
  await expect(guide.locator('.cs-start-prep')).toBeVisible();
  await guide.locator('.sr-return').click();
  await expect(guide.locator('#sgMatches')).toBeVisible();
  await expect(guide.locator('.sg-study')).toHaveCount(0);
});

test('only the declared study course is highlighted in an extension, leaving other periods available', async ({
  page,
}) => {
  const guide = await search(page, 'D-2-8 연장');
  const focus = guide.locator('.sg-study');
  await expect(focus).toContainText('과정 종료일부터 1개월');
  await expect(focus).not.toContainText('연구유학');
  await expect(focus).toContainText('질병·사고');
  await guide.locator('.sg-course-all summary').click();
  await expect(guide.locator('.sg-course-all')).toContainText('연구유학(D-2-5)');
  await guide.locator('.sg-course-source button').click();
  const modal = page.locator('#civicPageDialog[open]');
  await expect(modal.locator('pre')).toContainText('학사일정을 고려한 체류기간 부여');
  await expect(modal.locator('.cs-pdf-link')).toHaveAttribute('href', /261102\.pdf#page=42$/);
  await page.keyboard.press('Escape');
  await expect(guide.locator('.sg-course-source button')).toBeFocused();
});

test('the period and caution use the chosen locale at 320px including RTL and Traditional Chinese', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [lang, sample] of [
    ['zh-TW', '研究留學'],
    ['ar', 'البحث'],
    ['de', 'Forschungsaufenthalte'],
  ]) {
    const guide = await search(page, 'D-2-5 extension', lang);
    const section = guide.locator('.sg-study');
    await expect(section).toHaveAttribute('lang', lang);
    await expect(section).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
    await expect(section.locator('strong')).toContainText(sample);
    await expect(section.locator('p')).not.toContainText(/[가-힣]/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(
      1,
    );
  }
});
