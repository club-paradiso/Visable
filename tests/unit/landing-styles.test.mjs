import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { bundleLandingStyles } from '../../scripts/landing-styles.mjs';

const link = (name, attrs = '') => `<link rel="stylesheet" href="assets/css/${name}.css"${attrs}>`;
const files = {
  main: '/*! Keep this notice */\n.a { --word: ; color: #222; }',
  help: '/* build comment */\n@media (width >= 320px) { .b { background: url("../icons/a.svg"); content: "A  B"; } }',
  include: '@import "elsewhere.css";',
  local: '@namespace x url(https://example.invalid/);',
};
function compile(t, inner) {
  const root = mkdtempSync(join(tmpdir(), 'visable-css-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'assets/css'), { recursive: true });
  for (const [name, text] of Object.entries(files))
    writeFileSync(join(root, 'assets/css', name + '.css'), text);
  const read = (file) => readFileSync(join(root, file), 'utf8');
  const html = `<!doctype html><head>${inner}</head><body></body>`;
  writeFileSync(join(root, 'index.html'), html);
  bundleLandingStyles(root);
  for (const [name, text] of Object.entries(files)) assert.equal(read('assets/css/' + name + '.css'), text);
  return { html, result: read('index.html'), read };
}

test('consecutive links produce a stable sibling file and preserve rule order and raw values', (t) => {
  const input = link('main') + '\n<!-- between styles -->\n' + link('help');
  const { result, read } = compile(t, input);
  assert.equal(result, compile(t, input).result);
  assert.ok(result.includes('<!-- between styles -->'));
  const url = result.match(/href="(assets\/css\/landing-[0-9a-f]{16}\.css)"/)[1];
  const css = read(url);
  assert.ok(css.indexOf('.a') >= 0 && css.indexOf('.a') < css.indexOf('@media'));
  for (const token of ['/*! Keep this notice */', '--word: ;', 'A  B', 'url("../icons/a.svg")'])
    assert.ok(css.includes(token), token);
  assert.ok(!css.includes('build comment'));
  assert.ok(!result.includes('main.css') && !result.includes('help.css'));
});

test('no merging across inline rules, scripts, conditional links or sheet-local directives', (t) => {
  for (const separator of [
    '<style>.x{color:red}</style>',
    '<script>void 0;</script>',
    link('include'),
    link('local'),
    link('main', ' media="print"'),
    link('main', ' disabled'),
    link('help', ' integrity="sha384-test"'),
    link('../external'),
    '<link rel="stylesheet" href="https://example.invalid/styles.css">',
  ]) {
    const { html, result } = compile(t, link('main') + separator + link('help'));
    assert.equal(html, result, separator);
  }
});

test('template markup, comments and strings do not trigger file reads', (t) => {
  const fake = link('missing');
  const { html, result } = compile(
    t,
    `<!--\n${fake}\n--><template>${fake}</template><script>const link = '${fake}';</script>`,
  );
  assert.equal(html, result);
});
