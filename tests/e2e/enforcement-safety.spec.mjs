import { test, expect } from '@playwright/test';
import { localEnforcement } from './helpers/enforcement-local.mjs';

const path = '/enforcement.html?lang=ko';
const submit = '#case-form button[type="submit"]';
async function example(page, index = 0) {
  await page.locator('[data-example]').nth(index).click();
  await page.click(submit);
  await expect(page.locator('#confirm-title')).toBeVisible();
}
async function baseline(page) {
  await example(page);
  await page.click('#confirm-primary');
  await expect(page.locator('#predict-once')).toBeVisible();
}

test('the local baseline and primary sources need no model, retry is opt-in again',async({page})=>{
  const requests = await localEnforcement(page);
  await page.goto(path);
  const text=await page.locator('[data-example]').first().getAttribute('data-example');
  await baseline(page);
  expect(requests.map(r=>r.kind)).toEqual(['extract','analyze']);
  expect(requests[1].body.baselineOnly).toBe(true);
  expect(JSON.stringify(requests[1])).not.toContain(text);
  await expect(page.locator('#case-text')).toHaveValue('');
  await expect(page.locator('#result-root .baseline')).toContainText('법령 기준');
  await expect(page.locator('#result-root .prediction, .verdict-card')).toHaveCount(0);
  await page.getByText('법적 근거와 공식 출처',{exact:true}).click();
  await expect(page.locator('#result-root a.evidence-item').first()).toHaveAttribute('href',/^https:\/\/www\.law\.go\.kr/);
  await page.locator('.case-prediction-choice summary').click();
  await expect(page.locator('.case-prediction-choice dl')).toContainText('D-2');
  await page.click('#predict-once');
  await expect(page.locator('.case-prediction-choice')).toContainText('법령 기준만');
  expect(requests[2].body).toMatchObject({includePrediction:true,baselineOnly:false});
  expect(requests).toHaveLength(3);
  await page.selectOption('#case-language','en');
  await expect(page.locator('#predict-once')).toContainText('Agree and try again');
  await page.click('#predict-once');
  await expect(page.locator('#predict-once')).toBeVisible();
  expect(requests).toHaveLength(4);
  expect(await page.evaluate(()=>[location.href, JSON.stringify(history.state), JSON.stringify(localStorage), JSON.stringify(sessionStorage)].join(' '))).not.toContain('아르바이트');
});

test('a workplace change with unknown facts has no guessed amount and no prediction request',async({page})=>{
  const requests=await localEnforcement(page);
  await page.goto(path);
  await example(page,1);
  await expect(page.locator('#confirm-primary')).toBeDisabled();
  for(let n=0;n<20 && await page.isVisible('[data-clarify-skip]');n++) await page.click('[data-clarify-skip]');
  await page.click('#confirm-primary');
  await expect(page.locator('#result-status')).toContainText('추가로 확인');
  await expect(page.locator('.determination-card')).toContainText('아직 확인할 사항');
  await expect(page.locator('.baseline .amount')).toContainText('산출 불가');
  await expect(page.locator('#predict-once,.prediction,.verdict-card')).toHaveCount(0);
  expect(requests.filter(r=>r.kind==='analyze')).toHaveLength(1);
  expect(requests.at(-1).body.caseData.priorViolations).toBeUndefined();
});

test('browser Back recovers session text, correction and erasure invalidate old results',async({page})=>{
  const requests=await localEnforcement(page);
  await page.goto(path);
  await example(page,2);
  await page.click('#confirm-primary');
  await expect(page.locator('#predict-once')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#confirm-primary')).toBeVisible();
  await page.goBack();
  await expect(page.locator('#case-text')).toHaveValue(/D-10/);
  await page.fill('#case-text','D-2 허가 없이 18일 일했습니다. 처음입니다.');
  await page.click(submit);
  await page.click('#confirm-primary');
  await expect(page.locator('#predict-once')).toBeVisible();
  expect(requests.at(-1).body.caseData.statusOfStay).toBe('D-2');
  page.once('dialog',d=>d.accept());
  await page.click('#clear-case');
  await expect(page.locator('#case-text')).toHaveValue('');
  await expect(page.locator('#result-root,#confirmation-summary,#confirmed-facts,#clarification-answers,#accuracy-questions')).toHaveText(['','','','','']);
  await page.reload();
  await expect(page.locator('#case-text')).toHaveValue('');
});

test('no submission on blank input, private identifiers or a missing/pending day',async({page})=>{
  const requests=await localEnforcement(page);
  await page.goto(path);
  await page.click(submit);
  await expect(page.locator('#input-error')).toBeVisible();
  await page.fill('#case-text','Ｄ－２ Ｍ１２３Ａ４５６７');
  await page.click(submit);
  await expect(page.locator('#input-error')).toContainText('여권');
  await page.fill('#case-text','D-2');
  await page.locator('.advanced-options summary').click();
  for(const day of ['', '2999-05-02']){
    await page.fill('#assessment-date',day);
    await page.click(submit);
    await expect(page.locator('#input-error')).toContainText('과거');
  }
  expect(requests).toHaveLength(0);
});

test('cancel a pending extraction without losing input or applying a late response',async({page})=>{
  let release;
  const wait=new Promise(done=>{release=done;});
  const calls=await localEnforcement(page,{onExtract:async route=>{
    await wait;
    await route.fulfill({json:{case:{schemaVersion:'1',statusOfStay:'D-2'}}}).catch(()=>{});
  }});
  await page.goto(path);
  await page.fill('#case-text','D-2');
  await page.click(submit);
  await expect.poll(()=>calls.length).toBe(1);
  await page.locator('#case-form').evaluate(form=>form.requestSubmit());
  expect(calls).toHaveLength(1);
  await page.click('#extract-cancel');
  release();
  await page.fill('#case-text','D-10');
  await expect(page.locator('#case-text')).toHaveValue('D-10');
  await expect(page.locator(submit)).toBeEnabled();
  await expect(page.locator('#confirm-title')).toBeHidden();
});

test('evidence with a bad address remains readable text and cannot navigate',async({page})=>{
  await localEnforcement(page,{afterBaseline:body=>body.prediction.evidence.push(
    {title:'<em>unverified</em>',sourceUrl:'javascript:void(0)'},
    {title:'misleading host',sourceUrl:'https://www.law.go.kr.example.invalid/a'},
  )});
  await page.goto(path);
  await baseline(page);
  await page.getByText('법적 근거와 공식 출처',{exact:true}).click();
  await expect(page.locator('.evidence-item',{hasText:'unverified'})).toHaveText(/<em>unverified<\/em>/);
  await expect(page.locator('a.evidence-item',{hasText:/unverified|misleading/})).toHaveCount(0);
  await expect(page.locator('.evidence-item em')).toHaveCount(0);
});

test('switch all 15 languages with the same unsent entry and a small screen',async({page})=>{
  await page.setViewportSize({width:320,height:568});
  const requests=await localEnforcement(page);
  await page.goto(path);
  const langs=await page.locator('#case-language option').evaluateAll(els=>els.map(o=>o.value));
  expect(langs).toHaveLength(15);
  await page.fill('#case-text','D-2 한국 유학');
  for(const lang of langs){
    await page.selectOption('#case-language',lang);
    await expect(page.locator('html')).toHaveAttribute('lang',lang);
    await expect(page.locator('#case-text')).toHaveValue('D-2 한국 유학');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),lang).toBeLessThanOrEqual(1);
    await expect(page.locator('#case-privacy')).not.toHaveText('');
  }
  expect(requests).toHaveLength(0);
});

test('an official source check is separate from optional AI and reports incomplete checks', async ({page})=>{
  const requests = await localEnforcement(page);
  await page.goto(path);
  await baseline(page);
  await page.click('#verify-law');
  await expect(page.locator('#verify-law')).toHaveText(/다시/);
  await expect(page.locator('#result-status')).toHaveText('저장된 법령 기준');
  expect(requests.at(-1).body).toMatchObject({baselineOnly:false,includePrediction:false});
  await expect(page.locator('#predict-once')).toBeEnabled();
  await expect(page.locator('#result-root')).not.toContainText('원문 대조 완료');
});

test('an empty response or a range outside the verified one cannot become a prediction', async ({page})=>{
  let baselineResponse;
  let attempt=0;
  await localEnforcement(page,{
    afterBaseline:body=>{baselineResponse=body;},
    prediction:async route=>{
      const response=structuredClone(baselineResponse);
      const money=response.legalBaseline.legallyAdjustableRange;
      response.prediction.status='LIMITED';
      // Synthetic UI contract fixture. No model or live legal request.
      if(++attempt>1) response.prediction.monetaryPrediction={
        predictedLikelyRange:{
          minimumKrw:money.minimumKrw,
          maximumKrw:attempt===2?money.maximumKrw+100:money.maximumKrw,
        },
        predictedDirection:'UNCERTAIN',
        rationale:[],
      };
      return route.fulfill({json:response});
    },
  });
  await page.goto(path);
  await baseline(page);
  for(let i=0;i<2;i++){
    await page.click('#predict-once');
    await expect(page.locator('#predict-once')).toHaveText(/다시/);
    await expect(page.locator('.verdict-card,.result-card.prediction')).toHaveCount(0);
  }
  await page.click('#predict-once');
  await expect(page.locator('#result-status')).toContainText('참고용');
  await expect(page.locator('.verdict-card')).toBeVisible();
  await expect(page.locator('.result-card.prediction')).toHaveCount(1);
  await expect(page.locator('#result-root')).not.toContainText('UNAVAILABLE');
});

test('cancel late predictions, edit a fact and require consent for the next attempt',async({page})=>{
  let release;
  const wait=new Promise(done=>{release=done;});
  const calls=await localEnforcement(page,{prediction:async route=>{
    await wait;
    await route.fulfill({status:503,json:{}}).catch(()=>{});
  }});
  await page.goto(path);
  await baseline(page);
  await page.click('#predict-once');
  await expect(page.locator('#analysis-cancel')).toBeVisible();
  await page.click('#analysis-cancel');
  release();
  await expect(page.locator('#predict-once')).toBeVisible();
  await page.locator('#result-accuracy summary').click();
  await page.locator('#result-accuracy [data-accuracy-key]').first().click();
  await expect(page.locator('#predict-once')).toBeVisible();
  await expect(page.locator('#result-status')).toContainText('요청하지 않았습니다');
  expect(calls.filter(r=>r.body.includePrediction)).toHaveLength(1);
  expect(calls.at(-1).body).toMatchObject({baselineOnly:true});
});

test('returning to input never lets a deferred focus handler steal a new edit',async({page})=>{
  await localEnforcement(page);
  await page.goto(path);
  await example(page,2);
  const state=await page.evaluate(async()=>{
    document.querySelector('[data-back="1"]').click();
    const input=document.querySelector('#case-text');
    input.focus();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return document.activeElement===input;
  });
  expect(state).toBe(true);
});

for (const script of ['identifier-guard','enforcement-copy']) {
  test('an unavailable '+script+' blocks submission and preserves the unsent text',async({page})=>{
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const requests=await localEnforcement(page);
    await page.route('**/assets/js/'+script+'.js*',route=>route.abort());
    await page.goto('/enforcement.html?lang=en');
    const input=page.locator('#case-text');
    await input.fill('D-2 study, 18 days of work.');
    await page.click(submit);
    await expect(page.locator('#input-error')).toBeVisible();
    await expect(page.locator('#input-error')).toContainText('not sent');
    await expect(input).toHaveValue('D-2 study, 18 days of work.');
    await expect(input).toBeFocused();
    await expect(page.locator('body')).toHaveAttribute('data-enforcement-step','1');
    expect(requests).toEqual([]);
    expect(errors).toEqual([]);
  });
}
