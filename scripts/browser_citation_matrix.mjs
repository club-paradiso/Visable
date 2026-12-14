// From the repository root, serve this checkout or dist/ on localhost, then run
// node scripts/browser_citation_matrix.mjs 4173 [chromium|webkit]
// Compare the reader DOM to the repository corpus. This does not validate PDF extraction.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, webkit } from 'playwright';

const [port = '4173', engine] = process.argv.slice(2);
const selected = { chromium, webkit };
assert(/^\d{1,5}$/.test(port) && Number(port) > 0 && Number(port) <= 65535);
assert(!engine || Object.hasOwn(selected, engine));
const root = 'http://127.0.0.1:' + port;
const load = (path) => JSON.parse(readFileSync(path, 'utf8'));
const catalog = load('data/manual-corpus/catalog.json');
const books = catalog.sources.filter((s) => s.approval_state === 'approved');
assert(books.length > 0);
for (const name of engine ? [engine] : Object.keys(selected)) {
  const browser = await selected[name].launch({ headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 320, height: 568 },
      hasTouch: true,
      isMobile: true,
      reducedMotion: 'reduce',
      locale: 'ko-KR',
      serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      return url.origin === root && !url.pathname.startsWith('/api/') ? route.continue() : route.abort();
    });
    await page.goto(root + '/index.html?lang=ko');
    for (const source of books) {
      assert.equal(source.sections, 'data/manual-corpus/' + source.id + '.json');
      const pages = load(source.sections);
      assert.equal(pages.length, source.pages);
      const result = await page.evaluate(
        async ({ source, expected }) => {
          const failures = [];
          await window.VisableCivicSearch.openPage(source.id, 1);
          const dialog = document.querySelector('#civicPageDialog[open]');
          const el = (k) => dialog.querySelector(k);
          let seen = 0;
          for (const [index, original] of expected.entries()) {
            const n = index + 1;
            const prev = el('[data-cs-shift="-1"]');
            const next = el('[data-cs-shift="1"]');
            const body = el('.cs-page-body');
            const title = el('#civicPageTitle');
            const pre = el('pre');
            const checks = {
              page: el('.cs-page-nav bdi')?.textContent === n + ' / ' + source.pages,
              title: title?.textContent === original.heading,
              edition: el('#csPageSource')?.textContent.includes(source.date),
              original: pre?.textContent === original.text && !pre?.querySelector('[hidden]'),
              pdf: el('.cs-pdf-link')?.getAttribute('href') === source.file + '#page=' + n,
              previous: prev?.disabled === (n === 1),
              next: next?.disabled === (n === source.pages),
              width: body.scrollWidth <= body.clientWidth + 1 && dialog.scrollWidth <= dialog.clientWidth + 1,
              top: body.scrollTop === 0,
            };
            for (const [key, ok] of Object.entries(checks)) if (!ok) failures.push({ n, key });
            seen++;
            if (next?.disabled || !next) break;
            next.click();
          }
          dialog.close();
          return { seen, violations: failures.length, sample: failures.slice(0, 10) };
        },
        { source, expected: pages.map(({ heading, text }) => ({ heading, text })) },
      );
      console.log(JSON.stringify({ name, source: source.id, ...result }));
      assert.equal(result.seen, source.pages);
      assert.equal(result.violations, 0);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
