import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
async function status(page, code, language = 'ko') {
  await page.goto('/index.html?lang=' + language);
  const input = page.locator('#civicQuery');
  await input.fill(code);
  await input.press('Enter');
  await expect(page.locator('#sb-tab-guide')).toBeVisible({ timeout: 20000 });
  await expect(page.locator('.sg-interp-code')).toHaveText(code);
}

test('a family example is illustrative and does not follow the reader into a specific subcode', async ({
  page,
}) => {
  await status(page, 'D-2');
  const example = page.locator('.sb-purpose');
  await expect(example).toContainText('예 · 한국 대학');
  await page.click('#sb-tab-types');
  await expect(example).toBeHidden();
  await page.selectOption('#sb-panel-types select', 'degree');
  await page.click('#sbTypeRows [data-sg-value="D-2-2"]');
  await expect(page.locator('.sg-interp-code')).toHaveText('D-2-2');
  await expect(example).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('#sb-panel-types select')).toHaveValue('degree');
  await page.click('#sb-tab-guide');
  await expect(example).toBeVisible();
});

test('a name narrows permanent residence to several options and Back restores the exact filter and result', async ({
  page,
}) => {
  await status(page, 'F-5');
  await page.click('#sb-tab-types');
  const filter = page.locator('#sbTypeFilter');
  await expect(filter).toHaveAccessibleName('이름 또는 세부코드로 좁히기');
  const visible = page.locator('#sbTypeRows button:visible');
  await expect(visible).toHaveCount(34);
  await filter.fill('투자');
  await expect(visible).toHaveCount(8);
  await expect(page.locator('.sb-refine [role=status]')).toHaveText('8개 유형');
  const selected = page.locator('#sbTypeRows [data-sg-value="F-5-24"]');
  await selected.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await selected.focus();
  const before = await page.evaluate(() => scrollY);
  if (page.viewportSize().height < 900) expect(before).toBeGreaterThan(100);
  await selected.press('Enter');
  await expect(page.locator('.sg-interp-code')).toHaveText('F-5-24');
  await expect(page.locator('#sgQuestionTitle')).toBeFocused();
  await expect(page.locator('#sgQuestionTitle')).toBeInViewport();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('.sb-purpose')).toHaveCount(0);
  await page.goBack();
  await expect(filter).toHaveValue('투자');
  await expect(selected).toBeFocused();
  await expect.poll(() => page.evaluate(() => scrollY)).toBeCloseTo(before, 0);
  await filter.fill('Investor technology');
  await expect(visible).toHaveCount(1);
  await expect(selected).toBeVisible();
  await filter.fill('Ｆ５－２４');
  await expect(visible).toHaveCount(1);
  await expect(selected).toBeVisible();
});

test('subtype text stays in memory, an empty result is announced and both filters reset', async ({
  page,
}) => {
  await status(page, 'E-7');
  await page.click('#sb-tab-types');
  const sent = [];
  page.on('request', (r) => sent.push(r.url() + ' ' + (r.postData() || '')));
  const pick = page.locator('#sb-panel-types select');
  const input = page.locator('#sbTypeFilter');
  const rows = page.locator('#sbTypeRows button:visible');
  const size = await rows.count();
  await pick.selectOption('professional');
  await expect(rows).toHaveCount(1);
  const marker = 'VISABLE_PRIVATE_SUBTYPE_711';
  await input.fill(marker);
  await expect(rows).toHaveCount(0);
  await expect(page.locator('.sb-refine [role=status]')).toHaveText('일치하는 결과가 없어요');
  const inspect = () =>
    page.evaluate(() => JSON.stringify([history.state, location.href, localStorage, sessionStorage]));
  expect(await inspect()).not.toContain(marker);
  await page.click('.sb-refine .sg-link');
  await expect(pick).toHaveValue('');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await expect(rows).toHaveCount(size);
  expect(sent.join(' ')).not.toContain(marker);
  expect(await inspect()).not.toContain(marker);
});

test('Arabic task choices and restrictions coexist with English source text and the exact code', async ({
  page,
}) => {
  await status(page, 'B-2', 'ar');
  const guide = page.locator('#sb-panel-guide');
  await expect(page.locator('#statusGuidance')).toHaveAttribute('lang', 'en');
  await expect(guide.locator('.sb-purpose')).toHaveAttribute('lang', 'ar');
  await expect(guide.locator('.sb-purpose')).toContainText('مثال');
  await expect(guide.locator('#sgQuestionTitle')).toHaveAttribute('dir', 'rtl');
  const extension = guide.locator('[data-sg-value=extension]');
  await expect(extension).toContainText('استثناءات فقط');
  await extension.click();
  await expect(page.locator('#sgAnswerTitle')).toBeVisible();
  await expect(page.locator('#statusGuidance .sg-interp-code')).toHaveText('B-2');
  await expect(page.locator('#statusGuidance')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.cs-start-prep')).toHaveCount(0);
  await page.goBack();
  await expect(extension).toBeFocused();
});

test('switching language preserves the chosen procedure, name filter and selected group', async ({
  page,
}) => {
  await status(page, 'E-7');
  await page.click('#sb-tab-types');
  const filter = page.locator('#sbTypeFilter');
  await filter.fill('E71');
  const pick = page.locator('#sb-panel-types select');
  await pick.selectOption('professional');
  const switchTo = async (lang) => {
    await page.evaluate((lang) => window.applyLanguage(lang), lang);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
  };
  await switchTo('ja');
  await expect(filter).toHaveValue('E71');
  await expect(pick).toHaveValue('professional');
  await expect(page.locator('#sbTypeRows button:visible')).toHaveCount(1);
  await page.click('#sb-tab-guide');
  await expect(page.locator('.sb-purpose')).toContainText('法務部');
  await expect(page.locator('#sgQuestionTitle')).toContainText('手続き');
  await page.click('#sb-panel-guide [data-sg-value=extension]');
  await expect(page.locator('.sg-interp-code')).toHaveText('E-7');
  await switchTo('ko');
  await expect(page.locator('.sg-interp-proc')).toContainText('연장');
});

test('long status controls wrap in pairs and the keyboard stays on the active control', async ({ page }) => {
  await status(page, 'D-2', 'de');
  const controls = page.locator('.sb-filter button');
  await expect(controls).toHaveCount(4);
  for (const large of [false, true]) {
    if (large) await page.addStyleTag({ content: '.sg .sb-filter button {font-size:1.3rem}' });
    for (const width of [1280, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 700 });
      const { rows, clipped } = await controls.evaluateAll(async (buttons) => {
        await document.fonts.ready;
        const rects = buttons.map((button) => button.getBoundingClientRect());
        return {
          rows: rects.map((r) => Math.round(r.top)),
          clipped: buttons.some((el, i) =>
            rects[i].height < 48 || rects[i].width < 44 ||
            rects[i].left < 0 || rects[i].right > innerWidth ||
            el.clientWidth + 1 < el.scrollWidth || el.clientHeight + 1 < el.scrollHeight
          ),
        };
      });
      expect(clipped, `${width} large=${large}`).toBe(false);
      expect(rows[0]).toBe(rows[1]);
      expect(rows[2]).toBe(rows[3]);
      if (width === 320 && large) expect(rows[2]).toBeGreaterThan(rows[0]);
      if (width === 1280) expect(rows[0]).toBe(rows[2]);
    }
  }
  const types = page.locator('#sb-tab-types');
  await types.focus();
  await types.press('Tab');
  const tools = page.locator('#sb-tab-tool');
  await expect(tools).toBeFocused();
  await tools.press('Enter');
  await expect(tools).toBeFocused();
  await expect(tools).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#sb-panel-tool')).toBeVisible();
});
