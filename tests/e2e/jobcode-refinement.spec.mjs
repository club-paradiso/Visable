// REFINEMENT 2026-12-15 — 취업정보 신고용 직종·업종 찾기 regressions.
// Geometry and behaviour, not DOM presence: the reported defects were an
// input floating over the analysis (tablet), decorative ordinals/badges, and
// an empty state that offered "nearest candidates" when there were none.
// (The button-path debounce cancel in searchJobcodeWithAI is asserted
// statically in scripts/check_employment_reporting_helper.mjs; it could not be
// reproduced deterministically in a browser test.)
import { test, expect } from '@playwright/test';

async function openFinder(page) {
  await page.goto('/index.html');
  await page.evaluate(() => {
    const els = [...document.querySelectorAll('[data-action="open-jobcode-modal"]')];
    (els.find((e) => e.offsetParent) || els[0]).click();
  });
  await expect(page.locator('#jcSearchInput')).toBeVisible();
}

async function search(page, text, { viaButton = true } = {}) {
  const input = page.locator('#jcSearchInput');
  await input.fill(text);
  if (viaButton) await page.locator('[data-action="search-jobcode-ai"]').click();
  else await input.press('Enter');
}

test.describe('jobcode finder refinement', () => {
  test('result step: search, analysis and lists stack without overlap or overflow', async ({ page }) => {
    await openFinder(page);
    await search(page, '식당 청소');
    await expect(page.locator('#jcJobResults .jc2-card').first()).toBeVisible();
    await expect(page.locator('#jcInterpret')).toBeVisible();
    const m = await page.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const panel = r('.jc2-searchpanel');
      const input = r('#jcSearchInput');
      const btn = r('.jc2-ai-btn');
      const interp = r('#jcInterpret');
      const results = r('#jcResults');
      return {
        inputInsidePanel: input.top >= panel.top - 0.5 && input.bottom <= panel.bottom + 0.5,
        btnInsidePanel: btn.top >= panel.top - 0.5 && btn.bottom <= panel.bottom + 0.5,
        interpBelowPanel: interp.top >= panel.bottom - 0.5,
        resultsBelowInterp: results.top >= interp.bottom - 0.5,
        hOverflow: document.documentElement.scrollWidth > window.innerWidth,
        bodyOverflow: (() => { const b = document.querySelector('#jobCodeModalOverlay .modal-body'); return b.scrollWidth > b.clientWidth + 1; })()
      };
    });
    expect(m).toEqual({ inputInsidePanel: true, btnInsidePanel: true, interpBelowPanel: true, resultsBelowInterp: true, hOverflow: false, bodyOverflow: false });
  });

  test('no decorative ordinals, per-card type badges or second accent colour', async ({ page }) => {
    await openFinder(page);
    await search(page, '식당 청소');
    await expect(page.locator('#jcIndResults .jc2-card').first()).toBeVisible();
    const m = await page.evaluate(() => {
      const panes = [...document.querySelectorAll('#jobCodeModalOverlay .jc2-pane-h')];
      const occCode = getComputedStyle(document.querySelector('#jcJobResults .jc2-code'));
      const indCode = getComputedStyle(document.querySelector('#jcIndResults .jc2-code'));
      const occPane = getComputedStyle(document.querySelector('.jc2-pane[data-pane="occupation"]'));
      const indPane = getComputedStyle(document.querySelector('.jc2-pane[data-pane="industry"]'));
      return {
        ordinals: document.querySelectorAll('#jobCodeModalOverlay .jc2-pane-ordinal, #jobCodeModalOverlay .jc2-result-index, #jobCodeModalOverlay .jc2-tb').length,
        counterNumbers: panes.map((h) => getComputedStyle(h, '::before').content).filter((c) => c && c !== 'none' && c !== 'normal').length,
        sameCodeColour: occCode.color === indCode.color && occCode.backgroundColor === indCode.backgroundColor,
        paneStripe: [occPane.borderTopWidth, indPane.borderTopWidth]
      };
    });
    expect(m.ordinals).toBe(0);
    expect(m.counterNumbers).toBe(0);
    expect(m.sameCodeColour).toBe(true);
    expect(m.paneStripe).toEqual(['0px', '0px']);
  });

  test('no candidates: one practical empty state, no guessed code, nothing to copy', async ({ page }) => {
    await openFinder(page);
    await search(page, 'qwxzv');
    const none = page.locator('#jcNoMatch');
    await expect(none).toBeVisible();
    await expect(none.locator('.jc2-weak-chip')).toHaveCount(4);
    await expect(none.locator('a[href="https://kssc.mods.go.kr"]')).toBeVisible();
    await expect(page.locator('#jcResults')).toBeHidden();
    await expect(page.locator('#jcSummary')).toBeHidden();
    await expect(page.locator('#jcWeakHelp')).toBeHidden();
    await expect(page.locator('#jcRefine')).toBeHidden();
    await expect(page.locator('[data-jc-special-action="show_nearest"], [data-jc-special-action="verify_by_code"]')).toHaveCount(0);
    await expect(page.locator('#jobCodeModalOverlay .jc2-card')).toHaveCount(0);
    // The amber "reporting ≠ permission" warning is never removed.
    await expect(page.locator('#jcScopeWarn')).toBeVisible();
    // An example chip starts a real search and clears the empty state.
    await none.locator('.jc2-weak-chip').first().click();
    await expect(page.locator('#jcJobResults .jc2-card').first()).toBeVisible();
    await expect(none).toBeHidden();
    await expect(page.locator('#jcSummary')).toBeVisible();
  });

  test('selecting a candidate is shown by outline and text, not colour alone', async ({ page }) => {
    await openFinder(page);
    await search(page, '식당 청소');
    const btn = page.locator('#jcJobResults .jc2-select').first();
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
    await expect(btn).toContainText('선택됨');
    const shadow = await btn.evaluate((el) => getComputedStyle(el.closest('.jc2-card')).boxShadow);
    expect(shadow).toContain('inset');
  });

  test('ask step shows only the question until "직접 코드 찾기" is opened', async ({ page }) => {
    await openFinder(page);
    await expect(page.locator('#jcResults')).toBeHidden();
    await page.locator('.jc2-advanced-sum').click();
    await expect(page.locator('#jcResults')).toBeVisible();
  });
});
