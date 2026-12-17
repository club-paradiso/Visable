// Form Helper — Korean road-name address lookup (Kakao Postcode Service) E2E regression.
//
// Verifies:
// 1. Privacy contract: the Kakao Postcode script is NOT fetched on page boot or manual typing.
// 2. The "도로명주소 찾기" button mounts on Korean address fields (e.g. F01 korean_address,
//    F08 new_address) and does NOT mount on overseas address fields (F01 home_addr).
// 3. Clicking the button opens the accessible modal, selecting an address moves to the detail
//    address step, and applying writes the formatted address into the field and live PDF ops.
import { test, expect } from '@playwright/test';

async function boot(page, query = '') {
  await page.goto('/form-helper.html' + query);
  await page.waitForSelector('body.fh-ready', { timeout: 30_000 });
}

test.describe('Form Helper — Road-name address search', () => {
  test('lazy-loads only on click, formats road + detail address, and updates preview ops', async ({ page }) => {
    const kakaoRequests = [];
    await page.route('https://t1.kakaocdn.net/**', async (route) => {
      kakaoRequests.push(route.request().url());
      await route.fulfill({
        status: 200,
        contentType: 'application/javascript; charset=utf-8',
        body: `
          window.kakao = window.kakao || {};
          window.kakao.Postcode = function MockPostcode(opts) {
            this.embed = function (container) {
              var btn = document.createElement('button');
              btn.type = 'button';
              btn.id = 'mockKakaoPick';
              btn.textContent = '제주특별자치도 제주시 문연로 6';
              btn.addEventListener('click', function () {
                opts.oncomplete({
                  zonecode: '63122',
                  userSelectedType: 'R',
                  roadAddress: '제주특별자치도 제주시 문연로 6',
                  roadAddressEnglish: '6 Munyeon-ro, Jeju-si, Jeju-do',
                  jibunAddress: '제주특별자치도 제주시 연동 312-1',
                  bname: '연동',
                  buildingName: '',
                  apartment: 'N'
                });
              });
              container.appendChild(btn);
            };
          };
        `,
      });
    });

    await boot(page, '?form=F01&type=sojourn_extension');
    await page.click('#fhStart');
    // Step 2 (index 2): 주소와 연락처
    await page.evaluate(() => VisableFormHelper.go('edit', { stepIndex: 2 }));

    // Korean address field has the road-name search button; home_addr does not.
    const krBtn = page.locator('[data-key="korean_address"] [data-fh-addr-search]');
    await expect(krBtn).toBeVisible();
    await expect(krBtn).toContainText('도로명주소 찾기');
    await expect(page.locator('[data-key="home_addr"] [data-fh-addr-search]')).toHaveCount(0);

    // Privacy: no external Kakao script request before the user clicks the button.
    expect(kakaoRequests).toEqual([]);

    // Click to open dialog -> mocked widget loads -> pick address -> add detail -> apply.
    await krBtn.click();
    await expect(page.locator('#fhAddressDialog')).toBeVisible();
    expect(kakaoRequests.length).toBe(1);
    expect(kakaoRequests[0]).toBe('https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js');

    await page.click('#mockKakaoPick');
    await expect(page.locator('.fh-addr-picked-ko')).toContainText('제주특별자치도 제주시 문연로 6 (연동)');
    await expect(page.locator('.fh-addr-picked-en')).toContainText('6 Munyeon-ro, Jeju-si, Jeju-do');

    await page.fill('#fhAddrDetail', '201호');
    await page.click('#fhAddrApply');

    await expect(page.locator('#fhAddressDialog')).toHaveCount(0);
    await expect(page.locator('#f_korean_address')).toHaveValue('제주특별자치도 제주시 문연로 6, 201호 (연동)');

    await expect.poll(() => page.evaluate(() =>
      VisableFormHelper.state.ops
        .filter((o) => o.key === 'addr_korea')
        .map((o) => o.text)
        .join('')
    )).toContain('제주특별자치도 제주시 문연로 6, 201호 (연동)');
  });

  test('F08 textarea address field also mounts the road-name search button', async ({ page }) => {
    await boot(page, '?form=F08');
    await page.click('#fhStart');
    await page.evaluate(() => VisableFormHelper.go('edit', { stepIndex: 1 }));
    await expect(page.locator('[data-key="new_address"] [data-fh-addr-search]')).toBeVisible();
  });
});

// Mock only the external address widget; the app, canvas, form model, templates,
// font and PDF worker remain real. Each test runs on the existing viewport matrix.
async function mockAddress(page, results) {
  await page.route('https://t1.kakaocdn.net/**', (route) => route.fulfill({
    contentType: 'application/javascript; charset=utf-8',
    body: `
      window.kakao = { Postcode: function(opts) {
        var rows = ${JSON.stringify(results)};
        this.embed = function(container) {
          rows.forEach(function(row, i) {
            var button = document.createElement('button');
            button.type = 'button';
            button.id = 'mockAddress' + i;
            button.textContent = 'Test address ' + i;
            button.onclick = function() { opts.oncomplete(row); };
            container.appendChild(button);
          });
        };
        this.open = function() {
          window.mockPopupSelect = function(i) { opts.oncomplete(rows[i]); };
        };
      }};
    `,
  }));
}

async function addressField(page, formId, fieldKey, lang = 'ko', type = '') {
  await boot(page, '?form=' + formId + '&lang=' + lang + (type ? '&type=' + type : ''));
  await page.click('#fhStart');
  await page.evaluate(({ formId, fieldKey }) => {
    const app = VisableFormHelper;
    const form = app.data.defs.forms[formId];
    const fd = form.fields.find((f) => f.key === fieldKey);
    const index = app.engine.visibleSteps(form, app.state.values[formId]).findIndex((s) => s.id === fd.step);
    app.go('edit', { stepIndex: index });
  }, { formId, fieldKey });
  await page.waitForFunction(() => VisableFormHelper.state.fontReady);
  return page.locator('#f_' + fieldKey);
}

async function pick(page, fieldKey, index = 0) {
  await page.locator('[data-key="' + fieldKey + '"] [data-fh-addr-search]').click();
  await page.click('#mockAddress' + index);
}

async function modelAddress(page, formId, fieldKey, overlayKey = fieldKey) {
  return page.evaluate(({ formId, fieldKey, overlayKey }) => {
    const app = VisableFormHelper;
    const values = app.state.values[formId];
    return {
      value: values[fieldKey],
      overlay: app.engine.overlayValues(app.data.defs.forms[formId], values)[overlayKey],
      ops: app.state.ops.filter((o) => o.key === overlayKey && o.type === 'text').map((o) => o.text),
    };
  }, { formId, fieldKey, overlayKey });
}

const SHORT_ROAD = { userSelectedType: 'R', roadAddress: '제주시 문연로 6', bname: '연동', zonecode: '63122' };

test.describe('Address length and PDF consistency', () => {
  for (const lang of ['ko', 'en', 'ar', 'zh-TW']) {
    test('F12 rejects overflow without changing the form, then applies corrected detail (' + lang + ')', async ({ page }) => {
      await mockAddress(page, [SHORT_ROAD]);
      const input = await addressField(page, 'F12', 'address_korea', lang);
      const before = '제주시 문연로 5';
      await input.fill(before);
      await pick(page, 'address_korea');
      const detail = '101동 ' + '1'.repeat(50) + '호';
      await page.fill('#fhAddrDetail', detail);
      const limit = await input.getAttribute('maxlength');
      expect(limit).toBe('60');
      const candidate = await page.evaluate((d) => VisableFormAddressSearch.formatAddress(
        { userSelectedType: 'R', roadAddress: '제주시 문연로 6', bname: '연동' }, d
      ), detail);
      expect(candidate.length).toBeGreaterThan(60);
      const count = await page.evaluate((n) => VisableFormAddressSearch.copy(VisableFormHelper.state.lang, 'lengthStatus', { used: n, max: 60 }), candidate.length);
      const warning = await page.evaluate(() => VisableFormAddressSearch.copy(VisableFormHelper.state.lang, 'lengthError'));
      await expect(page.locator('#fhAddrLength')).toHaveText(count);
      await expect(page.locator('#fhAddrLengthError')).toHaveText(warning);
      await expect(page.locator('#fhAddrDetail')).toHaveAttribute('aria-invalid', 'true');
      await expect(page.locator('#fhAddrApply')).toBeDisabled();
      await expect(page.locator('#fhAddrDetail')).toHaveValue(detail);
      // Enter / synthetic submit must not bypass the disabled button.
      await page.locator('#fhAddrDetail').press('Enter');
      await page.locator('.fh-addr-detail-form').evaluate((f) => f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
      await expect(page.locator('#fhAddressDialog')).toBeVisible();
      await expect(input).toHaveValue(before);
      expect(await modelAddress(page, 'F12', 'address_korea')).toEqual({ value: before, overlay: before, ops: [before] });
      expect(await page.locator('#fhAddressDialog').evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
      if (lang === 'ar') await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');

      await page.fill('#fhAddrDetail', '  201호  ');
      await expect(page.locator('#fhAddrLengthError')).toBeEmpty();
      await expect(page.locator('#fhAddrApply')).toBeEnabled();
      await page.click('#fhAddrApply');
      const expected = '제주시 문연로 6, 201호 (연동)';
      await expect(page.locator('#fhAddressDialog')).toHaveCount(0);
      await expect(input).toHaveValue(expected);
      expect(await modelAddress(page, 'F12', 'address_korea')).toEqual({ value: expected, overlay: expected, ops: [expected] });

      // Re-rendering on Back / language change must recover the same accepted model.
      await page.evaluate(() => VisableFormHelper.go('review'));
      await page.goBack();
      await expect(input).toHaveValue(expected);
      await page.evaluate(() => VisableFormHelper.go('preview'));
      await expect(page.locator('#fhFullPreview canvas').first()).toBeVisible();
      expect(await modelAddress(page, 'F12', 'address_korea')).toEqual({ value: expected, overlay: expected, ops: [expected] });

      // Actual PDF worker and actual downloaded text (not only an ops-count assertion).
      // One locale per viewport exercises the identical locale-independent renderer.
      if (lang === 'ko') {
        const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
        const { readFile } = await import('node:fs/promises');
        const [download] = await Promise.all([page.waitForEvent('download'), page.click('#fhExport')]);
        const bytes = new Uint8Array(await readFile(await download.path()));
        expect(new TextDecoder().decode(bytes.subarray(0, 5))).toBe('%PDF-');
        const task = getDocument({ data: bytes, isEvalSupported: false, useSystemFonts: true });
        try {
          const pdf = await task.promise;
          const texts = [];
          for (let i = 1; i <= pdf.numPages; i++) {
            const content = await (await pdf.getPage(i)).getTextContent();
            texts.push(content.items.map((item) => item.str || '').join(' '));
          }
          expect(texts.join(' ').replace(/\s+/g, '')).toContain(expected.replace(/\s+/g, ''));
        } finally {
          await task.destroy();
        }
      }
    });
  }

  test('F08 textarea accepts exactly 120 characters, rejects 121 and preserves manual edits', async ({ page }) => {
    await mockAddress(page, [SHORT_ROAD]);
    const input = await addressField(page, 'F08', 'new_address');
    await pick(page, 'new_address');
    const overhead = await page.evaluate(() => VisableFormAddressSearch.formatAddress(
      { userSelectedType: 'R', roadAddress: '제주시 문연로 6', bname: '연동' }, 'X'
    ).length - 1);
    const detail = 'i'.repeat(120 - overhead);
    await page.fill('#fhAddrDetail', detail + 'X');
    await expect(page.locator('#fhAddrApply')).toBeDisabled();
    await page.fill('#fhAddrDetail', detail);
    await expect(page.locator('#fhAddrLength')).toContainText('120 / 120');
    await expect(page.locator('#fhAddrApply')).toBeEnabled();
    await page.click('#fhAddrApply');
    const value = await input.inputValue();
    expect(value.length).toBe(120);
    const model = await modelAddress(page, 'F08', 'new_address');
    expect(model.value).toBe(value);
    expect(model.overlay).toBe(value);
    expect(model.ops.join('').replace(/\s+/g, '')).toBe(value.replace(/\s+/g, ''));

    // Programmatic address input must not silently truncate to a different model.
    await input.evaluate((el) => {
      el.value += 'X';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await expect(input).toHaveValue(value);
    expect((await modelAddress(page, 'F08', 'new_address')).value).toBe(value);
    await input.fill('제주시 문연로 7, 301호');
    expect((await modelAddress(page, 'F08', 'new_address')).value).toBe('제주시 문연로 7, 301호');
  });

  test('base address alone exceeding the limit can be re-searched without losing prior value', async ({ page }) => {
    await mockAddress(page, [{ userSelectedType: 'J', jibunAddress: '가'.repeat(61) }, SHORT_ROAD]);
    const input = await addressField(page, 'F12', 'address_korea');
    await input.fill('제주시 문연로 5');
    await pick(page, 'address_korea');
    await expect(page.locator('#fhAddrLength')).toContainText('61 / 60');
    await expect(page.locator('#fhAddrApply')).toBeDisabled();
    await expect(input).toHaveValue('제주시 문연로 5');
    expect(await page.locator('#fhAddressDialog').evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1);
    await page.locator('.fh-addr-detail-actions button[type="button"]').click();
    await page.click('#mockAddress1');
    await expect(page.locator('#fhAddrApply')).toBeEnabled();
    await page.click('#fhAddrApply');
    await expect(input).toHaveValue('제주시 문연로 6 (연동)');
  });

  test('no-dialog compatibility popup also rejects overlength results', async ({ page }) => {
    await page.addInitScript(() => { HTMLDialogElement.prototype.showModal = undefined; });
    await mockAddress(page, [{ userSelectedType: 'J', jibunAddress: '가'.repeat(61) }, SHORT_ROAD]);
    const input = await addressField(page, 'F12', 'address_korea', 'en');
    await input.fill('제주시 문연로 5');
    await page.locator('[data-key="address_korea"] [data-fh-addr-search]').click();
    await page.waitForFunction(() => typeof window.mockPopupSelect === 'function');
    let alertMessage = '';
    page.once('dialog', async (dialog) => { alertMessage = dialog.message(); await dialog.accept(); });
    await page.evaluate(() => window.mockPopupSelect(0));
    expect(alertMessage).toContain('61 / 60');
    await expect(input).toHaveValue('제주시 문연로 5');
    expect((await modelAddress(page, 'F12', 'address_korea')).value).toBe('제주시 문연로 5');
    await page.locator('[data-key="address_korea"] [data-fh-addr-search]').click();
    await page.evaluate(() => window.mockPopupSelect(1));
    await expect(input).toHaveValue('제주시 문연로 6 (연동)');
  });

  for (const [kind, text] of [['OVERFLOW', '가'.repeat(60)], ['FONT', '제주시 문연로 6 ⓐ']]) {
    test('address PDF ' + kind + ' cannot be silently exported even within maxLen', async ({ page }) => {
      const input = await addressField(page, 'F12', 'address_korea');
      await input.fill(text);
      await expect(page.locator('[data-key="address_korea"] .fh-field-issue')).not.toBeEmpty();
      expect((await modelAddress(page, 'F12', 'address_korea')).value).toBe(text);
      expect(await page.evaluate((k) => VisableFormHelper.state.issues.some((i) => i.field === 'address_korea' && i.kind === k), kind)).toBe(true);
      await page.evaluate(() => VisableFormHelper.go('preview'));
      await page.click('#fhExport');
      await expect(page.locator('#fhExportDialog')).toBeVisible();
      await expect(page.locator('#fhExportDialog button[value="go"]')).toHaveCount(0);
      await expect(page.locator('#fhExportDialog [role="alert"]')).toBeVisible();
      await page.click('#fhExportDialog button[value="fix"]');
      await expect(page.locator('#fhReview')).toBeVisible();
      await page.evaluate(() => VisableFormHelper.go('preview'));
      // Direct API path must also stop before invoking the PDF worker.
      const calls = await page.evaluate(async () => {
        let n = 0;
        window.VisableFormPDF = async () => { n++; throw new Error('must not run'); };
        await VisableFormHelper.exportPdf();
        return n;
      });
      expect(calls).toBe(0);
      await expect(page.locator('#fhExportStatus')).toHaveClass(/fh-status-err/);
    });
  }
});
