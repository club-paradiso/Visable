#!/usr/bin/env node
// Extract the data constants of the Ministry of Justice "취업비자(E-7·E-7-4) 안내 길잡이"
// pilot page into data/e7-guide/moj_e7guide.json.
//
// Only the data block (everything before the page's "공통 유틸" section) is executed,
// inside an empty node:vm context with a 2 s timeout — no DOM, no network, no require.
// UI code, icons and the mascot are NOT copied. The snapshot stays byte-identical in
// docs/source-snapshots/moj-e7guide/<date>/e7guide.html and its hash is recorded.
//
// Usage: node scripts/extract_moj_e7guide.mjs <snapshot.html> <retrieved-date> [out.json]
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const [, , src, retrieved, outPath = 'data/e7-guide/moj_e7guide.json'] = process.argv;
if (!src || !/^\d{4}-\d{2}-\d{2}$/.test(retrieved || '')) {
  console.error('usage: extract_moj_e7guide.mjs <snapshot.html> <YYYY-MM-DD> [out.json]');
  process.exit(2);
}
const bytes = readFileSync(src);
const html = bytes.toString('utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).sort((a, b) => b.length - a.length)[0];
const cut = script.indexOf('공통 유틸');
if (cut < 0) throw new Error('data/UI boundary ("공통 유틸") not found — the page layout changed; review manually');
const dataSrc = script.slice(0, script.lastIndexOf('/*', cut));
const KEEP = ['BASE', 'COMMON', 'ALL_OCC', 'E74', 'E7S', 'FAQ', 'INFO'];
const ctx = vm.createContext(Object.create(null));
vm.runInContext(`${dataSrc}\n;globalThis.__out = {${KEEP.join(',')}};`, ctx, { timeout: 2000 });
const data = JSON.parse(JSON.stringify(ctx.__out));

const notice = (html.match(/이 길잡이는 「[^<]*?」·「[^<]*?」\([^)]*\)과 [^<]*?시행\)을 바탕으로/) || [''])[0];
const out = {
  _provenance: {
    title: '취업비자(E-7·E-7-4) 안내 길잡이 (시범운영)',
    authority: '법무부 출입국·외국인정책본부',
    url: 'https://www.immigration.go.kr/sites/immigration/file/e7guide.html',
    retrieved_at: retrieved,
    snapshot_path: `docs/source-snapshots/moj-e7guide/${retrieved}/e7guide.html`,
    snapshot_sha256: createHash('sha256').update(bytes).digest('hex'),
    snapshot_bytes: bytes.length,
    stated_basis: notice.replace(/을 바탕으로$/, ''),
    status: 'secondary_source',
    use_rule: 'Secondary, pilot-stage government guide. Not a substitute for the visa/stay manuals or statutes. Every rule shown to users keeps the manual as primary authority; discrepancies go to the audit report, never silently into data.',
    extractor: 'scripts/extract_moj_e7guide.mjs'
  },
  ...data
};
writeFileSync(outPath, JSON.stringify(out, null, 1) + '\n');
console.log(`wrote ${outPath}: ${data.ALL_OCC.length} occupations, ${data.FAQ.length} FAQ, sha256 ${out._provenance.snapshot_sha256.slice(0, 12)}…`);
