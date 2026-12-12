// Run with the two Vite outputs served on local ports 8111 (base) & 8112 (candidate).
// Use only a synthetic query. External asset hosts and backend are unavailable.
import {chromium} from 'playwright';
import {writeFileSync} from 'node:fs';
const b=await chromium.launch({executablePath:process.env.PARADISO_PW_EXECUTABLE});
const samples=[];
try {
  for(const width of [390,1280])for(let i=0;i<4;i++)for(const variant of (i%2?['candidate','base']:['base','candidate'])){
    const origin='http://127.0.0.1:'+(variant==='base'?8111:8112);
    const ctx=await b.newContext({viewport:{width,height:width===390?844:900},locale:'ko-KR'});
    const p=await ctx.newPage();
    // Route interception disables the HTTP cache. Each sample uses an empty storage partition.
    await p.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
    await p.addInitScript(()=>{
      window.vitals={paint:null,cls:0,long:[]};
      for(const type of ['largest-contentful-paint','layout-shift','longtask']){
        new PerformanceObserver(l=>{for(const e of l.getEntries()){
          if(type==='largest-contentful-paint')vitals.paint=e.startTime;
          if(type==='layout-shift'&&!e.hadRecentInput)vitals.cls+=e.value;
          if(type==='longtask')vitals.long.push(e.duration);
        }}).observe({type,buffered:true});
      }
    });
    await p.goto(origin+'/index.html',{waitUntil:'load'});
    await p.locator('#civicQuery').waitFor();
    await p.waitForTimeout(500);
    const home=await p.evaluate(()=>({...vitals,load:performance.getEntriesByType('navigation')[0].loadEventEnd,
      bytes:performance.getEntriesByType('resource').reduce((sum,e)=>sum+e.transferSize,0)}));
    await p.fill('#civicQuery','주소 변경 신고');
    await p.evaluate(()=>document.querySelector('#civicQuery').addEventListener('keydown',e=>{
      if(e.key==='Enter')window.startSearch=performance.now();
    },true));
    await p.press('#civicQuery','Enter');
    await p.waitForFunction(()=>document.querySelector('.sg-next')?.offsetHeight);
    const toResult=await p.evaluate(()=>performance.now()-window.startSearch);
    await p.waitForTimeout(800);
    const result=await p.evaluate(()=>({manualBytes:performance.getEntriesByType('resource')
      .filter(e=>e.name.includes('/manual-corpus/')).reduce((s,e)=>s+e.encodedBodySize,0),heap:performance.memory?.usedJSHeapSize}));
    samples.push({variant,width,i,home,toResult,result});
    await ctx.close();
  }
  writeFileSync(new URL('./samples.json',import.meta.url),JSON.stringify({browser:b.version(),samples},null,2)+'\n');
}finally{await b.close()}
