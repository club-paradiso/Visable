import {readFile} from 'node:fs/promises';
import {test, expect} from '@playwright/test';

const sample = new URL('../fixtures/address-scan.heic', import.meta.url);

test('decode a HEVC still with row padding, reject invalid files and release each worker', async ({page}) => {
  await page.route('https://**', route => route.abort());
  await page.goto('/form-helper.html');
  const decoderRequests = [];
  page.on('request', req => {
    if (req.url().includes('libheif-bundle.mjs') && req.method() === 'GET') decoderRequests.push(req.url());
  });
  const result = await page.evaluate(async base64 => {
    const {decodeHeic} = await import('/assets/js/form-heic.mjs');
    const raw = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    const file = (data, type = 'image/heic') => new File([data], 'fixture.heic', {type});
    const read = data => decodeHeic(data, new AbortController().signal);
    const sequence = raw.slice();
    sequence.set(new TextEncoder().encode('msf1'), 16);
    const invalid = [
      file(new Uint8Array(512)), file(raw, 'image/jpeg'), file(sequence),
      file(new Uint8Array(8 * 1024 * 1024 + 1)), file(raw.slice(0, 44))
    ];
    const errors = [];
    for (const input of invalid) errors.push(await read(input).then(() => false, () => true));
    const original = file(raw, '');
    const image = await read(original);
    const {data} = image.getContext('2d').getImageData(0,0,image.width,image.height);
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i] < 90) ink++;
    const intact = new Uint8Array(await original.arrayBuffer()).every((b,i) => b === raw[i]);
    return {errors, intact, ink, width:image.width, height:image.height};
  }, (await readFile(sample)).toString('base64'));
  expect(result).toMatchObject({errors:[true,true,true,true,true], intact:true, width:1350, height:300});
  expect(result.ink).toBeGreaterThan(5000);
  expect(result.ink).toBeLessThan(40000);
  expect(decoderRequests.length).toBeGreaterThan(0);
  await expect.poll(() => page.workers().filter(w => w.url().includes('form-heic-worker')).length).toBe(0);
});

test('stop a pending codec load, then retry the same file', async ({page}) => {
  await page.route('https://**', route => route.abort());
  await page.goto('/form-helper.html');
  let release;
  const resumed = new Promise(resolve => { release = resolve; });
  await page.route('**/libheif-bundle.mjs', async route => {
    await resumed;
    await route.continue();
  });
  const codecLoad = page.waitForRequest('**/libheif-bundle.mjs');
  const pending = page.evaluate(async base64 => {
    const {decodeHeic} = await import('/assets/js/form-heic.mjs');
    const file = new File([Uint8Array.from(atob(base64), c => c.charCodeAt(0))], 'fixture.heif', {type:'image/heif'});
    const stop = new AbortController();
    window.cancelLoad = () => stop.abort();
    const abort = await decodeHeic(file, stop.signal).then(() => '', error => error.name);
    const {width} = await decodeHeic(file, new AbortController().signal);
    return {abort, width};
  }, (await readFile(sample)).toString('base64'));
  await codecLoad;
  await page.evaluate(() => window.cancelLoad());
  release();
  expect(await pending).toEqual({abort:'AbortError', width:1350});
  await expect.poll(() => page.workers().filter(w => w.url().includes('form-heic-worker')).length).toBe(0);
});

test('retry a damaged HEIC, recognize Korean, download the original and confirm before F08', async ({page}) => {
  await page.route('https://**', route => route.abort());
  await page.goto('/form-helper.html?from=prepare&procedure=residence_report');
  const requests = [];
  const messages = [];
  page.on('request', r => {
    if (/^https?:/.test(r.url())) requests.push([r.method(), decodeURI(r.url()), r.postData()]);
  });
  page.on('console', m => messages.push(m.text()));
  await page.click('#fhStart');
  await page.click('#fhEdit .fh-open-docs');
  expect(requests.some(([,url]) => url.includes('libheif-bundle'))).toBe(false);
  const picker = page.locator('.fh-doc-import input[multiple]');
  await expect(picker).toHaveAttribute('accept', /image\/heic/);
  const file = {name:'private-HEIC.heic', mimeType:'image/heic', buffer:await readFile(sample)};
  await picker.setInputFiles({...file,buffer:file.buffer.subarray(0,44)});
  await expect(page.locator('.fh-doc-status')).toContainText('JPEG');
  await expect(page.locator('.fh-doc-source canvas')).toBeHidden();
  await picker.setInputFiles(file);
  await expect(page.locator('.fh-doc-source canvas')).toHaveAttribute('width','1350');
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('.fh-doc-tools a').click()]);
  expect(download.suggestedFilename()).toMatch(/\.heic$/);
  expect(await readFile(await download.path())).toEqual(file.buffer);
  await page.click('#fhDocRead');
  await expect(page.locator('#fhDocValue')).toHaveValue('서울특별시 중구 세종대로 110', {timeout:25000});
  await expect(page.locator('#fhDocApply')).toBeDisabled();
  expect(await page.evaluate(() => VisableFormHelper.state.values.F08.new_address)).toBe('');
  await page.check('#fhDocCheck');
  await page.click('#fhDocApply');
  await expect(page.locator('#f_new_address')).toHaveValue('서울특별시 중구 세종대로 110');
  expect(requests.every(([method,,body]) => /^(GET|HEAD)$/.test(method) && !body)).toBe(true);
  const state = await page.evaluate(() => JSON.stringify([localStorage,sessionStorage,location.href,history.state]));
  expect(JSON.stringify([state, requests, messages])).not.toMatch(/private-HEIC|세종대로/);
});
