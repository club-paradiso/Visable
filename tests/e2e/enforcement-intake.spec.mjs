import {test,expect} from '@playwright/test';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const extract=require('../../api/enforcement/extract.js');
const {analyzeBaselineCase}=require('../../lib/enforcement-grounded-ai.js');

test('plain speech → private confirmation → official tier; separate employer and stay facts',async({page})=>{
  let calls=0;
  await page.route('**/api/enforcement/**',async route=>{
    calls++;
    const request=route.request(),body=request.postDataJSON();
    if(request.url().endsWith('/extract')){
      const response={setHeader(){},status(n){this.code=n;return this},json(json){return route.fulfill({status:this.code,json})}};
      await extract({method:'POST',body},response);
    }else await route.fulfill({json:analyzeBaselineCase(body.caseData)});
  });
  const go=async text=>{
    await page.goto('/enforcement.html');
    await page.locator('#case-text').fill(text);
    await page.locator('#case-form button[type=submit]').click();
  };
  await go('사장인데 불체자 1명 고용했어요');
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
});
