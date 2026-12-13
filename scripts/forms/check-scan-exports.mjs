// Serve dist on localhost. Use bundled synthetic scans only. No file is
// retained outside Playwright's temporary download directory.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {chromium} from 'playwright';

const origin = new URL(process.env.FHBASE || 'http://127.0.0.1:4173');
assert.ok(origin.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(origin.hostname));
const cases = [
  ['F01', 'sojourn_extension', 'korean_address'],
  ['F01', 'address_change', 'new_address'],
  ['F04', 'extension', 'residence_korea'],
  ['F06', '', 'r_addr'],
  ['F08', '', 'new_address'],
  ['F12', '', 'address_korea']
];
const verify = `
import fitz, sys
with fitz.open(sys.argv[1], filetype='pdf') as doc:
    if len(doc) != 1 or doc[0].rect != fitz.Rect(0,0,595,841):
        raise ValueError('Unexpected official page count or dimensions')
    if sys.argv[2] not in doc[0].get_text():
        raise ValueError('Confirmed correction missing from the downloaded form')
`;
const browser = await chromium.launch({executablePath: process.env.PARADISO_PW_EXECUTABLE});
try {
  for (const [form, type, field] of cases) {
    const url = new URL('/form-helper.html', origin);
    url.search = new URLSearchParams({form, type, from:'prepare'});
    const page = await browser.newPage({viewport:{width:390, height:844}, locale:'ko-KR'});
    const locked = ['F01', 'F08', 'F12'].includes(form);
    const address = locked ? '서울특별시 종로구 세종대로 209' : '서울특별시 중구 세종대로 110';
    const corrected = address + ' A';
    try {
      await page.route('**/*', route => {
        const u = new URL(route.request().url());
        return u.origin === origin.origin || ['blob:', 'data:'].includes(u.protocol)
          ? route.continue() : route.abort();
      });
      await page.goto(url.href);
      await page.click('#fhStart');
      await page.click('#fhEdit .fh-open-docs');
      if (locked) {
        await page.locator('input[accept="application/pdf"]').setInputFiles('tests/fixtures/address-scan-locked.pdf');
        await page.fill('#fhDocPassword','Visable-demo-73'); // public fixture
        await page.click('#fhUnlock');
        await page.click('#fhBatchToggle');
        await page.click('#fhBatchStart');
        await page.waitForSelector('#fhBatchResults[data-finished="true"]');
        await page.click('[data-result-page="3"]');
      } else {
        await page.locator('.fh-doc-import input[multiple]').setInputFiles('tests/fixtures/address-scan.heic');
        await page.click('#fhDocRead');
      }
      await page.waitForFunction(text => document.querySelector('#fhDocValue').value === text, address);
      await page.fill('#fhDocValue', corrected);
      await page.check('#fhDocCheck');
      await page.click('#fhDocApply');
      assert.equal(await page.inputValue('#f_'+field), corrected);
      await page.evaluate(() => VisableFormHelper.go('review'));
      await page.click('#fhToPreview');
      const [download] = await Promise.all([page.waitForEvent('download'), (async () => {
        await page.click('#fhExport');
        if (await page.locator('#fhExportDialog').isVisible()) {
          assert.equal(form, 'F06', 'An additional output warning needs review');
          await page.click('#fhExportDialog button[value=go]');
        }
      })()]);
      execFileSync('python3',['-c', verify, await download.path(), corrected]);
      console.log('PASS', form, field, locked ? 'locked PDF page 3' : 'HEIC');
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
