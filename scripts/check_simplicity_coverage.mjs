#!/usr/bin/env node
/** Verify references in the human audit, not the truth of the verification claims.
 * The browser check in discovery.spec.mjs compares IDs with the rendered catalogue.
 * Optional argument: the unpacked measurement & QA evidence directory. */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const matrix = resolve(root, 'docs/simplicity/COVERAGE.md');
const evidence = process.argv[2] && resolve(process.argv[2]);
const report = readFileSync(matrix, 'utf8');
const cells = (line) =>
  line
    .split('|')
    .slice(1, -1)
    .map((text) => text.trim());
const refs = (text) => [...text.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
const totals = { V: 0, I: 0, P: 0, N: 0, B: 0 };
const tools = new Set();
const paths = new Set();
const checks = new Set();
const outputs = new Set();

for (const [index, line] of report.split('\n').entries()) {
  if (!line.startsWith('| ')) continue;
  const row = cells(line);
  if (row.length === 2 || row[3] === '상태' || row[3] === '---') continue;
  const where = 'COVERAGE.md line ' + (index + 1);
  assert.equal(row.length, 6, where);
  assert(row.every(Boolean), where);
  const [entry, , changes, status, verification] = row;
  assert(Object.hasOwn(totals, status), where + ' unknown status ' + status);
  totals[status]++;
  const tool = entry.match(/<!-- tool=(\w+) -->/);
  if (tool) {
    assert(!tools.has(tool[1]), where + ' duplicate ' + tool[1]);
    assert(
      refs(entry).some((path) => path.includes('.html')),
      where + ' missing entry',
    );
    tools.add(tool[1]);
  }
  for (const ref of refs(entry + changes)) {
    const path = ref.split(/[?#]/)[0];
    assert(
      path && [path, 'assets/js/' + path].some((file) => existsSync(resolve(root, file))),
      where + ' missing ' + path,
    );
    paths.add(path);
  }
  if (status === 'V') assert(refs(verification).length, where + ' missing check');
  for (const ref of refs(verification)) {
    if (ref === '/api/ask') continue; // endpoint name within a test description
    if (ref === 'npm run test:preview') {
      assert(JSON.parse(readFileSync(resolve(root, 'package.json'))).scripts['test:preview']);
      continue;
    }
    const test = ref.split(' ')[0];
    const candidates = [
      'tests/e2e/' + test + '.spec.mjs',
      'tests/unit/' + test,
      'backend/tests/' + test,
      'scripts/' + test,
      test,
    ];
    const local =
      candidates.some((path) => existsSync(resolve(root, path))) ||
      (test.endsWith('*') &&
        readdirSync(resolve(root, 'scripts')).some((name) => name.startsWith(test.slice(0, -1))));
    if (local) checks.add(ref);
    else outputs.add(ref);
  }
}
for (const [, link] of report.matchAll(/\]\(([^)#]+)\)/g)) {
  if (!link.startsWith('https://'))
    assert(existsSync(resolve(dirname(matrix), link)), 'Missing report ' + link);
}
if (evidence) {
  const files = [evidence, resolve(evidence, 'logs')].flatMap((dir) => readdirSync(dir));
  for (const name of outputs) {
    const [prefix, suffix] = name.split('*');
    assert(
      files.some((file) =>
        suffix === undefined ? file === name : file.startsWith(prefix) && file.endsWith(suffix),
      ),
      'Evidence file not found: ' + name,
    );
  }
}
assert(tools.size && checks.size && paths.size);
console.log(
  JSON.stringify(
    {
      totals,
      directory: tools.size,
      paths: paths.size,
      checks: checks.size,
      [evidence ? 'matchedEvidence' : 'externalReferences']: [...outputs],
    },
    null,
    2,
  ),
);
