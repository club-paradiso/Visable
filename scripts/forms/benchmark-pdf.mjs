// Run against a locally served baseline or candidate, never a customer session.
import { chromium } from 'playwright';
const url = new URL('/form-helper.html?from=prepare&procedure=residence_report', process.env.FHBASE || 'http://127.0.0.1:4173');
if (!['127.0.0.1','localhost'].includes(url.hostname)) throw Error('Expected loopback');
const browser = await chromium.launch({executablePath: process.env.PARADISO_PW_EXECUTABLE});
try {
  for (const width of [1280,390]) {
    const page = await browser.newPage({viewport:{width,height:width===390?844:900},acceptDownloads:true});
    await page.route('https://**', r=>r.abort());
    await page.goto(url.href);
    await page.click('#fhStart'); await page.waitForTimeout(480);
    await page.evaluate(()=>{
      window.long = [];
      new PerformanceObserver(list=>long.push(...list.getEntries().map(x=>x.duration))).observe({type:'longtask'});
      VisableFormHelper.go('preview');
    });
    await page.waitForTimeout(200);
    const samples=[];
    for (let i=0; i<4; i++) {
      const ms = await page.evaluate(async()=>{
        window.long = [];
        const t=performance.now();
        await VisableFormHelper.exportPdf();
        return [performance.now()-t,VisableFormHelper.lastExport?.bytes];
      });
      if (!ms[1]) throw Error('PDF generation failed');
      await page.waitForTimeout(150);
      samples.push({ms:ms[0],bytes:ms[1],long:await page.evaluate(()=>long)});
    }
    console.log(JSON.stringify({browser: browser.version(), width, samples}));
    await page.close();
  }
} finally { await browser.close(); }
