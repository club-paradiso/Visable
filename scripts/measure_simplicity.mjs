// Paired, fresh-context measurements against local production builds.
// node scripts/measure_simplicity.mjs mobile 5 before=../base/dist after=dist > timings.jsonl
// Each round records home (init), the first D-2 menu (end) and the next
// question after choosing extension (task). A menu is not a procedure answer.
// MEASURE_RESOURCES=1 adds first-party path, timing, size and blocking status for each completed request.
// No external fonts, API calls, real queries, credentials or persistent browser profile.
import { chromium } from '@playwright/test';
import { createServer } from 'node:http';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { brotliCompressSync, constants } from 'node:zlib';
import { once } from 'node:events';

const [mode = 'local', repeat = '3', ...builds] = process.argv.slice(2);
const rounds = Number(repeat);
const profiles = {
  local: { br: false, latency: 0, down: 0, cpu: 1 },
  compressed: { br: true, latency: 0, down: 0, cpu: 1 },
  mobile: { br: true, latency: 150, down: 1_600_000, cpu: 4 },
};
const profile = profiles[mode];
if (!Object.hasOwn(profiles, mode) || !Number.isInteger(rounds) || rounds < 1 || rounds > 100) {
  throw new Error('Choose local, compressed or mobile and 1–100 repetitions.');
}
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
};
const roots = (builds.length ? builds : ['current=dist']).map((spec) => {
  const i = spec.indexOf('=');
  const name = spec.slice(0, i);
  const root = realpathSync(spec.slice(i + 1));
  if (
    i <= 0 ||
    !/^[\w-]+$/.test(name) ||
    !existsSync(resolve(root, 'index.html')) ||
    !existsSync(resolve(root, 'data/status-guidance-202609.json')) ||
    existsSync(resolve(root, '.git'))
  ) {
    throw new Error('Specify a name and a built output directory, for example current=dist');
  }
  return { name, root };
});
async function serve(build) {
  const cache = new Map();
  const server = createServer((req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      const name = path === '/' ? 'index.html' : path.slice(1);
      const ext = extname(name);
      if (
        req.method !== 'GET' ||
        !Object.hasOwn(mime, ext) ||
        !/^[\w./@-]+$/.test(name) ||
        name.split('/').some((s) => s.startsWith('.'))
      )
        throw new Error();
      const file = realpathSync(resolve(build.root, name));
      if (!file.startsWith(build.root + sep) || !statSync(file).isFile()) throw new Error();
      const compress = profile.br && ['.html', '.js', '.mjs', '.css', '.json', '.svg'].includes(ext);
      if (!cache.has(file)) {
        let buf = readFileSync(file);
        if (compress) buf = brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } });
        cache.set(file, buf);
      }
      const buf = cache.get(file);
      res.writeHead(200, {
        'Content-Type': mime[ext],
        'Content-Length': buf.length,
        'Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy': 'same-origin',
        ...(compress ? { 'Content-Encoding': 'br' } : {}),
      });
      res.end(buf);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    server,
    baseURL: 'http://127.0.0.1:' + server.address().port,
    name: build.name,
    picker: existsSync(resolve(build.root, 'data/status-picker-202609.json')),
  };
}

// This function runs in the test page. Measure LCP up to the first user input,
// the largest CLS session window, and the longest observed interaction (not field INP).
function observe() {
  performance.setResourceTimingBufferSize(1000);
  const out = (window.measurement = { lcp: null, cls: 0, busy: 0, blocking: 0, maxEvent: null });
  let t0 = 0,
    t1 = 0,
    value = 0;
  for (const type of ['largest-contentful-paint', 'layout-shift', 'longtask', 'event']) {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (type === 'largest-contentful-paint') out.lcp = e.startTime;
        if (type === 'layout-shift' && !e.hadRecentInput) {
          if (e.startTime - t0 >= 5000 || e.startTime - t1 >= 1000) {
            t0 = e.startTime;
            value = 0;
          }
          t1 = e.startTime;
          value += e.value;
          out.cls = Math.max(out.cls, value);
        }
        if (type === 'longtask') {
          out.busy += e.duration;
          out.blocking += Math.max(0, e.duration - 50);
        }
        if (type === 'event' && e.interactionId) out.maxEvent = Math.max(out.maxEvent || 0, e.duration);
      }
    }).observe({ type, buffered: true, durationThreshold: 16 });
  }
  document.addEventListener('paradiso:data-ready', () => (out.ready = performance.now()), { once: true });
  document.addEventListener(
    'input',
    (e) => {
      if (e.target.id !== 'civicQuery') return;
      const changed = performance.now(),
        list = document.getElementById('civicSuggest');
      const watch = new MutationObserver(() => {
        if (!list.querySelector('[role=option]')) return;
        watch.disconnect();
        requestAnimationFrame(() => requestAnimationFrame(() => (out.suggest = performance.now() - changed)));
      });
      watch.observe(list, { childList: true, subtree: true });
    },
    true,
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Enter' && e.target.id === 'civicQuery') out.enter = performance.now();
    },
    true,
  );
  document.addEventListener(
    'click',
    (e) => {
      if (e.target.closest('#statusGuidance [data-sg-dim="__procedure"][data-sg-value="extension"]')) {
        out.choose = performance.now();
      }
    },
    true,
  );
  document.addEventListener('visable:guidance-rendered', () => {
    if (out.choose && !out.extension) {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => (out.extension = performance.now() - out.choose)),
      );
      return;
    }
    if (!out.enter || out.handled) return;
    out.handled = performance.now() - out.enter;
    requestAnimationFrame(() => requestAnimationFrame(() => (out.search = performance.now() - out.enter)));
  });
}
async function sample(page, cdp) {
  const metrics = (await cdp.send('Performance.getMetrics')).metrics;
  const value = (k) => metrics.find((m) => m.name === k)?.value;
  const stats = await page.evaluate((details) => {
    const nav = performance.getEntriesByType('navigation')[0];
    const requests = [nav, ...performance.getEntriesByType('resource')].filter(
      (x) => x.name.startsWith(location.origin + '/') && x.decodedBodySize > 0,
    );
    const total = (key, rx) =>
      requests.reduce((n, r) => n + (!rx || rx.test(new URL(r.name).pathname) ? r[key] : 0), 0);
    const names = [
      'manifest.json',
      'ko.json',
      'official-terms.json',
      'visa-names.json',
      'visa_issuance_records.json',
      'visa_data.json',
      'search-suggest-index.json',
      'status-picker-202609.json',
      'status-guidance-202609.json',
    ];
    const phases = Object.fromEntries(
      requests
        .map((r) => [new URL(r.name).pathname.split('/').pop(), [r.startTime, r.responseEnd]])
        .filter((r) => names.includes(r[0])),
    );
    return {
      ...window.measurement,
      dom: document.querySelectorAll('*').length,
      height: document.documentElement.scrollHeight,
      load: nav.loadEventEnd,
      content: nav.domContentLoadedEventEnd,
      firstPaint: performance.getEntriesByName('first-contentful-paint')[0]?.startTime,
      requests: requests.length,
      encoded: total('encodedBodySize'),
      decoded: total('decodedBodySize'),
      css: total('decodedBodySize', /\.css$/),
      js: total('decodedBodySize', /\.m?js$/),
      phases,
      // Only same-origin static test resources. Never persist query strings, request bodies or headers.
      ...(details && {
        resources: requests.map((r) => ({
          path: new URL(r.name).pathname,
          type: r.initiatorType,
          blocking: r.renderBlockingStatus === 'blocking',
          start: r.startTime,
          first: r.responseStart,
          end: r.responseEnd,
          encoded: r.encodedBodySize,
          decoded: r.decodedBodySize,
        })),
      }),
    };
  }, process.env.MEASURE_RESOURCES === '1');
  return {
    ...stats,
    heap: value('JSHeapUsedSize'),
    scripts: value('ScriptDuration') * 1000,
    layout: value('LayoutDuration') * 1000,
    task: value('TaskDuration') * 1000,
    listeners: value('JSEventListeners'),
  };
}
async function run(browser, build, n) {
  const page = await browser.newPage({
    baseURL: build.baseURL,
    viewport: { width: 390, height: 844 },
    locale: 'ko-KR',
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  const errors = [];
  try {
    page.setDefaultTimeout(90000);
    page.on('pageerror', (e) => errors.push(e.name));
    await page.route('**/*', (r) =>
      r
        .request()
        .url()
        .startsWith(build.baseURL + '/') && !r.request().url().includes('/api/')
        ? r.continue()
        : r.abort(),
    );
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    if (profile.down)
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency: profile.latency,
        downloadThroughput: profile.down / 8,
        uploadThroughput: profile.down / 16,
        connectionType: 'cellular3g',
      });
    if (profile.cpu !== 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: profile.cpu });
    await page.addInitScript(observe);
    await page.goto('/');
    await page.waitForFunction(
      () =>
        window.VisableCivicSearch?.suggestions.state().ready && typeof dataReady !== 'undefined' && dataReady,
    );
    await page.waitForTimeout(500);
    const init = await sample(page, cdp);
    const search = page.locator('#civicQuery');
    await search.click();
    await search.fill('D-2');
    await page.waitForFunction(() => window.measurement.suggest);
    await search.press('Enter');
    await page.waitForFunction(() => window.measurement.search);
    await page.locator('#sgQuestionTitle').waitFor();
    await page.waitForTimeout(500);
    const end = await sample(page, cdp);
    const entry = build.picker ? 'status-picker-202609.json' : 'status-guidance-202609.json';
    if (errors.length || !end.phases[entry]) throw new Error('Incomplete menu ' + errors.join(' '));
    await page
      .locator('#statusGuidance button[data-sg-dim="__procedure"][data-sg-value="extension"]')
      .click();
    await page.waitForFunction(() => window.measurement.extension);
    await page.waitForTimeout(500);
    const task = await sample(page, cdp);
    if (errors.length || !task.phases['status-guidance-202609.json'])
      throw new Error('Incomplete procedure interaction ' + errors.join(' '));
    console.log(
      JSON.stringify(
        { name: build.name, n, mode, profile, chromium: browser.version(), init, end, task },
        (_, v) => (typeof v === 'number' ? Math.round(v * 1e4) / 1e4 : v),
      ),
    );
  } finally {
    await page.close();
  }
}
const servers = [];
let browser;
try {
  for (const root of roots) servers.push(await serve(root));
  browser = await chromium.launch();
  // Warm the server-side compression buffers without priming any measured browser context.
  if (profile.br)
    for (const b of servers) {
      const page = await browser.newPage();
      try {
        await page.route('**/*', (r) =>
          r
            .request()
            .url()
            .startsWith(b.baseURL + '/')
            ? r.continue()
            : r.abort(),
        );
        await page.goto(b.baseURL);
        await page.waitForFunction(() => typeof dataReady !== 'undefined' && dataReady);
        await page.evaluate(
          (hasPicker) =>
            Promise.all(
              [
                ...(hasPicker ? ['status-picker-202609.json'] : []),
                'status-guidance-202609.json',
                'local-practice-202609.json',
                'manual-updates/pending_revisions.json',
              ].map((k) => fetch('/data/' + k).then((r) => r.arrayBuffer())),
            ),
          b.picker,
        );
      } finally {
        await page.close();
      }
    }
  for (let n = 0; n < rounds; n++)
    for (const b of n % 2 ? [...servers].reverse() : servers) await run(browser, b, n);
} finally {
  await browser?.close();
  for (const b of servers) b.server.close();
}
