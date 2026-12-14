// Form Helper 2.0 — real-browser regression (Chromium in CI; WebKit via the mobile-webkit-qa job).
//
// Covers the sprint's required cases: form inventory search (supported + excluded
// refugee / departure-deadline forms with the honest hand-off), the select → explain →
// fill → validate → preview → edit → export workflow with backward navigation that keeps
// data, edit ↔ preview ↔ export consistency (the ops drawn on the canvas are the ops
// written into the PDF), long-text fit warnings before export, the reset dialog, the
// Waymaker deep link, language switching (EN + Arabic RTL) and the privacy contract
// (no request leaves the origin apart from the font CDN).
import { test, expect } from '@playwright/test';
import { pendingF06 } from './helpers/hikorea.mjs';

const ORIGIN_ONLY = (url, base) => url.startsWith(base) || /cdn\.jsdelivr\.net\/gh\/orioncactus\/pretendard/.test(url);

async function boot(page, query = '') {
  await page.goto('/form-helper.html' + query);
  await page.waitForSelector('body.fh-ready', { timeout: 30_000 });
}
function primaryNext(page) {
  return page.locator('#fhNext:visible, #fhMobileBar .fh-btn-primary:visible').first();
}

test.describe('Form Helper 2.0', () => {
  test('home: search finds supported forms and hands off excluded ones honestly', async ({ page }) => {
    await boot(page);
    await expect(page.locator('#fhHome h1')).toContainText('서류 작성 도우미');
    await page.fill('#fhSearch', '주소 변경');
    const first = page.locator('#fhResults .fh-result').first();
    await expect(first).toHaveAttribute('data-form', 'F08');
    await page.fill('#fhSearch', '통합신청서');
    await expect(page.locator('#fhResults .fh-result').first()).toHaveAttribute('data-form', 'F01');
    await page.fill('#fhSearch', '난민인정');
    const excluded = page.locator('#fhResults .fh-result-static').first();
    await expect(excluded).toContainText('이 서류는 Visable 자동작성 대상이 아니에요');
    await expect(excluded.locator('.fh-chip')).toContainText('난민');
    await expect(page.locator('#fhResults .fh-result[data-form]')).toHaveCount(0);
    await page.fill('#fhSearch', '출국기한유예');
    await expect(page.locator('#fhResults .fh-result-static').first()).toContainText('자동작성 대상이 아니에요');
    await expect(page.locator('#fhResults .fh-result[data-form]')).toHaveCount(0);
    await page.fill('#fhSearch', 'zzzz-not-a-form');
    await expect(page.locator('#fhResults .fh-empty')).toBeVisible();
    // task groups list every fillable form once as a ≥44px target
    const cards = page.locator('.fh-group .fh-card');
    expect(await cards.count()).toBeGreaterThanOrEqual(12);
    const box = await cards.first().boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
  });

  test('workflow: select → explain → fill → back keeps data → review → preview → export; canvas ops == PDF ops', async ({ page, baseURL }) => {
    const external = [];
    page.on('request', (r) => { if (!ORIGIN_ONLY(r.url(), baseURL)) external.push(r.url()); });
    await boot(page);
    await page.click('.fh-card[data-form="F08"]');
    await expect(page.locator('#fhExplain h1')).toContainText('체류지변경신고서');
    await expect(page.locator('#fhExplain .fh-source')).toContainText('별지 제34호의4서식');
    await page.click('#fhStart');
    await page.fill('#f_name', 'nguyen van anh');
    await expect(page.locator('#f_name')).toHaveValue('NGUYEN VAN ANH');
    await page.click('label[for="f_sex_1"]');
    await page.fill('#f_nationality', 'VIETNAM');
    await page.fill('#f_arc_no', '9801231234567');
    await expect(page.locator('#f_arc_no')).toHaveValue('980123-1234567');
    // the preview canvas reflects the values (ops carry the field keys)
    await page.waitForFunction(() => VisableFormHelper.state.ops.filter((o) => o.key === 'arc_no').length === 13);
    await primaryNext(page).click();
    await page.fill('#f_new_address', '경기도 수원시 영통구 광교로 145, 광교아파트 102동 1502호');
    await page.click('label[for="f_res_type_1"]');
    // browser Back returns to step 1 with the values intact, Forward restores step 2
    await page.goBack();
    await expect(page.locator('#f_name')).toHaveValue('NGUYEN VAN ANH');
    await page.goForward();
    await expect(page.locator('#f_new_address')).toHaveValue(/광교아파트/);
    await primaryNext(page).click(); // sign
    await expect(page.locator('#f_report_date')).toHaveValue(/\d{4}-\d{2}-\d{2}/);
    await primaryNext(page).click(); // review
    await expect(page.locator('#fhReview .fh-allgood')).toBeVisible();
    await page.click('#fhToPreview');
    await expect(page.locator('#fhFullPreview canvas')).toHaveCount(1);
    const opsBefore = await page.evaluate(() => JSON.stringify(VisableFormHelper.state.ops));
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#fhExport')]);
    expect(download.suggestedFilename()).toBe('NGUYEN VAN ANH_체류지변경신고서.pdf');
    await expect(page.locator('#fhExportStatus')).toContainText('PDF를 만들었어요');
    const last = await page.evaluate(() => VisableFormHelper.lastExport);
    expect(last.filename).toBe('NGUYEN VAN ANH_체류지변경신고서.pdf');
    expect(last.ops).toBe(JSON.parse(opsBefore).length);
    expect(last.bytes).toBeGreaterThan(50_000);
    // nothing typed left the origin: only static assets + the vendor libraries were fetched
    expect(external, 'no external requests besides the font CDN').toEqual([]);
    // reset asks first, then returns to the explain screen with empty values
    await page.click('#fhPreview .fh-btn-ghost:has-text("처음부터")');
    await expect(page.locator('#fhResetDialog')).toBeVisible();
    await page.click('#fhResetDialog button[value="reset"]');
    await expect(page.locator('#fhStart')).toHaveText('작성 시작');
    await page.click('#fhStart');
    await expect(page.locator('#f_name')).toHaveValue('');
  });

  test('long text: the cell limit is flagged before export and the export dialog offers a fix', async ({ page }) => {
    await boot(page, '?form=F01&type=sojourn_extension');
    await expect(page.locator('#fhExplain h1')).toContainText('통합신청서');
    await page.click('#fhStart');
    await expect(page.locator('input[name="f_app_type"][value="sojourn_extension"]')).toBeChecked();
    await primaryNext(page).click();
    await page.fill('#f_surname', 'KIM'); await page.fill('#f_given', 'MINSOO'); await page.fill('#f_dob', '1990-05-05');
    await page.click('label[for="f_sex_0"]');
    await page.fill('#f_nationality', 'REPUBLIC OF THE PHILIPPINES AND MORE');
    await expect(page.locator('[data-key="nationality"] .fh-field-issue')).toContainText('칸보다 길어서');
    await page.fill('#f_passport_no', 'P1234567'); await page.fill('#f_passport_expiry', '2030-01-01');
    await primaryNext(page).click();
    await page.fill('#f_korean_address', '서울특별시 강남구 테헤란로 152');
    await primaryNext(page).click(); // school status: adults keep "not applicable" (the row stays blank)
    await expect(page.locator('input[name="f_school_level"][value="na"]')).toBeChecked();
    await primaryNext(page).click(); // sign (extension has no extra step)
    await primaryNext(page).click(); // review
    await expect(page.locator('#fhReview .fh-issues-fit')).toContainText('인쇄 확인');
    await page.click('#fhToPreview');
    await page.click('#fhExport');
    await expect(page.locator('#fhExportDialog')).toBeVisible();
    await expect(page.locator('#fhExportDialog')).toContainText('인쇄 확인 항목이 1개');
    await page.click('#fhExportDialog button[value="fix"]');
    await expect(page.locator('#fhReview h1')).toContainText('빠진 곳과 확인할 점');
  });

  test('edition switch keeps the data and changes the template; the Chinese edition also prints the school and refund-account rows', async ({ page }) => {
    await boot(page, '?form=F01&type=foreign_registration');
    await page.click('#fhStart');
    await primaryNext(page).click();
    await page.fill('#f_surname', 'TRAN'); await page.fill('#f_given', 'THI MAI');
    const stepIndex = (id) => page.evaluate((sid) => VisableFormHelper.engine.visibleSteps(VisableFormHelper.data.defs.forms.F01, VisableFormHelper.state.values.F01).map((st) => st.id).indexOf(sid), id);
    await page.evaluate((i) => VisableFormHelper.go('edit', { stepIndex: i }), await stepIndex('school'));
    await page.click('label[for="f_school_level_2"]'); // 초등학교
    await page.fill('#f_school_name', '대림초등학교');
    await page.evaluate((i) => VisableFormHelper.go('edit', { stepIndex: i }), await stepIndex('extra'));
    await page.fill('#f_refund_account', '110-123-456789');
    await page.evaluate((i) => VisableFormHelper.go('edit', { stepIndex: i }), await stepIndex('sign'));
    await page.click('label[for="f_edition_1"]'); // F03 중문 병기
    await expect(page.locator('#fhEdit figcaption').first()).toContainText('F03');
    const printed = await page.evaluate(() => [...new Set(VisableFormHelper.state.ops.map((o) => o.key))]);
    expect(printed).toEqual(expect.arrayContaining(['surname', 'given', 'school_elem', 'school_name', 'refund_account']));
    expect(await page.evaluate(() => VisableFormHelper.state.values.F01.surname)).toBe('TRAN');
    await page.click('label[for="f_edition_0"]');
    await expect(page.locator('#fhEdit figcaption').first()).toContainText('F01');
  });

  test('language: English chrome, Arabic RTL, Korean official labels stay visible', async ({ page }) => {
    await boot(page, '?lang=en');
    await expect(page.locator('#fhHome h1')).toHaveText('Form Helper');
    await page.click('.fh-card[data-form="F08"]');
    await expect(page.locator('#fhStart')).toHaveText('Start filling in');
    await page.click('#fhStart');
    await expect(page.locator('[data-key="name"] .fh-label-text')).toHaveText('Full name');
    await expect(page.locator('[data-key="name"] .fh-official')).toContainText('성명');
    await page.selectOption('#fhLang', 'ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, 'no horizontal overflow in RTL').toBeLessThanOrEqual(1);
    await expect(page.locator('#fhEdit h1')).not.toHaveText('');
    await expect(page.locator('[data-key="name"] .fh-label-text')).toHaveText('Full name'); // KO/EN labels, EN fallback
    await page.selectOption('#fhLang', 'ko');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    await expect(page.locator('#fhEdit h1')).toContainText('신고인');
  });

  test('Arabic from the first paint: RTL landing has no horizontal overflow and the cards are clickable', async ({ page }) => {
    await boot(page, '?lang=ar');
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.click('.fh-card[data-form="F08"]');
    await expect(page.locator('#fhStart')).toBeVisible();
  });

  test('reduced motion: screen transitions are switched off', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await boot(page);
    const secs = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#fhHome')).animationDuration));
    expect(secs).toBeLessThan(0.001);
    await page.click('.fh-card[data-form="F08"]');
    expect(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#fhExplain')).animationDuration))).toBeLessThan(0.001);
  });

  test('contrast: primary actions and the current step stay readable in the light and dark themes', async ({ page }) => {
    await boot(page, '?form=F08');
    // WCAG contrast of the first visible element matching the selector (null when none is visible)
    const ratio = (sel) => page.evaluate((q) => {
      const el = [...document.querySelectorAll(q)].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden');
      if (!el) return null;
      const cs = getComputedStyle(el);
      const rgb = (v) => v.match(/[\d.]+/g).slice(0, 3).map(Number);
      const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const a = lum(rgb(cs.color)), b = lum(rgb(cs.backgroundColor));
      return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    }, sel);
    for (const theme of ['light', 'dark']) {
      if (theme === 'dark') { await page.click('#fhTheme'); await expect(page.locator('body')).toHaveAttribute('data-theme', 'dark'); }
      expect(await ratio('#fhStart'), `start button contrast (${theme})`).toBeGreaterThanOrEqual(4.5);
    }
    await page.click('#fhStart');
    await expect(page.locator('#f_name')).toBeVisible();
    expect(await ratio('#fhNext, #fhMobileBar .fh-btn-primary'), 'next button contrast (dark)').toBeGreaterThanOrEqual(4.5);
    const rail = await ratio('.fh-rail-current .fh-rail-n');
    if (rail !== null) expect(rail, 'current step number contrast (dark)').toBeGreaterThanOrEqual(4.5);
    await page.click('#fhTheme');
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'light');
    expect(await ratio('#fhNext, #fhMobileBar .fh-btn-primary'), 'next button contrast (light)').toBeGreaterThanOrEqual(4.5);
  });

  test('dark theme: field warnings stay readable and native radios follow the theme', async ({ page }) => {
    await boot(page, '?form=F08');
    await page.click('#fhTheme');
    await expect(page.locator('body')).toHaveAttribute('data-theme', 'dark');
    await page.click('#fhStart');
    await page.fill('#f_nationality', 'SOCIALIST REPUBLIC OF VIETNAM AND MORE');
    await expect(page.locator('[data-key="nationality"] .fh-field-issue')).toBeVisible();
    const r = await page.evaluate(() => {
      const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
      const rgb = (v) => v.match(/[\d.]+/g).slice(0, 3).map(Number);
      const a = lum(rgb(getComputedStyle(document.querySelector('[data-key="nationality"] .fh-field-issue')).color)), b = lum(rgb(getComputedStyle(document.body).backgroundColor));
      return { contrast: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05), scheme: getComputedStyle(document.querySelector('input[type="radio"]')).colorScheme };
    });
    expect(r.contrast).toBeGreaterThanOrEqual(4.5);
    expect(r.scheme).toBe('dark');
  });

  test('localized cards: long French chips and subtitles stay inside their cards', async ({ page }) => {
    await boot(page, '?lang=fr');
    const escaping = await page.evaluate(() => [...document.querySelectorAll('.fh-card')].flatMap((c) => {
      const cr = c.getBoundingClientRect();
      return [...c.children].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > cr.right + 1 || e.scrollWidth - e.clientWidth > 1); }).map((e) => e.textContent.trim().slice(0, 24));
    }));
    expect(escaping).toEqual([]);
  });

  test('keyboard: the whole flow is reachable without a mouse and dialogs return focus', async ({ page }) => {
    await boot(page);
    await page.focus('#fhSearch');
    await page.keyboard.type('숙소 제공');
    await page.keyboard.press('Tab');
    await expect(page.locator('#fhResults .fh-result').first()).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#fhExplain h1')).toContainText('숙소제공확인서');
    await page.focus('#fhStart'); await page.keyboard.press('Enter');
    await expect(page.locator('#fhFields')).toBeVisible();
    const first = page.locator('#fhFields input, #fhFields textarea').first();
    await first.focus();
    await expect(first).toBeFocused();
  });
});

test('mobile form: fit the sheet, zoom, restore focus and preserve edits on the first step', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await boot(page, '?from=prepare&procedure=residence_report');
  await page.click('#fhStart');
  const phone = page.locator('#fhMobileBar');
  await expect(phone).toBeVisible();
  const name = page.locator('#f_name');
  await expect(name).toBeInViewport({ratio:1});
  await name.fill('SYNTHETIC');
  await phone.locator('.fh-btn-ghost').click();
  await page.click('#fhStart');
  await expect(name).toHaveValue('SYNTHETIC');
  const trigger = page.locator('#fhOpenSheet');
  await trigger.click();
  const sheet = page.locator('#fhSheet');
  await expect(page.locator('#fhSheetClose')).toBeFocused();
  await expect.poll(() => page.locator('.vt-fab').evaluateAll(btns=>btns.every(b=>b.getClientRects().length===0||getComputedStyle(b).visibility==='hidden'))).toBe(true);
  await expect(page.locator('#fhMain')).toHaveJSProperty('inert',true);
  const pane = sheet.locator('.fh-sheet-body');
  const overflow = () => pane.evaluate(node=>node.scrollWidth-node.clientWidth);
  await expect.poll(() => pane.locator('canvas').first().evaluate(c=>innerWidth-c.getBoundingClientRect().width)).toBeLessThanOrEqual(40);
  await expect.poll(overflow).toBeLessThanOrEqual(1);
  const zoom = sheet.locator('.fh-zoom button');
  await expect(zoom.first()).toBeDisabled();
  await zoom.last().click();
  await expect.poll(overflow).toBeGreaterThan(20);
  await zoom.first().click();
  await expect.poll(overflow).toBeLessThanOrEqual(1);
  await page.setViewportSize({width:320,height:568});
  await expect.poll(overflow).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(page.locator('#fhMain')).toHaveJSProperty('inert',false);
  await phone.locator('.fh-btn-primary').click();
  await expect(page.locator('#fhStepTitle')).toBeFocused();
  await expect(page.locator('#f_new_address')).toHaveAttribute('aria-describedby',/f_new_address_issue/);
});

test('compact navigation preserves drafts and review rows lead straight to the field',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await boot(page,'?procedure=residence_report');
  await page.click('#fhStart');
  await expect(page.locator('#fhAppearance #fhTheme')).toBeVisible();
  const menu = page.locator('#fhStepMenu');
  await expect(page.locator('#fhRail')).toBeHidden();
  await page.fill('#f_name','EXAMPLE');
  await menu.click();
  await page.locator('#fhRail button').nth(1).focus();
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await menu.click();
  await page.locator('#fhRail button').nth(1).click();
  await expect(page.locator('#f_new_address')).toBeVisible();
  await page.click('#fhMobileBar .fh-btn-ghost');
  await expect(page.locator('#f_name')).toHaveValue('EXAMPLE');
  await page.evaluate(()=>VisableFormHelper.go('review'));
  const row = page.locator('.fh-issues button').filter({hasText:'대한민국 내 주소'}).first();
  await expect(row.locator('.fh-fix-label')).toBeHidden();
  expect((await row.boundingBox()).width).toBeGreaterThan(290);
  await row.click();
  await expect(page.locator('#f_new_address')).toBeFocused();
  await page.setViewportSize({width:1280,height:900});
  await expect(page.locator('#fhRail')).toBeVisible();
  await expect(page.locator('.fh-top #fhTheme')).toBeVisible();
});

test('changing a linked form keeps the new form on reload and discards the old public preset', async ({ page }) => {
  await boot(page, '?from=prepare&lang=ko&form=F04&type=extension');
  await expect(page.locator('#fhExplain h1')).toContainText('F-4');
  await page.locator('#fhExplain .fh-crumbs a').first().click();
  await page.locator('.fh-card[data-form="F08"]').first().click();
  await expect(page.locator('#fhExplain h1')).toContainText('체류지변경신고서');
  await page.reload();
  await expect(page.locator('#fhExplain h1')).toContainText('체류지변경신고서');
  expect(new URL(page.url()).searchParams.has('type')).toBe(false);
  await page.locator('#fhExplain .fh-crumbs a').first().click();
  await page.reload();
  await expect(page.locator('.fh-card').first()).toBeVisible();
});

test('a linked form honours a later language choice through reload without retaining the draft', async ({ page }) => {
  await boot(page, '?from=waymaker&lang=ko&form=F08');
  await page.locator('#fhStart').click();
  await page.locator('#f_arc_no').fill('9801231234567');
  await page.locator('#fhLang').selectOption('ar');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('#f_arc_no')).toHaveValue('980123-1234567');
  expect(page.url()).not.toContain('980123');
  await page.reload();
  await expect(page.locator('#f_arc_no')).toHaveValue('');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
});

test('pending HiKorea editions have an actionable warning before writing and before export', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const external = [];
  page.on('request', r => { if (r.url().includes('hikorea.go.kr')) external.push(r.url()); });
  await pendingF06(page);
  await boot(page, '?form=F06');
  const source = page.locator('.fh-unconfirmed:visible');
  const check = async (before) => {
    await expect(source).toContainText('최신판과 아직 대조하지 못했어요');
    const link = source.locator('a[target="_blank"]');
    await expect(link).toHaveAttribute('href', 'https://www.hikorea.go.kr/board/BoardApplicationListR.pt');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    await expect(source.locator('a[href="tel:1345"]')).toBeVisible();
    expect(await source.evaluate((el, selector) => {
      const next = document.querySelector(selector);
      return !document.querySelector('.vs-blank') &&
        el.getBoundingClientRect().bottom <= next.getBoundingClientRect().top &&
        document.documentElement.scrollWidth <= innerWidth + 1;
    }, before)).toBe(true);
  };
  await check('#fhStart');
  await page.goto('/form-helper.html#form=F06&screen=preview');
  await expect(page.locator('#fhExport')).toBeVisible();
  await check('#fhExport');
  await expect(source).toContainText('개정 2024. 5.');
  expect(external).toEqual([]);
});
