import { test, expect } from '@playwright/test';

// A public building on a deliberately plain canvas. No user photographs.
async function picture(page) {
  const buffer = await page.evaluate(async () => {
    const font = new FontFace('Fixture', 'url(assets/forms/fonts/NanumGothic-Regular.ttf)');
    document.fonts.add(await font.load());
    const canvas = document.createElement('canvas');
    canvas.width = 1350;
    canvas.height = 300;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 1350, 300);
    ctx.fillStyle = 'black';
    ctx.font = '56px Fixture';
    ctx.fillText('서울특별시 중구 세종대로 110', 130, 165);
    return canvas.toDataURL().split(',')[1];
  });
  return { name: 'sign.png', mimeType: 'image/png', buffer: Buffer.from(buffer, 'base64') };
}

async function start(page, baseURL) {
  const events = { external: [], search: [], readers: [], errors: [] };
  page.on('pageerror', (e) => events.errors.push(e.message));
  await page.route('**/*', (r) => {
    const req = r.request(),
      url = new URL(req.url());
    if (url.origin !== new URL(baseURL).origin) {
      events.external.push(url.origin);
      return r.abort();
    }
    if (url.pathname === '/api/address/search') {
      events.search.push(req.postDataJSON());
      return r.fulfill({
        json: { code: 'OK', results: [{ roadAddr: '서울특별시 중구 세종대로 110', zipNo: '04524' }] },
      });
    }
    if (/traineddata|tesseract|worker[.]min[.]js/.test(url.pathname)) events.readers.push(url.pathname);
    return r.continue();
  });
  await page.goto('/address-helper.html?lang=en');
  await page.locator('.read-photo > summary').click();
  await page.setInputFiles('#galleryPhoto', await picture(page));
  await expect(page.locator('#previewArea')).toBeVisible();
  return events;
}

test('a Korean address can be read with all third-party requests blocked and no lookup until Search', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60000);
  const events = await start(page, baseURL);
  await page.evaluate(() => new Promise(requestAnimationFrame));
  expect(events).toEqual({ external: [], search: [], readers: [], errors: [] });
  const run = page.locator('#runOcr');
  await run.click();
  await expect(page.locator('#keyword')).toHaveValue(/세종대로\s*110/, { timeout: 35000 });
  await expect(run).toBeEnabled();
  expect(events.external).toEqual([]);
  expect(events.readers.some((url) => url.endsWith('worker.min.js'))).toBe(true);
  expect(events.search).toEqual([]);
  expect(
    await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, location.href])),
  ).not.toContain('세종대로');
  await page.click('#search');
  await expect(page.locator('#krResult')).toHaveText('서울특별시 중구 세종대로 110');
  expect(events.search).toHaveLength(1);
  expect(events.search[0]).toEqual({ keyword: expect.stringMatching(/세종대로\s*110/) });
  expect(events.errors).toEqual([]);
});

test('replacing the photo cancels an unfinished read and editing a keyword wins over the next read', async ({
  page,
  baseURL,
}) => {
  const events = await start(page, baseURL);
  const workerPattern = '**/worker.min.js';
  await page.route(workerPattern, async (r) => {
    if (r.request().method() === 'HEAD') return r.fulfill({ status: 200, body: '' });
    // The worker file is allowed to load. Only its recognition response is stalled.
    return r.fulfill({
      contentType: 'text/javascript',
      body: `
      onmessage=({data:{workerId,jobId,action}})=>{
        if(action!=='recognize')postMessage({workerId,jobId,action,status:'resolve',data:{}});
        else {
          postMessage({workerId,jobId,action,status:'progress',data:{status:'recognizing text',progress:0.64}});
          setTimeout(()=>postMessage({workerId,jobId,action,status:'resolve',data:{text:'세종대로 110',confidence:96}}),6000);
        }
      };`,
    });
  });
  const stop = page.locator('#stopOcr');
  await expect(stop).toBeHidden();
  await page.click('#runOcr');
  await expect(page.locator('#ocrStatus')).toContainText('60%');
  await stop.click();
  await expect(page.locator('#runOcr')).toBeFocused();
  await expect(page.locator('#previewImage')).toBeVisible();
  await expect(stop).toBeHidden();
  await page.click('#runOcr');
  await expect(page.locator('#ocrStatus')).toContainText('1/4');
  await page.locator('#photo').setInputFiles(await picture(page));
  await expect(page.locator('#runOcr')).toBeEnabled({ timeout: 1900 });
  await expect(page.locator('#runOcr')).not.toHaveAttribute('aria-busy', 'true');
  await page.click('#runOcr');
  await expect(page.locator('#ocrStatus')).toContainText('1/4');
  await page.locator('#keyword').fill('직접 입력');
  await expect(page.locator('#runOcr')).toBeEnabled({ timeout: 1900 });
  await page.click('#removePhoto');
  await expect(page.locator('#previewArea')).toBeHidden();
  await expect(page.locator('#previewImage')).not.toHaveAttribute('src', /.+/);
  await expect(page.locator('#keyword')).toHaveValue('직접 입력');
  await expect(page.locator('.ocr-candidate')).toHaveCount(0);
  expect(events.external).toEqual([]);
  expect(events.search).toEqual([]);
  expect(events.errors).toEqual([]);
});

test('the HEIC example opens locally, a disguised text file and oversized image fail closed', async ({
  page,
  baseURL,
}) => {
  const events = await start(page, baseURL);
  const heic = await import('node:fs/promises').then((fs) =>
    fs.readFile(new URL('../fixtures/address-scan.heic', import.meta.url)),
  );
  await page.setInputFiles('#photo', { name: 'address.heic', mimeType: 'image/heic', buffer: heic });
  await expect(page.locator('#previewImage')).toBeVisible({ timeout: 16000 });
  await expect
    .poll(() => page.locator('#previewImage').evaluate((el) => el.naturalWidth))
    .toBeGreaterThan(100);
  await page.click('#removePhoto');
  const sample = await picture(page);
  const oversize = { ...sample, buffer: Buffer.from(sample.buffer) };
  oversize.buffer.writeUInt32BE(32767, 16);
  oversize.buffer.writeUInt32BE(32767, 20);
  for (const invalid of [
    oversize,
    {
      ...sample,
      buffer: Buffer.from('<svg width="120" height="80" xmlns="http://www.w3.org/2000/svg"></svg>'),
    },
  ]) {
    await page.setInputFiles('#photo', invalid);
    await expect(page.locator('#ocrStatus')).toHaveClass(/error/);
    await expect(page.locator('#previewImage')).not.toHaveAttribute('src', /.+/);
  }
  expect(events.external).toEqual([]);
  expect(events.readers).toEqual([]);
  expect(events.search).toEqual([]);
  expect(events.errors).toEqual([]);
});

test('when a local worker is unavailable the photo and typed alternative remain usable on retry', async ({
  page,
  baseURL,
}) => {
  test.setTimeout(60000);
  const events = await start(page, baseURL);
  let failed = false;
  await page.route('**/worker.min.js', (r) => {
    if (r.request().method() === 'GET' && !failed) {
      failed = true;
      return r.abort();
    }
    return r.fallback();
  });
  await page.click('#runOcr');
  await expect(page.locator('#ocrStatus')).toHaveClass(/error/);
  await expect(page.locator('#runOcr')).toBeEnabled();
  await expect(page.locator('#stopOcr')).toBeHidden();
  await expect(page.locator('#previewImage')).toBeVisible();
  await expect(page.locator('#keyword')).toBeEditable();
  await page.click('#runOcr');
  await expect(page.locator('#keyword')).toHaveValue(/세종대로\s*110/, { timeout: 30000 });
  await page.click('#removePhoto');
  await expect(page.locator('#keyword')).toHaveValue('');
  expect(events.external).toEqual([]);
  expect(events.search).toEqual([]);
  expect(events.errors).toEqual([]);
});

test('local preview accepts both WebP encodings and JPEG without widening the form attachment formats', async ({
  page,
  baseURL,
}) => {
  const events = await start(page, baseURL);
  const jpeg = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 6;
    c.height = 9;
    return c.toDataURL('image/jpeg').split(',')[1];
  });
  // Opaque white 6 x 9 swatches encoded with VP8 and VP8L.
  for (const [type, data] of [
    ['jpeg', jpeg],
    ['webp', 'UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoGAAkAAQAcJaQAA3AA/v3AgAA='],
    ['webp', 'UklGRh4AAABXRUJQVlA4TBEAAAAvBQACAAfQ//73v/+BiOh/AAA='],
  ]) {
    await page.click('#removePhoto');
    const source = { name: 'swatch.' + type, mimeType: 'image/' + type, buffer: Buffer.from(data, 'base64') };
    await page.setInputFiles('#galleryPhoto', source);
    await expect(page.locator('#previewArea')).toBeVisible();
    expect(
      await page.locator('#previewImage').evaluate((img) => [img.naturalWidth, img.naturalHeight]),
    ).toEqual([6, 9]);
    const formType = await page.evaluate(
      async ({ data, type }) => {
        const { inspectScan } = await import('/assets/js/form-scan-image.mjs');
        const buffer = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        return inspectScan(new File([buffer], 'draft.' + type, { type: 'image/' + type })).catch(() => null);
      },
      { data, type },
    );
    expect(formType).toBe(type === 'jpeg' ? 'image/jpeg' : null);
  }
  expect(events).toEqual({ external: [], search: [], readers: [], errors: [] });
});

test('the image selection can be adjusted without dragging and stays within the source after translation', async ({
  page,
  baseURL,
}) => {
  const events = await start(page, baseURL);
  await page.click('#cropTools summary');
  const bar = (property) => page.locator('#cropTools [data-prop="' + property + '"]');
  await expect(bar('width')).toHaveValue('88');
  await bar('width').press('Home');
  await expect(bar('width')).toHaveValue('12');
  await bar('left').press('End');
  await expect(bar('left')).toHaveValue('88');
  await bar('height').press('Home');
  await bar('top').press('End');
  await page.selectOption('#language', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(bar('top')).toHaveValue('90');
  await expect(bar('height')).toHaveAttribute('aria-valuetext', '10%');
  const crop = page.locator('#crop');
  await crop.press('ArrowLeft');
  await crop.press('Shift+ArrowRight');
  await expect(bar('left')).toHaveValue('86');
  await expect(bar('width')).toHaveValue('14');
  await expect(crop).toHaveCSS('direction', 'ltr');
  const area = await crop.boundingBox(),
    frame = await page.locator('#imageFrame').boundingBox();
  expect(area.x + area.width).toBeCloseTo(frame.x + frame.width, 0);
  expect(area.y + area.height).toBeCloseTo(frame.y + frame.height, 0);
  await page.click('#clearData');
  await expect(page.locator('#previewArea')).toBeHidden();
  await expect(page.locator('#previewImage')).not.toHaveAttribute('src', /.+/);
  expect(events).toEqual({ external: [], search: [], readers: [], errors: [] });
});
