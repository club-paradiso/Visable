#!/usr/bin/env node
// The guided intake needs public choices, never full documents, deadlines,
// fee defaults or provider data. The selected packet still comes from the API.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildIndex } from './build_search_suggest_index.mjs';

const raw = readFileSync(new URL('../visa_data.json', import.meta.url));
const records = JSON.parse(raw);
const { codes, aliases, source_sha256 } = buildIndex();
const destination = new URL('../data/navigator-catalog.json', import.meta.url);

function terms(s) {
  return Array.isArray(s) ? s.filter((v) => typeof v === 'string' && v.trim()) : [];
}
function status({ code, name, title, status }) {
  const label = codes[code];
  return {
    code,
    // The guidance bundle records withdrawal dates that may be absent from
    // historical visa-data labels. Keep the old labels searchable below.
    name:
      ['abolished', 'legacy_holders_only'].includes(label?.lifecycle) && label.name_ko
        ? label.name_ko
        : name || title || label?.name_ko || '',
    english: label?.name_en || '',
    lifecycle: label?.lifecycle || status || '',
  };
}
const visits = records.map((record) => {
  const synonyms = aliases.filter((a) => a.candidates.includes(record.code)).flatMap((a) => a.terms);
  const subCodes = record.subCodes || record.subcodes || [];
  const procedures = Object.fromEntries(
    Object.entries(record.procedures || {}).map(([key, value]) => [
      key,
      { available: value?.available === true },
    ]),
  );
  return {
    ...status(record),
    cat: record.cat || '',
    dataBadge: record.dataBadge || '',
    procedures,
    subCodes: subCodes.map(status),
    aliases: [
      ...new Set([
        ...terms(record.aliases),
        ...terms(record.searchAliases),
        ...terms(synonyms),
        ...subCodes.flatMap((entry) => terms([entry.name, ...terms(entry.searchAliases)])),
      ]),
    ],
  };
});
const serialized =
  JSON.stringify({
    schema: 1,
    visas_sha256: createHash('sha256').update(raw).digest('hex'),
    guidance_sha256: source_sha256,
    visas: visits,
  }) + '\n';
if (process.argv.includes('--check')) {
  if (!existsSync(destination) || readFileSync(destination, 'utf8') !== serialized) {
    console.error('Regenerate data/navigator-catalog.json with node scripts/build_navigator_catalog.mjs');
    process.exit(1);
  }
} else {
  writeFileSync(destination, serialized);
}
console.log(
  `${fileURLToPath(destination).split('/').pop()} · ${visits.length} records, ${Buffer.byteLength(serialized)} bytes`,
);
