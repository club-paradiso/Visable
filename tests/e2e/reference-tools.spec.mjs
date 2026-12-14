import {test,expect} from '@playwright/test';
import { pendingF06 } from './helpers/hikorea.mjs';

test.beforeEach(async({page})=>{
  await page.route('https://**',r=>r.abort());
  await page.route('**/api/**',r=>r.abort());
});

test('blank source and two-page zoom work without form fields, an unreviewed edition stays labelled',async({page})=>{
  await page.goto('/form-helper.html?form=F07');
  await page.locator('#fhExplain [data-library]').click();
  const dialog=page.locator('dialog.vs-library');
  await expect(dialog.locator('h3').first()).toContainText('신원보증서');
  await dialog.locator('.vs-blank summary').click();
  await expect(dialog.locator('.vs-blank a')).toHaveAttribute('href','assets/forms/pdf/F07.pdf');
  const pages=dialog.locator('.vs-sheets img');
  await expect(pages).toHaveCount(2);
  await expect.poll(()=>pages.evaluateAll(imgs=>imgs.every(i=>i.naturalWidth>0))).toBe(true);
  await dialog.locator('.vs-blank button').first().click();
  await expect(dialog.locator('.vs-sheets')).toHaveClass(/magnify/);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#fhExplain [data-library]')).toBeFocused();
  await pendingF06(page);
  await page.goto('/form-helper.html?form=F06');
  await expect(page.locator('#fhExplain .fh-source')).toBeVisible();
  await expect(page.locator('#fhExplain .vs-blank')).toHaveCount(0);
  await page.goto('/form-helper.html#form=F08&screen=unknown&step=-3');
  await expect(page.locator('#fhStart')).toBeVisible();
});

test('open document descriptions from checklists without checking or changing the source selection',async({page})=>{
  await page.goto('/immigration-checklists.html');
  await expect(page.locator('#operator-mode-toggle')).toBeHidden();
  await page.click('.task-card[data-procedure=extension]');
  await page.locator('.popular-chip[data-code="D-2"]').first().click();
  await page.locator('#status-candidate-grid .candidate-item-btn').first().click();
  await page.locator('#scenario-selection-grid .scenario-choice-card').first().click();
  const trigger=page.locator('#baseline-docs-list [data-library=doc_passport]').first();
  await trigger.click();
  await page.click('dialog.vs-library .dl-notes summary');
  await expect(page.locator('.dl-notes')).toContainText('여권 유효기간');
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(page.locator('#progress-fraction')).toContainText('0 /');
  await page.locator('#baseline-docs-list input').first().check();
  await expect(page.locator('#progress-fraction')).toContainText('1 /');
  expect(await page.evaluate(()=>window.VisableDocuments.reference('통합신청서','F-4-1'))).toBe('');
});

test('address search rejects private parts locally, supports changing and copying results, clears on reset',async({page})=>{
  const requests=[];
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.lastCopy=text;}}}));
  await page.route('**/api/address/search',route=>{
    requests.push(route.request().postDataJSON());
    return route.fulfill({json:{code:'OK',results:[
      {roadAddr:'가상로 1',zipNo:'01234',jibunAddr:'가상동 1'},
      {roadAddr:'가상로 2',zipNo:'01235',jibunAddr:'가상동 2',engAddr:'2 Test Road'}
    ]}});
  });
  await page.goto('/address-helper.html');
  for(const query of ['가상로 1 010 1234 5678','가상로 1 101동 202호','가상로 1 ９９９９９９-９９９９９９９']) {
    await page.fill('#keyword',query);
    await page.press('#keyword','Enter');
    await expect(page.locator('#searchStatus')).toHaveClass(/error/);
  }
  expect(requests).toEqual([]);
  await page.fill('#keyword','가상로');
  await page.press('#keyword','Enter');
  await page.locator('#candidates button').first().click();
  await expect(page.locator('#copyEn')).toBeHidden();
  await page.click('#copyZip');
  expect(await page.evaluate(()=>window.lastCopy)).toBe('01234');
  await page.click('#otherMatches');
  await page.locator('#candidates button').last().click();
  await page.click('#copyLot');
  expect(await page.evaluate(()=>window.lastCopy)).toBe('가상동 2');
  await page.selectOption('#language','en');
  await expect(page.locator('#enResult')).toHaveText('2 Test Road');
  await page.click('#restart');
  await expect(page.locator('#krResult')).toBeEmpty();
  await expect(page.locator('#keyword')).toHaveValue('');
  expect(requests).toEqual([{keyword:'가상로'}]);
  expect(page.url()).not.toContain(encodeURIComponent('가상로'));
});

test('photo review is local until an explicit address search',async({page})=>{
  let requests=0;
  await page.route('**/api/address/search',route=>{requests++;return route.fulfill({json:{code:'OK',results:[]}});});
  // Simulated worker and blank, locally generated canvas. Exercise the
  // actual message protocol while keeping this test independent of OCR accuracy.
  await page.route('**/worker.min.js',r=>r.fulfill({contentType:'text/javascript',body:`
    onmessage=({data:{workerId,jobId,action}})=>{
      const data=action==='recognize'?{text:'제주특별자치도 제주시 중앙로 1',confidence:98}:{};
      postMessage({workerId,jobId,action,data,status:'resolve'});
    };`}));
  await page.goto('/address-helper.html');
  await page.click('.read-photo > summary');
  const pixels=await page.evaluate(()=>{const canvas=document.createElement('canvas');canvas.width=500;canvas.height=230;return canvas.toDataURL().split(',')[1];});
  await page.setInputFiles('#photo',{name:'blank.png',mimeType:'image/png',buffer:Buffer.from(pixels,'base64')});
  await page.click('#runOcr');
  await expect(page.locator('#keyword')).toHaveValue(/중앙로/);
  expect(requests).toBe(0);
  await page.click('#search');
  await expect.poll(()=>requests).toBeGreaterThan(0);
});

test('E-7 occupation aliases offer choices, a separate classification search, and progress across languages',async({page})=>{
  await page.goto('/e7-guide.html?lang=en#occ');
  const field=page.locator('[data-q=occ]');
  await field.fill('developer');
  await expect(page.locator('[data-list=occ] .count')).toContainText('Possible matches');
  await field.press('ArrowDown');
  await expect(page.locator('[data-list=occ] [data-act=pick]').first()).toBeFocused();
  const group=page.locator('[data-picker=occ] [data-g=E-7-2]');
  await group.click();
  await expect(page.locator('[data-code="2224"]')).toHaveCount(0);
  await group.click();
  await page.click('[data-act=pick][data-code="2224"]');
  await expect(page.locator('#occ-detail-title')).toBeFocused();
  await expect(page.locator('#occ-detail a[href$="#job-codes"]')).toHaveAttribute('href','index.html?lang=en#job-codes');
  await page.click('#occ-detail [data-to=check]');
  const first=page.locator('#cl-out .cl .ci input').first();
  await first.check();
  await expect(page.locator('.e7-cl-progress output')).toContainText('1 /');
  await page.selectOption('#language','ko');
  await expect(first).toBeChecked();
  await expect(page.locator('.e7-cl-progress progress')).toHaveJSProperty('value',1);
  await page.click('.e7-cl-progress [data-library]');
  await expect(page.locator('dialog.vs-library')).toBeVisible();
});

test('worker edits remove stale verdicts and do not persist wages on language changes',async({page})=>{
  await page.goto('/e7-guide.html?lang=ko#foreigner?code=2223');
  const wage=page.locator('#f-form [name=wage]');
  await page.locator('#f-form [value=bach]').check({force:true});
  await wage.fill('3387');
  await page.click('#f-form button[type=submit]');
  await expect(page.locator('#f-result .verdict')).toBeVisible();
  await wage.fill('3523');
  await expect(page.locator('#f-result .verdict')).toHaveCount(0);
  await page.selectOption('#language','zh');
  await expect(wage).toHaveValue('3523');
  await expect(page.locator('#f-form [value=bach]')).toBeChecked();
  await page.click('[data-key=foreigner][data-act=unpick]');
  await page.fill('[data-q=foreigner]','chef');
  await page.click('[data-key=foreigner][data-code="451"]');
  await page.selectOption('#language','en');
  await expect(page.locator('[data-picker=foreigner] [data-chosen]')).toContainText('451');
  expect(await page.evaluate(()=>JSON.stringify([location.href,localStorage,sessionStorage]))).not.toMatch(/3387|3523/);
});
