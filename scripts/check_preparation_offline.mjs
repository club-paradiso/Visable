// Real worker, cache and offline navigation. Run on source or pass dist as first argument.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const root = resolve(process.argv[2] || '.');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
let interrupt = false, disconnected = false;
const requests = [];
const server = createServer(async (req, res) => {
  if (disconnected) return req.socket.destroy();
  const url = new URL(req.url, 'http://localhost');
  const path = resolve(root, '.' + url.pathname);
  requests.push(url.pathname);
  if (!path.startsWith(root + sep) || (interrupt && url.pathname.endsWith('search.json'))) return res.writeHead(503).end();
  try {
    const data = await readFile(path);
    res.writeHead(200, {'Content-Type':types[extname(path)] || 'application/octet-stream','Cache-Control':'no-cache','Content-Security-Policy':"style-src 'self' 'unsafe-inline'"}).end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  const engine = { firefox, webkit, chromium }[process.env.OFFLINE_BROWSER || 'chromium'];
  browser = await engine.launch({executablePath:engine === chromium ? process.env.PARADISO_PW_EXECUTABLE || undefined : engine.executablePath()});
  const context = await browser.newContext({locale:'ko-KR',viewport:{width:390,height:844}});

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => {console.error(err.message); errors.push(err.message);});
  page.setDefaultTimeout(15000);
  await page.goto(origin + '/manual.html?from=prepare#c-D-2.s.extend',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.sec-body');
  assert.ok(!requests.includes('/data/manual-reader/chapters/v/D-2.json'));
  assert.ok(!requests.includes('/data/manual-reader/search.json'));
  assert.equal(await page.locator('.mr-return').getAttribute('href'), 'prepare.html');
  const input = page.locator('#mr-q');
  async function search() {
    await input.fill('D-2 연장');
    await input.press('Enter');
    const result = page.locator('.res[data-key="D-2"][data-src="s"]').first();
    await result.waitFor();
    assert.equal(new URL(page.url()).hash, '#results');
    await result.click();
    await page.waitForSelector('.sec-body');
    await page.goBack();
    await result.waitFor();
    await page.waitForFunction(() => document.activeElement.classList.contains('res'));
    assert.equal(await input.inputValue(), 'D-2 연장');
  }
  await search();
  assert.deepEqual(await page.evaluate(() => caches.keys()), []);
  await page.locator('.prep-offline summary').click();
  const pack = pkg => page.locator('[data-package="' + pkg + '"]');
  const save = pkg => pack(pkg).locator('[data-save]').click();
  const pointer = pkg => page.evaluate(async pkg => (await (await caches.match('.offline-' + pkg))?.json())?.name, pkg);
  async function ready(pkg) {
    await pack(pkg).locator('[data-delete]').waitFor();
    assert.ok((await pointer(pkg))?.startsWith('visable-public-v1-' + pkg));
  }
  await save('manual');
  await ready('manual');
  const snapshot = await pointer('manual');
  // A failed update cannot replace the previous verified corpus.
  interrupt = true;
  await save('manual');
  await page.locator('.prep-offline [role=status]').filter({hasText:'확인'}).waitFor();
  assert.equal(await pointer('manual'), snapshot);
  interrupt = false;
  await save('manual');
  await save('manual');
  await page.locator('.prep-offline [role=status]').filter({hasText:'취소'}).waitFor();
  assert.equal(await pointer('manual'), snapshot);
  await save('manual');
  await pack('manual').locator('[data-save]').filter({hasText:'갱신'}).waitFor();
  assert.notEqual(await pointer('manual'), snapshot);
  assert.equal(await page.evaluate(previous => caches.has(previous), snapshot), false);
  const includePrepare = !process.argv.includes('--manual-only');
  if (includePrepare) {
    await save('prepare');
    await ready('prepare');
  }
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  const links = await page.evaluate(async () => {
    const results = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) results.push(request.url);
    }
    return results;
  });
  if (process.env.DEBUG_PACK) console.log(await page.evaluate(async () => Promise.all((await caches.keys()).map(async k => [k,(await (await caches.open(k)).keys()).length]))));
  assert.ok(links.length > 100);
  assert.equal((await page.evaluate(() => caches.keys())).length, includePrepare ? 3 : 2);
  assert.equal(links.filter(url => new URL(url).search || /\/api\/|\/ai\.html|form-helper|\/docs\//.test(url)).length, 0);
  disconnected = true;
  if (engine === chromium) await context.setOffline(true);
  // Navigate in a new document, without any prior in-memory chapter or search index.
  await page.goto(origin + '/manual.html#c-F-6.s.extend');
  await page.waitForSelector('.sec-body');
  assert.ok(await page.evaluate(() => document.querySelector('.mr-brand img').naturalWidth > 0));
  await search();
  await page.locator('.prep-offline summary').click();
  if (engine === chromium) assert.ok((await page.locator('.prep-offline summary').textContent()).includes('최신'));
  assert.ok((await pack('manual').textContent()).includes('2026-12-04'));
  if (includePrepare) {
    await page.goto(origin + '/prepare.html?procedure=extension&current=D-2-1');
    await page.waitForSelector('#review');
    assert.ok(await page.evaluate(() => document.querySelector('.bar img').naturalWidth > 0));
    assert.ok(await page.evaluate(() => Boolean(window.VisablePrep)));
    await page.locator('#review').click();
    await page.evaluate(() => { window.print = () => { window.printCalled = true; }; });
    await page.locator('#print').click();
    assert.ok(await page.evaluate(() => window.printCalled));
    if (engine === chromium) {
      const pdf = await page.pdf({format:'A4'});
      assert.ok(pdf.byteLength > 5000);
    }
    await page.locator('.prep-offline summary').click();
    await pack('prepare').locator('[data-delete]').click();
    await pack('prepare').locator('[data-delete]').waitFor({state:'hidden'});
  }
  await pack('manual').locator('[data-delete]').click();
  await pack('manual').locator('[data-delete]').waitFor({state:'hidden'});
  assert.equal(await pointer('manual'), undefined);
  assert.equal((await page.evaluate(() => caches.keys())).filter(n => n.includes('-manual-') || n.includes('-prepare-')).length, 0);
  disconnected = false;
  if (engine === chromium) await context.setOffline(false);
  assert.deepEqual(errors, []);
  console.log('PASS',engine.name(),browser.version(), links.length,'public cache entries; return, failure, cancellation, refresh, offline search, deletion. Prepare print:', includePrepare);
} finally {
  await browser?.close();
  server.close();
}
