// From repo root, serve the source tree on loopback (python3 -m http.server
// 4766 --bind 127.0.0.1), then node experiments/search-cards/measure.mjs.
// Compare ONLY the result renderer against its main-branch version. Playwright
// interception disables HTTP cache. "Repeat" reuses the loaded guidance on the
// same page, not an HTTP cache or a second simulated device.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const ref = 'cfb356a0247ed116248b31f402693d5dbdc928d5';
const modulePath = 'src/search/results.js';
const sources = {
  base: execFileSync('git', ['show', ref + ':' + modulePath]),
  candidate: readFileSync(modulePath)
};
const origin = 'http://127.0.0.1:4766';
const repetitions = 5;
const viewport = { width: 390, height: 844 };
const browser = await chromium.launch({ executablePath: process.env.PARADISO_PW_EXECUTABLE });
const samples = [];
try {
  for (const query of ['주소 변경 신고', '체류기간 연장', 'E-7']) {
    let expected;
    for (let trial = 0; trial < repetitions; trial++) {
      for (const variant of trial % 2 ? ['candidate', 'base'] : ['base', 'candidate']) {
        const page = await browser.newPage({ viewport, locale: 'ko-KR', isMobile: true, hasTouch: true });
        let intercepted = false;
        await page.route('**/*', route => {
          const url = new URL(route.request().url());
          if (url.origin !== origin || url.pathname.startsWith('/api/')) return route.abort();
          if (url.pathname !== '/' + modulePath) return route.continue();
          intercepted = true;
          return route.fulfill({ body: sources[variant], contentType: 'text/javascript' });
        });
        await page.goto(origin + '/index.html');
        await page.waitForFunction(() => window.VisableCivicSearch && window.VisableStatusGuidance &&
          typeof VISA_DATA !== 'undefined' && VISA_DATA.length > 10);
        assert(intercepted);
        await page.waitForTimeout(400);
        for (const pass of ['first', 'repeat']) {
          const result = await page.evaluate(async ({ query, pass }) => {
            const times = [];
            const observer = new PerformanceObserver(list => {
              for (const entry of list.getEntries()) times.push(entry.duration);
            });
            observer.observe({ type: 'longtask' });
            const form = document.querySelector(pass === 'first' ? '#civicQuery' : '#q');
            form.value = query;
            const ready = new Promise((resolve, reject) => {
              const timer = setTimeout(() => reject(Error('No guidance for sample')), 5000);
              document.addEventListener('visable:guidance-rendered', e => {
                clearTimeout(timer);
                resolve({ kind: e.detail.kind, status: e.detail.status, procedure: e.detail.modelProcedure,
                  orderedCodes: Array.from(document.querySelectorAll('#rlist article.vc'), el => el.dataset.code) });
              }, { once: true });
            });
            const start = performance.now();
            form.form.requestSubmit();
            const sync = performance.now() - start;
            const answer = await ready;
            await new Promise(requestAnimationFrame);
            await new Promise(requestAnimationFrame);
            const elapsed = performance.now() - start;
            const nodes = document.querySelectorAll('#rlist *').length;
            await new Promise(resolve => setTimeout(resolve, 50));
            observer.disconnect();
            return { answer, submitMs: +sync.toFixed(1), frameMs: +elapsed.toFixed(1), nodes, longTasksMs: times };
          }, { query, pass });
          expected ??= result.answer;
          assert.deepEqual(result.answer, expected);
          const { answer, ...measurement } = result;
          samples.push({ query, trial, variant, pass, matches: answer.orderedCodes.length, ...measurement });
        }
        await page.close();
      }
    }
  }
  const output = { ref, modulePath, browser: browser.version(), viewport, repetitions, samples };
  writeFileSync(new URL('samples.json', import.meta.url), JSON.stringify(output, null, 2) + '\n');
} finally {
  await browser.close();
}
