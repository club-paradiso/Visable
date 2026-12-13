/**
 * Project a small, offline-readable subset for My Stay. Never derive the
 * card list from local notes or the text of a form. A new edition, legal
 * basis or requirement needs an explicit review here first.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { runInNewContext } from 'node:vm';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const rules = JSON.parse(read('data/guidance-rules-202609.json'));
const match = rules.guidance.filter((x) => x.target === 'COMMON' && x.procedure === 'card_reissue');
assert.equal(match.length, 1);
const [card] = match;
assert.equal(card.state, 'SUPPORTED');
assert.equal(card.completeness, 'FULLY_STRUCTURED');
assert.equal(card.source.manual, 'stay_manual_2026_11_02');
assert.equal(rules.source_editions.stay, card.source.manual);
const decree = rules.law_sources.decree_42;
assert.equal(decree.law_id, '005256');
assert.equal(decree.article, '제42조');
assert.equal(decree.body_review_state, 'PREVIOUS_VERSION_SUMMARY_ONLY');
assert.equal(decree.review_state, 'BODY_REVALIDATION_PENDING');
assert.deepEqual(
  card.documents.map((d) => [d.ref, d.requirement_level]),
  [
    ['app_form_34', 'REQUIRED_BASELINE'],
    ['photo_reissue', 'REQUIRED_BASELINE'],
    ['arc_existing_original', 'CONDITIONAL_REQUIRED'],
  ],
);
assert.equal(card.documents[2].submission_form, 'ORIGINAL_ONLY');
assert.equal(card.documents[2].original_returned, false);
const forms = JSON.parse(read('data/form_definitions.json'));
assert.deepEqual(forms.waymaker.card_reissue, { form: 'F01', values: { app_type: 'card_reissuance' } });
assert.deepEqual(forms.waymaker.status_change, { form: 'F01', values: { app_type: 'status_change' } });
const rev = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 12);
function pair(obj, field) {
  const values = [obj[field + '_ko'], obj[field + '_en']];
  for (const s of values) assert.ok(typeof s === 'string' && s.trim(), field);
  return values;
}
const rows = card.documents.map((d) => {
  const definitions = rules.document_definitions.filter((item) => item.id === d.ref);
  assert.equal(definitions.length, 1);
  const condition = d.requirement_level === 'CONDITIONAL_REQUIRED';
  return {
    id: 'card_reissue.' + d.ref,
    label: pair(definitions[0], 'name'),
    kind: condition ? 'conditional' : 'required',
    condition: condition ? pair(d, 'applies_when') : ['', ''],
    note: condition ? pair(d, 'form_note') : d.notes_ko ? pair(d, 'notes') : ['', ''],
    revision: rev([d, definitions[0], decree.mst, decree.review_state]),
  };
});
const context = {};
runInNewContext(read('assets/js/preparation-guide-copy.js'), context);
runInNewContext(read('assets/js/preparation-locale.js'), context);
const languages = Object.keys(context.PrepCopy);
assert.deepEqual(Object.keys(context.PrepGuideCopy).sort(), languages.sort());
const steps = {};
for (const key of ['checkPath', 'checkDocs', 'checkVisit', 'checkNationality', 'checkStudy']) {
  const labels = languages.map((l) => context.PrepGuideCopy[l][key]);
  assert.ok(labels.every((x) => x.trim()));
  steps[key] = rev([key, ...labels]);
}
const projection = {
  edition: card.source.manual,
  previous: { href: decree.url, effective: decree.effective, reviewState: decree.review_state },
  rows,
  steps,
};
const path = new URL('../assets/js/preparation-guides.js', import.meta.url);
const original = readFileSync(path, 'utf8');
const generated =
  '// BEGIN GENERATED REFERENCES\nconst refs = ' +
  JSON.stringify(projection, null, 2) +
  ';\n// END GENERATED REFERENCES';
const output = original.replace(
  /\/\/ BEGIN GENERATED REFERENCES[\s\S]*?\/\/ END GENERATED REFERENCES/,
  () => generated,
);
assert.ok(output.includes(generated));
if (process.argv.includes('--check')) {
  assert.ok(output === original, 'Stale task references. Run node scripts/build_preparation_guides.mjs');
} else if (output !== original) writeFileSync(path, output);
console.log(
  'My Stay references · 3 card requirements · 5 planning actions · ' + languages.length + ' languages',
);
