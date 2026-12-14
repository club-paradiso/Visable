#!/usr/bin/env node
/*
 * check_manual_reader.mjs — contract for manual.html (매뉴얼 원문 읽기).
 *
 *  1. data/manual-reader is complete: every catalog chapter has its chapter file, every
 *     referenced image exists, and source digests match the committed Markdown.
 *  2. Text preservation recorded by scripts/build_manual_reader.py stays within the
 *     page-break-noise budget (nothing added, < 0.5% removed overall), and the Markdown
 *     still matches the independently extracted PDF text of the same edition (≥ 97%).
 *  3. Chapter HTML is inert (it is inserted with innerHTML): no scripts, iframes,
 *     inline event handlers or javascript: URLs.
 *  4. The editorial layer only points at chapters/sections that exist.
 *  5. assets/js/manual-reader-route.js maps every status code and procedure the
 *     status guidance knows to an existing reader chapter, never mixing 사증/체류.
 */
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { runInNewContext } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
const json = (p) => JSON.parse(read(p));
let pass = 0; const fails = [];
function ok(cond, msg) { if (cond) pass++; else fails.push(msg); }

const BASE = 'data/manual-reader/';
const cat = json(BASE + 'catalog.json');
const ed = json(BASE + 'editorial.json');
const route = require(join(ROOT, 'assets/js/manual-reader-route.js'));
const SECTION_KEYS = new Set(['scope', 'who', 'period', 'consul', 'cert', 'evisa', 'note', 'extra', 'work', 'grant', 'change', 'extend', 'reentry', 'reg', 'other']);

// Only bilingual UI text is projected. The generated names and examples
// do not change chapter selection, evidence or the original Korean text.
const manualScope={window:{}};
for(const name of ['journey-copy','manual-reader-copy','manual-reader-families']) {
  runInNewContext(read('assets/js/'+name+'.js'),manualScope);
}
const {VisableManualCopy:labels,VisableManualFamilies:familyNotes,VisableStatusLabels:familyLabels}=manualScope.window;
const locales=[...json('data/i18n/manifest.json').supportedLocales,'zh-TW'];
const sections=cat.chapters.flatMap(c=>['v','s'].flatMap(src=>c[src]?.sections||[]));
const originals=new Set(sections.filter(b=>b.k==='other').map(b=>b.l));
const knownTitles=new Set(Object.values(labels.ko.topics));
for(const title of originals) ok(knownTitles.has(title), 'translate new heading '+title);
ok(knownTitles.size===originals.size,'only current supplemental titles');
function flatWords(row){
  return Object.values(row).flatMap(value=>value && typeof value==='object'?flatWords(value):[value]);
}
const lookup=new Map();
for(const lang of locales){
  const words=labels[lang];
  const phrases=flatWords(words);
  ok(words && phrases.length===flatWords(labels.ko).length &&
    phrases.every(t=>typeof t==='string' && t.trim()), lang+' complete reader labels');
  for(const q of ed.quick) {
    const id=[q.key,q.src,q.sec||q.lab||''].join('.');
    ok(words.quick[id]&&(lang==='ko'?words.quick[id]===q.t:words.quick[id]!==q.t),lang+' label keyed to '+id);
  }
  for(const g of ed.groups)ok(words.groups[g.id], lang+' group '+g.id);
  for(const s of new Set(sections.filter(b=>b.t==='sec' && b.k!=='other').map(b=>b.k)))
    ok(words.sections[s]||words[s],lang+' localized section '+s);
  if(lang==='ko')continue;
  const pack=familyNotes[lang];
  for(const code of familyLabels.codes){
    const name=pack.names[code]||familyLabels.get(code,lang);
    ok(name && pack.example && pack.examples[code] && !/[가-힣]/.test(name),lang+' '+code+' shared text');
    const term=name.trim().normalize('NFKC').toLowerCase();
    ok(!lookup.has(term)||lookup.get(term)===code, 'unambiguous label '+term);
    lookup.set(term,code);
  }
}

// A short heading can look actionable even when the entire entry says
// otherwise. Match complete, independently checked blocks. Exceptions inside
// longer paragraphs cannot be promoted to chapter-level rules.
function sourceNote(b) {
  if(b.t!=='sec')return '';
  const text=b.h.replace(/<[^>]+>/g,'').replace(/[\s❍◦“”☞]/g,'');
  if(text==='해당사항없음')return 'none';
  if(b.k==='cert' && [
    '사증발급인정서발급제외대상임','사증발급인정서발급대상아님',
    '사증면제(B-1),관광통과(B-2)자격은사증발급인정서발급제외대상임'
  ].includes(text))return 'noConfirmation';
  if(['원칙적으로체류자격외활동억제','체류자격변경불가원칙','체류자격외활동억제'].includes(text))return 'restriction';
  return '';
}
const flags=new Map();
for(const [tag,book] of Object.entries(ed.section_notes)) {
  ok(book.date===cat.sources[tag]?.date,'re-review section notices for '+tag);
  for(const [flag,info] of Object.entries(book)){
    if(flag==='date')continue;
    ok(locales.every(l=>!!labels[l].scope[flag]),'translated scope cue '+flag);
    for(const [section,codes] of Object.entries(info)){
      for(const code of codes){
        const key=`${tag}:${code}:${section}`;
        ok(!flags.has(key),key+' only one cue for the current section');
        flags.set(key,flag);
      }
    }
  }
}
ok(flags.size===45,'current edition short topic count');

// 1. sources + files
for (const [tag, s] of Object.entries(cat.sources)) {
  ok(['v', 's'].includes(tag), `source tag ${tag} is v or s`);
  const md = readFileSync(join(ROOT, s.markdown));
  ok(createHash('sha256').update(md).digest('hex') === s.sha256, `${s.markdown}: sha256 matches catalog (rebuild with python3 scripts/build_manual_reader.py)`);
  ok(existsSync(join(ROOT, s.official_file)), `${tag}: official ${s.official_kind} file ${s.official_file} exists`);
  ok(existsSync(join(ROOT, s.crosscheck_text)), `${tag}: cross-check text ${s.crosscheck_text} exists`);
  ok(!s.previous || existsSync(join(ROOT, s.previous.pdf)), `${tag}: previous-edition PDF ${s.previous && s.previous.pdf} exists`);
  ok(s.approval_state === 'needs_review', `${tag}: approval_state stays needs_review until a human content review`);
  ok(s.text_crosscheck && s.text_crosscheck.ratio >= 0.97, `${tag}: Markdown matches ≥97% of the independently extracted text probes (got ${s.text_crosscheck && s.text_crosscheck.ratio})`);
}
const keys = new Set(cat.chapters.map((c) => c.key));
let blocksSeen = 0;
const subheadings=new Map();
const unsafe = /<script\b|<iframe\b|<object\b|<embed\b|\son[a-z]+\s*=|javascript:/i;
for (const c of cat.chapters) {
  for (const tag of ['s','v']) ok(route.available(c.key,tag) === !!c[tag], `${c.key}.${tag} reader route availability`);
  for (const tag of ['v', 's']) {
    if (!c[tag]) continue;
    const file = `${BASE}chapters/${tag}/${c.key}.json`;
    ok(existsSync(join(ROOT, file)), `${file} exists`);
    if (!existsSync(join(ROOT, file))) continue;
    const ch = json(file);
    ok(ch.blocks.length === c[tag].sections.length, `${file}: catalog section count matches`);
    ch.blocks.forEach((b, i) => {
      blocksSeen++;
      const flagKey=`${tag}:${c.key}:${b.k}`;
      ok((flags.get(flagKey)||'')===sourceNote(b),flagKey+' entire source text supports its cue');
      flags.delete(flagKey);
      if (b.t === 'html') {
        const headings=[...b.h.matchAll(/<h([34]) class="(?:banner|fh)"[^>]*>([\s\S]*?)<\/h\1>/g)];
        headings.forEach((m,index)=>{
          const sourceDate = cat.sources[tag].date;
          const heading = route.headingTag(index,sourceDate);
          const link = `#c-${c.key}.${tag}.${i}.${heading}`;
          ok(heading && route.headingIndex(heading,sourceDate)===index && !subheadings.has(link),
            link+' unique reversible edition-specific link');
          subheadings.set(link,m[2].replace(/\s+/g,' ').trim());
        });
      }
      ok(b.t === 'sec' || b.t === 'html', `${file}#${i}: block type`);
      if (b.t === 'sec') ok(SECTION_KEYS.has(b.k), `${file}#${i}: known section key ${b.k}`);
      ok(!unsafe.test(b.h), `${file}#${i}: chapter HTML is inert`);
      for (const m of b.h.matchAll(/data-img="([\w-]+)"/g)) ok(existsSync(join(ROOT, `assets/manual-reader/img/${m[1]}.webp`)), `${file}#${i}: image ${m[1]}.webp exists`);
    });
  }
}
// An updated edition needs a new review of the four application-specific
// links. An older bookmark must not silently select the same index.
ok(subheadings.size>=504,'all published manual headings indexed');
for(const [topic,expected] of Object.entries({
  points:'붙임1 「K-point E74」 점수표',
  change:'붙임2 제출 서류 목록(체류자격 전환 시)',
  extend:'붙임3 제출 서류 목록(체류기간 연장 시)',
  self:'붙임4 점수제 자체 심사표 : 외국인 본인이 작성'
})) {
  const hash=route.skilledAnnex(topic);
  ok(hash.startsWith('#c-E-7.s.') && subheadings.get(hash)===expected, `${hash} → ${expected}`);
}
ok(route.skilledAnnex('other')===null,'no inferred attachment for an unknown procedure');
for(const bad of ['h8-20261102','h08-20261204','h-1-20261204','h8-20261204.x','','__proto__']) {
  ok(route.headingIndex(bad, '2026-12-04')===-1,'refuse mismatched heading or date: '+bad);
}
ok(!flags.size,'every section notice has an original '+[...flags.keys()].join(', '));
ok(blocksSeen > 400, `chapters carry the manual body (${blocksSeen} blocks)`);
const search = json(BASE + 'search.json');
ok(search.length === blocksSeen, 'search index has one row per block');

// 2. preservation
const total = cat.preservation.reduce((a, r) => a + r.chars, 0);
const lost = cat.preservation.reduce((a, r) => a + r.missing, 0);
ok(cat.preservation.every((r) => r.added === 0), 'no chapter gained letters the manual does not have');
ok(lost / total < 0.005, `removed page-break noise stays under 0.5% (${(lost / total * 100).toFixed(3)}%)`);
ok(total > 700000, `both manuals present (${total} letters)`);

// 4. editorial layer
for (const s of ed.statuses) ok(keys.has(s.key), `editorial status ${s.code} → chapter ${s.key} exists`);
for (const k of Object.keys(ed.extra_chapters)) ok(keys.has(k), `editorial extra chapter ${k} exists`);
for (const k of Object.keys(ed.section_titles)) ok(SECTION_KEYS.has(k), `section title ${k} is a known key`);
for (const t of ed.tasks) ok(t.keys.every((k) => SECTION_KEYS.has(k)) && ['v', 's'].includes(t.src), `task ${t.id} uses known keys and one manual`);
for (const t of ed.tasks) ok(t.keys.every((k) => (['consul', 'cert', 'evisa'].includes(k)) === (t.src === 'v')), `task ${t.id} never mixes 사증 and 체류 sections`);
const spouse=ed.quick.find(q=>q.key==='F-6'&&q.src==='v');
const spouseSource=json(BASE+'chapters/v/F-6.json').blocks.find(b=>b.k===spouse?.sec);
ok(spouse?.sec==='consul' && spouseSource?.h.includes('국민의 배우자(F-6-1)') &&
  spouseSource.h.includes('제출 서류'),'spouse visa documents → consular source with the actual list');
for (const q of ed.quick) {
  const c = cat.chapters.find((x) => x.key === q.key);
  const secs = c && c[q.src] ? c[q.src].sections : null;
  ok(!!secs, `quick link ${q.t} → ${q.key}/${q.src} exists`);
  if (secs && (q.sec || q.lab)) ok(secs.some((b) => b.t === 'sec' && (q.lab ? (b.l || '').includes(q.lab) : b.k === q.sec)), `quick link ${q.t} resolves to a section`);
}
ok(ed.editorial === true && /법적 요건이 아닙니다/.test(ed.note), 'editorial layer declares it is not a legal requirement');

// 5. route coverage against the status guidance vocabulary
const sg = json('data/status-guidance-202609.json');
let mapped = 0;
for (const code of Object.keys(sg.codes)) {
  const ch = route.chapterFor(code);
  if (/^[A-H]-\d/.test(code) || code.startsWith('PROGRAM:')) {
    ok(ch && keys.has(ch), `status ${code} → reader chapter (${ch})`);
    if (ch) mapped++;
  }
}
for (const p of sg.procedures) {
  const sec = route.PROCEDURE_SECTION[p.id];
  if (sec) ok((sec[0] === 'v') === (p.domain === 'visa'), `procedure ${p.id} stays in its own manual (${sec[0]} vs ${p.domain})`);
}
ok(route.href('F-6-1', 'extension') === 'manual.html#c-F-6.s.extend', 'F-6-1 extension deep link');
ok(route.href('D-2', 'part_time_work') === 'manual.html#c-D-2.s.parttime', 'D-2 part-time deep link');
ok(route.href('F-4', 'visa_issuance') === 'manual.html#c-dongpo.v.consul', 'F-4 routes to the 외국국적동포 chapter');
ok(route.href('', null) === null, 'no code → no deep link');

// Check each result row against its own edition. A reader hash and a
// numbered page are never interchangeable, even when their titles match.
const pdfCatalog = json('data/manual-corpus/catalog.json').sources;
for (const [code, info] of Object.entries(sg.codes)) {
  if (!['status','substatus'].includes(info.kind)) continue;
  const rows = route.references(code,sg);
  ok(['v','s'].every(tab=>rows.some(r=>r.tab===tab)), code+' retains both parent domains');
  ok(new Set(rows.map(r=>r.reader)).size===rows.length, code+' unique chapter links');
  for (const row of rows) {
    const exact=cat.chapters.find(c=>c.key===row.key);
    ok(exact?.[row.tab] && row.reader==='manual.html#c-'+row.key+'.'+row.tab, code+' opens a real HWP chapter');
    const source=pdfCatalog.find(s=>s.file===row.source.pdf);
    ok(source && source.date===row.source.date && source.approval_state==='approved' &&
      source.domain===(row.tab==='s'?'stay':'visa_issuance') && row.pdf===source.file+'#page='+row.chapter?.pdf_start &&
      row.chapter.pdf_end<=source.pages,code+' pairs the PDF edition and page range with '+row.reader);
  }
}
ok(route.references('E-7-4R',sg).some(r=>r.key==='regional'&&r.tab==='s') &&
  route.references('E-7-4R',sg).every(r=>r.tab!=='v'||r.key==='E-7'), 'regional chapter is stay only');
ok(route.references('E-9-R',sg).every(r=>r.key==='E-9'), 'unverified R suffix is not treated as regional');
ok(route.references('H-2',sg).every(r=>r.key==='dongpo'), 'H-2 joint chapter');
ok(route.references('F-4',sg).some(r=>r.tab==='s'&&r.chapter.key==='DONGPO'), 'F-4 includes joint stay chapter');
ok(route.references('D-999',sg).length===0, 'unknown code does not guess a chapter');

// page wiring
const page = read('manual.html');
ok(/assets\/js\/manual-reader-route\.js/.test(page) && /assets\/js\/manual-reader\.js/.test(page), 'manual.html loads route + reader scripts');
// The static banner (shown before the script runs / without it) must name the same editions as the catalog.
const koDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return `${m[1]}. ${+m[2]}. ${+m[3]}.`; };
for (const [tag, s] of Object.entries(cat.sources)) {
  ok(page.includes(`${koDate(s.date)}자`), `manual.html static banner names the ${tag} edition date ${koDate(s.date)} from the catalog`);
  ok(s.official_kind === 'pdf' || !/\.hwp["']/.test(page), 'manual.html never links an HWP (HWP files are not deployed, see .vercelignore)');
  if (s.previous) ok(page.includes(s.previous.pdf), `manual.html keeps the previous-edition PDF fallback ${s.previous.pdf} (noscript)`);
  ok(page.includes(s.official_url.replace(/&/g, '&amp;')), 'manual.html links the HiKorea notice');
}
const reader = read('assets/js/manual-reader.js');
ok(/공식 원문 발췌/.test(reader) && !/검토 전/.test(reader), 'reader labels the text as an official-source excerpt, with no internal review label');
ok(/법적 요건이 아니며|법적 요건이 아닙니다/.test(reader), 'reader footer separates Visable editorial text from requirements');
const index = read('index.html');
ok(/<script defer src="assets\/js\/manual-reader-route\.js"><\/script>/.test(index), 'index.html loads the reader route before civic search');
ok(/href="manual\.html"/.test(index), 'landing links to manual.html');

if (fails.length) { console.error(fails.map((f) => '  FAIL  ' + f).join('\n')); }
console.log(`[check_manual_reader] ${pass} checks passed, ${fails.length} failed (${mapped} status codes routed)`);
process.exit(fails.length ? 1 : 0);
