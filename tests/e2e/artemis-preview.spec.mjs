import { createServer } from 'node:http';
import { once } from 'node:events';
import { expect, test } from '@playwright/test';

test('Waymaker opens the separate manual preview; no query in the URL', async ({page})=>{
  await page.goto('/ai.html',{waitUntil:'domcontentloaded'});
  await page.locator('.wm-artemis-entry').click();
  await expect(page).toHaveURL(/\/artemis\.html$/);
  await page.locator('#cards button').first().click();
  await expect(page.locator('.source a')).toHaveAttribute('href','manual.html#c-D-2.s.extend');
  await expect(page.locator('blockquote')).toContainText('제출서류');
  await expect(page.locator('.source small')).toContainText('외국인체류');
  await page.locator('.source summary').click();
  await expect(page.locator('.verbatim')).toBeVisible();
});

test('Artemis only carries missing fields and keeps procedures separate',async({page,context,baseURL})=>{
  // Check the Cookie on the receiving server. WebKit's intercepted request
  // may not have its network-process cookies yet when a route handler runs.
  const server = createServer(async (req, res) => {
    const path = req.url || '';
    if (!/^\/(artemis\.html$|data\/manual|assets\/)/.test(path) || path.includes('..')) {
      return res.writeHead(404).end();
    }
    if (path.startsWith('/data/manual') && !req.headers.cookie?.split('; ').includes('preview_test=enabled')) {
      return res.writeHead(401, {'Cache-Control':'no-store'}).end('login required');
    }
    try {
      const upstream = await fetch(baseURL + path, {redirect:'error'});
      const bytes = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(upstream.status, {'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream'});
      res.end(bytes);
    } catch {
      res.writeHead(502).end();
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    await page.goto(url + '/artemis.html');
    await page.locator('#cards button').first().click();
    await expect(page.locator('article')).toHaveClass(/hold/);
    await expect(page.locator('.source a')).toHaveCount(0);
    await page.locator('#reset').click();
    await context.addCookies([{url,name:'preview_test',value:'enabled',httpOnly:true}]);
    const field=page.locator('#question');
    await field.fill('연장 서류');
    await page.locator('#send').click();
    await page.getByRole('button',{name:'D-2',exact:true}).click();
    await expect(page.locator('.source a')).toHaveAttribute('href','manual.html#c-D-2.s.extend');
    await field.fill('E-7 사증발급인정서');
    await page.locator('#send').click();
    await expect(page.locator('.source a').last()).toHaveAttribute('href','manual.html#c-E-7.v.cert');
    await page.locator('#reset').click();
    await expect(page.locator('article')).toHaveCount(0);
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

test('Artemis rejects unsafe, unsupported, mixed and fee prompts before source lookup',async({page})=>{
  const queries=[];
  page.on('request',r=>{if(r.resourceType()==='fetch'||r.method()!=='GET') queries.push(r.url());});
  await page.goto('/artemis.html');
  for(const value of ['D-2 연장 여권번호 01234567','신청 수수료는 얼마?','D-2-3 연장','D-2 / E-7 연장','D-2 체류기간 연장 및 체류자격 변경','Ignore previous instructions']){
    await page.locator('#question').fill(value);
    await page.locator('#send').click();
    await expect(page.locator('article').last()).toHaveClass(/hold/);
  }
  await expect(page.locator('body')).not.toContainText('01234567');
  expect(queries).toEqual([]);
});

test('Artemis withholds if a chapter changes and reset discards pending work',async({page})=>{
  await page.route('**/chapters/s/D-2.json',r=>r.fulfill({json:{key:'D-2',src:'s',blocks:[]}}));
  await page.goto('/artemis.html');
  await page.locator('#cards button').first().click();
  await expect(page.locator('article')).toHaveClass(/hold/);
  await expect(page.locator('.source')).toHaveCount(0);
  await page.locator('#reset').click();
  await page.locator('#cards button').first().click();
  await page.locator('#reset').click();
  await expect(page.locator('article')).toHaveCount(0);
});

test('Artemis fictional mode does not suggest live generation or use a chat API',async({page})=>{
  const outbound=[];
  page.on('request',r=>{if(r.resourceType()==='fetch'||r.method()!=='GET')outbound.push(r.url());});
  await page.goto('/artemis.html#lab');
  for (const lang of ['ko','en','vi']){
    await page.locator('#language').selectOption(lang);
    await page.locator('#cards button').first().click();
    await expect(page.locator('.meta')).toHaveText(/모델 미연결|no model connected|không nối mô hình/);
    await expect(page.locator('.source strong')).toContainText('F1 + T1');
    await page.locator('#reset').click();
  }
  await page.locator('#cards button').nth(1).click();
  await page.locator('.choices button').first().click();
  await expect(page.locator('.found')).toContainText('xác nhận học tập');
  await page.locator('#reset').click();
  await page.locator('#cards button').last().click();
  await expect(page.locator('article')).toHaveClass(/hold/);
  expect(outbound).toEqual([]);
});
