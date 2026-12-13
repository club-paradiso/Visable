// Run after rebuilding the public reader. No PDF, source file, user data or API.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = root + 'assets/js/manual-offline-index.json';
const load = path => readFileSync(root + path);
const dir = 'data/manual-reader/';
const catalog = JSON.parse(load(dir + 'catalog.json'));
const paths = new Set(['data/manual-updates/pending_revisions.json', ...['catalog', 'editorial', 'search'].map(n => dir + n + '.json')]);
for (const chapter of catalog.chapters) {
  for (const tab of ['v', 's']) {
    if (!chapter[tab]) continue;
    const path = dir + 'chapters/' + tab + '/' + chapter.key + '.json';
    paths.add(path);
    for (const match of load(path).toString().matchAll(/data-img=\\"([\w-]+)\\"/g)) {
      paths.add('assets/manual-reader/img/' + match[1] + '.webp');
    }
  }
}
const { v, s } = catalog.sources;
const files = Array.from(paths).sort().map(path => {
  const body = load(path);
  return [path, body.length, createHash('sha256').update(body).digest('hex')];
});
const output = JSON.stringify({schema: 1, editions:[v.date, s.date], files}, null, 1) + '\n';
if (process.argv.includes('--check')) {
  if (readFileSync(out, 'utf8') !== output) throw Error('Regenerate manual offline index');
} else writeFileSync(out, output);
console.log(files.length, 'public files,', files.reduce((n, f) => n + f[1], 0), 'bytes');
