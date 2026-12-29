// Search result hierarchy (pre-launch rescue 2026-10-24).
//
//  F-4 체류자격 부여 (source-only; earlier examples F-4 연장 and D-3 연장 now have
//  rules transcribed from the manual) must read, top to bottom: identity → the manual
//  page as the primary action → an "at a glance" overview (confirmed / depends on
//  the case / check in the source) → cost → the 동포 scheme as a COLLAPSED,
//  conditional block → labelled next-action rows → evidence with the procedure's
//  page first and fee law behind a disclosure. D-2 (structured) keeps documents
//  before cost with the evidence collapsed. Unknown codes are named. The result
//  never overflows horizontally, every action row is a 44px+ target, headings
//  nest (one h2, then h3s), and the English and dark faces render the same
//  structure. Browser back/forward restores the previous result.
import { test, expect } from '@playwright/test';

const q = (s) => '/?q=' + encodeURIComponent(s);
const ready = (page, kind) => page.waitForSelector(`#statusGuidance[data-sg-kind="${kind}"]`, { timeout: 30_000 });
async function noHorizontalScroll(page) {
  const o = await page.evaluate(() => ({ s: document.documentElement.scrollWidth, w: window.innerWidth }));
  expect(o.s, 'no horizontal overflow').toBeLessThanOrEqual(o.w);
}
const topOf = (loc) => loc.evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
// Reading order. One column: every block sits below the one before it. When a
// visual theme arranges the answer in columns (visable-theme-layout.js sets
// #statusGuidance[data-vl]), the answer still comes first, above every column,
// and each column keeps the original order of the blocks it holds.
async function expectReadingOrder(sg, order) {
  const info = await Promise.all(order.map((loc) => loc.evaluate((el) => {
    const col = el.closest('.vl-col:not(.vl-grid)');
    const r = el.getBoundingClientRect();
    return { col: col ? [...col.classList].find((c) => c !== 'vl-col') : 'flow', top: r.top + window.scrollY, bottom: r.bottom + window.scrollY };
  })));
  const columns = await sg.getAttribute('data-vl');
  if (!columns) {
    let last = -1;
    for (const i of info) { expect(i.top).toBeGreaterThan(last); last = i.top; }
    return;
  }
  const answer = info[0];
  for (const i of info.slice(1)) expect(i.top, 'answer comes first, above every column').toBeGreaterThanOrEqual(answer.top);
  for (const name of ['vl-head', 'vl-main', 'vl-side', 'vl-tail']) {
    let last = -1;
    for (const i of info.filter((x) => x.col === name)) { expect(i.top, name + ' keeps the reading order').toBeGreaterThan(last); last = i.top; }
  }
}

test.describe('F-4 extension result (structured from the compatriot handbook)', () => {
  test('lists the manual documents and cites F-4 extension pages, not the grant or H-2 pages', async ({ page }) => {
    await page.goto(q('F-4 체류기간 연장'));
    await ready(page, 'resolved');
    const sg = page.locator('#statusGuidance');
    await expect(sg.locator('#sgAnswerTitle')).toContainText('F-4');
    await expect(sg).toContainText('한국어능력 입증서류');
    await expect(sg).toContainText('체류지 입증서류');
    await expect(sg).not.toContainText('정리된 안내가 아직 없어요');
    for (const n of [539, 540]) {
      await expect(sg.locator('[data-sg-source="stay_manual_2026_12_04_pdf"][data-sg-page="' + n + '"]').first()).toBeAttached();
    }
    for (const n of [533, 536, 537]) {
      await expect(sg.locator('[data-sg-source="stay_manual_2026_12_04_pdf"][data-sg-page="' + n + '"]')).toHaveCount(0);
    }
    await expect(sg).not.toContainText('세부유형을 확인하면');
    await noHorizontalScroll(page);
  });
});

test.describe('F-4 status grant result (source-only)', () => {
  test('hierarchy: identity, source action, overview, fee, collapsed scheme, actions, grouped evidence', async ({ page }) => {
    await page.goto(q('F-4 체류자격 부여'));
    await ready(page, 'source-only');
    const sg = page.locator('#statusGuidance');
    await expect(sg.locator('#sgAnswerTitle')).toContainText('F-4');
    await expect(sg.locator('.sg-source-only .sg-lead')).toContainText('정리된 안내가 아직 없어요');
    const srcBtn = sg.locator('.sg-answer .sg-btn-source');
    await expect(srcBtn).toBeVisible();
    await expect(srcBtn).toContainText('공식 원문 537쪽 보기');

    const overview = sg.locator('.sg-overview');
    await expect(overview).toBeVisible();
    await expect(overview.locator('.sg-ov-confirmed')).toContainText('수수료 ₩80,000');
    await expect(overview.locator('.sg-ov-source')).toContainText('537쪽');
    await expect(overview).toContainText('참고용 안내예요 · 신청 전 공식 원문을 확인하세요');
    await expect(sg).not.toContainText(/검토 전|대조 검토|needs_review/);
    await expect(sg).not.toContainText('9월판');

    // order on the page
    const order = [sg.locator('.sg-answer'), overview, sg.locator('.sg-fee'), sg.locator('.sg-program'), sg.locator('.sg-next'), sg.locator('.sg-evidence')];
    // the result re-renders once more when the legacy list loads; measure once the layout has settled
    await expect(async () => { await expectReadingOrder(sg, order); }).toPass({ timeout: 10_000 });

    // the 동포 scheme is a collapsed, conditional disclosure
    await expect(sg.locator('.sg-program-details')).toHaveCount(1);
    await expect(sg.locator('.sg-program-details')).toHaveJSProperty('open', false);

    // no inapplicable fee exemptions for F-4
    await expect(sg.locator('.sg-fee')).not.toContainText('면제·감경 조건');

    // evidence: open, procedure page first, fee law behind a disclosure
    const ev = sg.locator('#sgEvidence');
    await expect(ev).toHaveAttribute('open', /.*/);
    await expect(ev.locator('.sg-ev-group')).toContainText('이 절차의 공식 안내');
    await expect(ev.locator('.sg-ev-primary')).toContainText('537쪽');
    const more = ev.locator('.sg-ev-more');
    await expect(more).toHaveJSProperty('open', false);
    await expect(more.locator('> summary')).toContainText(/수수료·법령 근거 \d+건/);
    await more.locator('> summary').click();
    await expect(more.locator('.sg-ev-law').first()).toBeVisible();
    await noHorizontalScroll(page);
  });

  test('the primary source action opens the manual page; action rows are 44px+ targets', async ({ page }) => {
    await page.goto(q('F-4 체류자격 부여'));
    await ready(page, 'source-only');
    const sg = page.locator('#statusGuidance');
    const rows = sg.locator('.sg-next .sg-actions li > .sg-action');
    await expect(rows).toHaveCount(4);
    // one call to action each: the page lives in the answer head, Waymaker in its own block
    await expect(sg.locator('[data-sg-action="open-page"][data-sg-page="537"]')).toHaveCount(2);
    await expect(sg.locator('[data-sg-action="followup"]')).toHaveCount(1);
    await expect(rows.first()).toContainText('방문예약 안내');
    await page.waitForSelector('#statusGuidance[data-sg-state="ready"], body[data-sg-state="ready"]');
    await page.waitForTimeout(300);
    const rects = await page.evaluate(() => [...document.querySelectorAll('#statusGuidance .sg-next .sg-actions li > .sg-action')].map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; }));
    expect(rects.length).toBe(4);
    for (const r of rects) { expect(r.h).toBeGreaterThanOrEqual(44); expect(r.w).toBeGreaterThanOrEqual(44); }
    // the phone-only F-4 band does not sit over the structured answer
    const band = page.locator('#f4gStickyCta');
    if (await band.count()) await expect(band).toBeHidden();
    await sg.locator('.sg-answer .sg-btn-source').click();
    const dialog = page.locator('#civicPageDialog[open]');
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    await expect(dialog.locator('#civicPageTitle')).toContainText(/재외동포\s*\(F-4\)\s*자격부여 제도 세부절차/);
    const sourceText = await page.evaluate(async () => {
      const rows = await fetch('data/manual-corpus/stay_manual_2026_12_04_pdf.json').then(r => r.json());
      return rows.find(row => row.page === 537).text;
    });
    await expect(dialog.locator('pre')).toHaveText(sourceText);
    await expect(dialog.locator('.cs-pdf-link')).toHaveAttribute('href', 'docs/source-manuals/2026-12-04/stay_manual_261204.pdf#page=537');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    // focus returns to the opener
    await expect(sg.locator('.sg-answer .sg-btn-source')).toBeFocused();
  });

  test('closing a page restores the same source action after a guidance redraw', async ({ page }) => {
    await page.goto(q('F-4 체류자격 부여'));
    await ready(page, 'source-only');
    const source = page.locator('#statusGuidance .sg-answer .sg-btn-source');
    await source.click();
    const modal = page.locator('#civicPageDialog[open]');
    await expect(modal).toBeVisible();
    await source.evaluate(button => button.replaceWith(button.cloneNode(true)));
    await modal.locator('[data-cs-close]').click();
    await expect(modal).toHaveCount(0);
    await expect(source).toBeFocused();
  });

  test('heading structure nests: one h2 answer title, then h3 sections', async ({ page }) => {
    await page.goto(q('F-4 체류자격 부여'));
    await ready(page, 'source-only');
    const levels = await page.locator('#statusGuidance h2, #statusGuidance h3').evaluateAll((els) => els.filter((e) => !e.classList.contains('sg-sr')).map((e) => e.tagName));
    expect(levels[0]).toBe('H2');
    expect(levels.filter((l) => l === 'H2').length).toBe(1);
    expect(levels.length).toBeGreaterThan(4);
  });

  test('English copy mirrors the structure and names the edition from the bundle', async ({ page }) => {
    await page.goto(q('F-4 체류자격 부여'));
    await ready(page, 'source-only');
    await page.locator('#hero .cs-lang-searched').click();
    await page.locator('#csLangDialog [data-action="apply-language"][data-lang="en"]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    const sg = page.locator('#statusGuidance');
    await expect(sg.locator('.sg-overview h3')).toHaveText('At a glance', { timeout: 10_000 });
    await expect(sg.locator('.sg-overview')).toContainText('Reference guidance');
    await expect(sg.locator('.sg-answer .sg-btn-source')).toContainText('Open the source, p.537');
    await expect(sg.locator('.sg-next .sg-action').first()).toContainText('Visit reservation guide');
    await expect(sg).not.toContainText('September');
    await noHorizontalScroll(page);
  });

  test('dark face keeps the overview and action rows visible', async ({ page }) => {
    await page.goto(q('F-4 체류자격 부여'));
    await ready(page, 'source-only');
    await page.evaluate(() => { document.documentElement.setAttribute('data-theme', 'dark'); document.body.setAttribute('data-theme', 'dark'); });
    const sg = page.locator('#statusGuidance');
    await expect(sg.locator('.sg-overview')).toBeVisible();
    await expect(sg.locator('.sg-next .sg-action').first()).toBeVisible();
    // Contrast of overview text on its panel (WCAG AA body text ≥ 4.5:1). Query fresh inside
    // the page: the result re-renders once more when the legacy list loads, so a locator
    // handle taken earlier can point at a detached node.
    await page.waitForSelector('body[data-sg-state="ready"]');
    await page.waitForTimeout(300);
    const ratio = await page.evaluate(() => {
      const li = document.querySelector('#statusGuidance .sg-ov-group li');
      const rgb = (s) => { const m = s.match(/[\d.]+/g) || []; return m.length >= 3 ? m.slice(0, 3).map(Number) : null; };
      const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      let el = li, bg = null;
      while (el && !bg) { const c = getComputedStyle(el).backgroundColor; const p = rgb(c); if (p && !/rgba\(.*, 0\)$/.test(c)) bg = p; el = el.parentElement; }
      const fg = rgb(getComputedStyle(li).color);
      if (!fg || !bg) return null;
      const [a, b] = [lum(fg), lum(bg)].sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    });
    expect(ratio).not.toBeNull();
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    await noHorizontalScroll(page);
  });
});

test.describe('structured and unknown results', () => {
  test('D-2 extension: overview between answer and documents, evidence collapsed, no scheme block', async ({ page }) => {
    await page.goto(q('D-2 체류기간 연장'));
    await ready(page, 'resolved');
    // measure only after the guide has settled (a late re-render detaches the nodes)
    await page.waitForSelector('#statusGuidance[data-sg-state="ready"], body[data-sg-state="ready"]');
    await page.waitForLoadState('networkidle');
    const sg = page.locator('#statusGuidance');
    await expect(sg.locator('.sg-overview .sg-ov-confirmed')).toContainText('필수 서류 6개');
    await expect(sg.locator('.sg-overview .sg-ov-conditional')).toContainText('조건에 따라 내는 서류 1개');
    const order = [sg.locator('.sg-answer'), sg.locator('.sg-overview'), sg.locator('.sg-docs'), sg.locator('.sg-fee'), sg.locator('.sg-cond-section'), sg.locator('.sg-next'), sg.locator('.sg-evidence')];
    await expectReadingOrder(sg, order);
    await expect(sg.locator('.sg-program')).toHaveCount(0);
    await expect(sg.locator('#sgEvidence')).not.toHaveAttribute('open', /.*/);
    await expect(sg.locator('.sg-fee')).toContainText('면제·감경 조건 · 2');
    await expect(sg.locator('.sg-next .sg-action').first()).toContainText('방문예약 안내');
    await noHorizontalScroll(page);
  });

  test('an unknown code is named instead of silently dropped', async ({ page }) => {
    await page.goto(q('Z-9 연장'));
    await page.waitForSelector('#statusGuidance[data-sg-kind]', { timeout: 30_000 });
    const sg = page.locator('#statusGuidance');
    await expect(sg.locator('.sg-warn').first()).toContainText('Z-9');
    await expect(sg.locator('.sg-warn').first()).toContainText('확인되지 않는 코드');
    await expect(sg).not.toContainText('9월 기준');
  });

  test('"D-2에서 D-10 변경" answers for the target status D-10 as a status change', async ({ page }) => {
    await page.goto(q('D-2에서 D-10 변경'));
    await page.waitForSelector('#statusGuidance[data-sg-kind]', { timeout: 30_000 });
    const sg = page.locator('#statusGuidance');
    await expect(sg.locator('.sg-interp-code')).toHaveText('D-2 → D-10');
    await expect(sg.locator('#sgQuestionTitle')).toContainText('D-10');
    await expect(sg.locator('.sg-interp-proc')).toContainText('체류자격 변경');
  });

  test('browser back and forward restore the previous result', async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('#civicLanding[data-cs-hydrated]');
    await page.locator('#civicQuery').fill('D-2 체류기간 연장');
    await page.locator('#civicSearchForm').evaluate((f) => f.requestSubmit());
    await ready(page, 'resolved');
    await page.locator('#q').fill('F-4 체류기간 연장');
    await page.locator('#q').press('Enter');
    await ready(page, 'resolved');
    await expect(page.locator('#statusGuidance #sgAnswerTitle')).toContainText('F-4', { timeout: 15_000 });
    await page.goBack();
    await expect(page.locator('#statusGuidance #sgAnswerTitle')).toContainText('D-2', { timeout: 15_000 });
    await page.goForward();
    await expect(page.locator('#statusGuidance #sgAnswerTitle')).toContainText('F-4', { timeout: 15_000 });
  });
});
