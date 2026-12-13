// Run from the repository root. No network requests outside the loopback server.
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpus, arch, platform } from 'node:os';
import { chromium } from '@playwright/test';
import assert from 'node:assert/strict';

const sha = '2d3a10cd03db3055e415ccfb863316efc1077215';
const inputs = ['D-2', 'E-7-1', '예약', 'E-7', 'F', 'E', 'F-6 연장', 'Gia hạn D-2', 'تجديد الإقامة D-2', '주소 변경',
  'I moved', 'reserva', 'E-7-99', 'D-2 연장', 'I changed my workplace', 'g-1-5', 'E-7-S1', 'Tiền phạt', 'checklist', '비자 종류', '居留卡', '予約', '原文', '매뉴얼'];
const wasm = readFileSync(process.argv[2] || '/tmp/visable-match.wasm');
const files = ['assets/js/status-guidance.js', 'assets/js/search-router.js', 'assets/js/search-suggest.js', 'data/search-suggest-index.json'];
const resources = new Map();
for (const f of files) {
  resources.set('/base/' + f, execFileSync('git', ['show', sha + ':' + f]));
  resources.set('/js/' + f, readFileSync(f));
}
resources.set('/wasm', wasm);
const server = createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.url === '/') { res.end('<!doctype html><meta charset=utf-8><input><ul role=listbox></ul>'); return; }
  const content = resources.get(req.url);
  if (!content) { res.writeHead(404); res.end(); return; }
  res.setHeader('Content-Type', req.url === '/wasm' ? 'application/wasm' : 'application/octet-stream');
  res.end(content);
});
await new Promise(done => server.listen(0, '127.0.0.1', done));
const browser = await chromium.launch({executablePath: process.env.CHROMIUM, args: ['--enable-precise-memory-info']});
const raw = {sha, inputs, device: [platform(), arch(), cpus()[0].model], browser: browser.version(), node: process.version,
  wasm: { bytes: wasm.length, sha256: createHash('sha256').update(wasm).digest('hex') }, runs: []};
try {
  for (let round = 0; round < 6; ++round) {
    let expected;
    const variants = ['base', 'js', 'wasm'];
    variants.push(...variants.splice(0, round % 3));
    for (const variant of variants) {
      const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
      await page.goto('http://127.0.0.1:' + server.address().port);
      const result = await page.evaluate(async ({variant, inputs, files}) => {
        const clock = () => performance.now();
        const ms = (t) => Math.round((clock()-t)*1000)/1000;
        const long = [];
        const observer = new PerformanceObserver(list => list.getEntries().forEach(e => long.push(e.duration)));
        observer.observe({type:'longtask'});
        const mem = () => performance.memory?.usedJSHeapSize;
        const before = mem();
        const t0 = clock();
        const assets = await Promise.all(files.map(async file => (await fetch('/' + (variant === 'base' ? 'base':'js') + '/' + file)).text())
          .concat(variant === 'wasm' ? fetch('/wasm').then(r => r.arrayBuffer()) : null));
        const network = ms(t0);
        let [sg, router, source, json, bytes] = assets;
        const start = clock();
        const exp = bytes && (await WebAssembly.instantiate(bytes)).instance.exports;
        const compile = ms(start);
        let setupMs;
        if (exp) {
          // Transform only the experiment's in-memory matcher call site. Use the
          // exact same folded terms and ranking, passing the dictionary once.
          source = source.replace('var terms = toolTerms();', 'var terms = toolTerms(), at = 0, hitsMask = kernel(text,terms);')
            .replace('if (!hasTerm(text, term))', 'if (!hitsMask[at++])');
          let count = 0;
          window.kernel = (text, terms) => {
            if (!count) {
              const t = clock();
              const a = new Uint16Array(exp.memory.buffer, exp.dictionary(), 32768);
              let at = 0;
              for (const word of terms.flat()) {
                if (at + word.length + 2 > a.length || ++count > 2048) throw Error('oversize term list');
                a[at++] = word.length; a[at++] = Number(/[a-z]/.test(word));
                for(let i=0; i<word.length; i++) a[at++] = word.charCodeAt(i);
              }
              setupMs = ms(t);
            }
            if (text.length > 4096) throw Error('oversize input');
            const buf = new Uint16Array(exp.memory.buffer, exp.query(), text.length);
            for(let i=0;i<text.length;i++) buf[i]=text.charCodeAt(i);
            const ptr = exp.search(text.length, count);
            if (!ptr || ptr+count>exp.memory.buffer.byteLength) throw Error('bad result');
            return new Uint8Array(exp.memory.buffer, ptr, count);
          };
        }
        // Load the pure API, no page boot listeners.
        for(const code of [sg, router, source]) new Function('document', code)(undefined);
        const engine = window.VisableSearchSuggest;
        const index = JSON.parse(json);
        if (engine.isIndex && !engine.isIndex(index)) throw Error('invalid index');
        engine.hydrate(index);
        const init = ms(start);
        const list = document.querySelector('ul');
        const field = document.querySelector('input');
        const snapshot = [];
        function render(q) {
          const t = clock();
          field.value = q;
          const rows = engine.suggest(field.value, index, {lang:'ko',limit:6}).items;
          const ranked = ms(t);
          list.replaceChildren(...rows.map(x=>{
            const li=document.createElement('li'); li.role='option'; li.textContent=x.label || x.labelKey; return li;
          }));
          void list.offsetHeight;
          return [rows,ranked,ms(t)];
        }
        const frame = () => new Promise(done=>requestAnimationFrame(done));
        const [,rank,layout] = render(inputs[0]);
        const first = ms(t0);
        await frame(); await frame();
        const painted = ms(t0);
        const warm = [];
        for(const q of inputs) {
          await frame();
          const [rows,r,total] = render(q);
          snapshot.push(rows);
          warm.push([r,total]);
        }
        await frame();
        const longTasks = long.concat(observer.takeRecords().map(e=>e.duration));
        observer.disconnect();
        if (exp && setupMs === undefined) throw Error('candidate not invoked');
        return {network,compile,init,setupMs,rank,layout,first,painted,bytes:performance.getEntriesByType('resource').reduce((a,e)=>a+e.encodedBodySize,0),
          heapDelta:mem()-before,longTasks,warm,snapshot};
      }, {variant,inputs,files});
      if (variant !== 'base') {
        if (expected) assert.deepEqual(result.snapshot,expected);
        expected = result.snapshot;
      }
      delete result.snapshot;
      raw.runs.push({variant,round,...result});
      await page.close();
    }
  }
  function pct(a,p) { return a.sort((x,y)=>x-y)[Math.ceil(a.length*p)-1]; }
  for (const variant of ['base','js','wasm']) {
    const runs = raw.runs.filter(r=>r.variant===variant);
    const warm = runs.flatMap(r=>r.warm.map(w=>w[1]));
    console.log(variant, {firstMedian:pct(runs.map(r=>r.first),.5),warmMedian:pct(warm,.5),warm95:pct(warm,.95),longTasks:runs.flatMap(r=>r.longTasks),bytes:runs[0].bytes});
  }
  writeFileSync(new URL('./measurements.json',import.meta.url), JSON.stringify(raw)+'\n');
} finally { await browser.close(); server.close(); }
