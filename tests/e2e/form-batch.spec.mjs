// Synthetic, image-only AES-encrypted scan. Regenerate via tests/fixtures/build_address_scan.py.
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

const passphrase = 'Visable-demo-73';
const first = '서울특별시 중구 세종대로 110';
const third = '서울특별시 종로구 세종대로 209';
const scan = new URL('../fixtures/address-scan-locked.pdf', import.meta.url);

async function chooseScan(page) {
  await page.locator('input[accept="application/pdf"]').setInputFiles({
    name: 'private-locked-scan.pdf', mimeType: 'application/pdf', buffer: await readFile(scan)
  });
  await expect(page.locator('#fhDocPassword')).toBeVisible();
}

async function importLocked(page) {
  await page.route('https://**', route => route.abort());
  await page.goto('/form-helper.html?from=prepare&procedure=residence_report');
  await page.click('#fhStart');
  await page.click('#fhEdit .fh-open-docs');
  const messages = [];
  const writes = [];
  page.on('console', m => messages.push(m.text()));
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', request => {
    if (!/^https?:/.test(request.url())) return;
    messages.push(decodeURI(request.url()));
    if (!['GET', 'HEAD'].includes(request.method()) || request.postDataBuffer()) writes.push(request.method());
  });
  await chooseScan(page);
  return async function verifyPrivate() {
    messages.push(await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href, history.state])));
    expect(errors).toEqual([]);
    expect(writes).toEqual([]);
    expect(messages.join('\n')).not.toMatch(/private-locked-scan|Visable-demo-73|wrong-phrase|세종대로|user-corrected/);
  };
}

async function unlock(page) {
  await page.fill('#fhDocPassword', passphrase);
  await page.click('#fhUnlock');
  await expect(page.locator('#fhDocPage option')).toHaveCount(3);
  await expect(page.locator('.fh-doc-source canvas')).toBeVisible();
}

async function workersClosed(page) {
  await expect.poll(() => page.workers().filter(w =>
    /\/(pdf\.(worker|renderer)\.min\.mjs|worker\.min\.js)$/.test(w.url())).length).toBe(0);
}

test('retry a password, retain the encrypted original and forget access on close', async ({page}) => {
  const verifyPrivate = await importLocked(page);
  const password = page.locator('#fhDocPassword');
  await expect(password).toHaveAttribute('type', 'password');
  await password.fill('wrong-phrase');
  await page.click('#fhUnlock');
  await expect(page.getByText(/비밀번호가 맞지 않아요/)).toBeVisible();
  await expect(password).toHaveValue('');
  await expect(page.locator('.fh-doc-source canvas')).toBeHidden();
  await workersClosed(page);
  await unlock(page);
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.fh-doc-tools a').click()]);
  expect((await readFile(await download.path())).equals(await readFile(scan))).toBe(true);
  await page.fill('#fhDocValue','user-corrected');
  await page.keyboard.press('Escape');
  await expect(page.locator('#fhEdit .fh-open-docs')).toBeFocused();
  await page.click('#fhEdit .fh-open-docs');
  // Closing the dialog releases even the encrypted original. Reimport it explicitly.
  await expect(password).toHaveCount(0);
  await expect(page.locator('.fh-doc-tools a[href]')).toHaveCount(0);
  await expect(page.locator('#fhDocValue')).toHaveValue('');
  await chooseScan(page);
  await expect(password).toHaveValue('');
  await expect(page.locator('.fh-doc-source canvas')).toBeHidden();
  await unlock(page);
  await expect(page.locator('#fhDocValue')).toHaveValue('');
  await workersClosed(page);
  await verifyPrivate();
});

test('review multiple real OCR results, keep edits and apply only the confirmed page', async ({page}) => {
  const verifyPrivate = await importLocked(page);
  await unlock(page);
  const value = page.locator('#fhDocValue');
  const check = page.locator('#fhDocCheck');
  await page.click('#fhBatchToggle');
  await expect(page.locator('#fhBatchFrom')).toHaveValue('1');
  await expect(page.locator('#fhBatchTo')).toHaveValue('3');
  await page.click('#fhBatchStart');
  await expect(page.locator('#fhBatchResults[data-finished="true"]')).toBeVisible({timeout:35000});
  await expect(page.locator('[data-result-page="2"][data-state="empty"]')).toBeVisible();
  await workersClosed(page);
  await page.click('[data-result-page="1"]');
  await expect(value).toHaveValue(first);
  await check.check();
  await value.fill(first + ' user-corrected');
  await expect(check).not.toBeChecked();
  await page.click('[data-result-page="2"]');
  await expect(value).toHaveValue('');
  await expect(page.locator('#fhDocApply')).toBeDisabled();
  await page.click('[data-result-page="3"]');
  await expect(value).toHaveValue(third);
  await check.check();
  await page.click('[data-result-page="1"]');
  await expect(value).toHaveValue(first + ' user-corrected');
  await expect(check).not.toBeChecked();
  await page.click('#fhBatchStart');
  await expect(page.locator('#fhBatchResults[data-finished="true"]')).toBeVisible({timeout:35000});
  await page.click('[data-result-page="1"]');
  await expect(value).toHaveValue(first + ' user-corrected');
  await page.click('[data-result-page="3"]');
  await expect(value).toHaveValue(third);
  await expect(page.locator('#fhDocApply')).toBeDisabled();
  expect(await page.evaluate(() => VisableFormHelper.state.values.F08.new_address)).toBe('');
  await check.check();
  await page.click('#fhDocApply');
  await expect(page.locator('#f_new_address')).toHaveValue(third);
  await verifyPrivate();
});

test('cancel a pending OCR worker and retry only the selected range', async ({page}) => {
  const verifyPrivate = await importLocked(page);
  await unlock(page);
  await page.click('#fhBatchToggle');
  // Block only this model load, so even a warm machine must cancel a live worker.
  let resume;
  const paused = new Promise(resolve => { resume = resolve; });
  const model = '**/kor.traineddata.gz';
  await page.route(model, async route => { await paused; await route.continue(); }, {times:1});
  const loading = page.waitForRequest(model);
  try {
    await page.click('#fhBatchStart');
    await loading;
    await page.click('#fhDocStop');
  } finally { resume(); }
  await expect(page.locator('#fhBatchStart')).toBeEnabled();
  await workersClosed(page);
  await expect(page.locator('#fhDocValue')).toHaveValue('');
  await page.locator('#fhBatchFrom').selectOption('3');
  await page.click('#fhBatchStart');
  await expect(page.locator('#fhBatchResults[data-finished="true"]')).toBeVisible({timeout:35000});
  await expect(page.locator('[data-result-page]')).toHaveCount(1);
  await page.click('[data-result-page="3"]');
  await expect(page.locator('#fhDocValue')).toHaveValue(third);
  await workersClosed(page);
  await verifyPrivate();
});

test('cancel only the password prompt and reopen the same scan with the keyboard', async ({page}) => {
  const verifyPrivate = await importLocked(page);
  const password = page.locator('#fhDocPassword');
  await expect(password).toBeFocused();
  await password.fill(passphrase);
  await password.press('Escape');
  await expect(password).toBeHidden();
  await expect(page.locator('.fh-doc-list li')).toHaveCount(0);
  await expect(page.locator('#fhDocValue')).toBeDisabled();
  await workersClosed(page);
  await chooseScan(page);
  await expect(password).toHaveValue('');
  await expect(page.locator('#fhUnlock')).toBeDisabled();
  await password.fill(passphrase);
  await password.press('Enter');
  await expect(page.locator('#fhDocPage option')).toHaveCount(3);
  await verifyPrivate();
});

test('show one OCR load failure, finish remaining pages and retry just the failed page', async ({page}) => {
  const verifyPrivate = await importLocked(page);
  await unlock(page);
  await page.click('#fhBatchToggle');
  await page.locator('#fhBatchFrom').selectOption('3');
  await page.locator('#fhBatchTo').selectOption('2');
  await page.click('#fhBatchStart');
  await expect(page.locator('.fh-doc-status')).toContainText('시작과 마지막 쪽을 확인하세요.');
  await expect(page.locator('#fhBatchFrom')).toBeFocused();
  await page.locator('#fhBatchFrom').selectOption('1');
  await page.locator('#fhBatchTo').selectOption('3');
  await page.route('**/worker.min.js', route => route.abort(), {times:1});
  await page.click('#fhBatchStart');
  const results = page.locator('#fhBatchResults[data-finished="true"]');
  await expect(results).toBeVisible({timeout:35000});
  await expect(page.locator('[data-result-page="1"]')).toHaveAttribute('data-state','failed');
  await expect(page.locator('[data-result-page="2"]')).toHaveAttribute('data-state','empty');
  await expect(page.locator('[data-result-page="3"]')).toHaveAttribute('data-state','found');
  // Retrying page one (already displayed) must not parse pages two or three again.
  const parsed = [];
  page.on('request', r => { if (r.url().endsWith('/pdf.worker.min.mjs')) parsed.push(r.url()); });
  await results.getByRole('button',{name:'실패한 쪽 다시 읽기'}).click();
  await expect(page.locator('[data-result-page="1"]')).toHaveAttribute('data-state','found',{timeout:25000});
  await expect(page.locator('#fhDocValue')).toHaveValue(first);
  await expect(page.locator('[data-result-page="3"]')).toHaveAttribute('data-state','found');
  await expect(page.locator('#fhDocApply')).toBeDisabled();
  await workersClosed(page);
  expect(parsed).toEqual([]);
  await verifyPrivate();
});

test('stopping during page two keeps only completed results and supports another document', async ({page}) => {
  const verifyPrivate = await importLocked(page);
  await unlock(page);
  await page.click('#fhBatchToggle');
  let resume;
  const blocked = new Promise(resolve => { resume = resolve; });
  await page.route('**/pdf.worker.min.mjs',async route => {
    await blocked;
    await route.abort().catch(()=>{});
  },{times:1});
  await page.click('#fhBatchStart');
  await expect(page.locator('[data-result-page="1"]')).toHaveAttribute('data-state','found',{timeout:25000});
  await page.click('#fhDocStop');
  resume();
  await workersClosed(page);
  await expect(page.locator('[data-result-page]')).toHaveCount(1);
  await expect(page.locator('#fhDocValue')).toHaveValue(first);
  const sample = new URL('../fixtures/address-scan.heic',import.meta.url);
  await page.locator('.fh-doc-import input[multiple]').setInputFiles({
    name:'fixture.heic',mimeType:'image/heic',buffer:await readFile(sample)
  });
  await expect(page.locator('.fh-doc-list li')).toHaveCount(2);
  await expect(page.locator('#fhBatchResults')).toBeHidden();
  await expect(page.locator('#fhDocValue')).toHaveValue('');
  await page.locator('.fh-doc-list button').first().click();
  await expect(page.locator('#fhDocValue')).toHaveValue(first);
  await expect(page.locator('#fhDocCheck')).not.toBeChecked();
  await verifyPrivate();
});
