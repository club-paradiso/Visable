// Compare the browsers' own rule parsers (including the original positions of
// inline styles) rather than relying on one viewport using a small rule subset.
// npm run build && node scripts/check_landing_styles.mjs [output directory]
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { JSDOM } from 'jsdom';
import { chromium, webkit } from '@playwright/test';

const output = resolve(process.argv[2] || 'dist');
function sheets(dir, checkOriginals = false) {
  const dom = new JSDOM(readFileSync(join(dir, 'index.html'), 'utf8'));
  try {
    const nodes = dom.window.document.querySelectorAll('style,link[rel="stylesheet"]');
    return Array.from(nodes, (node) => {
      if (node.tagName === 'STYLE') return node.textContent;
      const path = node.getAttribute('href').split('?')[0];
      assert.match(path, /^assets\/css\/[\w-]+\.css$/);
      const text = readFileSync(join(dir, path), 'utf8');
      if (checkOriginals) assert.equal(text, readFileSync(join(output, path), 'utf8'), path);
      return text;
    });
  } finally {
    dom.window.close();
  }
}
const sources = sheets('.', true);
const built = sheets(output);
assert.ok(built.length < sources.length, 'expected fewer render-blocking links after build');
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch();
  try {
    const page = await browser.newPage();
    await page.route('**/*', (route) => route.abort());
    const result = await page.evaluate(
      ([original, production]) => {
        function parse(texts) {
          return texts.flatMap((text) => {
            const style = document.createElement('style');
            style.textContent = text;
            document.head.appendChild(style);
            const rules = Array.from(style.sheet.cssRules, (rule) => rule.cssText);
            style.remove();
            return rules;
          });
        }
        const a = parse(original);
        const b = parse(production);
        const mismatch = a.findIndex((value, i) => value !== b[i]);
        return {
          original: a.length,
          production: b.length,
          mismatch,
          before: a[mismatch],
          after: b[mismatch],
        };
      },
      [sources, built],
    );
    assert.equal(result.production, result.original, engine.name());
    assert.equal(result.mismatch, -1, JSON.stringify(result).slice(0, 900));
    console.log(
      `${engine.name()} ${browser.version()} — ${result.production} top-level rules identical in order; ${sources.length} → ${built.length} sheets including inline styles`,
    );
  } finally {
    await browser.close();
  }
}
