import {test,expect} from '@playwright/test';
test('Express: skip all three scans, prepare an F01 and clear it without transmission',async({page})=>{
  const external=[];
  page.on('request',r=>{
    if (r.method()==='POST'||(r.url().startsWith('http')&&new URL(r.url()).origin!==new URL(page.url()==='about:blank'?r.url():page.url()).origin)) external.push(r.method());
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
  page.once('dialog',d=>d.accept());
  await page.locator('#clear').click();
  await expect(page.getByText('Start',{exact:true})).toBeVisible();
  expect(external).toEqual([]);
});
