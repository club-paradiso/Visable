import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const route = (code = 'c-0108', lang = 'ko') =>
  `/immigration-checklists.html?procedure=${code[0] === 'e' ? 'extension' : 'change'}&scenario=${code}&lang=${lang}`;
const card = '#doc-chk-c-0108-4';
const row = (page, idx, record = 'c-0108') =>
  page.locator('.checklist-item').filter({ has: page.locator(`#doc-chk-${record}-${idx}`) });
const panel = '#documentLibrary';
const errors = new WeakMap();
test.beforeEach(async ({ page }) => {
  errors.set(page, []);
  page.on('pageerror', (e) => errors.get(page).push(e.message));
  await page.route('https://**', (r) => r.abort());
  await page.route('**/api/**', (r) => r.abort());
});
test.afterEach(async ({ page }) => expect(errors.get(page)).toEqual([]));

test('one alternative, two terms, one original item and no mutation of progress', async ({ page }) => {
  await page.goto(route('e-0666'));
  const item = row(page, 7, 'e-0666');
  const trigger = item.getByRole('button');
  await expect(trigger).toHaveAttribute('data-library', '');
  await expect(item.locator('input')).toHaveCount(1);
  await expect(item).toContainText('사업자등록증 사본 또는 법인등기부등본');
  await page.locator('#doc-chk-e-0666-0').check();
  const before = await page.locator('#progress-fraction').innerText();
  await trigger.click();
  const sheet = page.locator(panel);
  await expect(sheet.locator('.dl-title')).toHaveText('사업자등록증 사본 또는 법인등기부등본');
  await expect(sheet.locator('.dl-note').first()).toContainText('인정되는 대안');
  await expect(sheet.locator('[data-dl-form]')).toHaveCount(0);
  await expect(sheet.locator('.dl-links a').first()).toHaveAttribute(
    'href',
    /manual\.html\?lang=ko#c-E-7\.s\.extend$/,
  );
  await expect(sheet.locator('input[type=checkbox]')).toHaveCount(0);
  const words = sheet.locator('.dl-list button');
  await expect(words).toHaveText(['사업자등록증', '법인등기사항증명서']);
  for (const i of [0, 1]) {
    const selected = await words.nth(i).textContent();
    await words.nth(i).click();
    await expect(sheet.locator('.dl-title')).toHaveText(selected);
    await expect(sheet.locator('.dl-rule')).toHaveCount(0);
    await sheet.locator('header button').first().click();
    await expect(words.nth(i)).toBeFocused();
  }
  await sheet.locator('.dl-source summary').click();
  await expect(sheet.locator('.dl-source')).toContainText('666');
  await expect(sheet.locator('.dl-source')).toContainText('사업자등록증 사본 또는 법인등기부등본');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(item.locator('input')).not.toBeChecked();
  await expect(page.locator('#progress-fraction')).toHaveText(before);
});

test('abbreviations and exact entries retain their separate scope and language', async ({ page }) => {
  await page.goto(route('c-0108', 'vi'));
  await row(page, 4).getByRole('button').click();
  const sheet = page.locator(panel);
  await expect(sheet.locator('.dl-title')).toHaveText('등록증(해당자)');
  await expect(sheet.locator('.dl-title')).toHaveAttribute('lang', 'ko');
  await expect(sheet.locator('.dl-canonical')).toContainText('Nộp nếu');
  await expect(sheet.locator('.dl-list button')).toHaveCount(1);
  await expect(sheet.locator('.dl-list button')).toContainText('외국인등록증');
  await expect(sheet.locator('.dl-list button')).toHaveAttribute('lang', 'vi');
  await expect(sheet.locator('.dl-source summary')).toContainText('2026.09');
  await page.keyboard.press('Escape');
  await expect(page.locator(card)).not.toBeChecked();
  await row(page, 1).getByRole('button').click();
  await expect(sheet.locator('.dl-rule')).toContainText('D-4-3');
  await expect(sheet.locator('.dl-rule')).toContainText('여권');
  await expect(sheet.locator('a[href^="manual."]').first()).toHaveAttribute(
    'href',
    /lang=vi#c-D-4\.s\.change$/,
  );
  await expect(sheet.locator('.dl-source')).toContainText('고교 이하 유학');
});

test('a row without an explanation opens its own source, including when the dictionary is offline', async ({
  page,
}) => {
  await page.route('**/doc_master.json*', (r) => r.abort());
  await page.goto(route());
  const sheet = page.locator(panel);
  await row(page, 8).getByRole('button').click();
  await expect(sheet.locator('.dl-title')).toHaveText('최종학력');
  await expect(sheet.locator('.dl-source')).toHaveAttribute('open', /.*/);
  await expect(sheet.locator('.dl-source')).toContainText('최종학력');
  await expect(sheet.locator('.dl-list button,[data-dl-form]')).toHaveCount(0);
  await expect(sheet.locator('.dl-note').first()).toContainText('설명은 확인되지');
  await page.keyboard.press('Escape');
  await row(page, 1).getByRole('button').click();
  await expect(sheet.getByRole('alert')).toBeVisible();
  await expect(sheet.locator('.dl-rule')).toContainText('여권');
  await expect(sheet.locator('.dl-source')).toContainText('고교 이하 유학');
  await expect(sheet.locator('a[href^="manual."]')).toBeVisible();
  await page.keyboard.press('Escape');
  await row(page, 4).getByRole('button').click();
  await expect(sheet.getByRole('alert')).toBeVisible();
  await expect(sheet.locator('.dl-source')).toContainText('등록증(해당자)');
  await page.unroute('**/doc_master.json*');
  await sheet.locator('.dl-list button').click();
  await expect(sheet.locator('.dl-list button')).toHaveText('외국인등록증');
  await expect(sheet.locator('[role=alert]')).toHaveCount(0);
  await expect(sheet.locator('.dl-title')).toBeFocused();
});

test('a different approved snapshot does not borrow the edition or turn source text into markup', async ({
  page,
}) => {
  const release = Object.fromEntries(
    ['extension', 'change', 'registration'].map((key) => [
      key,
      JSON.parse(readFileSync('data/immigration-checklists/' + key + '-202609.json', 'utf8')),
    ]),
  );
  delete release.change.source_document_date;
  const record = release.change.items.find((r) => r.id === 'c-0108');
  record.note_text = '<img id="injected" src=x onerror="window.invalid=true">';
  await page.route('**/api/checklists/published*', (r) => r.fulfill({ json: release }));
  await page.goto(route());
  await row(page, 1).getByRole('button').click();
  await expect(page.locator('#summary-provenance')).not.toContainText('2026.09');
  const source = page.locator(panel + ' .dl-source');
  await source.locator('summary').click();
  await expect(source).toContainText(record.note_text);
  await expect(source).not.toContainText('2026.09');
  await expect(page.locator('#injected')).toHaveCount(0);
  expect(await page.evaluate(() => window.invalid)).toBeUndefined();
});

test('F-4 extension abbreviations open the dedicated application without changing their source keys', async ({
  page,
}) => {
  for (const [record, idx, raw] of [
    ['e-0764', 0, '신청서'],
    ['e-0765', 0, '신청서'],
    ['e-0821', 2, '통합신청서'],
  ]) {
    await page.goto(route(record));
    const item = row(page, idx, record);
    await expect(item.locator('.checklist-doc-name')).toHaveText('재외동포 통합신청서');
    await expect(item.locator('.checklist-form-helper-link')).toHaveCount(0);
    const trigger = item.getByRole('button');
    await expect(trigger).toHaveAttribute('data-library', 'doc_form_f04', { timeout: 3000 });
    await trigger.click();
    const sheet = page.locator(panel);
    await expect(sheet.locator('.dl-rule p').first()).toHaveText(raw);
    await expect(sheet.locator('[data-dl-form]')).toHaveAttribute(
      'href',
      /^form-helper\.html\?form=F04&type=extension&lang=ko$/,
    );
    await expect(sheet.locator('[href*="F01"]')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(item.getByRole('checkbox')).not.toBeChecked();
  }
});

test('a different numbered, conditional or unrelated application is never rewritten to a generic form', async ({
  page,
}) => {
  await page.goto(route());
  const labels = [
    '신청서(별지 제1호)',
    '신청서(별지 제34호의3)',
    '신청서 (소속 기관 양식)',
    '신청서 또는 확인서',
  ];
  const result = await page.evaluate((labels) => {
    const parse = window.__VISABLE_INTERNALS.parseRequiredDocsStructured;
    return labels.map((label) => {
      const item = parse(label, { status_code: 'D-2' }).items[0];
      return [item.displayLabel, item.isFormHelper, item.applicationRef || ''];
    });
  }, labels);
  expect(result).toEqual(labels.map((label) => [label, false, '']));
});

test('a choice can have conditions without adding tasks, and the case exception stays separate', async ({
  page,
}) => {
  await page.goto(route('e-0713'));
  const option = row(page, 7, 'e-0713');
  await expect(option.locator('input')).toHaveCount(1);
  await expect(option.locator('.alternative-badge')).toHaveText('조건과 선택지 확인', { timeout: 3000 });
  await expect(option).toContainText('임신 시 임신진단서 또는 산모수첩');
  await option.getByRole('button').click();
  const dialog = page.locator(panel);
  await expect(dialog.locator('.dl-canonical')).toContainText('조건과 선택지 확인');
  await expect(dialog.locator('.dl-case summary')).toContainText('신청 상황 전체');
  await dialog.locator('.dl-case summary').click();
  await expect(dialog.locator('.dl-case p')).toHaveText('자녀가 양자이면 초청인 입양관계증명서');
  await page.keyboard.press('Escape');
  await expect(option.getByRole('checkbox')).not.toBeChecked();
  await page.goto(route('e-0666'));
  const proof = row(page, 6, 'e-0666');
  await expect(proof.locator('.alternative-badge')).toHaveText('조건과 선택지 확인');
  await proof.getByRole('button').click();
  await expect(dialog.locator('.dl-case')).toHaveAttribute('open', /.*/);
  await expect(dialog.locator('.dl-case p')).toContainText('원천징수부로 대체 가능한 범위');
  await dialog.locator('.dl-list button').first().click();
  await expect(dialog.locator('.dl-case')).toHaveCount(0);
  await dialog.locator('header button').first().click();
  await expect(dialog.locator('.dl-case p')).toBeVisible();
  await page.keyboard.press('Escape');
  await row(page, 0, 'e-0666').getByRole('button').click();
  await expect(dialog.locator('.dl-case')).not.toHaveAttribute('open', /.*/);
  await dialog.locator('.dl-case summary').click();
  await expect(dialog.locator('.dl-case p')).toContainText('원천징수부로 대체 가능한 범위');
  await expect(dialog.locator('.dl-rule')).not.toContainText('원천징수부');
});

test('exemptions, choices inside a parenthesis and numbered durations remain distinct', async ({ page }) => {
  await page.goto(route('e-0604'));
  const receipt = row(page, 8, 'e-0604');
  await expect(receipt.getByRole('checkbox')).toHaveCount(1);
  await expect(receipt.locator('.alternative-badge')).toHaveText('선택 조건 확인', { timeout: 3000 });
  await page.goto('/immigration-checklists.html?procedure=registration&scenario=r-0495&lang=ko');
  const exempt = row(page, 4, 'r-0495');
  await expect(exempt.locator('.conditional-badge-inline')).toHaveText('조건과 예외 확인');
  await exempt.getByRole('checkbox').check();
  await expect(exempt.locator('.conditional-badge-inline')).toBeVisible();
  const parsed = await page.evaluate(() => {
    const parse = window.__VISABLE_INTERNALS.parseRequiredDocsStructured;
    return [
      '체류 중 1년간의 활동',
      '학위증 또는 경력증명서',
      '신청서(대체 불가)',
      '선택경로: 증명 / 통장',
    ].map((s) => parse(s, { status_code: 'D-2' }).items.map((d) => d.type));
  });
  expect(parsed).toEqual([['mandatory'], ['alternative'], ['mandatory'], ['alternative']]);
});
