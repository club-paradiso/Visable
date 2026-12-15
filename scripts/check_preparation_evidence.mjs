import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<main></main>', {
  runScripts: 'outside-only', url: 'https://example.test/prepare.html'
});
const { window } = dom;
window.eval(fs.readFileSync('assets/js/preparation-evidence.js', 'utf8'));
const { get, compare } = window.VisableEvidence;
const host = window.document.querySelector('main');
for (const current of ['D-1','D-2','D-2-1','D-2-8','E-7-1','E-7-4','F-3','F-3-1']) {
  for (const procedure of ['registration','extension','address']) {
    const source = get(procedure, current);
    const translated = get(procedure, current, 'en');
    assert.equal(source.supported, true);
    assert.equal(source.requirements.length, translated.requirements.length);
    for (const [index, row] of source.requirements.entries()) {
      assert.ok(source.sources.some(s => s.id === row.sourceId));
      assert.equal(row.revision, translated.requirements[index].revision);
      assert.equal(row.label, translated.requirements[index].labelKo);
      assert.equal(row.id, translated.requirements[index].id);
      assert.equal(Boolean(row.condition), row.kind === 'conditional');
    }
    if (procedure !== 'address') {
      assert.match(source.sources[0].href, /stay_manual_261204.pdf#page=\d+$/);
      assert.match(source.sources[1].href, /manual\.html\?from=prepare#c-[DEF]-\d\.s\.(extend|reg)$/);
    }
  }
}
for (const current of ['', 'D-2-99', 'E-7-T','F-6','G-1-5','__proto__']) {
  assert.equal(get('extension', current).requirements.length, 0);
}
assert.equal(get('address','F-4-11').requirements.length, 0);
assert.ok(get('registration','F-4').conditions.some(c => c.includes('검토 중')));
assert.ok(!get('extension','D-2').conditions.some(c => c.includes('시간제취업')));
assert.throws(() => get('constructor', 'D-2'));
compare(host, 'D-2-1', 'ko', 'D-10-1');
assert.ok(host.textContent.includes('D-2-1') && host.textContent.includes('D-10-1'));
assert.equal(host.querySelectorAll('th[scope=col]').length, 4);
assert.equal(host.querySelectorAll('th[scope=row]').length, 4);
assert.ok(host.querySelectorAll('details > summary').length >= 3);
for (const a of host.querySelectorAll('a')) {
  assert.ok(['example.test','www.law.go.kr'].includes(a.hostname));
  assert.ok(!a.href.includes('D-10-1'));
}
compare(host, 'E-7-1', 'en', '<img src=x>');
assert.equal(host.querySelectorAll('table').length, 1);
assert.ok(!host.querySelector('img'));
assert.ok(host.textContent.includes('E-7-1'));
assert.ok(!host.textContent.includes('D-2-1'));
dom.window.close();
console.log('Preparation comparison, source scope, translation identity and unknown status checks passed.');
