/** Non-statutory F06 only. Keep the HiKorea distribution evidence separate
 * from the statute, MST and annex checks used for the other templates. */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url));
const record = JSON.parse(read('docs/forms_official/HIKOREA_F06_20261214.json'));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function verifyAccommodationForm(schema) {
  const template = schema.template;
  const proof = template.verifiedAgainst;
  const source = record.attachments.en;
  assert.equal(schema.support.status, 'SUPPORTED');
  assert.equal(schema.support.qa, 'PASS');
  assert.equal(schema.pages, 1);
  assert.equal(template.pages, schema.pages);
  assert.equal(schema.support.law, 'hikorea');
  assert.equal(schema.support.annex, '거주숙소제공확인서');
  assert.equal(template.verification, 'VERIFIED_CURRENT');
  assert.equal(proof?.distribution, 'HiKorea');
  assert.equal(proof.source, record.board);
  assert.equal(proof.checkedOn, record.checkedOn);
  assert.equal(proof.headerOnCurrentText, record.printedHeader);
  assert.equal('[' + template.revisionOnForm + ']', record.printedHeader);
  assert(!proof.law && !proof.annex && !proof.mst, 'HiKorea publication is not a statutory annex');
  for (const key of ['fileId', 'filename', 'sha256', 'bytes']) {
    assert.equal(proof[key], source[key], 'F06 distribution ' + key);
  }
  assert.equal(schema.pdf, record.preview.template);
  assert.equal(template.sha256, source.sha256);
  assert.equal(template.bytes, source.bytes);
  const original = read(schema.pdf);
  assert.equal(sha256(original), source.sha256);
  assert.equal(original.length, source.bytes);
  assert(original.equals(read(source.archive)), 'F06 archive');
  assert.equal(proof.previewSHA256, record.preview.sha256);
  assert.equal(sha256(read(record.preview.path)), record.preview.sha256);
}
