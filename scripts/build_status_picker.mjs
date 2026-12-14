#!/usr/bin/env node
// A status or subtype alone only needs the choice of tasks. Keep the same
// parentage, procedure states, notices, manual references and time limits.
// Never include an application rule, fee or document from the answer bundle.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';

const source = new URL('../data/status-guidance-202609.json', import.meta.url);
const target = new URL('../data/status-picker-202609.json', import.meta.url);

export function statusPicker() {
  const bytes = readFileSync(source);
  const bundle = JSON.parse(bytes.toString('utf8'));
  const picker = {
    picker_version: 1,
    source_sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  // Keep the original records intact. Copying by field at the top level
  // prevents newly added rule sets from entering the selection view.
  for (const key of [
    'sources',
    'chapters',
    'procedures',
    'procedure_registry',
    'aliases',
    'families',
    'codes',
    'programs',
    'status_prompt',
    'reissue_reason',
  ]) {
    if (!bundle[key]) throw new Error('Missing guidance field ' + key);
    picker[key] = bundle[key];
  }
  const scope = {};
  for (const name of ['search-router', 'status-guidance']) {
    runInNewContext(readFileSync(new URL(`../assets/js/${name}.js`, import.meta.url), 'utf8'), scope);
  }
  const { interpret, nextStep } = scope.VisableStatusGuidance;

  // Hundreds of subtypes share exactly the same procedure table. Reference
  // identical tables once. Do not merge tables that differ only by provenance.
  const tables = new Map();
  picker.procedure_sets = [];
  picker.menu_states = {};
  picker.codes = {};
  for (const [code, row] of Object.entries(bundle.codes)) {
    const fingerprint = JSON.stringify(row.procedures);
    if (!tables.has(fingerprint)) {
      tables.set(fingerprint, picker.procedure_sets.length);
      picker.procedure_sets.push(row.procedures);
    }
    picker.codes[code] = { ...row, procedures: tables.get(fingerprint) };
    if (row.kind !== 'status' && row.kind !== 'substatus') continue;
    // chipState probes common and inherited rules. A raw status value alone
    // cannot reproduce what the source-backed procedure selector displays.
    const step = nextStep(
      { query: code, lang: 'ko', interp: interpret(code, bundle), answers: {}, history: [] },
      bundle,
    );
    if (step.dimension !== '__procedure') throw new Error('Expected task selector for ' + code);
    picker.menu_states[code] = Object.fromEntries(step.options.map(({ id, state }) => [id, state]));
  }
  return picker;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const text = JSON.stringify(statusPicker()) + '\n';
  if (process.argv.includes('--check')) {
    if (readFileSync(target, 'utf8') !== text) {
      throw new Error('Stale status picker. Run node scripts/build_status_picker.mjs');
    }
  } else {
    writeFileSync(target, text);
  }
  console.log('Status picker from compiled guidance · ' + Buffer.byteLength(text) + ' bytes');
}
