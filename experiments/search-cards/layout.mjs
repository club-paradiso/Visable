// Run from repo root with dist served on loopback port 4775.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {chromium} from 'playwright';
import {writeFileSync,readFileSync} from 'node:fs';
const axePath=createRequire(import.meta.url).resolve('axe-core/axe.min.js');
const b=await chromium.launch({executablePath:process.env.PARADISO_PW_EXECUTABLE});
const result=[],out='docs/rebuild/preparation/easy/';
const langs=Object.keys(JSON.parse(readFileSync('data/i18n/manifest.json')).localeLabels);
try{
for (let [width,height,lang,skin,dark,zoom] of [...langs.map((l,i)=>[[390,360,430,320][i%4],844,l,'default',i%2,false]),[1280,900,'ko','default',false],[768,1024,'zh-TW','stamp',false],[320,660,'ar','chrome',false],[844,390,'vi','neon',true],[390,844,'ko','default',false,true]]) {
 const p=await b.newPage({viewport:{width,height},locale:'ko-KR',hasTouch:true,isMobile:width<768});
 p.setDefaultTimeout(8000);
 await p.route('https://**',r=>r.abort());
 await p.addInitScript(([skin,dark])=>{localStorage.setItem('visable:theme',skin);localStorage.setItem('paradiso:brightness',dark?'dark':'light')},[skin,dark]);
 await p.goto('http://127.0.0.1:4775/index.html?lang='+lang);
 await p.waitForSelector('#civicLanding[data-cs-hydrated="reused"],#civicLanding[data-cs-hydrated="rendered"]');
 await p.waitForFunction(lang=>document.documentElement.lang===lang,lang);
 if (zoom) await p.addStyleTag({content:'html{zoom:2}'});
 const audit=(!zoom&&['ko','ar','en','vi','zh-TW'].includes(lang)&&skin==='default');
 if(audit)await p.addScriptTag({path:axePath});
 const steps=[];
 for (const [i,key] of ['home','goal','stay','same','result'].entries()){
   if(i===1)await p.click('.cs-guide-entry');
   if(i===2||i===3)await p.click('[data-choice='+key+']');
   if(i===4){await p.fill('#es-current','E-7');await p.click('#esForm button[type=submit]')}
   await p.waitForTimeout(150);
   const r=await p.evaluate(async audit=>{
     const h=document.querySelector('#easyStart')||document.querySelector('#civicLanding');
     const v= audit?(await axe.run(h,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa']}})).violations.map(v=>[v.id,v.nodes[0].target,v.nodes[0].failureSummary]):[];
     return {width:innerWidth,over:document.documentElement.scrollWidth-innerWidth,title:h.querySelector('h1')?.innerText,violations:v};
   },audit && [0,1,4].includes(i));
   if(!zoom&&(lang==='ar'||lang==='ko'&&i>0)&&skin==='default'&&[0,1,4].includes(i))await p.screenshot({path:out+lang+width+key+'.png',fullPage:i===4});
   steps.push(r);
 }
 result.push({width,height,lang,skin,dark,zoom:!!zoom,steps});console.log([width,lang,skin,zoom,steps.map(s=>s.over),steps.flatMap(s=>s.violations)].flat().join(' '));
 await p.close()
}
writeFileSync(new URL('layout.json',import.meta.url),JSON.stringify(result,null,2)+'\n');
for(const item of result)for(const step of item.steps){
  assert.ok(step.over <= 1, item.lang+' '+item.width+'px '+step.title);
  assert.deepEqual(step.violations,[]);
}
}finally{await b.close()}
