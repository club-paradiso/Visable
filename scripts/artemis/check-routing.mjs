// Live CPU trial only. Run the loopback server in artemis_research.waymaker_trial first.
// No transcripts, raw generations, fixture answers or API keys in this runner.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const origin='http://127.0.0.1:8766';
const browser=await chromium.launch();
try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const posts=[];
  page.on('request',req=>{
    if(req.method()==='POST')posts.push(req);
  });
  await page.goto(origin+'/ai.html');
  assert.equal(await page.locator('html[data-waymaker-trial]').count(),1);
  for(const [question,topic,agent,refs] of [
    ['수수료','fee','artemis',['F2']],
    ['수수료와 처리 기간','both','athena',['F2','T2']],
    ['처리 기간','processing_time','artemis',['T2']],
  ]){
    const response=page.waitForResponse(origin+'/trial',{timeout:600000});
    await page.locator('#aiQ').fill('Y-9-2 연장 '+question);
    await page.locator('#sendBtn').click();
    const received=await response;
    assert.equal(received.status(),200);
    const {route,agent:actual,stats,reply}=await received.json();
    assert.equal(posts.length,1);
    const request=posts.pop();
    assert.equal(request.url(),origin+'/trial');
    assert.deepEqual(request.postDataJSON(),{number:2,topic});
    console.log(JSON.stringify({agent:actual,...stats}));
    assert.equal(actual,agent);
    assert.equal(route.auto_escalated,agent==='athena');
    assert.equal(reply.status,'answer');
    assert.equal(reply.mode,'generated');
    assert.equal(stats.calls,refs.length);
    assert.equal(stats.strict_json,refs.length);
    assert.equal(stats.supported,refs.length);
    assert.ok(stats.model_steps>=refs.length && stats.generated_tokens>0);
    assert.ok(stats.total_ms>=stats.inference_ms && stats.inference_ms>0);
    assert.deepEqual(reply.sources.map(s=>s.id),refs);
    assert.deepEqual([reply.conclusion,...reply.actions].map(p=>p.evidenceIds),refs.map(id=>[id]));
    const card=page.locator('#wmQuick article').last();
    await card.locator('.citation').first().waitFor({timeout:10000});
    assert.ok((await card.locator('.meta').innerText()).toLowerCase().startsWith(agent));
    assert.deepEqual(await card.locator('.citation').allTextContents(),refs);
    for(const a of await card.locator('.citation').all()){
      await a.click();
      assert.ok(await a.evaluate(link=>link.getRootNode().activeElement?.id===link.hash.slice(1)));
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
} finally {
  await browser.close();
}
