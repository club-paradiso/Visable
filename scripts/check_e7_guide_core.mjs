#!/usr/bin/env node
// Checks assets/js/e7-guide-core.js against the Ministry of Justice source page.
//
// 1. Equivalence: the source's own pure functions (wageReq, allowCalc, cookCalc,
//    dutyCalc, e74Allow) are loaded from the byte-identical snapshot into an empty
//    node:vm context and run on thousands of generated inputs next to the port.
//    Every difference must be one of the documented fixes (F1 half-up ratio,
//    F2 exact GNI floor); anything else fails.
// 2. Pinned cases for each fix and for the self-check verdicts.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const core = require('../assets/js/e7-guide-core.js');
const data = JSON.parse(readFileSync(new URL('../data/e7-guide/moj_e7guide.json', import.meta.url), 'utf8'));
const html = readFileSync(new URL('../' + data._provenance.snapshot_path, import.meta.url), 'utf8');
const view = readFileSync(new URL('../assets/js/e7-guide.js', import.meta.url), 'utf8');
for (const [file, name] of [['moj_e7guide','guideIntegrity'],['manual_code_check','codeIntegrity']]) {
  const raw = readFileSync(new URL(`../data/e7-guide/${file}.json`, import.meta.url));
  const hash = createHash('sha256').update(raw).digest('base64');
  assert.ok(view.includes(`const ${name} = 'sha256-${hash}'`), file + ' changed. Recheck the source and comparison before updating the integrity value.');
}
assert.equal(createHash('sha256').update(html).digest('hex'), data._provenance.snapshot_sha256);
assert.ok(view.includes(data._provenance.snapshot_sha256));
let failures = 0, checks = 0;
const ok = (cond, msg) => { checks++; if (!cond) { failures++; console.error('FAIL', msg); } };

/* ---------- load the source's functions ---------- */
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).sort((a, b) => b.length - a.length)[0];
const dataSrc = script.slice(0, script.lastIndexOf('/*', script.indexOf('공통 유틸')));
function grabFn(name) {
  const i = script.indexOf(`function ${name}(`);
  assert.ok(i >= 0, `source function ${name} not found`);
  let depth = 0, j = script.indexOf('{', i);
  for (let k = j; k < script.length; k++) {
    if (script[k] === '{') depth++;
    else if (script[k] === '}') { depth--; if (depth === 0) return script.slice(i, k + 1); }
  }
  throw new Error('unbalanced ' + name);
}
const fmtSrc = script.match(/const fmt = [^\n]*\n/)[0];
const occByCodeSrc = script.match(/const occByCode = [^\n]*\n/)[0];
const ctx = vm.createContext(Object.create(null));
vm.runInContext(`${dataSrc}\n${fmtSrc}${occByCodeSrc}const G0=null;\n${['wageReq', 'cookCalc', 'dutyCalc', 'allowCalc', 'e74Allow'].map(grabFn).join('\n')}\nglobalThis.SRC={wageReq,allowCalc,e74Allow};`, ctx, { timeout: 5000 });
const SRC = ctx.SRC;

/* ---------- 1a. wage floor equivalence ---------- */
const base = data.BASE;
// An occupation that uses the general 20% ratio (protected, no code-specific branch).
const SPECIFIC = ['S85411', 'S8417', 'S75104', 'S85513', '42210', '1512', '7103', '76231', 'S71032', '6301', '3620', '2842'];
const plainOcc = () => data.ALL_OCC.find((o) => o.prot && o.prot.apply && !core.R.companyRatioExemptCodes.includes(o.code) && !SPECIFIC.includes(o.code));
for (const o of data.ALL_OCC) {
  const a = SRC.wageReq(JSON.parse(JSON.stringify(o)));
  const b = core.wageReq(o, base);
  if (a.amt === b.amt) { ok(true); continue; }
  // F2: the source rounds GNI × pct to whole 만원; the port keeps the exact value.
  ok(Math.round(b.amt) === a.amt && /GNI/.test(b.text), `wageReq ${o.code}: src ${a.amt} vs port ${b.amt} is not an F2 difference`);
}

/* ---------- 1b. allowed-headcount equivalence ---------- */
const G = (x) => ({ n: (id) => (x[id.replace(/^c_/, '')] ?? x[id] ?? null), r: (k) => x[k] ?? null, c: (id) => !!x[id], s: (id) => (id === 'c_sp' ? (x.sp || '') : (x[id] || '')) });
let rnd = 20261202;
const rand = (n) => { rnd = (rnd * 1103515245 + 12345) % 2147483648; return rnd % n; };
const SPS = ['', 'fdi', 'fez', 'hitech', 'lang', 'startup', 'd27'];
let f1 = 0;
for (let i = 0; i < 6000; i++) {
  const o = data.ALL_OCC[rand(data.ALL_OCC.length)];
  const x = {
    nat: rand(220), all: rand(260), sp: SPS[rand(SPS.length)],
    t_cnt: rand(12000), t_kr: !!rand(2), m_type: ['hosp', 'agent', 'dhosp', 'dagent'][rand(4)], m_cnt: rand(6000),
    x_sales: rand(3) ? rand(180) : null, x_all: rand(300), s_small: !!rand(2), s_sales: rand(400), h_sales: rand(160),
    r_type: ['cn', 'gen', 'zone'][rand(3)], r_area: rand(1200), r_vat: rand(7000), r_nat: rand(25), r_tour: !!rand(2),
    d_area: rand(1500), d_sales: rand(400000), d_nat: rand(15), d_good: !!rand(2)
  };
  const a = SRC.allowCalc(JSON.parse(JSON.stringify(o)), G(x));
  const b = core.allowCalc(o, x);
  if (a.allow === b.allow) { ok(true); continue; }
  // F1: the only allowed difference is a float-rounded ratio one below the half-up result.
  const m = b.basis.match(/(\d+)%/);
  const pct = m ? +m[1] : null;
  const exact = pct ? core.roundPct(x.nat, pct) : null;
  const isF1 = pct && b.allow === exact && a.allow === exact - 1 && (x.nat * pct) % 100 === 50;
  ok(isF1, `allowCalc ${o.code} ${JSON.stringify(x)}: src ${a.allow} vs port ${b.allow}`);
  if (isF1) f1++;
}
// Deterministic sweep of every ratio special for a plain protected occupation.
const sweepOcc = plainOcc();
for (const sp of SPS) {
  for (let nat = 0; nat <= 500; nat++) {
    const x = { nat, sp };
    const a = SRC.allowCalc(JSON.parse(JSON.stringify(sweepOcc)), G(x));
    const b = core.allowCalc(sweepOcc, x);
    if (a.allow === b.allow) { ok(true); continue; }
    const pct = +((b.basis.match(/(\d+)%/) || [])[1] || 0);
    const isF1 = pct && b.allow === core.roundPct(nat, pct) && a.allow === b.allow - 1 && (nat * pct) % 100 === 50;
    ok(isF1, `sweep ${sweepOcc.code} sp=${sp} nat=${nat}: src ${a.allow} vs port ${b.allow}`);
    if (isF1) f1++;
  }
}
ok(f1 > 0, 'expected F1 cases in the sweep');

/* ---------- 1c. E-7-4 headcount equivalence ---------- */
for (const ind of ['root', 'agri', 'manu', 'const', 'ship', 'sea']) {
  for (let nat = 0; nat <= 300; nat++) {
    for (const shrink of [false, true]) {
      for (const e9 of [false, true]) {
        const c = nat / 7;
        const a = SRC.e74Allow(ind, nat, shrink, Math.round(c * 10) / 10, e9);
        const b = core.e74Allow(ind, nat, shrink, Math.round(c * 10) / 10, e9);
        ok(a.allow === b.allow, `e74Allow ${ind} ${nat} ${shrink} ${e9}: src ${a.allow} vs port ${b.allow}`);
      }
    }
  }
}

/* ---------- 2. pinned fixes ---------- */
// F1: 45 × 70% = 31.5 → 32 (source gives 31)
const plain = plainOcc();
ok(core.allowCalc(plain, { nat: 45, sp: 'lang' }).allow === 32, 'F1 45×70% must be 32');
ok(SRC.allowCalc(JSON.parse(JSON.stringify(plain)), G({ nat: 45, sp: 'lang' })).allow === 31, 'F1 source reproduces 31 (bug evidence)');
ok(core.quickRatios(45, 0).rows.find((r) => r.pct === 70).allow === 32, 'F1 quick table 45×70% = 32');
// These rows go to different forms because the current-worker counts have
// different definitions. Review the mapping when the pilot edition changes.
const ratios = core.quickRatios(45, 8).rows;
assert.deepEqual(ratios.map(r => [r.pct,r.mode]),[
  [20,'round'], [30,'round'], [50,'round'], [70,'round'], [30,'round'], [30,'ceil'], [50,'ceil']
]);
assert.match(ratios[4].label,/조선업 E-7-3/);
for(const row of ratios.slice(5))assert.match(row.label,/^E-7-4 /);
for(const code of core.R.gni80Codes)assert.match(data.ALL_OCC.find(o=>o.code===code).prot.limit,/조선업 E-7-3 합산/);
assert.match(data.E74.company.find(o=>o.k==='count').t,/E-7-4·E-7-4R만 계산/);
assert.match(data.COMMON.ratioExclude,/E-7-4, E-7-Y, E-8, E-9, E-10, H-2, F-2, F-4, F-5, F-6/);

// F2: 80% of 4,995.5 = 3,996.4 → 3,996 fails, 3,997 passes
const ship = data.ALL_OCC.find((o) => o.code === '6301');
const ctxDefault = { data, base, today: '2026-12-02' };
const wageRes = (w) => core.diagnoseForeigner(ship, { deg: 'none', exp: 0, wage: w, own: 'yes' }, ctxDefault).items.find((i) => /임금요건/.test(i.text));
ok(wageRes(3996).status === 'bad', 'F2 3,996만원 must fail the 3,996.4만원 floor');
ok(wageRes(3997).status === 'ok', 'F2 3,997만원 passes');
// F3: Korean-language waiver ends 2026-12-31
const e74in = { stay: 5, working: true, ind: 'manu', cwage: 2800, cterm: 2, tenure: 2, companyRec: true, inc1: 3000, inc2: 3000, korean: 'none', korWaiver: true, age: 30, bonus: ['company', 'tenure3'] };
const before = core.diagnoseE74(e74in, { data, base, today: '2026-12-31' });
const after = core.diagnoseE74(e74in, { data, base, today: '2027-01-01' });
ok(before.score.need === 150 && before.cls === 'warn', 'F3 waiver applies on 2026-12-31');
ok(after.score.need === 200 && after.cls === 'bad' && after.items.some((i) => /기한이 지나/.test(i.text)), 'F3 waiver stops on 2027-01-01');
const asia = data.ALL_OCC.find((o) => o.qual.type === 'general' && o.group === 'E-7-1');
ok(core.diagnoseForeigner(asia, { deg: 'bach', where: 'abroad', rel: 'no', exp: 0, special: ['asiaqs'] }, { data, base, today: '2027-10-31' }).items[0].status === 'ok', 'F3 asiaqs counted until 2027-10-31');
ok(core.diagnoseForeigner(asia, { deg: 'bach', where: 'abroad', rel: 'no', exp: 0, special: ['asiaqs'] }, { data, base, today: '2027-11-01' }).cls === 'bad', 'F3 asiaqs not counted after 2027-10-31');
// F4: overrides only apply to the same data snapshot
const sha = data._provenance.snapshot_sha256;
ok(core.resolveBase(data, { basis: sha, values: { wageE71: 3200 } }).base.wageE71 === 3200, 'F4 same-snapshot override applies');
ok(core.resolveBase(data, { basis: 'old', values: { wageE71: 3000 } }).base.wageE71 === base.wageE71, 'F4 stale override ignored');
ok(core.resolveBase(data, { basis: sha, values: { year: 1999 } }).base.year === base.year, 'F4 year is never overridable');
ok(core.staleYear(base, '2027-01-02') === 2027 && core.staleYear(base, '2026-12-31') === null, 'stale-year warning');
// F5: people counts are integers
ok(core.allowCalc(plain, { nat: 12.9 }).allow === core.allowCalc(plain, { nat: 12 }).allow, 'F5 nat truncated');

// F6: a recommendation is one declaration. Do not use a stale bonus
// checkbox for a missing letter or infer continuous service from tenure.
const letter = data.E74.bonus.find((b) => b.k === 'company');
ok(letter?.s === 50 && letter.t.includes('필수 요건이면서 가점'), 'F6 recommendation source');
const skilled = (patch) => core.diagnoseE74({ ...e74in, bonus: [], ...patch }, ctxDefault);
ok(skilled({companyRec:false,bonus:['company']}).score.bonus===0,'F6 stale recommendation must not add points');
ok(skilled({companyRec:true}).score.bonus===letter.s,'F6 a single confirmed recommendation');
ok(skilled({companyRec:true,bonus:['company']}).score.bonus===letter.s,'F6 no double credit');
for (const [tenure, bonus, expected] of [
  [2.9,['tenure3'],0],[3,['tenure3'],20],[4.9,['tenure5'],0],
  [5,['tenure5'],30],[5,[],0],[5,['tenure3','tenure5'],0]
]) {
  ok(skilled({companyRec:false,tenure,bonus}).score.bonus===expected,`F6 service duration ${tenure} ${bonus}`);
}
// F7: eligibility also lists H-2 and prior conversion. The minimum in
// E74.company.ratio is specifically for current E-9/E-10 employment.
const employmentRule = data.E74.company.find((entry) => entry.k === 'e9').t;
const minimumRule = data.E74.company.find((entry) => entry.k === 'ratio').t;
ok(employmentRule.includes('H-2')&&employmentRule.includes('바뀌어'), 'F7 employer source');
ok(minimumRule.includes('E-9·E-10 고용 기업')&&!minimumRule.includes('H-2'), 'F7 minimum source');
for(const ind of ['manu','root','agri','sea','ship','const']){
  for(const nat of [0,1,2,10,45]){
    for(const shrink of [false,true]){
      for (const [current,other] of [[false,false],[true,false],[false,true]]){
        const result = core.diagnoseE74Company({ind,nat,e9:current,otherEmployment:other,shrink,tax:true,cur:0,nw:1,constAmt:20},ctxDefault);
        const expected = core.e74Allow(ind,nat,shrink,20,current);
        const label=`F7 ${ind} nat=${nat} shrink=${shrink} current=${current} other=${other}`;
        ok(result.allow.allow===expected.allow, label+' count');
        ok(result.items[0].status===(current||other?'ok':'bad'),label+' employer rule');
        ok((result.cls==='ok')===(expected.allow>0&&(current||other)),label+' overall check');
      }
    }
  }
}

/* ---------- 3. verdict sanity ---------- */
const dev = data.ALL_OCC.find((o) => o.code === '2223') || asia;
const good = core.diagnoseForeigner(dev, { deg: 'bach', where: 'kr', rel: 'no', exp: 0, wage: 3500, status: 'd2' }, ctxDefault);
ok(good.cls === 'ok', 'domestic bachelor + wage passes for ' + dev.code);
const low = core.diagnoseForeigner(dev, { deg: 'bach', where: 'kr', rel: 'no', exp: 0, wage: 2000, status: 'd2' }, ctxDefault);
ok(low.cls === 'warn', 'wage miss turns pass into needs-check (source behaviour)');
const e9 = core.diagnoseForeigner(dev, { deg: 'bach', where: 'kr', rel: 'yes', exp: 0, wage: 3500, status: 'e9' }, ctxDefault);
ok(e9.items.some((i) => i.status === 'bad' && /D-3·E-8·E-9/.test(i.text)), 'E-9 holder is told change is restricted');
const comp = core.diagnoseCompany(plain, { tax: true, noBan: true, m3: true, nat: 10, forn: 2, nw: 1, cmp: true, rec: true, wage: 9999, hours: true }, ctxDefault);
ok(comp.items.some((i) => /최대 2명/.test(i.text)), 'company 10 × 20% = 2');
ok(comp.cls === 'bad', 'company with 2 already employed and cap 2 cannot add 1');
const allDocs = data.ALL_OCC.every((o) => core.diagnoseForeigner(o, {}, ctxDefault).docs.length >= data.COMMON.docsForeigner.length);
ok(allDocs, 'every occupation renders without throwing and lists the common documents');
ok(data.ALL_OCC.length === 91 && data.ALL_OCC.filter((o) => o.group === 'E-7-1').length === 67, 'occupation counts 91 (67/10/14) + 3 E-7-4 jobs');
ok(data.E74.jobs.length === 3, 'E-7-4 jobs = 3');

console.log(`e7-guide core: ${checks} checks, ${failures} failed, F1 cases found in random sample: ${f1}`);
process.exitCode = failures ? 1 : 0;

// Presence in this exact E-7 chapter matters. Never infer synonyms from a
// number found elsewhere in the handbook, or reinterpret former codes.
const chapter = JSON.parse(readFileSync(new URL('../data/manual-reader/chapters/v/E-7.json', import.meta.url), 'utf8'));
const codes = JSON.parse(readFileSync(new URL('../data/e7-guide/manual_code_check.json', import.meta.url), 'utf8'));
assert.equal(codes.guide_sha256, data._provenance.snapshot_sha256);
const norm = s => s.normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
const content = norm(chapter.blocks.map(b=>b.h).join(' ').replace(/<[^>]*>/g,' '));
let names=0, former=0;
for(const item of data.ALL_OCC){
  const row = codes.codes[item.code];
  const name = norm(row.manual_name);
  assert.ok(name && row.manual_codes.length);
  for (const code of row.manual_codes) {
    assert.ok(content.includes(name+code), 'Unconfirmed visa chapter pair ' + row.manual_name + ' ' + code);
    names++;
  }
  if (row.manual_old_code){
    assert.ok(content.includes(name+row.manual_code+'舊'+row.manual_old_code), 'Unconfirmed old code ' + item.code);
    former++;
  }
}
console.log(`Visa E-7 chapter includes ${names} occupation/code pairs and ${former} former codes.`);

// The general report flag is not the full workplace rule for 2842.
// If the named subgroup or the crosswalk moves, review each procedure.
const stay = JSON.parse(readFileSync(new URL('../data/manual-reader/chapters/s/E-7.json', import.meta.url), 'utf8'));
// Both the conversion table and its self-check state the temporary exception.
const deferral = norm(stay.blocks.find(b=>b.h?.includes('150점')).h.replace(/<[^>]*>/g,' '));
assert.ok(deferral.includes('한국어외점수요건을충족총점150점이상할경우최초연장2년시까지한국어능력보완할것을조건으로한시적유예261231'));
assert.match(deferral,/한국어능력한시적유예대상자.{1,55}소득50점이상인사람으로서총점기본항목가점항목이150점이상/);
assert.equal(core.TIME_LIMITS.e74KoreanWaiver.until,'2026-12-31');
// Reconcile the E-7-4 workplace and extension references against both the
// reader blocks and the text extracted from this edition of the official HWP.
const reader = JSON.parse(readFileSync(new URL('../data/manual-reader/catalog.json',import.meta.url),'utf8'));
assert.equal(reader.sources.s.date, '2026-12-04');
const extract = norm(readFileSync(new URL('../'+reader.sources.s.crosscheck_text,import.meta.url),'utf8'));
const permitSection = norm(stay.blocks.find(b=>b.k==='work').h.replace(/<[^>]*>/g,' ')).split('근무처변경추가허가').at(-1);
const mustAppear = (scope,phrase)=>{
  assert.ok(scope.includes(norm(phrase)),'stay reader · '+phrase);
  assert.ok(extract.includes(norm(phrase)),'official stay HWP · '+phrase);
};
for (const job of data.E74.jobs) mustAppear(permitSection,job.code);
for (const part of ['숙련기능 점수제 종사자','해당서류 중 1종','원 고용주의 이적동의서',
  '고용계약기간 종료 시까지 근무한 경우는 제외','새로 고용 계약한 업체의 자격요건']) mustAppear(permitSection,part);
assert.equal(data.COMMON.docsWcPermit.length,4);
assert.match(data.COMMON.docsWcPermit[1],/중 1종.*해당 사유/);
assert.match(data.COMMON.docsWcPermit[2],/이적동의서.*계약기간 만료까지 근무한 경우는 제외/);
assert.match(data.FAQ[29].a,/전환 후 최초 2년.*사전허가.*본사·지사/);
const annex = deferral.split('붙임3제출서류목록체류기간연장시').at(1)?.split('붙임4점수제자체심사표')[0] || '';
for (const part of ['세무서 발행 소득금액증명원(최근 2년간 평균소득 확인용)',
  '한국어 유예 후, 첫 연장인 경우','이수증이나 사전평가 성적표 제출 생략',
  '4대보험 사업장 가입자 명부 또는 농업경영체등록','공사금액 입증서류','건설업에 한함',
  '고용기업 추천서(붙임9) 및 추천자 신분증 사본','신원보증서(붙임13, 별지129호)']) mustAppear(annex,part);
assert.ok(data.E74.docsExtend.some(line=>line.includes('소득금액증명원(별도 확인이 필요한 경우)')));
assert.ok(data.E74.docsExtend.some(line=>line.includes('사업자등록증 사본(근무처를 변경한 경우)')));
console.log('Checked E-7-4 permission, conversion and extension distinctions with the reader and the 2026-12-04 HWP text.');
const online = '해외영업원2742중해외온라인상품판매원';
assert.equal(codes.codes['2842'].manual_old_code, '2742');
assert.deepEqual(
  data.ALL_OCC.filter(o=>data.COMMON.wcPermitCodes.includes(o.code) !== (o.wc==='permit')).map(o=>o.code),
  ['2842'],
);
assert.deepEqual(
  data.COMMON.wcPermitCodes.filter(c=>!data.ALL_OCC.some(o=>o.code===c)).sort(),
  data.E74.jobs.map(j=>j.code).sort(),
);
const sales = data.ALL_OCC.find(o=>o.code==='2842');
assert.match(sales.notes.join(' '),/해외 온라인상품 판매원은 근무처 변경·추가가 사전허가 대상/);
assert.ok(data.COMMON.guaranteeCodes.includes(sales.code));
for (const [source,section,label] of [
  [stay,'work','사전허가대상'],
  [stay,'extend','신원보증서원본'],
  [chapter,'cert','신원보증서제출이필요한직종'],
]) {
  const text=norm(source.blocks.find(block=>block.k===section).h.replace(/<[^>]*>/g,' '));
  const start=text.indexOf(label);
  assert.ok(start>=0 && text.slice(start,start+108).includes(online),section+' subgroup');
}
console.log('Checked the online sales subgroup in the workplace, extension and issuance confirmation sections.');
