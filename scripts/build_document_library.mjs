/** Project the existing form catalogue into the public document dictionary.
 * No status, requirement, legal dates or new eligibility rules live here.
 * Each thumbnail still uses the helper's own PDF, verification and page order. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(base, path));
const load = (path) => JSON.parse(read(path));
const master = load('doc_master.json');
const metadata = load('data/form_definitions.json');
const schemas = load('data/form_schemas.json').forms;
const existing = { F01: 'doc_app_form', F07: 'doc_guarantee', F08: 'doc_address_change' };
const forms = [];
const seen = new Set();
let verified = 0;
for (const [id, form] of Object.entries(metadata.forms)) {
  assert.match(id, /^F\d\d$/);
  const ref = existing[id] || 'doc_form_' + id.toLowerCase();
  assert.equal(
    master.some((d) => d.id === ref),
    Boolean(existing[id]),
  );
  const editions = [];
  for (const entry of form.editions?.length ? form.editions : [{ v: id, label: form.short }]) {
    const key = entry.v;
    const source = schemas[key];
    assert(!seen.has(key) && source && entry.label.ko && entry.label.en, key);
    seen.add(key);
    const { template } = source;
    if (template.verification !== 'VERIFIED_CURRENT') {
      assert.equal(template.verification, 'PENDING_HIKOREA');
      continue;
    }
    assert.ok(template.verifiedAgainst?.checkedOn);
    assert.equal(source.pdf, 'assets/forms/pdf/' + key + '.pdf');
    const original = read(source.pdf);
    assert.equal(createHash('sha256').update(original).digest('hex'), template.sha256);
    assert.equal(template.pages, source.pages);
    for (let i = 1; i <= template.pages; i++) {
      const png = read('assets/forms/preview/' + key + '-' + i + '.png');
      assert.ok(png.length > 32 && png.toString('ascii', 1, 4) === 'PNG', key);
    }
    editions.push({ id: key, label: entry.label });
    verified++;
  }
  forms.push({
    ref,
    id,
    name: form.name,
    number: form.number,
    short: form.short,
    summary: form.summary,
    where: form.where,
    editions,
  });
}
assert.equal(seen.size, Object.keys(schemas).length);
const path = 'data/document_forms.json';
const content = JSON.stringify({ version: 1, forms }, null, 2) + '\n';
if (process.argv.includes('--check'))
  assert.equal(read(path).toString(), content, 'Regenerate with node scripts/build_document_library.mjs');
else writeFileSync(resolve(base, path), content);
console.log(
  `Document library: ${forms.length} form families, ${verified}/${seen.size} editions with verified blank pages.`,
);
