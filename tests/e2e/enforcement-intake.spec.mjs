import {test,expect} from '@playwright/test';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const extract=require('../../api/enforcement/extract.js');
const {analyzeBaselineCase}=require('../../lib/enforcement-grounded-ai.js');

test('plain speech → private confirmation → official tier; separate employer and stay facts',async({page})=>{
  let calls=0, sent;
  await page.route('**/api/enforcement/**',async route=>{
    calls++;
    const request=route.request(),body=request.postDataJSON();
    if(request.url().endsWith('/extract')){
      sent=body.text;
      const response={setHeader(){},status(n){this.code=n;return this},json(json){return route.fulfill({status:this.code,json})}};
      await extract({method:'POST',body},response);
    }else await route.fulfill({json:analyzeBaselineCase(body.caseData)});
  });
  const submit=async text=>{
    await page.goto('/enforcement.html');
    await page.locator('#case-text').fill(text);
    await page.locator('#case-form button[type=submit]').click();
  };
  const go=async text=>{
    await submit(text);
    // The next frame scrolls the newly visible panel and moves focus.
    // Interacting during that transition can send a click to the old position.
    await expect(page.locator('#confirm-title')).toBeFocused();
  };
  await submit('사장인데 불체자 1명 고용했어요');
  await expect(page.locator('#employer-guide')).toBeVisible();
  await expect(page.locator('#employer-guide a[href*="precSeq"]')).toHaveCount(2);
  expect(calls).toBe(0);
  await go('디투인데 허가안받고 알바 2주했는데 얼마야');
  await expect(page.locator('#confirmation-summary')).toContainText('14일');
  await page.locator('#confirm-primary').click();
  await expect(page.locator('.baseline .amount')).toContainText('2,000,000');
  await expect(page.locator('#result-root')).toHaveAttribute('aria-busy','false');
  await page.locator('.rule-reason summary').click();
  await expect(page.locator('.rule-reason')).toContainText('1개월 미만');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
  await go('D2 알바 2주했어요');
  await page.getByRole('button',{name:'허가를 받지 않고 일했어요',exact:true}).click();
  await expect(page.locator('#confirm-primary')).toBeEnabled();
  await go('비자끝난지열흘됬어');
  await expect(page.locator('#confirm-primary')).toBeDisabled();
  await page.getByText('네, 연장허가 없이 체류기간을 넘겼어요',{exact:true}).click();
  await page.locator('#confirm-primary').click();
  await expect(page.locator('.baseline .amount')).toContainText('500,000');

  const example='42년생 아버지가 F4인데 체류기간 만료 후 15일이 지났어요. 이번이 처음이고 자녀 두 명이 연장을 위해 방문했어요. 거동이 많이 불편해서 요양원에 계십니다.';
  await go(example);
  const summary=page.locator('#confirmation-summary');
  await expect(summary).toContainText('15일');
  for(const fact of ['F-4','첫 위반','자녀 두 분','거동이 불편'])await expect(summary).toContainText(fact);
  expect(sent).not.toContain('42년생');
  expect(sent).not.toMatch(/거동|요양원/);
  await expect(page.locator('#accuracy-questions')).toBeHidden();
  await expect(page.locator('#accuracy-title')).toContainText('2개');
  await page.locator('#accuracy-title').click();
  await expect(page.locator('#accuracy-questions')).toBeVisible();
  await expect(summary).not.toContainText('자진 방문');
  await expect(page.locator('#clarification-card')).toBeHidden();
  await expect(page.locator('#accuracy-card')).toContainText('당사자가');
  await expect(page.locator('#accuracy-card')).not.toContainText('처분받은 적');
  await expect(page.locator('#confirm-primary')).toBeEnabled();
  await page.locator('#confirm-form [data-back="1"]').click();
  // showStep restores the text synchronously but focuses the heading on the
  // next animation frame. Let that finish before WebKit selects the old text.
  await expect(page.locator('#input-title')).toBeFocused();
  const narrative=page.locator('#case-text');
  await expect(narrative).toHaveValue(example);
  const revised='58년생 F4 체류기간 만료 후 계속 있어요. 방문이 처음입니다.';
  await narrative.fill(revised);
  await expect(narrative).toHaveValue(revised);
  const previousCalls=calls;
  await page.locator('#case-form button[type=submit]').click();
  await expect(page.locator('#clarification-card')).toContainText('며칠 더');
  expect(calls).toBe(previousCalls+1);
  await expect(summary).not.toContainText('자녀');
  await expect(summary).not.toContainText('첫 위반');
  await expect(page.locator('#confirm-primary')).toBeDisabled();
  await go('F4 체류기간 8일 초과, 첫 위반이고 자진신고했습니다. 조사 연락은 없었어요.');
  await expect(summary).toContainText('8일');
  await expect(page.locator('#clarification-card')).toBeHidden();
  await expect(page.locator('#accuracy-card')).toBeHidden();
  await expect(summary).toContainText('단속이나 조사 여부는 ‘아직 아니요’');
  await go('F4 체류기간 8일 초과. 조사는 아직 시작된 게 없어요.');
  await expect(summary).toContainText('단속이나 조사 여부는 ‘아직 아니요’');
  await expect(summary).not.toContainText('조사가 시작됐어요');
  await expect(page.locator('#confirm-primary')).toBeEnabled();
});

test('optional facts are asked once across confirmation, results and unchanged resubmission',async({page})=>{
  let extracts=0;
  const analyses=[];
  await page.route('**/api/enforcement/**',async route=>{
    const request=route.request(),body=request.postDataJSON();
    if(request.url().endsWith('/extract')){
      extracts++;
      const response={setHeader(){},status(n){this.code=n;return this},json(json){return route.fulfill({status:this.code,json})}};
      return extract({method:'POST',body},response);
    }
    analyses.push(body.caseData);
    // The response need not echo the optional fields from the request.
    return route.fulfill({json:{...analyzeBaselineCase(body.caseData),case:{assessmentDate:body.caseData.assessmentDate}}});
  });
  const submit=page.locator('#case-form button[type=submit]');
  const input=page.locator('#case-text');
  const optional=page.locator('#accuracy-card');
  const summary=page.locator('#confirmation-summary');
  const back=page.locator('#confirm-form [data-back="1"]');
  async function editNarrative(text) {
    await back.click();
    // Ensure navigation has handed focus back to the input step before editing.
    await expect(page.locator('#input-title')).toBeFocused();
    await input.fill(text);
    await expect(input).toHaveValue(text);
    await submit.click();
  }
  const choices=page.locator('#accuracy-title');
  const result=page.locator('#result-accuracy');
  const original='F4 체류기간 8일 초과. 위반한 적이 한 번도 없어요.';
  await page.goto('/enforcement.html');
  await input.fill(original);
  await submit.click();
  await expect(summary).toContainText('첫 위반');
  await expect(choices).toContainText('2개');
  await expect(page.locator('#case-details')).not.toContainText(/위반 전력|자진신고|적발·사범조사|확인되지 않음/);
  await choices.click();
  await expect(optional.locator('[data-accuracy-key="priorViolations"]')).toHaveCount(0);
  await optional.locator('[data-accuracy-key="voluntaryDisclosure"][data-accuracy-value="false"]').click();
  await expect(summary).toContainText('자진신고를 하지 않았');
  await expect(choices).toContainText('1개');
  await back.click();
  await expect(input).toHaveValue(original);
  await submit.click();
  await expect(choices).toContainText('1개');
  expect(extracts).toBe(1);
  await page.locator('#confirm-primary').click();
  await expect(result).toBeVisible();
  await expect(result.locator('.accuracy-question')).toBeHidden();
  await result.locator('summary').click();
  await expect(result.locator('.accuracy-question')).toHaveCount(1);
  await result.locator('[data-accuracy-key="investigationStarted"][data-accuracy-value="false"]').click();
  await expect(page.locator('.baseline .amount')).toBeVisible();
  await expect(result).toHaveCount(0);
  await page.locator('[data-back="2"]').click();
  await expect(optional).toBeHidden();
  await expect(summary).toContainText('아직 아니요');
  expect(analyses.at(-1)).toMatchObject({priorViolations:0,voluntaryDisclosure:false,investigationStarted:false});
  await page.locator('#accuracy-reset').click();
  await expect(choices).toContainText('2개');
  await expect(summary).toContainText('첫 위반');
  await optional.locator('[data-defer="voluntaryDisclosure"]').click();
  await optional.locator('[data-defer="investigationStarted"]').click();
  await expect(optional).toBeHidden();
  await page.locator('#confirm-primary').click();
  await expect(page.locator('.baseline .amount')).toBeVisible();
  await expect(result).toHaveCount(0);
  expect(analyses.at(-1).voluntaryDisclosure==null).toBe(true);
  expect(analyses.at(-1).investigationStarted==null).toBe(true);
  expect(analyses.at(-1).unknownFacts).toEqual(expect.arrayContaining(['자진신고 여부','사범조사 시작 여부']));
  await page.locator('[data-back="2"]').click();
  await editNarrative('F4 체류기간 8일 초과. 과거에 한 번 위반했습니다. 제가 먼저 출입국에 신고했어요. 조사 시작 여부는 잘 모르겠어요.');
  await expect(summary).toContainText('1회');
  await expect(summary).toContainText('자진신고나 자진 방문');
  await expect(optional).toBeHidden();
  expect(extracts).toBe(2);
  await page.locator('#accuracy-reset').click();
  await expect(choices).toContainText('1개');
  await expect(optional.locator('.accuracy-question')).toContainText('이미 단속에 적발됐거나 사범조사가 실제로 시작됐나요?');
  await editNarrative('F4 체류기간 9일 초과. 이미 조사받았고 자진신고도 했습니다.');
  await expect(summary).toContainText('조사가 시작됐어요');
  await expect(summary).toContainText('자진신고나 자진 방문');
  await expect(choices).toContainText('1개');
  await expect(optional.locator('.accuracy-question')).toContainText('예전에');
  await expect(page.locator('#accuracy-reset')).toBeHidden();
  await editNarrative('F4 체류기간 8일 초과. 과거에 한 번 위반했는지 모르겠어요.');
  await expect(summary).not.toContainText('과거 위반 전력');
  await expect(choices).toContainText('2개');
  await expect(optional.locator('[data-accuracy-key="priorViolations"]')).toHaveCount(0);
  await page.locator('#accuracy-reset').click();
  await expect(choices).toContainText('3개');
  await expect(optional).toHaveAttribute('open', '');
  await expect(optional.locator('.accuracy-question')).toHaveCount(3);
  await expect(page.locator('#accuracy-reset')).toBeHidden();
});

test('an unsupported legacy forecast yields to the statutory baseline and specific evidence gaps', async ({ page }) => {
  await page.route('**/api/enforcement/**', async (route) => {
    const request = route.request();
    const body = request.postDataJSON();
    if (request.url().endsWith('/extract')) {
      const response = { setHeader() {}, status(code) { this.code = code; return this; },
        json(json) { return route.fulfill({ status: this.code, json }); } };
      return extract({ method: 'POST', body }, response);
    }

    const analysis = analyzeBaselineCase(body.caseData);
    if (!body.baselineOnly) analysis.prediction = {
      ...analysis.prediction,
      status: 'LIMITED',
      confidence: { level: 'INSUFFICIENT', reasons: ['법령 기준과 예상을 나눠서 보여드립니다.'] },
      monetaryPrediction: { predictedLikelyRange: analysis.legalBaseline.legallyAdjustableRange },
      primaryDisposition: { type: 'DEPARTURE_ORDER', likelihood: 'MODERATE' },
    };
    return route.fulfill({ json: analysis });
  });

  await page.goto('/enforcement.html');
  await page.locator('#case-text').fill('F4 체류기간 8일 초과. 과거에 한 번 위반했습니다. 자진신고했어요.');
  await page.locator('#case-form button[type=submit]').click();
  await expect(page.locator('#confirmation-summary')).toContainText('8일');
  await page.locator('#confirm-primary').click();
  await expect(page.locator('#result-root')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.baseline .amount')).toContainText('500,000원');
  await expect(page.locator('.forecast-note')).toContainText('비교할 처분 사례가 충분하지 않아');
  await expect(page.locator('.verdict-card, .prediction, .disposition, .analysis-retry')).toHaveCount(0);
  await expect(page.locator('#result-root')).not.toContainText(/AI 추정 보류|가장 유력|예측 신뢰도/);
  await expect(page.locator('.baseline')).toContainText('250,000원');
  await expect(page.locator('.baseline')).toContainText('750,000원');
  const evidence = page.locator('.evidence-status');
  await evidence.locator('summary').click();
  await expect(evidence).toContainText('직접 비교할 공개 사례 본문');
  await expect(evidence).toContainText('사범조사 시작 여부');
  await expect(evidence.locator('.tag')).toHaveCount(0);
});

test('six days, first violation and voluntary disclosure remain visible through a failed lookup and retry', async ({page}) => {
  const attempts = [];
  await page.route('**/api/enforcement/**', async (route) => {
    const request = route.request();
    const body = request.postDataJSON();
    if (request.url().endsWith('/extract')) {
      const response = { setHeader() {}, status(code) { this.code = code; return this; },
        json(json) { return route.fulfill({ status: this.code, json }); } };
      return extract({ method: 'POST', body }, response);
    }
    const analysis = analyzeBaselineCase(body.caseData);
    if (!body.baselineOnly) {
      attempts.push(body.caseData);
      const retryable = attempts.length === 1;
      analysis.prediction = { ...analysis.prediction, retryable, failureCategory: retryable ? 'timeout' : 'source_unavailable' };
      analysis.precedentGrounding = { status: 'UNAVAILABLE', failureCategory: analysis.prediction.failureCategory };
    }
    return route.fulfill({ json: analysis });
  });
  await page.goto('/enforcement.html');
  await page.locator('#case-text').fill('D-10 체류기간 6일 초과. 처음입니다. 자진신고했어요.');
  await page.locator('#case-form button[type=submit]').click();
  await expect(page.locator('#confirmation-summary')).toContainText('6일');
  await page.locator('#confirm-primary').click();
  await expect(page.locator('.forecast-note')).toContainText('시간이 초과');
  await expect(page.locator('.baseline .amount')).toContainText('500,000원');
  await page.getByRole('button', { name: '자료 다시 확인' }).click();
  await expect(page.locator('.forecast-note')).toContainText('공식 사례 검색');
  await expect(page.locator('.input-summary')).toContainText('첫 위반 · 자진신고');
  await expect(page.locator('.analysis-retry, .prediction, .verdict-card')).toHaveCount(0);
  await expect(page.locator('#result-root')).not.toContainText(/AI 추정 보류|근거 부족|가장 유력|처분 전망 보류/);
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
});

test('edited registration image gets a relevant question and no unrelated amount', async ({page}) => {
  const requests = [];
  await page.route('**/api/enforcement/**', async route => {
    requests.push(route.request().url().split('/').pop());
    if (requests.at(-1) !== 'extract') return route.abort();
    await extract({method:'POST', body:route.request().postDataJSON()}, {
      setHeader() {},
      status(code) { this.code = code; return this; },
      json(json) { return route.fulfill({status:this.code, json}); },
    });
  });
  await page.goto('/enforcement.html');
  const submit = page.locator('#case-form button[type=submit]');
  const text = '외국인등록증을 AI를 써서 조작을 한 사진을 제출했다가 공무원한테 걸렸어요. 이번이 처음이에요. 체류자격은 D-2.';
  // Image submissions may bypass unrelated duration prompts, never the
  // identifier guard. No network call is allowed until the user removes it.
  await page.locator('#case-text').fill(text + ' 010-0000-0000');
  await submit.click();
  await expect(page.locator('#input-error')).toContainText('연락처나 신분증 번호');
  expect(requests).toEqual([]);
  await page.locator('#case-text').fill(text);
  await submit.click();
  const summary = page.locator('#confirmation-summary');
  await expect(summary).toContainText(/D-2.*AI로.*제출.*처음.*적발/);
  await expect(page.locator('#clarification-card')).not.toContainText(/근무처|일했어요|취업/);
  await expect(page.locator('#confirm-primary')).toBeHidden();
  for (const [choice, expected] of [['copy','등록증 원본'], ['portrait','밝기'], ['unknown','증명사진인지']]) {
    const selector = choice === 'unknown' ? '[data-clarify-skip]' : '[data-clarify-value="' + choice + '"]';
    await page.locator(selector).click();
    const result = page.locator('#result-root');
    await expect(result).toContainText(expected);
    await expect(result).toContainText('자동으로 계산할 수 없어요');
    await expect(result.locator('.amount')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await page.locator('[data-back="2"]').click();
  }
  expect(requests).toEqual(['extract']);
  await page.locator('[data-back="1"]').click();
  await expect(page.locator('#case-text')).toHaveValue(text);
  const replaceAndSubmit = async (value) => {
    const field = page.locator('#case-text');
    await expect(page.locator('#input-title')).toBeFocused();
    await field.clear();
    await field.fill(value);
    await expect(field).toHaveValue(value);
    await submit.click();
    await expect(summary).toBeVisible();
  };
  await replaceAndSubmit('외국인등록증 사진을 조작해서 제출했어요. 체류기간은 아직 남았어요.');
  await expect(summary).not.toContainText('D-2');
  await expect(page.locator('#clarification-question')).toContainText('제출한 사진');
  await page.locator('[data-back="1"]').click();
  await replaceAndSubmit('D-2로 허가 없이 5일 일했어요. 외국인등록증 사진을 조작해서 제출했으면 어떻게 되나요?');
  await expect(summary).toContainText('5일');
  expect(requests).toEqual(['extract', 'extract', 'extract']);
  await expect(page.locator('#confirm-primary')).toBeVisible();
  await expect(page.locator('#confirm-primary')).toBeEnabled();
  await expect(summary).not.toContainText('사진');
});
