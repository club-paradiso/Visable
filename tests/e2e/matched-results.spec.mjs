import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
async function search(page, q, lang = 'ko') {
  await page.goto('/index.html?lang=' + lang);
  await page.locator('#civicQuery').fill(q);
  await page.locator('#civicQuery').press('Enter');
  const root = page.locator('#statusGuidance');
  await expect(root).toHaveAttribute('data-sg-view', 'matches', { timeout: 20000 });
  const hits = root.locator('#sgMatches');
  await expect(hits).toBeVisible();
  await expect(root.locator('.sg-docs,.sg-fee,.sg-overview,#sgEvidence,.sg-answer')).toHaveCount(0);
  return hits;
}
async function inView(control) {
  await expect
    .poll(() =>
      control.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const topVisible = document.elementFromPoint(
          Math.max(r.left + 2, Math.min(r.right - 1, innerWidth / 2)),
          r.top + Math.min(14, r.height * 0.5),
        );
        return (
          r.top >= 0 &&
          r.top < innerHeight - 24 &&
          !!topVisible &&
          (el === topVisible || el.contains(topVisible))
        );
      }),
    )
    .toBe(true);
}
test('a common task is a choice, with separate links to the guide, documents, tools and original rules', async ({
  page,
}) => {
  const hits = await search(page, '외국인등록증 잃어버렸어요');
  await expect(hits.locator('[data-result=guide]')).toContainText('외국인등록증 재발급');
  await expect(hits.locator('[data-result=form]')).toHaveAttribute(
    'href',
    'form-helper.html?procedure=card_reissue&from=search',
  );
  await expect(hits.locator('[data-result=waymaker]')).toHaveAttribute('href', /^ai\.html/);
  await expect(hits.locator('[data-result=source]')).toHaveCount(1);
  await expect(hits.locator('[data-result=docs]')).toHaveCount(1);
  await hits.locator('[data-result=guide]').click();
  const back = page.locator('.sr-return');
  await expect(back).toBeVisible();
  await inView(back);
  await expect(page.locator('#sgAnswerTitle')).toBeFocused();
  await expect(page.locator('.sg-doc-group-required')).toBeVisible();
  await back.click();
  await expect(hits.locator('[data-result=guide]')).toBeFocused();
  await page.goBack();
  await expect(page.locator('#civicQuery')).toBeVisible();
});
test('a direct section choice is visible, focused and reversible without contaminating the private search', async ({
  page,
}) => {
  const q = 'D-2-2 연장 SYNTHETIC_RESULT';
  const hits = await search(page, q);
  await expect(hits.locator('[data-result=guide]')).toContainText('세부 유형');
  await expect(hits.locator('[data-result=waymaker]')).toHaveAttribute('href', 'ai.html?lang=ko');
  const select = hits.getByRole('combobox', { name: '결과 유형' });
  for (const [group, key, selector] of [
    ['docs', 'docs', '#sgDocsTitle'],
    ['guide', 'fee', '#sgFeeTitle'],
    ['source', 'source', '#sgEvidence > summary'],
  ]) {
    await select.selectOption(group);
    const choice = hits.locator('[data-result=' + key + ']');
    await choice.click();
    const heading = page.locator(selector);
    await expect(heading).toBeFocused();
    await inView(heading);
    await expect(page.locator('.sg-doc-deep-link a')).toHaveAttribute(
      'href',
      'immigration-checklists.html?lang=ko',
    );
    await expect(page.locator('#sgSectionContext')).toContainText('D-2-2');
    await expect(page.locator('#sgSectionContext')).toContainText('세부 유형');
    await inView(page.locator('.sr-jump'));
    if (key === 'source') await expect(page.locator('#sgEvidence')).toHaveAttribute('open', '');
    expect(page.url()).not.toContain('SYNTHETIC_RESULT');
    expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain('SYNTHETIC_RESULT');
    await page.goBack();
    await expect(select).toHaveValue(group);
    await expect(choice).toBeFocused();
    await expect(page.locator('#q')).toHaveValue(q);
  }
  await page.goForward();
  await expect(page.locator('.sr-return')).toBeVisible();
  await expect(page.locator('#sgEvidence')).toHaveAttribute('open', '');
  await inView(page.locator('#sgEvidence > summary'));
  await page.reload();
  await expect(page.locator('.sr-return')).toBeVisible();
  await expect(page.locator('#sgEvidence')).toHaveAttribute('open', '');
  await inView(page.locator('#sgEvidence > summary'));
  await page.locator('.sr-jump').click();
  await expect(select).toHaveValue('source');
  await expect(hits.locator('[data-result=source]')).toBeFocused();
});
test('the public status resolution retains the chosen result position on narrow phones', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  const hits = await search(page, 'D-2 연장');
  const choice = hits.locator('[data-result=source]');
  await choice.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction(() => window.scrollY > 100);
  const start = await page.evaluate(() => scrollY);
  await choice.click();
  await expect(page.locator('#sgEvidence > summary')).toBeFocused();
  await page.goBack();
  await expect(choice).toBeFocused();
  await expect.poll(() => page.evaluate((s) => Math.abs(scrollY - s), start)).toBeLessThan(5);
  await inView(choice);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});
test('availability and evidence boundaries are visible before selection', async ({ page }) => {
  const permanent = await search(page, 'F-5 연장');
  await expect(permanent.locator('[data-result=guide]')).toContainText('해당되지');
  await expect(
    permanent.locator('[data-result=docs],[data-result=form],[data-result=visit],[data-result=fee]'),
  ).toHaveCount(0);
  await permanent.locator('[data-result=guide]').click();
  await expect(page.locator('#statusGuidance .sg-warn').first()).toBeVisible();
  await expect(
    page.locator('#statusGuidance [data-action="open-hikorea-guide"],.sg-next a[href^="form-helper"]'),
  ).toHaveCount(0);
  const sourceOnly = await search(page, 'F-4 자격부여');
  await expect(sourceOnly.locator('[data-result=guide]')).toContainText('적용 조건');
  await expect(sourceOnly.locator('[data-result=source]')).toBeVisible();
  await expect(sourceOnly.locator('[data-result=source]')).toContainText('매뉴얼 원문');
  await expect(sourceOnly.locator('[data-result=docs],[data-result=form]')).toHaveCount(0);
  const visa = await search(page, 'C-3 사증발급');
  await expect(visa.locator('[data-result=portal]')).toHaveAttribute('href', 'https://www.visa.go.kr/');
  await expect(visa.locator('[data-result=form],[data-result=visit]')).toHaveCount(0);
  await visa.locator('[data-result=guide]').click();
  await expect(page.locator('#statusGuidance .sg-next a[href="https://www.visa.go.kr/"]')).toBeVisible();
  await expect(
    page.locator('#statusGuidance [data-action="open-hikorea-guide"],.sg-next a[href^="form-helper"]'),
  ).toHaveCount(0);
});
test('a selected procedure, a bookmark and an explicit question keep their direct paths', async ({
  page,
}) => {
  await page.goto('/index.html?q=' + encodeURIComponent('D-2 연장'));
  await expect(page.locator('.sg-answer')).toBeVisible();
  await expect(page.locator('#sgMatches')).toHaveCount(0);
  await page.goto('/index.html');
  await page.locator('#civicQuery').fill('D-2');
  await page.locator('#civicQuery').press('Enter');
  await page.locator('.sb [data-sg-value="extension"]').click();
  await expect(page.locator('.sg-answer')).toBeVisible();
  await expect(page.locator('#sgMatches')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('.sb')).toBeVisible();
});

test('registration-information changes and initial registration remain distinct in English', async ({
  page,
}) => {
  const hits = await search(page, 'D-2 Registration-information report', 'en');
  await expect(hits.locator('[data-result=guide]')).toContainText('Report changes to registration details');
  await expect(hits.locator('[data-result=form]')).toHaveAttribute(
    'href',
    /procedure=registration_info_report/,
  );
  await hits.locator('[data-result=guide]').click();
  await expect(page.locator('#sgAnswerTitle')).toContainText(/Registration-information report/i);
  await expect(page.locator('#sgAnswerTitle')).toHaveAccessibleName(/Registration-information report .*D-2/i);
  await page.goBack();
  await expect(hits).toBeVisible();
  await page.locator('#q').fill('D-2 Foreign resident registration');
  await page.locator('#q').press('Enter');
  await expect(hits.locator('[data-result=form]')).toHaveAttribute('href', /procedure=registration&/);
});

test('a private checklist handoff keeps the UI language even when a reference is in English', async ({
  page,
}) => {
  const hits = await search(page, 'D-2 연장 SYNTHETIC_CHECKLIST', 'ja');
  await hits.locator('[data-result=docs]').click();
  const link = page.locator('.sg-doc-deep-link a');
  await expect(link).toHaveAttribute('href', 'immigration-checklists.html?lang=ja');
  await expect(link).toHaveAttribute('lang', 'ja');
  expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
  await link.click();
  await expect(page.locator('#guided-step-3.active, #guided-step-4.active')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  expect(page.url()).not.toMatch(/SYNTHETIC_CHECKLIST|D-2|procedure=/);
  expect(await page.evaluate(() => window.__VISABLE_INTERNALS.state.status_code)).toBe('D-2');
});

test('RTL results have separate search, clear and submit targets at narrow and wide widths', async ({
  page,
}) => {
  await search(page, 'D-2 연장', 'ar');
  for (const width of [1280, 320]) {
    await page.setViewportSize({ width, height: 720 });
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const arrow = page.locator('#searchForm .sbar-go');
    const clear = page.locator('#xb');
    for (const btn of [clear, arrow]) {
      await expect(btn).toBeVisible();
      const r = await btn.boundingBox();
      expect(r.width).toBeGreaterThanOrEqual(44);
      expect(r.height).toBeGreaterThanOrEqual(44);
    }
    await expect
      .poll(async () => {
        const glass = await page.locator('#searchForm .sbar-icon').boundingBox();
        const c = await clear.boundingBox(),
          a = await arrow.boundingBox();
        return !!(glass && c && a && a.x + a.width <= c.x + 1 && c.x + c.width < glass.x);
      })
      .toBe(true);
  }
  await page.locator('#xb').click();
  await expect(page.locator('#q')).toHaveValue('');
  await expect(page.locator('#xb')).toBeHidden();
  await expect(page.locator('#q')).toBeFocused();
});

test('rotating from two columns to one keeps keyboard focus inside the selected guide', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const hits = await search(page, 'D-2-2 연장', 'fr');
  await hits.locator('[data-result=source]').click();
  const target = page.locator('#sgEvidence > summary');
  await expect(page.locator('#statusGuidance')).toHaveAttribute('data-vl', 'aside');
  await expect(target).toBeFocused();
  await inView(target);
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.locator('#statusGuidance')).not.toHaveAttribute('data-vl', 'aside');
  await expect(target).toBeFocused();
  await inView(target);
});

test('direct status card preserves the type filter and focus across Back and Forward', async ({ page }) => {
  const hits = await search(page, 'D-2 체류기간 연장');
  const select = hits.locator('select');
  const status = hits.locator('[data-result=status]');
  await select.selectOption('status');
  await expect(hits.locator('.sr-row:visible')).toHaveCount(1);
  await expect(status).toContainText('D-2');
  await expect(page.locator('#rlist')).toBeHidden();
  await status.click();
  const card = page.locator('#rlist .vc[data-code="D-2"]');
  await expect(card).toBeVisible();
  const back = page.locator('.sr-card-return');
  await expect(back).toBeInViewport();
  await expect(card.locator('.vc-h').first()).toBeInViewport();
  await page.evaluate(() => window.applyLanguage('de'));
  await expect(back).toHaveText('Suchergebnisse');
  await expect(card).toBeVisible();
  await back.click();
  await expect(card).toBeHidden();
  await expect(status).toBeFocused();
  await expect(select).toHaveValue('status');
  await page.goForward();
  await expect(card).toBeVisible();
  await page.reload();
  await expect(card).toBeVisible();
  await page.goBack();
  await expect(status).toBeFocused();
  await expect(page.locator('#rlist')).toBeHidden();
  await expect(select).toHaveValue('status');
});
test('a translated keyword with no legacy matches can open the exact record by code', async ({ page }) => {
  const hits = await search(page, 'D-2 extension', 'en');
  await hits.locator('[data-result=status]').click();
  await expect(page.locator('#rlist .es-t')).toBeVisible();
  await page.locator('[data-sg-lookup]').click();
  await expect(page.locator('#rlist .vc[data-code="D-2"] .vc-h').first()).toBeInViewport();
  await expect(page.locator('#q')).toHaveValue('D-2');
});
test('a procedure alone does not imply a specific status card', async ({ page }) => {
  const hits = await search(page, '외국인등록증 재발급');
  await expect(hits.locator('[data-result=status],option[value=status]')).toHaveCount(0);
});
