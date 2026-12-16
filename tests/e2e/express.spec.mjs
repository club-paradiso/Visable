import {test,expect} from '@playwright/test';
test('Express: skip all three scans, prepare an F01 and clear it without transmission',async({page})=>{
  const external=[];
  let faxChecks=0;
  page.on('request',r=>{
    if(r.url().endsWith('/api/express-fax'))faxChecks++;
    if (r.method()==='POST'||(r.url().startsWith('http')&&new URL(r.url()).origin!==new URL(page.url()==='about:blank'?r.url():page.url()).origin)) external.push(r.method());
  });
  await page.route('**/api/express-fax',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({state:'not_configured'})}));
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      getUserMedia:async()=>{throw new DOMException('Denied','NotAllowedError')}
    }});
    Object.defineProperty(navigator,'canShare',{configurable:true,value:({files})=>files?.[0]?.type==='application/pdf'});
    Object.defineProperty(navigator,'share',{configurable:true,value:async({files})=>{window.__expressShared={size:files[0].size,type:files[0].type}}});
  });
  await page.goto('/express.html');
  await expect(page.locator('#main h1')).toBeVisible();
  if(await page.locator('html').getAttribute('lang')!=='en')await page.locator('#lang').click();
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('Start');
  for(let i=0;i<3;i++)await click('Skip this scan');
  await page.locator('details').first().locator('button').nth(1).click();
  for(const [key,value] of Object.entries({surname:'TEST',given:'SPECIMEN',dob:'1999-01-02',nationality:'USA',passport_no:'X12345678',passport_expiry:'2034-12-31',korean_address:'제주시 가상로 1'}))
    await page.locator('#f_'+key).fill(value);
  await page.locator('#f_sex').selectOption('F');
  await page.locator('form input[type=checkbox]').last().check();
  await click('Create PDF');
  await expect(page.getByText('Save PDF',{exact:true})).toHaveAttribute('href',/^blob:/,{timeout:30000});
  await expect(page.getByText('Print-cess',{exact:true})).toBeVisible();
  await expect(page.getByText('Send to Jeju office fax')).toBeVisible();
  const first=page.locator('#main section').first().locator('button,a').first();
  await expect(first).toHaveAccessibleName('Print-cess · Scan printer QR');
  await expect(first).toHaveClass('primary');
  await first.click();
  await expect(page.getByText(/Unable to scan/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Scan printer QR',exact:true})).toBeVisible();
  expect(faxChecks).toBe(0);
  await click('Use fax instead');
  await expect(page.getByText(/Direct fax is unavailable/)).toBeVisible();
  expect(faxChecks).toBe(1);
  await click('Back to output');
  await click('Send to Jeju office fax');
  await expect(page.getByText('064-741-5497',{exact:true})).toBeVisible();
  await expect(page.getByText('Save PDF to attach in fax app',{exact:true})).toHaveAttribute('href',/^blob:/,{timeout:30000});
  await page.getByText('I agree to share the PDF to an external app and will verify the fax number.').click();
  await click('Share PDF to fax app');
  await expect.poll(()=>page.evaluate(()=>window.__expressShared?.type)).toBe('application/pdf');
  expect(await page.evaluate(()=>window.__expressShared.size)).toBeGreaterThan(100);
  page.once('dialog',d=>d.accept());
  await page.locator('#clear').click();
  await expect(page.getByText('Start',{exact:true})).toBeVisible();
  expect(external).toEqual([]);
});

test('Express: lost send response resumes status only, even when modem is busy',async({page})=>{
  const actions=[];
  let busy=false;
  await page.route('**/api/express-fax',async route=>{
    const req=route.request();
    if(req.method()==='GET')return busy?
      route.fulfill({status:503,json:{state:'unavailable'}}):
      route.fulfill({json:{state:'available',provider:'hylafax',ko:'테스트',en:'Test only'}});
    const action=req.headers()['x-express-action'];
    actions.push(action);
    if(action==='send'){
      expect(req.headers()['x-express-confirm']).toBe('yes');
      expect(req.postDataBuffer().subarray(0,5).toString()).toBe('%PDF-');
      busy=true;
      return route.abort('connectionreset');
    }
    expect(req.postDataBuffer()).toBeNull();
    return route.fulfill({json:{state:'delivered'}});
  });
  await page.goto('/express.html');
  await expect(page.locator('h1')).toBeVisible();
  if(await page.locator('html').getAttribute('lang')!=='en')await page.locator('#lang').click();
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  await click('Skip all scans');
  await page.locator('details').first().locator('button').nth(1).click();
  for(const [key,value] of Object.entries({surname:'TEST',given:'SPECIMEN',dob:'1999-01-02',nationality:'USA',passport_no:'X12345678',passport_expiry:'2034-12-31',korean_address:'제주시 가상로 1'}))
    await page.locator('#f_'+key).fill(value);
  await page.locator('#f_sex').selectOption('F');
  await page.locator('form input[type=checkbox]').last().check();
  await click('Create PDF');
  await click('Send to Jeju office fax');
  await expect(page.locator('a[download]')).toBeVisible();
  await page.getByLabel('On-site single-use code').fill('abcd abcd abcd');
  await click('Confirm fax');
  expect(actions).toEqual([]);
  await page.getByLabel(/I have reviewed/).check();
  await click('Confirm fax');
  await expect(page.getByText(/Unconfirmed/)).toBeVisible();
  await click('Back to output');
  await click('Send to Jeju office fax');
  await expect(page.getByText(/Check the previous fax/)).toBeVisible();
  await expect(page.getByRole('button',{name:'Confirm fax'})).toBeHidden();
  await click('Check delivery');
  await expect(page.getByText(/Check the machine for your printout/)).toBeVisible();
  expect(actions).toEqual(['send','status']);
  page.once('dialog',d=>d.accept());
  await page.locator('#clear').click();
  await expect(page.locator('input,video,canvas,iframe,a[download]')).toHaveCount(0);
  expect(await page.evaluate(()=>[localStorage.length,sessionStorage.length])).toEqual([0,0]);
});
