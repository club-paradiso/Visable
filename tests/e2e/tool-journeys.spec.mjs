// Real browser paths for the directory tools, with external services unavailable.
// Use only public locations and synthetic input. No reservation or submission.
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';
import { waitForScrollIdle } from './scroll-settle.mjs';

test.use({ locale: 'ko-KR' });

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(baseURL).origin && !url.pathname.startsWith('/api/')) return route.continue();
    return route.abort();
  });
});

async function openTool(page, selector) {
  await page.goto('/index.html');
  const directory = page.locator('#csTools');
  if (await directory.getAttribute('open') === null) await directory.locator('summary').click();
  await directory.locator(selector).click();
}

for (const kind of ['agent', 'med']) {
  test(kind + ': recover from no matches, inspect a result, return to the directory', async ({ page }) => {
    const entry = '[data-action="open-' + kind + '-finder"]';
    await openTool(page, entry);
    const prefix = '#' + kind + 'Finder';
    const input = page.locator(prefix + 'Keyword');
    await input.fill('zz-no-such-office-xx');
    await expect(page.locator(prefix + 'Empty')).toBeVisible();
    await input.fill('제주');
    const result = page.locator(prefix + 'List li').first();
    await expect(result).toContainText('제주');
    await expect(result.locator('a[href^="https://"]').first()).toBeVisible();
    await page.locator(prefix + 'ModalOverlay .modal-close').click();
    await expect(page.locator(prefix + 'ModalOverlay')).toBeHidden();
    await expect(page.locator('#csTools ' + entry)).toBeFocused();
  });
}

test('jurisdiction: switch province, invalidate the previous office and select a district', async ({ page }) => {
  await openTool(page, '[data-action="open-jurisdiction-modal"]');
  const province = page.locator('#jurSido'), district = page.locator('#jurSigungu');
  await province.selectOption({ label: '서울특별시' });
  await district.selectOption({ label: '종로구' });
  const office = page.locator('#jurOfficeName');
  await expect(office).toBeVisible();
  const first = await office.innerText();
  await province.selectOption({ label: '제주특별자치도' });
  await expect(office).toBeHidden();
  await district.selectOption({ label: '제주시' });
  await expect(office).toContainText('제주');
  await expect(office).not.toHaveText(first);
  await expect(page.locator('#jurOfficialSource')).toHaveAttribute('href', /^https:\/\/www\.immigration\.go\.kr\//);
});

test('short stay: missing country, retry, then reset', async ({ page }) => {
  await openTool(page, '[data-action="open-short-stay"]');
  const widget = page.locator('#shortStayChecker');
  await widget.locator('[type="submit"]').click();
  await expect(widget.locator('.ssc-error')).toBeVisible();
  const country = widget.locator('[name="country"]');
  await country.fill('Japa');
  await expect(widget.locator('[data-iso="JP"]')).toBeVisible();
  await country.press('ArrowDown');
  await expect(widget.locator('[data-iso="JP"]')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(country).toHaveValue('일본');
  await widget.locator('[name="stayDays"]').fill('5');
  await widget.locator('[type="submit"]').click();
  await expect(widget.locator('[data-ssc-result]')).toContainText('일본');
  await expect(widget.locator('.ssc-route').first()).toBeVisible();
  await widget.locator('[type="reset"]').click();
  await expect(country).toHaveValue('');
  await expect(widget.locator('[data-ssc-result]')).toBeHidden();
});

test('HiKorea: unknown status overrides a previous F-4 suggestion, including after edits', async ({ page }) => {
  await openTool(page, '[data-action="open-hikorea-guide"]');
  // Enter the same helper from a prefilled status. No external site is opened.
  await page.evaluate(() => window.ParadisoReservationHelper.open({visaCode: 'F-4-11'}));
  const helper = page.locator('#hikoreaGuideBody');
  const pick = (field, value) => helper.locator('[data-prh-field="' + field + '"][data-prh-value="' + value + '"]').click();
  await pick('purpose', 'registration');
  await pick('card', 'unsure');
  await pick('loc', 'in_korea');
  await expect(helper.locator('#prhCode')).toHaveValue('F-4-11');
  await pick('code', '__skip__');
  await expect(helper.locator('#prhCode')).toHaveValue('');
  await helper.locator('[data-prh-action="next"]').click();
  await expect(helper.locator('.prh-result-purpose')).toContainText('외국인등록');
  await expect(helper.locator('.prh-result-primary a')).toHaveAttribute('href', /^https:\/\/www\.hikorea\.go\.kr\//);
  await expect(helper.locator('[data-vcode], a[href*="F-4"]')).toHaveCount(0);
  await helper.locator('[data-prh-action="back"]').click();
  await expect(helper.locator('#prhCode')).toHaveValue('');
  await helper.locator('#prhCode').fill('F-4-11');
  await helper.locator('[data-prh-action="next"]').click();
  await expect(helper.locator('.prh-result-purpose')).toContainText('거소');
  await helper.locator('[data-prh-action="back"]').click();
  await helper.locator('#prhCode').clear();
  await helper.locator('[data-prh-action="next"]').click();
  await expect(helper.locator('.prh-result-purpose')).toContainText('외국인등록');
});

test('interview practice: recover from an empty filter and open a practice explanation', async ({ page }) => {
  await page.goto('/nationality-interview-hub.html#interview');
  await page.getByRole('tab', { name: '예상 질문 카드' }).click();
  await page.fill('#qSearch', 'zz-no-results-xx');
  await expect(page.locator('#qGrid .ni-empty')).toBeVisible();
  await page.fill('#qSearch', '');
  await page.click('#qRandom');
  await page.locator('#qGrid summary').click();
  await expect(page.locator('#qGrid .ni-q-detail').first()).toBeVisible();
  await expect(page.locator('#wmInterviewCta')).toHaveAttribute('href', /mode=naturalization_interview_prep/);
});

test('enforcement: when extraction fails, keep the editable example and show no disposition', async ({ page }) => {
  await page.goto('/enforcement.html');
  await page.locator('button[data-example]').first().click();
  const text = await page.locator('#case-text').inputValue();
  expect(text.length).toBeGreaterThan(10);
  await page.locator('#case-form [type="submit"]').click();
  await expect(page.locator('#input-error')).toBeVisible();
  await expect(page.locator('#case-text')).toHaveValue(text);
  await expect(page.locator('#case-form [type="submit"]')).toBeEnabled();
  await expect(page.locator('[data-step="3"]')).toBeHidden();
});

test('HiKorea: copy failure still exposes the result, exact code opens the right preparation', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: {writeText: () => Promise.reject(new Error('denied'))}
  }));
  await openTool(page, '[data-action="open-hikorea-guide"]');
  const helper = page.locator('#hikoreaGuideBody');
  await helper.locator('[data-prh-action="start-finder"]').click();
  for (const value of ['extension', 'unsure', 'in_korea']) {
    await helper.locator('[data-prh-value="' + value + '"]').click();
  }
  await helper.locator('#prhCode').fill('d-2-1');
  await helper.locator('[data-prh-action="next"]').click();
  await helper.locator('[data-prh-field="expiry"][data-prh-value]').click();
  await helper.locator('[data-prh-action="next"]').click();
  const purpose = await helper.locator('.prh-result-purpose').innerText();
  let copy = '';
  page.once('dialog', async dialog => {
    copy = dialog.defaultValue();
    await dialog.dismiss();
  });
  await helper.getByRole('button', {name:'결과 복사'}).click();
  await expect.poll(() => copy).toContain(purpose);
  expect(copy).not.toContain('__skip__');
  const link = helper.locator('a[href^="prepare.html"]');
  await expect(link).toHaveAttribute('href', 'prepare.html?procedure=extension&current=D-2-1');
  await link.click();
  await expect(page.locator('#current')).toHaveValue('D-2-1');
  await expect(page.locator('main h1')).toHaveText('체류기간 연장');
});

test('purpose pickers: change from study before entry to an in-country procedure', async ({ page }) => {
  await openTool(page, '[data-target="visaManualSection"]');
  const panel = page.locator('#civicBrowsePanel');
  await waitForScrollIdle(page);
  await panel.getByRole('button', { name: '유학·연수' }).press('Enter');
  await expect(panel.locator('.visa-results-grid')).toContainText('D-2');
  await panel.locator('[data-action="open-doc-modal"][data-vcode="D-2"]').click();
  await expect(page.locator('#docModalOverlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#docModalOverlay')).toBeHidden();
  await panel.locator('[data-purpose-back]').click();
  await expect(panel.getByRole('button', { name: '유학·연수' })).toBeFocused();
  await panel.locator('[data-cs-journey="post"]').click();
  await panel.locator('.visa-purpose-card').filter({hasText: '체류기간 연장'}).click();
  await expect(page.locator('#q')).toHaveValue('체류기간 연장');
  await expect(page.locator('#statusGuidance')).toBeVisible();
  await expect(page.locator('#docModalOverlay')).toBeHidden();
});

for (const q of ['D-2','E-7','F-6','D-8','E-6','체류기간 연장','체류자격 변경','재입국']) {
test('pathways: open the suggested search for '+q, async ({ page }) => {
  await openTool(page, '[data-target="pathwaySection"]');
  await waitForScrollIdle(page);
  await page.locator('#pathwaySection [data-query="'+q+'"]').click();
  await expect(page.locator('body')).toHaveClass(/searched/);
  await expect(page.locator('#q')).toHaveValue(q);
  await expect(page.locator('#statusGuidance[data-sg-kind]')).toBeVisible();
});
}

test('legal lookup: a service error is distinct from no matches, query remains editable', async ({ page }) => {
  await page.goto('/ai.html#legalSourceSearchRoot');
  const root = page.locator('#legalSourceSearchRoot');
  const input = root.locator('[data-lss-input]');
  await input.fill('출입국관리법');
  await input.press('Enter');
  await expect(root.locator('[data-lss-state="error"]')).toBeVisible();
  await expect(input).toHaveValue('출입국관리법');
  await root.locator('[data-lss-tab="precedents"]').click();
  await expect(root.locator('[data-lss-tab="precedents"]')).toHaveAttribute('aria-selected', 'true');
});

test('standalone agency directory: old bookmark, private query, safe share, CSV and reset', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('agencyRecent','malformed-old-data');
    Object.defineProperty(navigator, 'clipboard', {
      value: {writeText: value => { window.copiedLink = value; return Promise.resolve(); }}
    });
  });
  await page.goto('/agency-directory/index.html?q=legacy-search');
  await expect(page.locator('#empty')).toBeVisible();
  await expect(page.locator('#q')).toHaveValue('legacy-search');
  expect(new URL(page.url()).searchParams.has('q')).toBe(false);
  await page.locator('#q').fill('제주');
  await page.locator('#q').press('Enter');
  await expect(page.locator('#list')).toContainText('제주');
  await page.locator('#share').click();
  expect(new URL(await page.evaluate(() => window.copiedLink)).searchParams.has('q')).toBe(false);
  expect(await page.evaluate(() => localStorage.getItem('agencyRecent'))).toBe('malformed-old-data');
  const [file] = await Promise.all([page.waitForEvent('download'), page.locator('#csv').click()]);
  const csv = await readFile(await file.path(), 'utf8');
  expect(csv).toContain('기관명');
  expect(csv).toContain('제주');
  await page.locator('#reset').click();
  await expect(page.locator('#q')).toHaveValue('');
  await expect(page.locator('#recent')).toBeHidden();
});

test('pathways: do not lose a selection while the status catalogue is still downloading', async ({ page }) => {
  let resume;
  const wait = new Promise(resolve => { resume = resolve; });
  await page.route('**/visa_data.json*', async route => {
    await wait;
    return route.continue();
  });
  try {
    await openTool(page, '[data-target="pathwaySection"]');
    await expect(page.locator('#pathPicker select').first()).toBeEnabled();
    await waitForScrollIdle(page);
    expect(await page.evaluate(() => dataReady)).toBe(false);
    await page.locator('#pathwaySection [data-query="D-8"]').click();
    await expect(page.locator('body')).toHaveClass(/searched/);
    await expect(page.locator('#q')).toHaveValue('D-8');
  } finally {
    resume();
  }
  await page.waitForFunction(() => dataReady);
  await expect(page.locator('#statusGuidance[data-sg-kind]')).toBeVisible();
  await expect(page.locator('#q')).toHaveValue('D-8');
});
