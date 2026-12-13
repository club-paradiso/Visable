// Serve a clean build of cfb356a at :4784, and this branch's dist at :4785.
// With --search-home, serve the prior mobile release 9aac01c at :4784.
// Measurements use only public labels and stay on loopback. Each new context
// loads its own cold and warm navigation. Alternate variant order per pair.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {writeFileSync} from 'node:fs';
const b=await chromium.launch({executablePath:process.env.PARADISO_PW_EXECUTABLE});
const simplified=process.argv.includes('--search-home');
const out='docs/rebuild/preparation/easy/'+(simplified?'search-':'');
const report={browser:b.version(),samples:[]};
try{
 for(const width of [390,1280])for(let trial=0;trial<5;trial++){
  for(const variant of trial%2?['after','before']:['before','after']){
   const context=await b.newContext({viewport:{width,height:width===390?844:900},locale:'ko-KR',hasTouch:width===390,isMobile:width===390});
   for(const cache of ['cold','warm']){
    const page=await context.newPage();
    console.log(width,trial,variant,cache);
    const cdp=await page.context().newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs',{urls:['https://*']});
    await page.addInitScript(()=>{
     new PerformanceObserver(list=>{window.lcp=list.getEntries().at(-1).startTime}).observe({type:'largest-contentful-paint',buffered:true});
    });
    await page.goto('http://127.0.0.1:'+(variant==='before'?4784:4785)+'/index.html');
    await page.waitForFunction(()=>window.VisableCivicSearch&&typeof VISA_DATA!=='undefined'&&VISA_DATA.length>10);
    await page.waitForTimeout(450);
    const result=await page.evaluate(()=>({
     load:performance.getEntriesByType('navigation')[0].loadEventEnd,lcp:window.lcp,
     visaRequests:performance.getEntriesByType('resource').filter(x=>x.name.endsWith('/visa_data.json')).length,
     bytes:[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')].reduce((sum,x)=>sum+x.transferSize,0)
    }));
    assert(Number.isFinite(result.lcp));
    if(!trial&&cache==='cold')await page.screenshot({path:out+variant+width+'.png'});
    await page.locator('#civicQuery').focus();
    result.suggestion=await page.evaluate(async()=>{
     const f=document.querySelector('#civicQuery'),t=performance.now();
     f.value='E-7';f.dispatchEvent(new Event('input',{bubbles:true}));
     while(!document.querySelector('#civicSuggest [role=option]')){
       if(performance.now()-t>3000)throw Error('No suggestions');
       await new Promise(requestAnimationFrame);
     }
     await new Promise(requestAnimationFrame);return performance.now()-t;
    });
    assert.match(await page.locator('#civicSuggest [role=option]').first().textContent(),/E-7/);
    result.search=await page.evaluate(async()=>{
     const f=document.querySelector('#civicQuery'),t=performance.now();
     f.value='주소 변경 신고';f.form.requestSubmit();
     while(!document.querySelector('#statusGuidance .sg-answer')){
       if(performance.now()-t>6000)throw Error('No grounded result');
       await new Promise(requestAnimationFrame);
     }
     await new Promise(requestAnimationFrame);return performance.now()-t;
    });
    assert.match(await page.locator('.sg-answer').first().textContent(),/체류지 변경/);
    if(!trial&&cache==='cold'){
      await page.waitForTimeout(450);
      await page.screenshot({path:out+variant+'Result'+width+'.png'});
    }
    await page.goBack();
    if(simplified || variant==='after'){
     await page.locator('.cs-guide-entry').waitFor();
     result.steps=await page.evaluate(async()=>{
       const elapsed=[];
       for(const selector of ['.cs-guide-entry','[data-choice=stay]','[data-choice=same]','[data-easy=unknown]']){
         const start=performance.now();
         document.querySelector(selector).click();
         await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);
         elapsed.push(performance.now()-start);
       }
       return elapsed;
     });
     assert.match(await page.locator('#easyStart .es-given').textContent(),/체류자격 모름/);
    }
    report.samples.push({width,variant,trial,cache,...result});
    await page.close();
   }
   await context.close();
  }
 }
 writeFileSync('experiments/search-cards/'+(simplified?'search-home':'mobile')+'.json',JSON.stringify(report,null,2)+'\n');
}finally{await b.close()}
