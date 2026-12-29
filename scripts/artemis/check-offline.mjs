// Fixed browser regressions, never model inputs or an accuracy benchmark.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {scenarios} from './check-manual.mjs';

const browser=await chromium.launch();
try{
  const page=await browser.newPage({viewport:{width:390,height:844},offline:true});
  const calls=[];
  page.on('request',request=>{if(/^https?:/.test(request.url()))calls.push(request.url());});
  await page.goto(pathToFileURL(process.argv[2]).href);
  let verified=0,clarified=0;
  for(const [query,side,number,phrase] of [...scenarios,['F-6 연장 수수료','s',5,'30,000원']]){
    await page.locator('#reset').click();
    await page.locator('#question').fill(query);
    await page.locator('#send').click();
    if(query.startsWith('유학생')){
      await page.getByRole('button',{name:'D-2',exact:true}).click();
      clarified++;
    }
    await page.locator('article[data-status="answer"]').last().waitFor({timeout:15000});
    const answer=page.locator('article').last();
    assert.ok((await answer.innerText()).includes(phrase),query);
    const links=await answer.locator('a.citation').evaluateAll(nodes=>nodes.map(a=>[a.href,a.getAttribute('aria-label')]));
    assert.ok(links.some(([href,label])=>href.startsWith('blob:')&&href.endsWith('#page='+number)
      && label.includes(window.ArtemisCatalog.editions[side].title)),query);
    verified++;
  }
  assert.equal(verified,36);
  assert.deepEqual(calls,[]);
  console.log({verified,clarified,network:calls.length});
}finally{await browser.close();}
