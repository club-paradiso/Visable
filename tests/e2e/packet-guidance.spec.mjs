import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Exercise the actual deterministic public packet builder offline. No mock
// evidence, paid provider, personal record or connection to a live server.
let samples;
function packets() {
  if (!samples)
    samples = JSON.parse(
      execFileSync(
        'python3',
        [
          '-c',
          `
from services.procedure_packet_builder import build_procedure_packet as packet
import json
result = {code:packet(code,"extension") for code in ("D-2","D-2-2","D-4","D-4-7","F-4","F-5","E-7")}
result["C-3"] = packet("C-3","visaIssuance")
result["C-3-change"] = packet("C-3","statusChange")
result["E-10"] = packet("E-10","registration")
result["F-4-registration"] = packet("F-4","registration")
print(json.dumps(result))
`,
        ],
        { cwd: fileURLToPath(new URL('../../backend/', import.meta.url)), encoding: 'utf8' },
      ),
    );
  return samples;
}
const key = 'paradiso_waymaker_checklist_v2:D-2:extension';
let respond;
test.beforeEach(async ({ page }) => {
  const attempts = [];
  respond = (code) => packets()[code];
  await page.addInitScript(() => {
    window.PARADISO_ANALYTICS = {
      track: (event, p) => {
        if (event.startsWith('waymaker_')) (window.__tracked ||= []).push(p);
      },
    };
  });
  await page.route('**/*', (r) => {
    const u = new URL(r.request().url());
    if (u.pathname === '/api/procedure-packet') {
      const json = respond(u.searchParams.get('status'));
      if (!json) return r.abort();
      return r.fulfill({ json });
    }
    if (u.pathname === '/api/ask') attempts.push(u.pathname);
    if (u.pathname.startsWith('/api/') || u.protocol === 'https:') return r.abort();
    return r.continue();
  });
  page.on('close', () => {
    expect(attempts).toHaveLength(0);
  });
});
async function drive(page, code = 'D-2', task = '체류기간 연장') {
  await page.goto('/ai.html?nav=1&lang=ko');
  await page.locator('.wm-intro .wm-btn-primary').click();
  await page.locator('.wm-chip', { hasText: '한국 내' }).click();
  const family = code.split('-').slice(0, 2).join('-');
  await page.locator('.wm-search').fill(family);
  await page
    .locator('.wm-status-code')
    .filter({ hasText: new RegExp('^' + family + '$') })
    .first()
    .click();
  await page.locator('.wm-proc-row', { hasText: task }).first().click();
  await page.locator('.wm-status-results,.wm-packet-title,.wm-loading').first().waitFor();
  if (await page.locator('.wm-status-results').isVisible()) {
    if (code === family) await page.locator('.wm-status-row', { hasText: '잘 모르겠어요' }).click();
    else
      await page
        .locator('.wm-status-code', { hasText: new RegExp('^' + code + '$') })
        .first()
        .click();
  }
  await expect(page.locator('.wm-packet-title')).toContainText(code);
  await expect(page.locator('.wm-actionbar')).not.toHaveCSS('position', 'sticky');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
}
test('check a cited document, review the same edition and import only an exact confirmed match', async ({
  page,
}) => {
  await drive(page);
  const cb = page.locator('.wm-doc-check');
  await expect(cb).toHaveCount(8);
  await page.locator('.wm-doc-help').nth(1).click();
  const sheet = page.locator('#documentLibrary');
  await expect(sheet).toContainText('여권');
  await expect(sheet.locator('a[href*="261102.pdf#page=44"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(page.locator('.wm-doc-help').nth(1)).toBeFocused();
  await cb.nth(1).check();
  await cb.last().check();
  const record = await page.evaluate(
    (k) => [localStorage.getItem(k), JSON.parse(sessionStorage.getItem(k)), window.__tracked || []],
    key,
  );
  expect(record[0]).toBeNull();
  expect(record[1].checks).toHaveLength(2);
  expect(record[1].matches).toHaveLength(1);
  expect(JSON.stringify(record[1])).not.toMatch(/여권|신청서|수료/);
  expect(record[2]).toEqual([]);
  await page.locator('.wm-stay-link').click();
  await expect(page).toHaveURL(/prepare\.html/);
  expect(page.url()).not.toMatch(/D-2|current=|extension/);
  await expect(page.locator('#current')).toHaveValue('D-2');
  await expect(page.locator('.packet-import')).toHaveCount(0);
  await page.click('#review');
  await expect(page.locator('.packet-import')).toContainText('여권');
  await expect(page.locator('.item input:checked')).toHaveCount(0);
  await page.locator('.packet-import button').click();
  await expect(page.locator('.item input:checked')).toHaveCount(1);
  await expect(page.locator('.item').filter({ hasText: '여권' }).locator('input:checked')).toHaveCount(1);
});
test('device save, source revision isolation, conflicting writes, and user deletion', async ({ page }) => {
  await drive(page);
  const cb = page.locator('.wm-doc-check').nth(1);
  await cb.check();
  await page.locator('.wm-checklist-save').click();
  const before = await page.evaluate((k) => [localStorage.getItem(k), sessionStorage.getItem(k)], key);
  expect(before[0]).toBeTruthy();
  expect(before[1]).toBeNull();
  await drive(page);
  await expect(cb).toBeChecked();
  respond = (code) => ({ ...packets()[code], version: 'test-next-edition' });
  await drive(page);
  await expect(cb).not.toBeChecked();
  await expect(page.locator('.wm-checklist-status')).toContainText('목록이 바뀌어');
  await page.evaluate((k) => localStorage.setItem(k, 'different-tab'), key);
  page.on('dialog', (d) => d.accept());
  await cb.check();
  await page.locator('.wm-checklist-save').click();
  await expect(page.locator('.wm-checklist-status')).toContainText('다른 탭');
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBe('different-tab');
  await page.evaluate(([k, r]) => localStorage.setItem(k, r), [key, before[0]]);
  await drive(page);
  await page.locator('.wm-checklist-erase').click();
  await expect(cb).not.toBeChecked();
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
  expect(await page.evaluate((k) => sessionStorage.getItem(k), key)).toBeNull();
});
test('subtype choice and family fallback both require explicit navigation', async ({ page }) => {
  await drive(page, 'D-2-2');
  await expect(page.locator('.wm-doc-check')).toHaveCount(0);
  await page.locator('.wm-related-scope button').click();
  await expect(page.locator('.wm-code-chip')).toHaveText('D-2');
  await expect(page.locator('.wm-doc-check')).toHaveCount(8);
  await drive(page, 'D-4');
  await expect(page.locator('.wm-doc-check')).toHaveCount(0);
  await expect(page.locator('.wm-related-scope button')).toHaveCount(2);
  await page.locator('.wm-related-scope button', { hasText: 'D-4-7' }).click();
  await expect(page.locator('.wm-doc-check')).toHaveCount(9);
  await expect(page.locator('.wm-code-chip')).toHaveText('D-4-7');
  await page.locator('.wm-head .wm-btn').click();
  await expect(page.locator('.wm-code-chip')).toHaveText('D-4');
  await expect(page.locator('.wm-related-scope button')).toHaveCount(2);
  await page.locator('.wm-head .wm-btn').click();
  await expect(page.locator('.wm-status-row').first()).toContainText('잘 모르겠어요');
});
test('protect against wrong status, wrong procedure or network failure and retry safely', async ({
  page,
}) => {
  let n = 0;
  respond = (code) =>
    [packets()['E-7'], { ...packets()[code], packetType: 'status_change' }, null, packets()[code]][n++];
  await drive(page);
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.wm-card-warn')).toBeVisible();
    await expect(page.locator('.wm-doc-row')).toHaveCount(0);
    await page.locator('.wm-card-warn button').click();
  }
  await expect(page.locator('.wm-doc-check')).toHaveCount(8);
});
test('conditional requirements and source pages survive a blocked clipboard, money estimates stay hidden', async ({
  page,
}) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { value: undefined }));
  respond = (code) => ({
    ...packets()[code],
    fees: { sourceBacked: false, items: [{ amountKo: 'UNVERIFIED_AMOUNT', labelKo: 'UNVERIFIED_LABEL' }] },
  });
  await drive(page, 'E-10', '외국인등록');
  await expect(page.locator('.wm-doc-cond').filter({ hasText: '밀봉' })).toHaveCount(2);
  await page.locator('.wm-checklist-copy').click();
  await expect(page.locator('.wm-copy-text')).toHaveValue(/밀봉/);
  await expect(page.locator('.wm-copy-text')).toHaveValue(/2026\.11.*pp\./);
  await expect(page.locator('.wm-packet')).not.toContainText('UNVERIFIED');
});
test('pre-entry application and permanent card renewal do not offer a domestic extension', async ({
  page,
}) => {
  await drive(page, 'C-3', '사증발급');
  await expect(page.locator('.wm-docs')).toContainText('사증발급신청서');
  await expect(page.locator('.wm-docs')).not.toContainText('통합신청서');
  await expect(page.locator('.wm-actionbar a[href^="https://www.visa.go.kr"]')).toBeVisible();
  await drive(page, 'F-5', '영주증 재발급');
  await expect(page.locator('.wm-packet-title')).toContainText('영주증 재발급');
  await expect(page.locator('.wm-form-helper-link,.wm-stay-link')).toHaveCount(0);
});

test('first entry, compact exact codes and language changes keep context without a guessed status', async ({
  page,
}) => {
  const catalogCalls = [];
  page.on('request', (r) => {
    const url = new URL(r.url());
    if (/(navigator-catalog\.json|api\/visas|visa_data\.json)$/.test(url.pathname))
      catalogCalls.push(url.pathname);
  });
  await page.goto('/ai.html?nav=1&lang=ko');
  await page.locator('.wm-intro .wm-btn-primary').click();
  await page.locator('.wm-chip', { hasText: '한국 밖' }).click();
  await page.locator('.wm-status-special').first().click();
  await expect(page.locator('.wm-step a[href$="#purpose"]')).toBeVisible();
  await expect(page.locator('.wm-step a[href$="#short-stay"]')).toBeVisible();
  await page.locator('.wm-step button', { hasText: '비자 코드' }).click();
  await page.locator('.wm-search').fill('D22');
  await expect(page.locator('.wm-status-code')).toHaveText('D-2-2');
  await page.locator('.wm-lang-toggle').click();
  await expect(page.locator('.wm-chip')).toHaveCount(15);
  await page.locator('.wm-chip', { hasText: 'Türkçe' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
  await expect(page.locator('.wm-search')).toHaveValue('D22');
  await page.locator('.wm-search').fill('F-2-6');
  await expect(page.locator('.wm-status-results')).toContainText('2019-10-01');
  await page.locator('.wm-search').fill('D-2-99');
  await expect(page.locator('.wm-status-code')).toHaveCount(0);
  await page.locator('.wm-search').fill('marriage');
  await expect(page.locator('.wm-status-code').first()).toHaveText('F-6');
  await page.locator('.wm-search').fill('C3');
  await page.locator('.wm-search').press('Enter');
  await expect(page.locator('.wm-proc-row')).toHaveCount(1);
  await expect(page.locator('.wm-proc-list a[href*="manual.html"]')).toHaveAttribute('href', /\.v\.consul/);
  expect(catalogCalls).toEqual(['/data/navigator-catalog.json']);
  expect(page.url()).not.toMatch(/C3|D22|marriage/);
});
test('an explicit exact subtype and a private draft survive a language switch', async ({ page }) => {
  await page.goto('/ai.html?nav=1&lang=ko');
  await page.locator('.wm-intro .wm-btn-primary').click();
  await page.locator('.wm-chip', { hasText: '한국 내' }).click();
  await page.locator('.wm-search').fill('d 2 2');
  await page.locator('.wm-status-row').first().click();
  await expect(page.locator('.wm-context-line')).toContainText('D-2-2');
  await page.locator('.wm-proc-row', { hasText: '체류기간 연장' }).click();
  await expect(page.locator('.wm-packet-title')).toContainText('D-2-2');
  await page.locator('.wm-ai-wrap > button').click();
  await page.locator('.wm-ai-input').fill('unsent follow-up');
  await page.locator('.wm-lang-toggle').click();
  await page.locator('.wm-chip', { hasText: 'Українська' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'uk');
  await expect(page.locator('.wm-ai-input')).toHaveValue('unsent follow-up');
  await expect(page.locator('.wm-related-scope')).toContainText('підтипу');
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state, location.search])),
  ).not.toContain('unsent');
});
test('missing catalog falls back and blocked storage never claims persistence', async ({ page }) => {
  await page.route('**/data/navigator-catalog.json', (r) => r.abort());
  await page.addInitScript(() => {
    const denied = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    Object.defineProperties(window, { localStorage: { get: denied }, sessionStorage: { get: denied } });
  });
  await drive(page);
  await page.locator('.wm-doc-check').nth(1).check();
  await expect(page.locator('.wm-progress-count')).toContainText('1 / 8');
  await expect(page.locator('.wm-store-mode')).toContainText('화면에서만');
  await expect(page.locator('.wm-checklist-save')).toBeHidden();
});
test('checklists never move across an out-of-range citation, conditional line or revised task', async ({
  page,
}) => {
  respond = (code) => {
    const next = structuredClone(packets()[code]);
    next.documents.commonDocs[1].sourceRefs[0].pageRange = 'pp. 44-45';
    next.documents.commonDocs[2].conditionKo = '해당자';
    return next;
  };
  await drive(page);
  for (const i of [1, 2]) await page.locator('.wm-doc-check').nth(i).check();
  const state = await page.evaluate((k) => JSON.parse(sessionStorage.getItem(k)), key);
  expect(state.checks).toHaveLength(2);
  expect(state.matches).toEqual([]);
});

test('browser back closes the document and moves between questions without putting choices in history', async ({
  page,
}) => {
  const hits = [];
  page.on('request', (r) => {
    if (r.url().includes('procedure-packet')) hits.push(1);
  });
  await drive(page);
  const check = page.locator('.wm-doc-check').nth(2);
  await check.check();
  const trigger = page.locator('.wm-doc-help').nth(2);
  await trigger.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const y = await trigger.evaluate((el) => el.getBoundingClientRect().top);
  const before = await page.evaluate(() => history.state.wmView);
  await trigger.click();
  await expect(page.locator('#documentLibrary')).toBeVisible();
  await expect.poll(() => page.evaluate(() => history.state.wmView)).toBe(before + 1);
  await page.goBack();
  await expect(page.locator('#documentLibrary')).toBeHidden();
  await expect(trigger).toBeFocused();
  await expect(check).toBeChecked();
  expect(Math.abs((await trigger.evaluate((el) => el.getBoundingClientRect().top)) - y)).toBeLessThan(4);
  await page.goBack();
  await expect(page.locator('.wm-status-special')).toBeVisible();
  await page.goForward();
  await expect(check).toBeChecked();
  expect(hits).toHaveLength(1);
  for (let i = 0; i < 3; i++) await page.goBack();
  await expect(page.locator('.wm-search')).toHaveValue('D-2');
  expect(await page.evaluate(() => JSON.stringify([history.state, location.href]))).not.toMatch(
    /D-2|extension/,
  );
});
test('legacy marks require review, stay intact until removal and never auto-transfer to My Stay', async ({
  page,
}) => {
  const old = key.replace('_v2:', '_v1:');
  await page.addInitScript((k) => localStorage.setItem(k, JSON.stringify({ 'common:여권:1': true })), old);
  await drive(page);
  await expect(page.locator('.wm-doc-check:checked')).toHaveCount(0);
  await page.locator('.wm-old-checks summary').click();
  await expect(page.locator('.wm-old-checks')).toContainText('여권');
  await page.locator('.wm-old-checks button').click();
  await expect(page.locator('.wm-doc-check').nth(1)).toBeChecked();
  expect(await page.evaluate((k) => !!localStorage.getItem(k), old)).toBe(true);
  page.on('dialog', (d) => d.accept());
  await page.locator('.wm-checklist-erase').click();
  await expect(page.locator('.wm-doc-check:checked')).toHaveCount(0);
  expect(
    await page.evaluate(
      (k) => [
        localStorage.getItem(k),
        Object.keys(sessionStorage).filter((k) => k.startsWith('paradiso_waymaker_checklist')),
      ],
      old,
    ),
  ).toEqual([null, []]);
});

test('F-4 uses Annex 1, retains the conditions and opens only its public form preset', async ({ page }) => {
  await drive(page, 'F-4');
  const root = page.locator('#waymakerNavigatorRoot');
  await expect(root).not.toContainText('제34호');
  await expect(root.locator('.wm-doc-row').first()).toContainText('표기가 다릅니다');
  await expect(root.locator('.wm-doc-row').last()).toContainText(
    '임대차계약서 또는 부동산등기사항전부증명서',
  );
  await root.locator('.wm-doc-help').first().click();
  await expect(page.locator('#documentLibrary a[href*="F04"]').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await root.locator('.wm-form-helper-link').click();
  await expect(page.locator('#fhStart')).toBeVisible();
  const url = new URL(page.url());
  expect(Object.fromEntries(url.searchParams)).toEqual({
    from: 'waymaker',
    form: 'F04',
    type: 'extension',
    lang: 'ko',
  });
  await page.locator('#fhStart').click();
  await expect(page.locator('input[type="radio"][value="extension"]')).toBeChecked();
});

test('older re-entry links still select the printed F01 checkbox', async ({ page }) => {
  await page.goto('/form-helper.html?source=waymaker&form=F01&type=reentry_permission&lang=ko');
  await page.locator('#fhStart').click();
  await expect(page.locator('input[type="radio"][value="reentry_permit"]')).toBeChecked();
});

test('F-4 starts with a domestic residence report and keeps the printed choice after a language change', async ({
  page,
}) => {
  respond = () => packets()['F-4-registration'];
  await drive(page, 'F-4', '국내거소신고');
  await expect(page.locator('.wm-packet-title')).toContainText('국내거소신고');
  const link = page.locator('.wm-form-helper-link');
  await expect(link).toHaveAttribute('href', /form=F04&type=overseas_reg/);
  await page.locator('.wm-lang-toggle').click();
  await page.getByText('Türkçe', { exact: true }).first().click();
  await expect(page.locator('.wm-packet-title')).not.toContainText('Yabancı kaydı');
  await expect(link).toHaveAttribute('href', /form=F04&type=overseas_reg&lang=tr/);
  await link.click();
  await page.locator('#fhStart').click();
  await expect(page.locator('input[type="radio"][value="overseas_reg"]')).toBeChecked();
});

test('a task marked unavailable can browse blank forms without preselecting a form or purpose', async ({
  page,
}) => {
  respond = () => ({ ...packets()['C-3-change'], formHelper: { formId: 'F01', type: 'status_change' } });
  await drive(page, 'C-3', '체류자격 변경');
  await expect(page.locator('.wm-form-helper-link')).toHaveCount(0);
  const catalog = page.locator('.wm-form-catalog-link');
  await expect(catalog).toHaveText('전체 서식 보기');
  await expect(catalog).toHaveAttribute('href', 'form-helper.html?from=waymaker&lang=ko');
  await catalog.click();
  await expect(page.locator('.fh-card').first()).toBeVisible();
  expect(Object.fromEntries(new URL(page.url()).searchParams)).toEqual({ from: 'waymaker', lang: 'ko' });
  await page.evaluate(() => localStorage.setItem('paradiso:language', 'de'));
  await page.reload();
  await expect(page.locator('.fh-card').first()).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
});
