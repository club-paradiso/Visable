#!/usr/bin/env node
// URL parity between the source tree and the Vite build output (Phase 2 exit criterion:
// "no URL returns a different status than before"). Collects every relative URL the shipped
// HTML and JS reference (pages, assets, data, scripts, docs, root JSON), serves both trees on
// local ports and compares HTTP status codes. Fail on mismatches and missing targets, even if absent from both trees.
//
//   node scripts/check_url_parity.mjs            # source (.) vs dist/
//   node scripts/check_url_parity.mjs --json     # machine-readable report
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';
import { resolveCandidate, htmlPaths } from './check_public_links.mjs';

const root = resolve(new URL('..', import.meta.url).pathname);
const dist = join(root, 'dist');
if (!existsSync(dist)) { console.error('dist/ missing — run npm run build first'); process.exit(2); }

const pages = readdirSync(root).filter((f) => f.endsWith('.html') && statSync(join(root, f)).isFile());
// Shipped code only: the pages, assets/js, and the scripts/*.mjs files the pages load at runtime
// (the rest of scripts/ is Node tooling that never runs in the browser).
const RUNTIME_SCRIPTS = ['scripts/employment_code_analyzer.mjs', 'scripts/employment_work_relations.mjs', 'scripts/employment_checklist.mjs', 'scripts/employment_interpret_client.mjs', 'scripts/enforcement-ui.mjs'];
const sources = [...pages.map((p) => join(root, p)), ...walk(join(root, 'assets/js')), ...RUNTIME_SCRIPTS.map((p) => join(root, p)).filter(existsSync)];
// Only quoted strings and attribute values count as URL references; a path inside a code
// comment such as "(scripts/check_x.mjs)" is documentation, not a URL the site serves.
const urlRe = /["'=](\.\/)?((?:assets|data|docs|scripts|agency-directory)\/[A-Za-z0-9_./@%+-]+|[A-Za-z0-9_-]+\.(?:html|json|md|pdf|svg|png|webp|jpg|ico|txt|xml))(?=["'?#\s])/g;
const urls = new Set(pages.map((p) => '/' + p));
urls.add('/');
const required = new Set(urls);
// Dynamic imports used to recover a tool after a network error need the
// original modules even when Vite has emitted hashed chunks for normal use.
for (const script of RUNTIME_SCRIPTS) required.add('/' + script);
const source = htmlPaths(root, pages);

const fragments = new Set();
const built = htmlPaths(dist, pages);
if (pages.includes('form-helper.html')) {
  for (const name of ['pdf-source','heic','heic-worker','scan-locale','scan-batch','scan-image','scan-ui']) {
    required.add('/assets/js/form-' + name + '.mjs');
  }
  for (const [packageFile, asset] of [
    ['tesseract.js/dist/worker.min.js','worker.min.js'],
    ['@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz','kor.traineddata.gz'],
    ...['tesseract-core-lstm.wasm.js','tesseract-core-simd-lstm.wasm.js'].map(file=>['tesseract.js-core/'+file,file])
  ]) {
    source.add('/node_modules/'+packageFile);
    built.add('/assets/forms/ocr/'+asset);
  }
  source.add('/node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs');
  built.add('/assets/forms/ocr/libheif-bundle.mjs');
  for (const name of ['pdf.min.mjs','pdf.worker.min.mjs','pdf.renderer.min.mjs']) {
    source.add('/node_modules/pdfjs-dist/legacy/build/' + name);
    built.add('/assets/forms/ocr/' + name);
  }
}
for (const name of Object.values(JSON.parse(readFileSync(join(root, 'data/i18n/manifest.json'))).files))
  required.add('/data/i18n/' + name);
for (const f of sources) {
  const text = readFileSync(f, 'utf8');
  for (const m of text.matchAll(urlRe)) {
    const u = m[2];
    if (/\$\{|\{|\}/.test(u)) continue;             // template expressions
    if (/^(data|docs|scripts|assets|agency-directory)\/$/.test(u)) continue;
    urls.add('/' + u); // retain original parity check for all raw matches
    const targets = resolveCandidate(relative(root, f), text, m.index, u);
    if (targets) fragments.add('/' + u);
    for (const target of targets ?? [u]) required.add('/' + target);
  }
}
// Vite rewrites module entry points and other HTML assets. Only the paths
// actually used by both trees are required to keep the same HTTP status.
for (const url of source) if (built.has(url)) required.add(url);
const list = [...new Set([...urls, ...required])].sort();

function walk(dir) { if (!existsSync(dir)) return []; const out = []; for (const e of readdirSync(dir)) { const p = join(dir, e); const s = statSync(p); if (s.isDirectory()) out.push(...walk(p)); else out.push(p); } return out; }
function serve(dirPath, port) { return spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', dirPath], { stdio: 'ignore' }); }
async function waitUp(port) { for (let i = 0; i < 100; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/`, { method: 'HEAD' }); if (r.status) return; } catch {} await new Promise((r) => setTimeout(r, 100)); } throw new Error('server did not start on ' + port); }
async function status(port, u) { try { const r = await fetch(`http://127.0.0.1:${port}${u}`, { method: 'HEAD', redirect: 'manual' }); return r.status; } catch (e) { return 'ERR'; } }

const A = 4351, B = 4352;
const sa = serve(root, A), sb = serve(dist, B);
try {
  await waitUp(A); await waitUp(B);
  const rows = [];
  for (const u of list) rows.push({ url: u, source: await status(A, u), dist: await status(B, u) });
  const mismatches = rows.filter((r) => r.source !== r.dist);
  const missing = rows.filter(r => required.has(r.url) && (r.source !== 200 || r.dist !== 200));
  const htmlOnly = [];
  for (const [paths, port, tree] of [[source, A, 'source'], [built, B, 'dist']]) {
    for (const url of paths) if (!required.has(url))
      htmlOnly.push({ url, [tree]: await status(port, url) });
  }
  const missingHTML = htmlOnly.filter(r => (r.source ?? r.dist) !== 200);
  const summary = { checked: rows.length, raw: urls.size, fragments: fragments.size,
    required: required.size, htmlOnly: htmlOnly.length, mismatches, missing, missingHTML };
  if (process.argv.includes('--json')) console.log(JSON.stringify(summary, null, 2));
  else {
    console.log(`checked ${rows.length} source vs dist URLs including all ${urls.size} raw candidates (${fragments.size} builder fragments)`);
    console.log(`  required paths: ${required.size} shared + ${htmlOnly.length} tree-specific targets`);
    console.log(`  status mismatches: ${mismatches.length}, missing targets: ${missing.length + missingHTML.length}`);
    for (const r of new Set([...mismatches, ...missing, ...missingHTML])) console.log(`    ${r.url}  source=${r.source ?? '—'}  dist=${r.dist ?? '—'}`);
  }
  process.exitCode = mismatches.length || missing.length || missingHTML.length ? 1 : 0;
} finally { sa.kill(); sb.kill(); }
