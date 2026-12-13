import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const device='visable.my-stay.v1';
const localOnly=async ({page})=>{
  await page.route('https://**',r=>r.abort());
  await page.route('**/api/**',r=>r.abort());
};
test.beforeEach(localOnly);
async function search(page,text) {
  await page.goto('/index.html?lang=ko');
  await page.fill('#civicQuery',text);
  await page.press('#civicQuery','Enter');
}
async function enterProfile(page) {
  await page.goto('/prepare.html?lang=ko');
  await page.click('#stay-status');
  await page.selectOption('#stay-current','D-2-2');
  await page.selectOption('#stay-target','E-7');
  await page.fill('#stay-expiry','2032-02-29');
  await page.selectOption('#stay-alarm','30');
  await page.click('#stay-apply');
  await expect(page.locator('#stay-head')).toContainText('D-2-2');
}
async function noOverflow(page) {
  const sizes=await page.evaluate(()=>[document.documentElement.scrollWidth,innerWidth]);
  expect(sizes[0]).toBeLessThanOrEqual(sizes[1]);
}

test('status lists use the existing resolver, restore a course, document scroll and a secondary procedure',async({page})=>{
  await search(page,'D-2');
  await expect(page.locator('.sb .sg-option:visible').first()).toHaveText('체류기간 연장');
  expect(await page.locator('.sb .sg-option:visible').count()).toBeLessThanOrEqual(6);
  await page.click('#sb-tab-types');
  await page.selectOption('#sb-panel-types select','degree');
  await expect(page.locator('#sb-panel-types button:visible')).toHaveCount(4);
  await page.click('#sb-panel-types [data-sg-value="D-2-2"]');
  await expect(page.locator('.sg-interp-code')).toHaveText('D-2-2');
  await page.goBack();
  await expect(page.locator('#sb-panel-types select')).toHaveValue('degree');
  await expect(page.locator('#sb-panel-types [data-sg-value="D-2-2"]')).toBeFocused();
  await page.click('#sb-tab-guide');await page.click('.sb-more summary');
  const option=page.locator('.sb [data-sg-value="card_reissue"]');
  await option.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  const y=await page.evaluate(()=>scrollY);
  await option.click();
  await expect(page.locator('#sgAnswerTitle')).toContainText('재발급');
  await page.goBack();
  await expect(option).toBeFocused();
  await expect.poll(async()=>Math.abs(y-await page.evaluate(()=>scrollY))).toBeLessThan(8);
  await page.goForward();
  await expect(page.locator('#sgAnswerTitle')).toContainText('재발급');
  await page.click('.sg-return');
  await expect(option).toBeFocused();
  await page.click('#sb-tab-source');
  await expect(page.locator('#sb-panel-source a[href$=".s"]')).toContainText('체류');
  await expect(page.locator('#sb-panel-source a[href$=".v"]')).toContainText('사증');
  await page.click('#sb-panel-source [data-action=open-faq-modal]');
  await expect(page.locator('#faqModalOverlay')).toBeVisible();
  await noOverflow(page);
});

test('document discovery, native focus return and optional lookup from a preparation item',async({page})=>{
  await search(page,'체류지 입증서류');
  const trigger=page.locator('.vs-hits [data-library=doc_address]');
  await trigger.click();
  const modal=page.locator('dialog.vs-library');
  await expect(modal).toBeVisible();
  await expect(modal.locator('h3').first()).toHaveText('체류지 입증서류');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await page.goto('/prepare.html?procedure=extension&current=D-2-1');
  const passport=page.locator('#checklist button[aria-label^="여권"]');
  await passport.click();
  await expect(modal).toContainText('Passport');
  await expect(modal).toContainText('일반적인 설명');
  await modal.getByRole('button',{name:'뒤로'}).click();
  await modal.getByRole('searchbox').fill('passport');
  await expect(modal.locator('.dl-list button').first()).toContainText('여권');
  await noOverflow(page);
  await page.keyboard.press('Escape');
  await expect(passport).toBeFocused();
  await expect(page.locator('#checklist input:checked')).toHaveCount(0);
});

test('My Stay keeps drafts across languages, exports the chosen alarm and only persists by request',async({page,context})=>{
  await enterProfile(page);
  expect(await page.evaluate(k=>localStorage.getItem(k),device)).toBeNull();
  await page.reload();
  await expect(page.locator('#stay-head')).toContainText('2032-02-29');
  await page.click('#stay-schedule');
  const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#stay-panel button',{hasText:'ics'}).click()]);
  const body=await readFile(await file.path(),'utf8');
  expect(body).toContain('TRIGGER:-P30D');
  expect(body).toContain('DTEND;VALUE=DATE:20320301');
  expect(body).not.toMatch(/D-2-2|E-7/);
  await page.fill('#stay-event-date','2030-08-16');
  await page.selectOption('#stay-kind','appointment');
  await page.selectOption('#language','vi');
  await expect(page.locator('#stay-event-date')).toHaveValue('2030-08-16');
  await page.click('#stay-apply');
  await page.selectOption('#language','ko');
  await expect(page.locator('#stay-panel')).toContainText('방문 예약일');
  await page.click('#stay-panel button[aria-label="수정 · 2030-08-16"]');
  await page.fill('#stay-event-date','2030-08-18');
  await page.click('#stay-apply');
  await expect(page.locator('#stay-panel')).not.toContainText('2030-08-16');
  await page.click('#stay-history');
  await page.selectOption('#stay-code','D-4');
  await page.fill('#stay-event-date','2022-05-01');
  await page.click('#stay-apply');
  await expect(page.locator('#stay-panel')).toContainText('2022-05-01');
  await page.click('#stay-storage');await page.click('#stay-persist');
  const other=await context.newPage();
  await other.goto('/prepare.html');
  await expect(other.locator('#stay-head')).toContainText('D-2-2');
  await other.close();
  page.once('dialog',d=>d.accept());
  await page.click('#stay-clear');
  expect(await page.evaluate(k=>[sessionStorage.getItem(k+'.tab'),localStorage.getItem(k)],device)).toEqual([null,null]);
  await noOverflow(page);
});

test('My Stay passes only the selected codes to the local transition resolver',async({page})=>{
  const seen=[];page.on('request',r=>seen.push(decodeURIComponent(r.url())+' '+r.postData()));
  await enterProfile(page);
  await page.locator('#stay-panel').getByRole('button',{name:'변경 경로 살펴보기'}).click();
  await expect(page.locator('#statusGuidance .sg-interp')).toContainText('E-7');
  await expect(page.locator('#q')).toHaveValue(/D-2-2.*E-7/);
  expect(page.url()).not.toMatch(/D-2-2|E-7|2032/);
  expect(await page.evaluate(()=>sessionStorage.getItem('visable.path.once'))).toBeNull();
  expect(seen.join(' ')).not.toMatch(/D-2-2|2032-02-29/);
  await noOverflow(page);
});

test('reusing a profile opens the same task and leaves its checked items and personal dates separate',async({page})=>{
  await enterProfile(page);
  const start=page.locator('#stay-panel').getByRole('button',{name:'체류기간 연장'});
  await start.click();
  await expect(page.locator('#current')).toHaveValue('D-2-2');
  await expect(page.locator('#date')).toHaveValue('');
  await page.click('#review');
  const item=page.locator('#checklist input[type=checkbox]').first();
  await item.check();
  await start.click();
  await expect(item).toBeChecked();
  await expect(page.locator('.task')).toHaveCount(1);
  await page.selectOption('#kind','appointment');await page.fill('#date','2030-01-10');
  await page.click('#apply-date');
  await page.click('#stay-schedule');
  await expect(page.locator('#stay-panel')).toContainText('2030-01-10');
  await page.locator('#stay-panel .stay-row').filter({hasText:'2030-01-10'}).getByRole('button',{name:'수정'}).click();
  await expect(page.locator('#schedule')).toBeFocused();
  await noOverflow(page);
});

test('Waymaker situations are editable prompts. Chips and reset cannot silently replace a draft',async({page})=>{
  let calls=0;
  await page.route('**/api/ask',r=>{calls++;return r.abort();});
  await page.goto('/ai.html');
  await page.click('[data-wm-choice=stay]');
  await expect(page.locator('.wm-situations h2')).toContainText('같은 일');
  await page.click('[data-wm-choice=same]');
  const q=page.locator('#aiQ');
  await expect(q).toHaveValue(/지금 하는 활동/);
  await q.fill('직접 쓴 질문');
  page.once('dialog',d=>d.dismiss());
  await page.click('[data-wm-choice=change]');
  await expect(q).toHaveValue('직접 쓴 질문');
  await page.locator('.wm-examples summary').click();
  page.once('dialog',d=>d.dismiss());
  await page.locator('.wm-examples button').first().click();
  await expect(q).toHaveValue('직접 쓴 질문');
  await page.locator('[data-vs-service-nav] a[data-destination="ai.html"]').click();
  await expect(q).toHaveValue('직접 쓴 질문');
  await q.dispatchEvent('keydown',{key:'Enter',isComposing:true,keyCode:229});
  await expect(page.locator('#consentModal')).not.toBeVisible();
  page.once('dialog',d=>d.accept());
  await page.click('#wmNewChat');
  await expect(q).toHaveValue('');
  await expect(page.locator('[data-wm-choice=stay]')).toBeVisible();
  expect(calls).toEqual(0);
  await noOverflow(page);
});

test('My Stay context is optional, editable, single-turn and never includes dates, events or a task id',async({page})=>{
  const payloads=[];
  await page.route('**/api/ask',r=>{
    payloads.push(r.request().postDataJSON());
    return r.fulfill({json:{answer:'Local fixture for the request boundary.'}});
  });
  await enterProfile(page);
  await page.locator('#stay-panel a',{hasText:'Waymaker'}).click();
  await expect(page.locator('#wmShareTask')).not.toBeChecked();
  await expect(page.locator('#wmStayCurrent')).toHaveValue('D-2-2');
  await expect(page.locator('#wmStayTarget')).toHaveValue('E-7');
  expect(page.url()).not.toMatch(/E-7|D-2-2|2032/);
  await page.fill('#aiQ','안녕하세요');await page.click('#sendBtn');
  expect(payloads.length).toBe(0);
  await page.locator('#consentModal .btn-agree').click();
  await expect(page.locator('.wm-task-links')).toHaveCount(1);
  expect(JSON.stringify(payloads[0])).not.toMatch(/D-2-2|E-7|2032-02-29/);
  await page.check('#wmShareTask');
  await page.selectOption('#wmStayTarget','');
  await expect(page.locator('#wmShareTask')).not.toBeChecked();
  await page.check('#wmShareTask');
  await page.fill('#aiQ','제 자격을 어떻게 확인할 수 있나요?');await page.click('#sendBtn');
  await expect(page.locator('.wm-task-links')).toHaveCount(2);
  await expect(page.locator('#wmShareTask')).not.toBeChecked();
  expect(payloads[1].visa_code).toBe('D-2-2');
  expect(payloads[1].context).toContain('D-2-2');
  expect(JSON.stringify(payloads[1])).not.toMatch(/2032-02-29|E-7|\.events|alarm|expiry/);
  await page.fill('#aiQ','다음 질문');await page.click('#sendBtn');
  await expect(page.locator('.wm-task-links')).toHaveCount(3);
  expect(payloads[2].history).toEqual([]);
  expect(JSON.stringify(payloads[2])).not.toMatch(/D-2-2|E-7|2032-02-29/);
  await noOverflow(page);
});
