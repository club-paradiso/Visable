#!/usr/bin/env node
/*
 * check_search_multilingual.mjs — the home search in every UI language
 * ----------------------------------------------------------------------------
 * Visable offers 15 UI languages (index.html LANGUAGE_OPTIONS). For each one this
 * pins, through the same code the home uses (status-guidance interpret → search
 * router → search-suggest):
 *   1. a status code + "extension" in that language → F-6 × extension;
 *   2. a status-independent task (card lost / moved) → the right procedure;
 *   3. tool discovery words → the enforcement page and the short-stay checker;
 *   4. typing without tones/accents (vi, fr, es, de, tr) and Arabic without
 *      hamza reads the same as the full spelling;
 *   5. Traditional Chinese (zh-TW) reads like Simplified (via ParadisoZhT);
 *   6. folding never changes a Korean or English query;
 *   7. an exact displayed procedure or example retains its intended task
 *      and does not assign an unrequested immigration status.
 *
 *   node scripts/check_search_multilingual.mjs
 * ----------------------------------------------------------------------------
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

import procedureNames from '../src/search/procedure-names.mjs';

globalThis.VisableProcedureNames = procedureNames;
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');
new Function('window', read('assets/js/zh-traditional.js'))(globalThis);
new Function(read('assets/js/status-guidance.js'))();
new Function(read('assets/js/search-router.js'))();
new Function(read('assets/js/search-suggest.js'))();
const S = globalThis.VisableSearchSuggest, R = globalThis.VisableSearchRouter, SG = globalThis.VisableStatusGuidance;
const index = JSON.parse(read('data/search-suggest-index.json'));
const bundle = JSON.parse(read('data/status-guidance-202609.json'));

let passed = 0; const failures = [];
function check(name, fn) { try { fn(); passed += 1; } catch (e) { failures.push(`${name}: ${e.message}`); } }
function assert(c, m) { if (!c) throw new Error(m || 'assertion failed'); }
const run = (q) => S.suggest(q, index, { lang: 'en' });
const show = (r) => r.items.map((i) => `${i.kind}:${i.label || i.labelKey}`).join(' | ') || '(none)';
const first = (q, pred) => run(q).items.find(pred);
const procOf = (q) => SG.interpret(q, bundle).procedure;

// Every locale in LANGUAGE_OPTIONS must appear below.
const html = read('index.html');
const locales = [...html.slice(html.indexOf('const LANGUAGE_OPTIONS'), html.indexOf('];', html.indexOf('const LANGUAGE_OPTIONS'))).matchAll(/code: '([^']+)'/g)].map((m) => m[1]);

const E = (r) => r.kind === 'tool' && r.href === 'enforcement.html';
const SH = (r) => r.kind === 'tool' && r.action === 'open-short-stay';
// [locale, extension query, [task query, procedure], enforcement query, short-stay query]
const MATRIX = [
  ['ko', 'F-6 연장', ['외국인등록증 잃어버렸어요', 'card_reissue'], '벌금 계산', '제주 무사증 국가'],
  ['en', 'F-6 extension', ['I lost my residence card', 'card_reissue'], 'overstay fine', 'visa free countries'],
  ['zh-CN', 'F-6 续签', ['外国人登录证 丢失 补办', 'card_reissue'], '罚款怎么计算', '济州免签国家'],
  ['zh-TW', 'F-6 續簽', ['外國人登錄證 遺失 補辦', 'card_reissue'], '罰款怎麼計算', '濟州免簽國家'],
  ['ja', 'F-6 在留期間更新', ['在留カード 紛失 再交付', 'card_reissue'], '罰金', '済州 ビザなし'],
  ['vi', 'F-6 gia hạn', ['mất thẻ cư trú cấp lại', 'card_reissue'], 'tiền phạt', 'miễn thị thực jeju'],
  ['tl', 'F-6 pagpapalawig', ['nawala ang residence card', 'card_reissue'], 'multa sa overstay', 'walang visa'],
  ['id', 'F-6 perpanjangan', ['kartu tinggal hilang', 'card_reissue'], 'denda overstay', 'bebas visa jeju'],
  ['ru', 'F-6 продление', ['потерял вид на жительство', 'card_reissue'], 'штраф за просрочку визы', 'без визы'],
  ['fr', 'F-6 prolongation', ['carte de séjour perdue', 'card_reissue'], 'amende séjour irrégulier', 'sans visa'],
  ['es', 'F-6 prórroga', ['perdí mi tarjeta de residencia', 'card_reissue'], 'multa por estancia irregular', 'países sin visa'],
  ['ar', 'F-6 تمديد', ['فقدان بطاقة الإقامة', 'card_reissue'], 'غرامة', 'دخول بدون تأشيرة'],
  ['de', 'F-6 Verlängerung', ['Aufenthaltskarte verloren', 'card_reissue'], 'Geldstrafe Overstay', 'visumfrei'],
  ['tr', 'F-6 uzatma', ['ikamet kartı kayboldu', 'card_reissue'], 'vize cezası', 'vizesiz ülkeler'],
  ['uk', 'F-6 продовження', ['загубив посвідку на проживання', 'card_reissue'], 'штраф', 'без візи'],
];
const MOVES = [
  ['ko', '이사했어요'], ['en', 'I moved to a new address'], ['zh-CN', '搬家 地址变更'], ['zh-TW', '搬家 地址變更'], ['ja', '引越し 住所'],
  ['vi', 'chuyển nhà địa chỉ'], ['tl', 'lumipat ng bahay bagong tirahan'], ['id', 'pindah rumah alamat'], ['ru', 'переехал новый адрес'],
  ['fr', "j'ai déménagé adresse"], ['es', 'mudanza cambio de domicilio'], ['ar', 'تغيير السكن عنوان'], ['de', 'umgezogen neue Adresse'],
  ['tr', 'taşındım adres değişikliği'], ['uk', 'переїхав нова адреса'],
];

check('every UI language is covered', () => {
  assert(locales.length === 15, `LANGUAGE_OPTIONS has ${locales.length}`);
  for (const l of locales) assert(MATRIX.some((m) => m[0] === l) && MOVES.some((m) => m[0] === l), `${l} missing from the matrix`);
});
for (const [loc, ext, [task, proc], enf, short] of MATRIX) {
  check(`${loc}: "${ext}" → F-6 × extension`, () => { const t = run(ext).items[0]; assert(t && t.code === 'F-6' && t.procedure === 'extension', show(run(ext))); });
  check(`${loc}: "${task}" → ${proc}`, () => { assert(procOf(task) === proc, `${procOf(task)} · ${show(run(task))}`); assert(first(task, (i) => i.procedure === proc), show(run(task))); });
  check(`${loc}: "${enf}" → enforcement`, () => { const t = run(enf).items[0]; assert(t && E(t), show(run(enf))); });
  check(`${loc}: "${short}" → short-stay checker`, () => { const t = run(short).items[0]; assert(t && SH(t), show(run(short))); });
}
for (const [loc, q] of MOVES) check(`${loc}: "${q}" → change-of-address report`, () => assert(procOf(q) === 'residence_report', `${procOf(q)} · ${show(run(q))}`));

/* typed without tones / accents */
const PLAIN = [
  ['F-6 gia hạn', 'F-6 gia han'], ['mất thẻ cư trú cấp lại', 'mat the cu tru cap lai'], ['tiền phạt', 'tien phat'], ['miễn thị thực jeju', 'mien thi thuc jeju'],
  ['bệnh viện chỉ định', 'benh vien chi dinh'], ['F-6 prórroga', 'F-6 prorroga'], ['países sin visa', 'paises sin visa'], ['F-6 Verlängerung', 'F-6 Verlangerung'],
  ['carte de séjour perdue', 'carte de sejour perdue'], ['ikamet kartı kayboldu', 'ikamet karti kayboldu'], ['vize cezası', 'vize cezasi'],
  ['غرامة', 'غرامه'], ['دخول بدون تأشيرة', 'دخول بدون تاشيرة'], ['F-6 İkamet uzatma', 'f-6 ikamet uzatma'],
];
for (const [full, plain] of PLAIN) {
  check(`"${plain}" reads like "${full}"`, () => {
    const a = run(full).items.map((i) => i.kind + (i.code || '') + (i.procedure || '') + (i.tool || ''));
    const b = run(plain).items.map((i) => i.kind + (i.code || '') + (i.procedure || '') + (i.tool || ''));
    assert(a.length && JSON.stringify(a) === JSON.stringify(b), `${show(run(full))}  ≠  ${show(run(plain))}`);
  });
}

// The same visible service must be found through Enter and autocomplete,
// regardless of the language of the query or the selected interface.
for (const locale of locales) {
  const pack = JSON.parse(read('data/i18n/' + (locale === 'zh-TW' ? 'zh-CN' : locale) + '.json')).civic;
  for (const tool of S.TOOLS) {
    const title = locale === 'zh-TW' ? globalThis.ParadisoZhT.convert(pack[tool.label]) : pack[tool.label];
    check(locale + ' ' + tool.label + ' → ' + tool.id, () => {
      assert(title, 'missing title');
      for (const query of [title, title.replace(/\s/g, '')]) {
        const hit = S.matchTools(query, index)[0];
        assert(hit?.tool.id === tool.id && hit.exactTitle, query + ' entered as ' + hit?.tool.id);
        const option = run(query).items[0];
        assert(option?.tool === tool.id, query + ' suggested as ' + show(run(query)));
      }
    });
  }
}

// Editors can change a translation without touching routing. A name read
// back into the search field must keep its procedure and any explicit code.
const tasks = [
  ['exF6Extension', 'extension', 'F-6'], ['exRegistration', 'registration'],
  ['exAddress', 'residence_report'], ['exE7Workplace', 'workplace_change', 'E-7'],
  ['prepExtension', 'extension'], ['lostCard', 'card_reissue'],
  ['changePassport', 'registration_info_report'], ['partTime', 'part_time_work', 'D-2'],
  ['changeStatus', 'status_change', 'D-2'], ['changeStatus', 'status_change', 'D-10'],
  ['exRegistration', 'registration', 'F-6'],
  ...['D-2','D-4','D-10','F-2','F-4','E-7'].map((code) => ['prepExtension', 'extension', code])
];
for (const locale of locales) {
  const pack = JSON.parse(read('data/i18n/' + (locale === 'zh-TW' ? 'zh-CN' : locale) + '.json')).civic;
  for (const [key, task, code] of tasks) {
    const label = locale === 'zh-TW' ? globalThis.ParadisoZhT.convert(pack[key]) : pack[key];
    const q = code && !label.includes(code) ? code + ' · ' + label : label;
    check(locale + ' ' + q + ' → ' + task, () => {
      const interpreted = SG.interpret(q, bundle);
      assert(interpreted.procedure === task, 'read as ' + interpreted.procedure);
      assert(interpreted.codes.map(c => c.code).join() === (code || ''), 'different code');
      const first = run(q).items[0];
      assert(first?.procedure === task && first.code === code, 'suggested ' + show(run(q)));
      if (!code && task === 'extension') assert(interpreted.route.needs.includes('status'), 'ask for status');
    });
  }
}
check('a partial phrase, a different document or two roles cannot be collapsed to a single explicit task', () => {
  for (const q of ['外国人登录证', '外国人登録証', '登録', 'Rehistro', 'Yabancı', 'registrasi orang asing?', 'Заміна паспорта']) {
    if (q === 'registrasi orang asing?') assert(procOf(q) === 'registration', 'full name with punctuation');
    else assert(procOf(q) !== 'registration', q);
  }
  for (const q of ['D-2 vs D-10 · Teilzeitarbeit', 'E-7-999 · Arbeitsplatzwechsel', 'pas de changement d’employeur',
    'không đăng ký người nước ngoài', 'visa expiration', 'report passport loss']) {
    assert(R.route(q, bundle).procedureWhy !== 'explicit_procedure_name', q);
  }
  assert(R.route('Заміна загубленої картки іноземця', bundle).conditions.reissue_reason === 'lost', 'loss reason');
  assert(procOf('Заміна паспорта') !== 'card_reissue', 'passport is not a registration card');
  for (const q of ['Lưu trú', 'Aufenthalt']) assert(run(q).items[0]?.tool === 'prepare', q);
});

for (const [id, titles] of Object.entries(procedureNames)) {
  for (const title of titles) {
    check(id + ' exact name ' + title, () => {
      const parsed = SG.interpret(title, bundle);
      assert(parsed.procedure === id && parsed.codes.length === 0, 'unexpected intent or assumed code');
      const first = run(title).items[0];
      assert(first?.procedure === id && !first.code, 'suggested ' + show(run(title)));
    });
  }
}

// Cross-check the display order independently of the production mapper.
const ordered = ['visa_issuance','visa_issuance_confirmation','status_change','extension','status_grant',
  'registration','activities_outside_status','workplace_change','reentry','part_time_work'];
const other = {matchAddress:'residence_report',matchCard:'card_reissue',matchChanges:'registration_info_report',
  matchWork:'workplace_report',matchDigital:'electronic_visa',matchProgram:'program_condition_change'};
for (const locale of locales) {
  const pack = JSON.parse(read('data/i18n/' + (locale === 'zh-TW' ? 'zh-CN' : locale) + '.json'));
  const pairs = ordered.map((id,i) => [id, pack.procedureLabels[i]])
    .concat(Object.entries(other).map(([key,id]) => [id, pack[key]]));
  for (const [id,label] of pairs) {
    const name = locale === 'zh-TW' ? globalThis.ParadisoZhT.convert(label) : label;
    check(locale + ' procedure name ' + name, () => {
      const code = id === 'workplace_report' ? 'E-6' : 'D-2';
      assert(index.codes[code].procedures[id], 'missing test pair in the index');
      for (const query of [name, code + ' ' + name]) {
        const read = SG.interpret(query, bundle);
        const result = run(query);
        const first = result.items[0];
        const expected = query === name ? undefined : code;
        assert(read.procedure === id && read.codes[0]?.code === expected, 'mapped to ' + read.procedure);
        assert(first?.procedure === id && first.code === expected, 'suggested ' + show(result));
        const state = expected && index.codes[code].procedures[id];
        if (state?.s === 'NOT_APPLICABLE')
          assert(first.sub.some(t => t.key === 'stateNotApplicable'), 'lost restriction');
      }
      const q = 'F-6 ' + name;
      const full = SG.interpret(q,bundle);
      assert(full.procedure === id && full.codes[0]?.code === 'F-6', 'lost typed status');
      if (!index.codes['F-6'].procedures[id]) {
        const rows = run(q).items;
        assert(!rows.some(r => r.kind === 'status_procedure'), 'unsupported combination offered');
        assert(rows.some(r => r.kind === 'status' && r.code === 'F-6'), 'missing typed code');
        assert(rows.some(r => r.kind === 'procedure' && r.procedure === id && !r.code), 'missing general procedure');
      }
    });
  }
}
check('recognizing names does not transfer the passport change condition or conflate employer procedures', () => {
  for (const locale of locales) {
    const pack = JSON.parse(read('data/i18n/' + (locale === 'zh-TW' ? 'zh-CN' : locale) + '.json'));
    const change = R.route(pack.matchChanges,bundle);
    assert(!change.conditions.change_kind, locale + ' generic registration details assumed a change kind');
    assert(R.route(pack.civic.changePassport,bundle).conditions.change_kind === 'passport', locale + ' passport');
  }
  assert(procOf('근무처 변경 신고') === 'workplace_change', 'workplace change');
  assert(procOf('근무처 신고') === 'workplace_report', 'workplace reporting');
  assert(procOf('Report a change of workplace') === 'workplace_change', 'a change');
});

check('accented words are not permanent resident or employment permit abbreviations', () => {
  for (const query of ['Prórroga', 'PRÓRROGA', 'Prüfung', 'préparer mes documents', 'après', 'prêt', 'PR\u0301', 'PR2', 'próximo', 'EPSą', 'éEPS', 'EPS12']) {
    const read = SG.interpret(query, bundle);
    assert(!read.codes.length, query + ' assigned ' + read.codes[0]?.code);
    assert(!run(query).items.some(i => i.match === 'alias' && (i.code === 'F-5' || i.code === 'E-9')), query);
  }
  for (const [q,code] of [['PR','F-5'],['PR 신청','F-5'],['PR을','F-5'],['EPS','E-9'],['EPS연장','E-9'],['EPS-TOPIK','E-9']]) {
    assert(SG.interpret(q,bundle).codes[0]?.code === code, 'lost ' + q);
  }
});

/* folding is invisible for Korean and English */
check('fold leaves Korean and plain English unchanged', () => {
  for (const q of ['F-6 체류기간 연장', '외국인등록증 재발급', '이사했어요', 'f-6 extension', 'i lost my residence card', '제주 무사증 국가']) {
    const l = q.toLowerCase(); // the router folds already lower-cased text
    assert(R.fold(l) === l, `${q} → ${R.fold(l)}`);
    assert(S.fold(l) === l, `suggest fold: ${q}`);
  }
});
check('router and suggest fold agree', () => {
  for (const q of ['Tiền Phạt', 'PRÓRROGA', 'Verlängerung', 'İKAMET', 'Ёлка', 'غرامة', '續簽', 'straße']) assert(R.fold(q) === S.fold(q), q);
});
/* no new false positives for ordinary words */
check('ordinary words in other languages open no tool', () => {
  for (const q of ['السلام عليكم', 'bonjour', 'hola', 'guten tag', 'merhaba', 'привет', 'xin chào', 'xin chao', 'kumusta', 'selamat pagi']) {
    assert(!run(q).items.some((i) => i.kind === 'tool' && i.tool !== 'waymaker'), `${q}: ${show(run(q))}`);
  }
});

if (failures.length) {
  console.error(`[check_search_multilingual] FAIL — ${failures.length} failing, ${passed} passed`);
  for (const f of failures) console.error('  ✗ ' + f);
  process.exit(1);
}
console.log(`[check_search_multilingual] OK — ${passed} checks passed over ${locales.length} UI languages`);
