// Real worker, cache and offline navigation. Run on source or pass dist as first argument.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const root = resolve(process.argv[2] || '.');
const types = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
let interrupt = false, disconnected = false, corrupt = '', outage = 0;
const requests = [];
const server = createServer(async (req, res) => {
  if (disconnected) return req.socket.destroy();
  const url = new URL(req.url, 'http://localhost');
  const path = resolve(root, '.' + url.pathname);
  requests.push(url.pathname);
  if (!path.startsWith(root + sep) || (interrupt && url.pathname.endsWith('search.json'))) return res.writeHead(503).end();
  try {
    if (outage && ['/manual.html','/assets/js/manual-reader.js','/data/manual-reader/search.json'].includes(url.pathname))
      return res.writeHead(outage, {'Content-Type':'text/plain'}).end('Unavailable');
    let data = await readFile(path);
    if (corrupt.startsWith('dictionary-') && url.pathname.endsWith('/document-offline-index.json')) {
      const index=JSON.parse(data);
      if (corrupt==='dictionary-missing') index.files.pop();
      if (corrupt==='dictionary-path') index.files[2][0]='api/ask';
      if (corrupt==='dictionary-repeat') index.files[3]=index.files[0];
      if (corrupt==='dictionary-integrity') index.files[0][2]='0'.repeat(64);
      data=Buffer.from(JSON.stringify(index));
    }
    if (corrupt && url.pathname.endsWith('/manual-offline-index.json')) {
      const index = JSON.parse(data);
      if (corrupt === 'duplicate') index.files.push(index.files[0]);
      if (corrupt === 'missing') index.files = index.files.filter(([p]) => !p.endsWith('/s/D-2.json'));
      if (corrupt === 'image') index.files = index.files.filter(([p]) => !p.endsWith('.webp'));
      if (corrupt === 'edition') index.editions[1] = '2000-01-01';
      if (corrupt === 'digest') index.files[0][2] = '0'.repeat(64);
      data = JSON.stringify(index);
    }
    res.writeHead(200, {'Content-Type':types[extname(path)] || 'application/octet-stream','Cache-Control':'no-cache','Content-Security-Policy':"style-src 'self' 'unsafe-inline'"}).end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  const engine = { firefox, webkit, chromium }[process.env.OFFLINE_BROWSER || 'chromium'];
  const executablePath = engine === chromium ? process.env.PARADISO_PW_EXECUTABLE || undefined : engine.executablePath();
  const options = {locale:'ko-KR',viewport:{width:390,height:844}};
  const persistent = process.env.OFFLINE_PERSISTENT === '1';
  browser = persistent ? await engine.launchPersistentContext('', {executablePath, ...options}) : await engine.launch({executablePath});
  const context = persistent ? browser : await browser.newContext(options);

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
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  // A connected browser can still receive a gateway failure. Respect 404s.
  outage = 503;
  assert.equal((await page.goto(origin + '/manual.html#c-D-2.s.extend')).status(), 200);
  await page.waitForSelector('.sec-body');
  assert.match(await page.locator('.prep-offline summary').textContent(), /저장일.*최신/);
  await search();
  outage = 404;
  assert.equal((await page.goto(origin + '/manual.html?from=prepare')).status(), 404);
  if (persistent) {
    // Check a second service failure after leaving the application entirely.
    outage = 503;
    assert.equal((await page.goto(origin + '/manual.html#c-F-6.s.extend')).status(), 200);
    await page.waitForSelector('.sec-body');
    assert.match(await page.locator('.prep-offline summary').textContent(), /저장일.*최신/);
    outage = 404;
    assert.equal((await page.goto(origin + '/manual.html?from=prepare')).status(), 404);
  }
  outage = 0;
  await page.goto(origin + '/manual.html#c-D-2.s.extend');
  await page.waitForSelector('.sec-body');
  assert.doesNotMatch(await page.locator('.prep-offline summary').textContent(), /저장일/);
  await page.locator('.prep-offline summary').click();
  await ready('manual');
  // A failed update cannot replace the previous verified corpus.
  interrupt = true;
  await save('manual');
  await page.locator('.prep-offline [role=status]').filter({hasText:'확인'}).waitFor();
  assert.equal(await pointer('manual'), snapshot);
  interrupt = false;
  for (corrupt of ['duplicate','missing','image','edition','digest','dictionary-missing','dictionary-path','dictionary-repeat','dictionary-integrity']) {
    await save('manual');
    await pack('manual').locator('[data-save]').filter({hasText:'갱신'}).waitFor();
    assert.equal(await pointer('manual'), snapshot, 'Replaced a verified copy with an invalid manifest: ' + corrupt);
  }
  corrupt = '';
  // Simulate a stalled browser registration while the last copy is still active.
  await page.evaluate(() => {
    Object.defineProperty(navigator.serviceWorker, 'ready', {configurable:true, get() {
      window.waitingForWorker = true;
      return new Promise(() => {});
    }});
  });
  await save('manual');
  await page.waitForFunction(() => window.waitingForWorker);
  await save('manual');
  await page.locator('.prep-offline [role=status]').filter({hasText:'취소'}).waitFor();
  await pack('manual').locator('[data-save]').filter({hasText:'갱신'}).waitFor();
  assert.equal(await pointer('manual'), snapshot);
  await page.evaluate(() => { delete navigator.serviceWorker.ready; });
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
  assert.equal(links.filter(url=>url.endsWith('/assets/js/manual-reader-families.js')).length,1);
  assert.equal(links.filter(url=>url.endsWith('/assets/js/manual-reader-tables.js')).length,1);
  assert.equal(links.filter(url=>url.includes('/data/document_terms/')).length,15*(includePrepare?2:1));
  assert.equal(links.filter(url=>url.endsWith('/doc_master.json')).length,includePrepare?2:1);
  assert.equal(links.filter(url=>/\/assets\/forms\/|form_schemas|\/api\//.test(url)).length,0);
  assert.equal(links.filter(url=>url.endsWith('/assets/js/waymaker-progress.js')).length,includePrepare?1:0);
  assert.equal(links.filter(url=>/\/assets\/js\/waymaker-(?!progress\.js$)/.test(url)).length,0);
  assert.ok(!requests.includes('/api/ask'));
  assert.equal((await page.evaluate(() => caches.keys())).length, includePrepare ? 3 : 2);
  assert.equal(links.filter(url => new URL(url).search || /\/api\/|\/ai\.html|form-helper|\/docs\//.test(url)).length, 0);
  disconnected = true;
  if (engine === chromium) await context.setOffline(true);
  // Navigate in a new document, without any prior in-memory chapter or search index.
  await page.goto(origin + '/manual.html#c-F-6.s.extend');
  await page.waitForSelector('.sec-body');
  assert.ok(await page.evaluate(() => document.querySelector('.mr-brand img').naturalWidth > 0));
  await page.goto(origin + '/manual.html#c-D-2.s.parttime');
  await page.locator('#s4 .mr-steps li').last().waitFor();
  assert.equal(await page.locator('#s4 .mr-steps li').count(),4);
  await page.locator('#s4 .mr-sequence-toggle').click();
  await page.locator('#s4 .tw').first().waitFor();
  await search();
  await page.locator('.prep-offline summary').click();
  if (engine === chromium) assert.ok((await page.locator('.prep-offline summary').textContent()).includes('최신'));
  assert.ok((await pack('manual').textContent()).includes('2026-12-04'));
  await page.evaluate(()=>window.VisableDocuments.open('doc_address'));
  await page.locator('#documentLibrary[open] .dl-tip').waitFor();
  assert.match(await page.locator('#documentLibrary .dl-snapshot').innerText(),/UTC/);
  assert.match(await page.locator('#documentLibrary .dl-title').innerText(),/체류지/);
  assert.equal(await page.evaluate(async()=>fetch('doc_master.json?x=1').then(r=>r.ok,()=>false)),false);
  await page.keyboard.press('Escape');
  await page.locator('#documentLibrary').waitFor({state:'hidden'});
  await page.selectOption('#mr-lang','vi');
  await page.locator('.mr-status-hits a').filter({hasText:'Du học'}).waitFor();
  await input.fill('Du học Gia hạn lưu trú');
  await input.press('Enter');
  const first=page.locator('a.res').first();
  await first.waitFor();
  assert.equal(await first.getAttribute('href'),'#c-D-2.s.8');
  await first.click();
  await page.locator('.chead h1').filter({hasText:'Du học'}).waitFor();
  await page.locator('#s8 h2').filter({hasText:'Gia hạn lưu trú'}).waitFor();
  await page.selectOption('#mr-lang','ko');
  await page.locator('#s8 h2').filter({hasText:'체류기간 늘리기'}).waitFor();
  if (includePrepare) {
    await page.goto(origin + '/prepare.html?procedure=extension&current=D-2-1');
    await page.waitForSelector('#review');
    assert.ok(await page.evaluate(() => document.querySelector('.bar img').naturalWidth > 0));
    assert.ok(await page.evaluate(() => Boolean(window.VisablePrep)));
    assert.ok(await page.evaluate(() => Boolean(window.VisableChecklistProgress && window.VisableChecklistText?.('ko')?.cardDate)));
    assert.ok(await page.evaluate(() => typeof window.VisablePacketProgress?.matches === 'function'));
    assert.ok(await page.locator('#stay-head').isVisible());
    assert.ok(await page.evaluate(()=>Boolean(window.PrepCodePicker && window.PrepStatusCodes)));
    await page.click('#current-find');
    const chooser=page.locator('#prep-code-finder');
    await chooser.locator('input').fill('d22');
    assert.match(await chooser.locator('[data-choice="D-2-2"]').innerText(),/학사/);
    await chooser.getByRole('button',{name:'닫기'}).click();
    assert.equal(await page.locator('#current').inputValue(),'D-2-1');
    await page.locator('#review').click();
    await page.locator('#checklist button[aria-label^="여권"]').first().click();
    await page.locator('#documentLibrary[open] .dl-tip').waitFor();
    assert.match(await page.locator('#documentLibrary .dl-tip').innerText(),/국적/);
    assert.match(await page.locator('#documentLibrary .dl-snapshot').innerText(),/UTC/);
    await page.locator('#documentLibrary .dl-notes summary').first().click();
    await page.keyboard.press('Escape');
    await page.locator('[id="check-extension.passport"]').check();
    await page.selectOption('#kind','visa');
    await page.fill('#date','2028-02-29');
    await page.click('#apply-date');
    assert.equal(await page.evaluate(()=>localStorage.getItem('visable.preparation.v1')),null);
    await page.click('.manage summary');
    await page.click('#storage');
    const tab=await context.newPage();
    await tab.goto(origin+'/prepare.html');
    await tab.waitForSelector('#date');
    assert.equal(await tab.locator('#date').inputValue(),'2028-02-29');
    assert.equal(await tab.locator('[id="check-extension.passport"]').isChecked(),true);
    await tab.close();
    await page.emulateMedia({media:'print'});
    assert.match(await page.locator('.date').innerText(), /체류기간 만료일 · 2028-02-29/);
    assert.doesNotMatch(await page.locator('#work').innerText(),/undefined/);
    await page.emulateMedia({media:null});
    await page.evaluate(() => { window.print = () => { window.printCalled = true; }; });
    await page.locator('#print').click();
    assert.ok(await page.evaluate(() => window.printCalled));
    if (engine === chromium) {
      const pdf = await page.pdf({format:'A4'});
      assert.ok(pdf.byteLength > 5000);
      if (process.env.CHECK_PREPARATION_PDF === '1') {
        const {spawnSync} = await import('node:child_process');
        const check = spawnSync('python3',['-c',`
import sys, pymupdf
doc = pymupdf.open(stream=sys.stdin.buffer.read(), filetype='pdf')
text = ''.join(''.join(p.get_text().split()) for p in doc)
assert '체류기간만료일·2028-02-29' in text and 'undefined' not in text
assert '✓여권' in text and 'D-2-1' in text, repr(text[:160])
assert all(p.get_text().strip() for p in doc), 'Blank print page'
`],{input:pdf});
        assert.equal(check.status,0,check.stderr?.toString());
      }
    }
    await page.locator('.prep-offline summary').click();
    await pack('prepare').locator('[data-delete]').click();
    assert.ok(await page.evaluate(()=>localStorage.getItem('visable.preparation.v1')));
    disconnected=false;
    if (engine === chromium) await context.setOffline(false);
    assert.equal(await page.locator('#date').inputValue(),'2028-02-29');
    await page.evaluate(()=>localStorage.setItem('unrelated','keep'));
    page.on('dialog',d=>d.accept());
    await page.click('#privacy button');
    assert.deepEqual(await page.evaluate(()=>[localStorage.getItem('visable.preparation.v1'),sessionStorage.getItem('visable.preparation.v1.tab'),localStorage.getItem('unrelated')]),[null,null,'keep']);
    await pack('prepare').locator('[data-delete]').waitFor({state:'hidden'});
  }
  // Reproduce a stale read racing deletion. CacheStorage.open creates an
  // empty cache if the verified name disappeared between has() and open().
  await page.evaluate(() => {
    const has = caches.has.bind(caches);
    caches.has = async name => {
      const found = await has(name);
      if (found && name.startsWith('visable-public-v1-manual-') && !window.readStarted) {
        window.readStarted = true;
        await new Promise(resolve => setTimeout(resolve, 350));
      }
      return found;
    };
    window.dispatchEvent(new Event('online'));
  });
  await page.waitForFunction(() => window.readStarted);
  await pack('manual').locator('[data-delete]').click();
  await page.waitForTimeout(450);
  await pack('manual').locator('[data-delete]').waitFor({state:'hidden'});
  assert.equal(await pointer('manual'), undefined);
  assert.equal((await page.evaluate(() => caches.keys())).filter(n => n.includes('-manual-') || n.includes('-prepare-')).length, 0);
  disconnected = false;
  if (engine === chromium) await context.setOffline(false);
  assert.deepEqual(errors, []);
  console.log('PASS',engine.name(),context.browser().version(), links.length,'public cache entries; return, HTTP fallback, manifest integrity, cancellation, refresh, offline search, deletion. Prepare print:', includePrepare);
} finally {
  await browser?.close();
  server.close();
}
