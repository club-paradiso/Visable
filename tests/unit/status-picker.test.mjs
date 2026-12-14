import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { statusPicker } from '../../scripts/build_status_picker.mjs';

const read = (path) => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
const full = JSON.parse(read('data/status-guidance-202609.json'));
const compact = JSON.parse(read('data/status-picker-202609.json'));
const scope = {};
for (const name of ['search-router', 'status-guidance']) {
  runInNewContext(read('assets/js/' + name + '.js'), scope);
}
const engine = scope.VisableStatusGuidance;
const picker = engine.readPicker(compact);

test('the picker matches the current guidance build and contains no application answers', () => {
  // Compare the serialized data across VM realms using local prototypes.
  assert.deepEqual(compact, structuredClone(statusPicker()));
  assert.deepEqual(structuredClone(picker.codes), full.codes);
  const suggestions = JSON.parse(read('data/search-suggest-index.json'));
  assert.equal(picker.source_sha256, suggestions.source_sha256);
  for (const key of ['guidance', 'fees', 'law_sources', 'electronic_services', 'overlays', 'transitions']) {
    assert.ok(!(key in picker), key);
  }
  assert.ok(Buffer.byteLength(JSON.stringify(compact)) < Buffer.byteLength(JSON.stringify(full)) / 8);
});

test('all explicit status and subtype menus match full rendering, including historical codes', () => {
  const view = (query, lang, bundle) => {
    const state = { query, lang, interp: engine.interpret(query, bundle), answers: {}, history: [] };
    const step = engine.nextStep(state, bundle);
    assert.equal(step.dimension, '__procedure', query);
    return structuredClone(engine.renderModel(step, state, bundle));
  };
  const entries = Object.entries(full.codes).filter(([, r]) => ['status', 'substatus'].includes(r.kind));
  assert.ok(entries.length >= 258);
  for (const [code] of entries) {
    for (const lang of ['ko', 'en']) {
      assert.deepEqual(view(code, lang, picker), view(code, lang, full), lang + ' ' + code);
    }
  }
});

test('missing parent, invalid label, stale version and incomplete rows cannot become menus', () => {
  const broken = structuredClone(compact);
  delete broken.codes['D-2'];
  assert.equal(engine.readPicker(broken), null);
  const wrongState = structuredClone(compact);
  wrongState.menu_states['E-7'].extension = 'AUTOMATIC_APPROVAL';
  assert.equal(engine.readPicker(wrongState), null);
  const incomplete = structuredClone(compact);
  delete incomplete.menu_states['A-1'].registration_info_report;
  assert.equal(engine.readPicker(incomplete), null);
  assert.equal(engine.readPicker(compact, '0'.repeat(64)), null);
  assert.equal(engine.readPicker({ ...compact, picker_version: 2 }), null);
  assert.equal(engine.readPicker(full), null);
});
