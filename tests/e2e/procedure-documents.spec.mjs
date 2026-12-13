import { test, expect } from '@playwright/test';

async function start(page) {
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
  await page.goto('/index.html');
  await page.waitForFunction(() => typeof dataReady !== 'undefined' && dataReady);
}
const open = (page, code, type) => page.evaluate(([code, type]) => openDocModal(code, type), [code, type]);

test('all status families have scoped issuance, extension and change views, with no invented documents or fees', async ({
  page,
}) => {
  await start(page);
  const check = await page.evaluate(() => {
    const families = VISA_DATA.filter((v) => /^[A-Z]-\d+$/.test(v.code));
    const gaps = [],
      choices = [],
      views = [],
      errors = [];
    const initial = JSON.stringify(families);
    for (const v of families) {
      for (const type of ['new', 'ext', 'change']) {
        openDocModal(v.code, type);
        const r = document.getElementById('docModalChecklist');
        const scope = v.code + '/' + type;
        views.push(scope);
        const list = r.querySelector('.doc-chk-item');
        const gap = r.querySelector('.stage-gap');
        if (gap) gaps.push(scope);
        const variant = r.querySelector('.stage-variant');
        if (variant) choices.push(scope);
        if (
          !r.querySelector('a[href^="manual.html"]') ||
          !document.getElementById('docModalTitle').textContent.startsWith(v.code + ' · ')
        )
          errors.push(scope + ' citation');
        if (!gap && !list && !variant && !r.querySelector('.doc-checklist-notes'))
          errors.push(scope + ' empty');
        if (gap && (list || r.querySelector('.procedure-fee-box'))) errors.push(scope + ' unverified');
        if (
          type === 'new' &&
          (r.querySelector('.procedure-fee-box,[data-library="doc_app_form"]') ||
            Array.from(r.querySelectorAll('.doc-chk-item')).some((el) => {
              if (/통합신청서|별지 제34호/.test(el.textContent)) return true;
              if (!el.textContent.includes('외국인등록증')) return false;
              // The one verified card belongs solely to the E-8-7/8 student's parent route.
              const path = el.closest('.stage-variant');
              return (
                v.code !== 'E-8' ||
                !path?.querySelector('summary')?.textContent.includes('유학생 부모') ||
                el.textContent.trim() !== '유학생 외국인등록증'
              );
            }))
        )
          errors.push(scope + ' domestic');
        if (r.scrollWidth > r.clientWidth + 1) errors.push(scope + ' overflow');
      }
    }
    return {
      families: families.length,
      intact: initial === JSON.stringify(families),
      views,
      errors,
      gaps,
      choices,
    };
  });
  expect(check.intact).toBe(true);
  expect(check.families).toBeGreaterThanOrEqual(37);
  expect(check.views).toHaveLength(check.families * 3);
  expect(check.errors).toEqual([]);
  expect(check.gaps).toEqual(
    expect.arrayContaining(['H-2/new', 'B-2/new', 'B-1/new', 'F-5/new', 'C-3/change']),
  );
  expect(check.choices).toEqual(expect.arrayContaining(['F-6/change', 'D-4/change']));
});

test('a gap cannot pool change, extension and consular documents, even after switching procedures', async ({
  page,
}) => {
  await start(page);
  const root = page.locator('#docModalChecklist');
  await open(page, 'C-3', 'change');
  await expect(root.locator('.stage-gap')).toContainText('공식 매뉴얼');
  await expect(root.locator('.doc-chk-item, .procedure-fee-box')).toHaveCount(0);
  await root.locator('.stage-other summary').click();
  await root.locator('button[data-type=new]').click();
  await expect(page.locator('#docModalTitle')).toBeFocused();
  await expect(root).toContainText('항공권 또는 일정 관련 자료');
  await expect(root).not.toContainText('인적사항면 사본');
  await expect(root.locator('a[href^="manual.html"]')).toHaveAttribute('href', /#c-C-3\.v\.consul$/);
  await expect(root.locator('.stage-source')).toHaveCount(2);
  const detail = root.locator('button[data-library=doc_visa_application_form]');
  await detail.click();
  const dialog = page.locator('dialog.vs-library');
  await expect(dialog.locator('h3').first()).toContainText('제17호');
  await expect(dialog.locator('[href*="F01"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(detail).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(root).toBeHidden();
});

test('the issuance conflict stays closed when the consular record is unavailable', async ({ page }) => {
  await page.route('**/visa_issuance_records.json', (r) => r.abort());
  await start(page);
  await open(page, 'C-3', 'new');
  await expect(page.locator('#docModalChecklist .stage-gap')).toBeVisible();
  await expect(page.locator('#docModalChecklist')).not.toContainText('통합신청서');
});

test('F-6 change presents separate variants and D-2 preserves original compound conditions', async ({
  page,
}) => {
  await start(page);
  await open(page, 'F-6', 'change');
  const root = page.locator('#docModalChecklist');
  const paths = root.locator('.stage-variant');
  await expect(paths).toHaveCount(2);
  await expect(root.locator('.doc-chk-item:visible')).toHaveCount(0);
  await paths.first().locator('summary').click();
  await expect(paths.first()).toContainText('양육');
  await expect(paths.first().locator('.doc-chk-item').first()).toBeVisible();
  await expect(paths.last().locator('.doc-chk-item').first()).toBeHidden();
  await open(page, 'D-2', 'new');
  await expect(root).toContainText('국내·외 은행 잔고증명서');
  await expect(root).toContainText('사증·사증발급인정서');
  await expect(root.locator('button[data-library=doc_passport_copy]')).toHaveCount(1);
  await expect(root.locator('.doc-group.group-situational')).toContainText('해당자');
  await expect(root.locator('.procedure-fee-box')).toHaveCount(0);
  await open(page, 'D-2', 'ext');
  await expect(root.locator('.stage-fees .procedure-fee-box')).toBeHidden();
  await root.locator('.stage-fees summary').click();
  await expect(root.locator('.stage-fees .procedure-fee-box')).toBeVisible();
  await expect(root.locator('a[href^="manual.html"]')).toHaveAttribute('href', /#c-D-2\.s\.extend$/);
});

test('each consular route keeps its own conditions, caution and document group', async ({ page }) => {
  await start(page);
  for (const [code, count] of [
    ['E-8', 5],
    ['E-9', 7],
    ['E-10', 3],
    ['F-1', 2],
  ]) {
    await open(page, code, 'new');
    const root = page.locator('#docModalChecklist');
    const modes = root.locator('.stage-variant');
    await expect(modes).toHaveCount(count);
    await expect(root.locator('.doc-chk-item:visible')).toHaveCount(0);
    for (let i = 0; i < count; i++) {
      const m = modes.nth(i);
      await m.locator('summary').click();
      await expect(m.locator('.doc-chk-item').first()).toBeVisible();
      if (code === 'E-8') {
        if (i === 3) await expect(m).toContainText('유학생 외국인등록증');
        else await expect(m).not.toContainText('유학생 외국인등록증');
      }
      await m.locator('summary').click();
    }
  }
});

test('switching language keeps the open route and its scope while relabelling the controls', async ({
  page,
}) => {
  await start(page);
  await open(page, 'E-8', 'new');
  const selected = page.locator('#docModalChecklist .stage-variant').nth(3);
  await selected.locator('summary').click();
  await page.evaluate(() => applyLanguage('en'));
  await expect(page.locator('#docModalTitle')).toContainText('E-8 · Visa documents before entry');
  await expect(selected).toHaveAttribute('open', '');
  await expect(selected).toContainText('유학생 외국인등록증');
  await expect(page.locator('#docModalChecklist .stage-other summary')).toHaveText(
    'Documents for other procedures',
  );
});

test('only a cross-reference in the published subtype is labelled as such', async ({page}) => {
  await start(page);
  const note = await page.evaluate(() => {
    const parent = VISA_DATA.find(v => v.code === 'F-1');
    const pos = parent.subCodes.findIndex(row => row.code === 'F-1-28');
    openDocModal('F-1', 'sub', pos);
    return parent.subCodes[pos].addReq;
  });
  await expect(page.locator('#docModalChecklist .stage-notes [lang="ko"]')).toHaveText(note);
  await expect(page.locator('#docModalChecklist .stage-notes strong')).toHaveText('준용');
  await open(page, 'D-2', 'change');
  await expect(page.locator('#docModalChecklist')).not.toContainText('준용');
});
