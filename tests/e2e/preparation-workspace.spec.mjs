import { openGuidance } from './helpers/open-guidance.mjs';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const key='visable.preparation.v1';
const start='/prepare.html?procedure=extension&current=D-2-1&target=D-10-1';
test.beforeEach(async({page})=>{
  await page.route('https://**',route=>route.abort());
});
test('search to two address forms, then back to the original result',async({page})=>{
  await page.goto('/index.html?lang=ko');
  await page.fill('#civicQuery','주소 변경 신고');
  await page.press('#civicQuery','Enter');
  await expect(page.locator('#sgMatches')).toBeVisible();
  await openGuidance(page);
  await page.click('.cs-start-prep');
  await page.click('#review');
  await expect(page.locator('#documents a')).toHaveCount(2);
  for(const [query,form] of [['address_change','F01'],['residence_report','F08']]){
    await page.locator('#documents a[href*="'+query+'"]').click();
    await expect(page.locator('#fhStart')).toBeVisible();
    await expect(page).toHaveURL(new RegExp(form,'i'));
    await page.click('#fhReturn');
    await expect(page.locator('#review')).toContainText('다시 검토');
  }
  await page.getByRole('button',{name:'검색으로'}).click();
  await expect(page.locator('.cs-start-prep')).toBeFocused();
});

test('isolated dates, device consent, tab-only registration and explicit removal',async({page,context})=>{
  await page.goto(start);
  await page.click('#review');
  await page.locator('[id="check-extension.passport"]').check();
  const conditional=page.locator('.applies select').first();
  await conditional.selectOption('no');
  await page.selectOption('#kind','visa');
  await page.fill('#date','2028-02-29');
  await page.click('#apply-date');
  await expect(page.locator('.date')).toContainText('체류기간 만료일 · 2028-02-29');
  await expect(page.locator('#schedule details p')).toContainText('체류기간 만료일 / 2028-02-29');
  const [file]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:/ics/}).click()]);
  const ics=await readFile(await file.path(),'utf8');
  expect(ics).toContain('DTEND;VALUE=DATE:20280301');
  expect(ics).toContain('SUMMARY:체류기간 만료일');
  expect(ics).not.toContain('D-2-1');
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull();
  await page.click('.manage summary');await page.click('#storage');
  await page.click('#new');await page.click('#pick-registration');
  await page.selectOption('#current','D-2-1');await page.click('#review');
  await expect(page.locator('#date')).toHaveValue('');
  await expect(page.locator('.item input:checked')).toHaveCount(0);
  await page.locator('#documents a').click();
  await expect(page.locator('#fhStart')).toBeVisible();
  await page.click('#fhReturn');
  await expect(page).toHaveURL(/prepare\.html/);
  await expect(page.locator('main h1')).toHaveText('외국인등록');
  await page.locator('button.task',{hasText:'체류기간 연장'}).click();
  await expect(page.locator('#date')).toHaveValue('2028-02-29');
  await expect(conditional).toHaveValue('no');
  const other=await context.newPage();
  await other.goto('/prepare.html');
  await expect(other.locator('button.task')).toHaveCount(1);
  await expect(other.locator('#target')).toHaveValue('D-10-1');
  await other.close();
  await page.click('.manage summary');await page.getByRole('button',{name:'완료로 표시'}).click();
  await page.click('.manage summary');await page.getByRole('button',{name:'보관',exact:true}).click();
  await page.click('.manage summary');await page.getByRole('button',{name:'다시 시작'}).click();
  await expect(page.locator('.meta')).toContainText('진행 중');
  await page.evaluate(()=>localStorage.setItem('unrelated','keep'));
  page.on('dialog', d=>d.accept());
  await page.click('#privacy button');
  expect(await page.evaluate(k=>[localStorage.getItem(k),sessionStorage.getItem(k+'.tab'),localStorage.getItem('unrelated')],key)).toEqual([null,null,'keep']);
});

test('corruption, quota, unknown code and query do not become saved information',async({page})=>{
  await page.addInitScript(k=>{
    localStorage.setItem(k,'bad-schema');
    const setter=Storage.prototype.setItem;
    Storage.prototype.setItem=function(name,value){
      if(name===k)throw new DOMException('test','QuotaExceededError');
      setter.call(this,name,value);
    };
  },key);
  await page.goto('/prepare.html?procedure=address&current=raw-private-question&target=E-7-1');
  await expect(page.locator('#notice')).toBeVisible();
  await page.click('.manage summary');await page.click('#storage');
  await expect(page.locator('#notice')).toBeVisible();
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBe('bad-schema');
  expect(await page.evaluate(k=>sessionStorage.getItem(k+'.tab'),key)).not.toContain('raw-private-question');
  await page.evaluate(k=>{localStorage.removeItem(k);VisablePrep.reload();},key);
  if(!await page.locator('#storage').isVisible())await page.click('.manage summary');
  await page.click('#storage');
  await expect(page.locator('#notice')).toContainText('저장');
  expect(await page.evaluate(()=>VisablePrep.get().persistent)).toBe(false);
});

test('import only exact old labels after checking the scenario, leave legacy data untouched',async({page})=>{
  const prior=JSON.stringify({'e-0596':['여권','업무 외 값'],'e-0597':['수수료']});
  await page.addInitScript(x=>localStorage.setItem('visable.checklists.checked.v1',x),prior);
  await page.goto('/immigration-checklists.html?procedure=extension&scenario=e-0596');
  await page.locator('a[href*="scenario=e-0596"][href*="prepare.html"]').first().click();
  await page.click('#review');
  await page.getByText('기존 목록에서 같은 항목 확인').click();
  await page.getByText('표시된 항목만 가져오기').click();
  await expect(page.locator('.item input:checked')).toHaveCount(1);
  await expect(page.locator('[id="check-extension.passport"]')).toBeChecked();
  expect(await page.evaluate(()=>localStorage.getItem('visable.checklists.checked.v1'))).toBe(prior);
});

test('appointment label matches the preview and the outgoing calendar title',async({page})=>{
  // Handle the click locally without sending data to a calendar provider.
  await page.route('https://calendar.google.com/**',route=>route.fulfill({status:200,contentType:'text/html',body:'<title>Calendar test</title>'}));
  await page.goto(start+'&lang=en');
  await page.click('#review');
  await page.selectOption('#kind','appointment');
  await page.fill('#date','2028-01-31');
  await page.click('#apply-date');
  await expect(page.locator('.date')).toContainText('Appointment · 2028-01-31');
  await page.click('#schedule summary');
  await expect(page.locator('#schedule details p')).toContainText('Appointment / 2028-01-31');
  const intercepted=page.waitForRequest(r=>r.url().startsWith('https://calendar.google.com/'));
  await page.locator('#schedule details a').click();
  const params=new URL((await intercepted).url()).searchParams;
  expect(params.get('text')).toBe('Appointment');
  expect(params.get('dates')).toBe('20280131/20280201');
  expect(params.get('details')).toBe('My preparation');
});
