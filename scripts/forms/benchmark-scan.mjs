// Synthetic local scan only. Point FHBASE at the Vite build on loopback.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import PDFLib from '../../assets/forms/vendor/pdf-lib.min.js';

const url = new URL('/form-helper.html?from=prepare&procedure=residence_report', process.env.FHBASE || 'http://127.0.0.1:4173');
assert.ok(['127.0.0.1','localhost'].includes(url.hostname));
const browser = await chromium.launch({executablePath:process.env.PARADISO_PW_EXECUTABLE});
try {
  for (const width of [1280,390]) {
    const page = await browser.newPage({viewport:{width,height:width===390?844:900},locale:'ko-KR'});
    // Avoid Playwright routing which would disable the HTTP cache.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs',{urls:['https://*']});
    await page.goto(url.href);
    await page.click('#fhStart');
    await page.click('#fhEdit .fh-open-docs');
    const address = '서울특별시 중구 세종대로 110';
    const png = await page.evaluate(async address=>{
      const font = new FontFace('Fixture', 'url(assets/forms/fonts/NanumGothic-Regular.ttf)');
      document.fonts.add(await font.load());
      const c = document.createElement('canvas');
      c.width = 1380; c.height = 460;
      const ctx = c.getContext('2d');
      ctx.fillStyle = 'white'; ctx.fillRect(0,0,c.width,c.height);
      ctx.fillStyle = 'black'; ctx.font = '56px Fixture';
      ctx.fillText(address,72,248);
      return c.toDataURL();
    },address);
    const pdf = await PDFLib.PDFDocument.create();
    const image = await pdf.embedPng(png);
    for (let n=0;n<20;n++) pdf.addPage([690,230]).drawImage(image,{x:0,y:0,width:690,height:230});
    const buffer = Buffer.from(await pdf.save());
    await page.evaluate(()=>{
      window.blocks=[];
      new PerformanceObserver(list=>blocks.push(...list.getEntries().map(x=>x.duration))).observe({type:'longtask'});
    });
    const samples=[];
    for (const number of [1,20,3,18,7,15]) {
      const start = await page.evaluate(()=>{ window.blocks=[]; return performance.now(); });
      if (number === 1) await page.locator('input[accept="application/pdf"]').setInputFiles({name:'주소 확인용 예시.pdf',mimeType:'application/pdf',buffer});
      else await page.selectOption('#fhDocPage',String(number));
      await page.waitForFunction(n=>document.querySelector('#fhDocPage')?.value === String(n) && !document.querySelector('#fhDocRead').disabled,number);
      const visible = await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(performance.now())))));
      const rendered = {previewTasks:await page.evaluate(()=>blocks.splice(0)),heap:(await cdp.send('Runtime.getHeapUsage')).usedSize};
      await page.click('#fhDocRead');
      await page.waitForFunction(text=>document.querySelector('#fhDocValue').value===text,address);
      const ready = await page.evaluate(()=>performance.now());
      await page.waitForTimeout(100);
      samples.push({number,previewMs:Math.round(visible-start),...rendered,ocrMs:Math.round(ready-visible),
        ocrTasks:await page.evaluate(()=>blocks.splice(0)),workers:page.workers().length});
    }
    if (process.env.SCAN_CAPTURE) {
      await page.locator('#fhDocValue').blur();
      await page.locator('.fh-doc-grid').evaluate((node,w)=>node.scrollTop=w>920 ? 0 : node.querySelector('.fh-doc-source').offsetTop,width);
      await page.screenshot({path:process.env.SCAN_CAPTURE+'/scan-'+width+'.png'});
    }
    assert.equal(await page.locator('.fh-docs').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
    console.log(JSON.stringify({browser:browser.version(),width,bytes:buffer.length,samples}));
    await page.close();
  }
} finally { await browser.close(); }
