// Uses the actual Korean worker and local font. No customer documents.
import PDFLib from '../../assets/forms/vendor/pdf-lib.min.js';
import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

async function open(page, suffix = 'procedure=residence_report') {
  await page.route('https://**', route => route.abort());
  await page.goto('/form-helper.html?from=prepare&' + suffix);
  await expect(page.locator('#fhReturn')).toHaveAttribute('href','./prepare.html');
  await page.click('#fhStart');
  await page.click('#fhEdit .fh-open-docs');
  return page.locator('.fh-doc-import input').first();
}
async function fixture(page) {
  const png = await page.evaluate(async () => {
    const font = new FontFace('Fixture', 'url(assets/forms/fonts/NanumGothic-Regular.ttf)');
    document.fonts.add(await font.load());
    const c = document.createElement('canvas');
    c.width = 1350; c.height = 300;
    const ctx = c.getContext('2d');
    ctx.fillStyle = 'white'; ctx.fillRect(0,0,c.width,c.height);
    ctx.fillStyle = 'black'; ctx.font = '56px Fixture';
    ctx.fillText('서울특별시 중구 세종대로 110',72,162);
    return c.toDataURL().split(',')[1];
  });
  return {name:'private-address.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')};
}

test('real OCR, cancellation, explicit correction and separate PDF download', async ({page}) => {
  const picker = await open(page);
  const calls = [];
  page.on('request', r => { if (/^https?:/.test(r.url())) calls.push([r.method(),decodeURI(r.url()), r.postData()]); });
  const photo = await fixture(page);
  await picker.setInputFiles(photo);
  await expect(page.locator('.fh-doc-source canvas')).toBeVisible();
  const tools = page.locator('.fh-adjust');
  if (await tools.isVisible()) {
    await expect(page.locator('#fhCorrections')).toBeHidden();
    await tools.click();
  }
  await page.getByText('90° 회전',{exact:true}).click();
  await expect(page.locator('.fh-doc-source canvas')).toHaveAttribute('width','300');
  await page.getByText('원본 방향').click();
  await expect(page.locator('.fh-doc-source canvas')).toHaveAttribute('width','1350');
  await page.click('#fhDocRead');
  await page.click('#fhDocStop');
  await expect(page.locator('#fhDocValue')).toHaveValue('');
  await page.click('#fhDocRead');
  await expect(page.locator('#fhDocValue')).toHaveValue('서울특별시 중구 세종대로 110', {timeout:25000});
  await expect(page.locator('#fhDocApply')).toBeDisabled();
  expect(await page.evaluate(() => VisableFormHelper.state.values.F08.new_address)).toBe('');
  await page.check('#fhDocCheck');
  await page.fill('#fhDocValue','서울특별시 중구 세종대로 110 TEST');
  await expect(page.locator('#fhDocCheck')).not.toBeChecked();
  await page.check('#fhDocCheck'); await page.click('#fhDocApply');
  await expect(page.locator('#f_new_address')).toHaveValue('서울특별시 중구 세종대로 110 TEST');
  expect(await page.evaluate(() => VisableFormHelper.state.ops.some(op => op.key==='new_address' && op.text.includes('TEST')))).toBe(true);
  await page.evaluate(() => VisableFormHelper.go('review')); await page.click('#fhToPreview');
  const [download] = await Promise.all([page.waitForEvent('download'),page.click('#fhExport')]);
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  expect(await page.evaluate(()=>VisableFormHelper.lastExport.bytes)).toBeGreaterThan(50000);
  expect(calls.every(([method,url,body])=>/^(GET|HEAD)$/.test(method) && !body && !/private-address|세종대로|TEST/.test(url))).toBe(true);
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,location.href,history.state]))).not.toMatch(/private-address|세종대로|TEST/);
  await page.reload();
  await page.locator("body.fh-ready").waitFor();
  expect(await page.evaluate(()=>VisableFormHelper.state.values.F08.new_address)).toBe('');
});

test('reject spoofed, oversized and excess images; manual fallback and field isolation',async({page}) => {
  const picker = await open(page,'form=F01&type=sojourn_extension');
  const photo = await fixture(page);
  const big = Buffer.from(photo.buffer); big.writeUInt32BE(50000,16);
  for (const input of [{...photo,buffer:Buffer.from('%PDF')},{...photo,buffer:big},Array(4).fill(photo)]) {
    await picker.setInputFiles(input);
    await expect(page.locator('.fh-doc-status')).toContainText('추가하지 못했어요');
    await expect(page.locator('.fh-doc-list li')).toHaveCount(0);
  }
  await picker.setInputFiles([photo,photo]); await expect(page.locator('.fh-doc-list li')).toHaveCount(2);
  await page.fill('#fhDocValue','사진 1');
  await page.locator('.fh-doc-list button').nth(1).click();
  await expect(page.locator('#fhDocValue')).toHaveValue('');
  await page.fill('#fhDocValue','사진 2');
  await page.check('#fhDocCheck'); await page.click('#fhDocApply');
  await expect(page.locator('#f_korean_address')).toHaveValue('사진 2');
  expect(await page.evaluate(()=>VisableFormHelper.state.values.F01.new_address)).toBe('');
  await page.click('#fhEdit .fh-open-docs'); await page.keyboard.press('Escape');
  await expect(page.locator('#fhEdit .fh-open-docs')).toBeFocused();
});

test('a cancelled PDF never downloads, a retry does',async({page})=>{
  await open(page);
  await page.keyboard.press('Escape');
  let downloads=0; page.on('download',()=>downloads++);
  await page.evaluate(()=>{VisableFormHelper.go('preview'); document.querySelector('#fhExport').click(); document.querySelector('#fhCancelExport').click();});
  await expect(page.locator('#fhExport')).toBeEnabled();
  await Promise.all([page.waitForEvent('download'),page.click('#fhExport')]);
  expect(downloads).toBe(1);
});

async function scannedPdf(page, count = 2) {
  const pdf = await PDFLib.PDFDocument.create();
  pdf.addJavaScript('ignored','globalThis.visablePdfExecuted = true');
  const image = await pdf.embedPng((await fixture(page)).buffer);
  for (let i = 1; i <= count; i++) {
    const sheet = pdf.addPage([675,150]);
    if (i === count) sheet.drawImage(image,{x:0,y:0,width:675,height:150});
  }
  return {name:'private-scan.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())};
}

test('read only the selected PDF page, leave scripts inert and download identical source',async({page})=>{
  const calls = [];
  page.on('request', r => { if (/^https?:/.test(r.url())) calls.push([r.method(),decodeURI(r.url()), r.postData()]); });
  await open(page);
  const file = await scannedPdf(page);
  expect(calls.some(([,url])=>url.includes('pdf.min.mjs'))).toBe(false);
  const picker = page.locator('input[accept="application/pdf"]');
  await picker.setInputFiles(file);
  const pages = page.locator('#fhDocPage');
  await expect(pages).toBeVisible();
  await expect(pages.locator('option')).toHaveCount(2);
  await page.fill('#fhDocValue','page-one');
  await page.check('#fhDocCheck');
  await pages.selectOption('2');
  await expect(pages).toHaveValue('2');
  await expect(page.locator('#fhDocValue')).toHaveValue('');
  await expect(page.locator('#fhDocCheck')).not.toBeChecked();
  await page.click('#fhDocRead');
  await expect(page.locator('#fhDocValue')).toHaveValue('서울특별시 중구 세종대로 110',{timeout:25000});
  await page.locator('#fhDocZoom').selectOption('300');
  expect(await page.locator('.fh-doc-viewport').evaluate(el=>el.scrollWidth>2*el.clientWidth)).toBe(true);
  const tools = page.locator('.fh-adjust');
  if (await tools.isVisible()) {
    await expect(page.locator('#fhCorrections')).toBeHidden();
    await tools.click();
  }
  await page.getByText('90° 회전',{exact:true}).click();
  await expect(page.locator('#fhDocValue')).toHaveValue('');
  await page.getByText('원본 방향').click();
  await page.fill('#fhDocValue','서울특별시 중구 세종대로 110');
  await page.check('#fhDocCheck');
  await pages.selectOption('1');
  await expect(page.locator('#fhDocValue')).toHaveValue('page-one');
  await expect(page.locator('#fhDocCheck')).not.toBeChecked();
  await pages.selectOption('2');
  await expect(page.locator('#fhDocValue')).toHaveValue('서울특별시 중구 세종대로 110');
  await expect(page.locator('#fhDocApply')).toBeDisabled();
  await expect.poll(()=>page.workers().filter(w=>/pdf\.(worker|renderer)\.min\.mjs/.test(w.url())).length).toBe(0);
  const [original] = await Promise.all([page.waitForEvent('download'),page.locator('.fh-doc-tools a').click()]);
  expect((await readFile(await original.path())).equals(file.buffer)).toBeTruthy();
  await page.locator('.fh-doc-manifest summary').click();
  const [manifest] = await Promise.all([page.waitForEvent('download'),page.locator('.fh-doc-manifest a').click()]);
  const text = await readFile(await manifest.path(),'utf8');
  expect(text).toContain('attachment-1.pdf · 2');
  expect(text).not.toMatch(/private-scan|세종대로|page-one/);
  expect(await page.evaluate(()=>globalThis.visablePdfExecuted)).toBeUndefined();
  expect(await page.evaluate(()=>VisableFormHelper.state.values.F08.new_address)).toBe('');
  await page.check('#fhDocCheck'); await page.click('#fhDocApply');
  await expect(page.locator('#f_new_address')).toHaveValue('서울특별시 중구 세종대로 110');
  expect(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,location.href,history.state]))).not.toMatch(/private-scan|page-one|세종대로/);
  expect(calls.every(([method,url,body])=>/^(GET|HEAD)$/.test(method) && !body && !/private-scan|세종대로|page-one/.test(url))).toBe(true);
});

test('bad and excessive PDFs leave previous selection intact, cancelled load can retry',async({page})=>{
  const photo = await open(page);
  await photo.setInputFiles(await fixture(page));
  await page.fill('#fhDocValue','retained');
  const picker = page.locator('input[accept="application/pdf"]');
  const pdf = await scannedPdf(page);
  for (const bad of [{...pdf,buffer:Buffer.from('%PDF-1.7\ninvalid\n%%EOF')},{...pdf,mimeType:'image/png'},await scannedPdf(page,21)]) {
    await picker.setInputFiles(bad);
    await expect(page.locator('.fh-doc-status')).toContainText('PDF를 열 수 없어요');
    await expect(page.locator('.fh-doc-list li')).toHaveCount(1);
    await expect(page.locator('#fhDocValue')).toHaveValue('retained');
  }
  const blocked = new Promise(resolve => {
    page.route('**/pdf.worker.min.mjs',route=>{resolve(); return new Promise(done=>setTimeout(done,1200)).then(()=>route.abort());},{times:1});
  });
  await picker.setInputFiles(pdf);
  await blocked;
  await page.click('#fhDocStop');
  await expect(page.locator('#fhDocValue')).toHaveValue('retained');
  await picker.setInputFiles(pdf);
  await expect(page.locator('#fhDocPage')).toBeVisible();
  await expect(page.locator('.fh-doc-list li')).toHaveCount(2);
  await page.getByRole('button',{name:'삭제',exact:true}).click();
  await expect(page.locator('#fhDocValue')).toHaveValue('retained');
  await expect(page.locator('#fhDocPage')).toBeHidden();
});
