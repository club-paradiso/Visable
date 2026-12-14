import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { verifyAccommodationForm } from '../../scripts/forms/hikorea-proof.mjs';

const forms = JSON.parse(readFileSync('data/form_schemas.json')).forms;
const window = {};
runInNewContext(readFileSync('assets/js/document-library.js', 'utf8'), {
  window,
  document: { addEventListener() {} },
});
const { verifiedForm } = window.VisableDocuments;

test('exact current templates require independent statutory or distribution evidence', () => {
  verifyAccommodationForm(forms.F06);
  assert.equal(Object.keys(forms).length, 15);
  for (const [id, schema] of Object.entries(forms)) {
    assert.equal(verifiedForm(id, schema), true, id);
    if (id === 'F06') continue;
    assert.throws(() => verifyAccommodationForm(schema));
    assert.equal(verifiedForm('F06', schema), false);
    for (const field of ['law', 'mst', 'annex', 'checkedOn', 'headerOnCurrentText']) {
      const incomplete = structuredClone(schema);
      delete incomplete.template.verifiedAgainst[field];
      assert.equal(verifiedForm(id, incomplete), false, id + ' missing ' + field);
    }
  }
});

test('incomplete, stale or mislabelled F06 metadata fails in both the release check and the reader', () => {
  const mutations = {
    'support.status': 'PARTIAL',
    'support.qa': 'FAIL',
    'support.law': 'act',
    'support.annex': 'other',
    pages: 2,
    pdf: 'assets/forms/pdf/F08.pdf',
    'template.pages': 2,
    'template.verification': 'PENDING_HIKOREA',
    'template.sha256': '0'.repeat(64),
    'template.bytes': 0,
    'template.revisionOnForm': '개정 2024. 5. 1.',
    'template.verifiedAgainst': undefined,
  };
  for (const key of [
    'sha256',
    'fileId',
    'filename',
    'bytes',
    'distribution',
    'source',
    'previewSHA256',
    'headerOnCurrentText',
    'checkedOn',
  ]) {
    mutations['template.verifiedAgainst.' + key] = key === 'checkedOn' ? '2026-11-15' : undefined;
  }
  for (const key of ['law', 'mst', 'annex']) mutations['template.verifiedAgainst.' + key] = 'nonstatutory';
  for (const [path, value] of Object.entries(mutations)) {
    const altered = structuredClone(forms.F06);
    const keys = path.split('.');
    const field = keys.pop();
    const parent = keys.reduce((a, key) => a[key], altered);
    if (value === undefined) delete parent[field];
    else parent[field] = value;
    assert.throws(() => verifyAccommodationForm(altered), path);
    assert.equal(verifiedForm('F06', altered), false, path);
  }
});
