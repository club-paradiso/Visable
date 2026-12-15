// Source-registry + admin-region guard (Consistency & Trust, 2026-12-15).
// Fails when: a registry entry lacks provenance fields, a dataFile is missing,
// a review date has passed, the merged region regresses, or a retired region
// name is presented as current in the finder/agency code paths.
import { readFileSync, existsSync } from 'node:fs';

const fail = [];
const registry = JSON.parse(readFileSync('data/source-registry.json', 'utf8'));
const regions = JSON.parse(readFileSync('data/admin-regions.json', 'utf8'));
const today = new Date().toISOString().slice(0, 10);
const STATUSES = new Set(['공식 확인 완료', '시행 예정', '검토 필요', '공식 출처 접근 불가', '대체 자료 확인 필요', '폐지 또는 종료']);
const REQUIRED = ['id', 'sourceTitle', 'sourceUrl', 'sourceOrganization', 'sourceVersion', 'retrievedAt', 'verifiedAt', 'reviewDueAt', 'verificationStatus'];

const ids = new Set();
for (const e of registry.entries) {
  for (const k of REQUIRED) if (!e[k]) fail.push(`registry ${e.id || '?'}: missing ${k}`);
  if (ids.has(e.id)) fail.push(`registry: duplicate id ${e.id}`);
  ids.add(e.id);
  if (!STATUSES.has(e.verificationStatus)) fail.push(`registry ${e.id}: unknown status ${e.verificationStatus}`);
  if (!/^https:\/\//.test(e.sourceUrl || '')) fail.push(`registry ${e.id}: sourceUrl must be https`);
  if (e.dataFile && !existsSync(e.dataFile)) fail.push(`registry ${e.id}: dataFile missing ${e.dataFile}`);
  if (e.reviewDueAt && e.reviewDueAt < today) fail.push(`registry ${e.id}: review overdue (${e.reviewDueAt} < ${today}) — re-verify against the official source, do not just bump the date`);
}

// Medical list: registry count must match the shipped data file.
const med = registry.entries.find((e) => e.id === 'designated-medical-institutions');
if (med) {
  const data = JSON.parse(readFileSync(med.dataFile, 'utf8'));
  const count = (data.institutions || []).length;
  if (count !== med.recordCount) fail.push(`medical institutions: registry says ${med.recordCount}, data file has ${count}`);
  const serials = new Set(data.institutions.map((i) => i.serial_no));
  if (serials.size !== count) fail.push('medical institutions: duplicate serial_no');
}

// Admin regions: merged region present, predecessors retired, no invented mergers.
const merged = regions.regions.find((r) => r.id === 'jeonnam-gwangju');
if (!merged || merged.officialName !== '전남광주통합특별시' || merged.effectiveFrom !== '2026-07-01') {
  fail.push('admin-regions: 전남광주통합특별시 (effective 2026-07-01) missing or wrong');
}
for (const name of ['광주광역시', '전라남도']) {
  if (regions.regions.some((r) => r.officialName === name && !r.effectiveUntil)) {
    fail.push(`admin-regions: ${name} is retired (2026-06-30) and must not be a current region`);
  }
}
for (const name of ['대구경북통합특별시', '충남대전통합특별시']) {
  if (regions.regions.some((r) => r.officialName === name)) {
    fail.push(`admin-regions: ${name} is not established; do not list it as a current region`);
  }
}
const incheon = regions.regions.find((r) => r.id === 'incheon');
for (const gu of ['제물포구', '영종구', '검단구', '서해구']) {
  if (!incheon?.subRegions?.some((s) => s.officialName === gu)) fail.push(`admin-regions: 인천 ${gu} missing`);
}

// Code paths must keep the merged-region handling (regression guard).
const finders = readFileSync('src/features/finders.js', 'utf8');
if (!finders.includes("MERGED_REGION = '전남광주통합특별시'")) fail.push('finders.js: MERGED_REGION regressed');
if (!finders.includes("'경기도 광주시'") && !finders.includes('광주시 stays a city token')) {
  fail.push('finders.js: 경기도 광주시 disambiguation note/logic missing');
}
const agency = readFileSync('agency-directory/app.js', 'utf8');
if (!agency.includes("'전남광주통합특별시'")) fail.push('agency-directory/app.js: merged region handling missing');

if (fail.length) {
  console.error('[check_source_registry] FAIL');
  for (const f of fail) console.error('  - ' + f);
  process.exit(1);
}
console.log(`[check_source_registry] OK — ${registry.entries.length} sources, ${regions.regions.length} current regions, review dates in range`);
