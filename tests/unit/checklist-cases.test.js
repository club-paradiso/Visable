const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const json = (src) => JSON.parse(fs.readFileSync(path.join(root, src), 'utf8'));
const items = ['extension', 'change', 'registration'].flatMap(
  (p) => json('data/immigration-checklists/' + p + '-202609.json').items,
);
const setup = (fetch) => {
  const context = vm.createContext({ fetch });
  context.window = context;
  for (const file of ['journey-copy', 'preparation-codes', 'preparation-select', 'checklist-cases'])
    vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/' + file + '.js'), 'utf8'), context);
  return { ...context.VisableChecklistCases, locales: Object.keys(context.PrepStatusCodes.copy) };
};

test('case captions cover all three compilations without creating new document rules', async () => {
  const seen = new Set();
  const { label, prepare, locales } = setup(async (url, init) => {
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.referrerPolicy, 'no-referrer');
    assert.match(url, /^data\/i18n\/checklist-cases\/[a-zA-Z-]+\.json$/);
    assert.ok(!seen.has(url));
    seen.add(url);
    return { ok: true, json: () => json(url) };
  });
  assert.equal(locales.length, 15);
  assert.equal(items.length, 647);
  const keys = new Set(items.map((row) => row.scenario));
  assert.equal(keys.size, 398);
  let distinct;
  for (const lang of locales) {
    if (lang === 'ko') {
      assert.equal(prepare(lang), null);
      for (const title of keys) assert.equal(label(title, lang), '');
      continue;
    }
    const load = prepare(lang);
    assert.equal(prepare(lang), load);
    assert.equal(await load, true);
    assert.equal(prepare(lang), null);
    const data = json('data/i18n/checklist-cases/' + lang + '.json');
    assert.deepEqual(Object.keys(data).sort(), ['labels', 'language']);
    const subjects = Object.keys(data.labels).sort();
    distinct ??= subjects;
    assert.deepEqual(subjects, distinct);
    assert.equal(subjects.length, 233);
    for (const title of subjects) {
      assert.ok(keys.has(title));
      assert.equal(label(title, lang), data.labels[title]);
    }
    for (const { id, scenario } of items) {
      const caption = label(scenario, lang);
      assert.ok(caption.trim(), lang + ' ' + id + ' ' + scenario);
      assert.doesNotMatch(caption, /[가-힣<>]|籤證|[\p{Cc}\u202a-\u202e\u2066-\u2069]/u, lang + ' ' + id);
      for (const code of scenario.match(/[A-H]-[0-9]+(?:-[0-9A-Z]+)?/g) || [])
        assert.ok(caption.includes(code), lang + ' ' + id + ' ' + code);
      assert.equal(label(scenario + ' (개정)', lang), '');
    }
  }
  assert.equal(seen.size, 14);
});

test('review flags, exemptions, exclusions and individual situations must remain distinguishable', async () => {
  const { label, prepare, locales } = setup(async (url) => ({ ok: true, json: () => json(url) }));
  for (const lang of locales.filter((lang) => lang !== 'ko')) {
    assert.ok(await prepare(lang));
    for (const condition of [
      '결혼이민자 부모 등 /',
      '귀화자 외국국적 부모 등: F-1-5 준용 /',
      '점수제 면제:',
      '사증발급인정서 경로 제외',
      '칠레 국민의 91일',
      '만 달러 투자',
    ]) {
      const names = new Set(items.map((row) => row.scenario).filter((s) => s.includes(condition)));
      assert.ok(names.size);
      const cases = [...names].map((title) => label(title, lang));
      assert.equal(new Set(cases).size, names.size, lang + ' ' + condition);
    }
    assert.notEqual(label('고액투자자 가사보조인', lang), label('고액투자자', lang));
  }
  const en = (source) => label(source, 'en');
  assert.equal(en('고액투자자 가사보조인'), 'Domestic worker for a high-value investor');
  assert.match(en('법인투자 / 사증발급인정서 경로 제외'), /Excludes/);
  assert.match(en('칠레 국민의 91일 이상 체류 특례'), /91 days or more/);
  assert.match(en('30만 달러 투자·국민 2명 고용'), /300,000.+2 Korean/);
  assert.match(en('50만 달러 투자·D-8 3년'), /500,000.+3 years.+D-8/);
  assert.match(en('점수제 면제: E-1~E-7 근무경력자'), /exemption.+E-1 to E-7/);
});

test('unknown locales, missing files, stale languages and invalid entries never invent a label', async () => {
  let count = 0;
  const { label, prepare } = setup(async () => {
    switch (++count) {
      case 1:
        throw new Error('offline');
      case 2:
        return { ok: false };
      case 3:
        return { ok: true, json: () => ({ language: 'de', labels: { 이혼소송: 'wrong' } }) };
      case 4:
        return {
          ok: true,
          json: () => ({ language: 'en', labels: { 이혼소송: '<img>', 별거: '\u202eillegal' } }),
        };
      default:
        return {
          ok: true,
          json: () => ({
            language: 'en',
            labels: { 이혼소송: 'Divorce proceedings in court', 별거: '\u202eillegal' },
          }),
        };
    }
  });
  for (const lang of ['ko', '__proto__', 'constructor', '../en', 'EN?key=x', 'toString', null, ['en']]) {
    assert.equal(prepare(lang), null);
    assert.equal(label('이혼소송', lang), '');
  }
  assert.equal(count, 0);
  for (let i = 0; i < 4; i++) {
    assert.equal(await prepare('en'), false);
    assert.equal(label('이혼소송', 'en'), '');
  }
  assert.ok(await prepare('en'));
  assert.equal(label('이혼소송', 'en'), 'Divorce proceedings in court');
  assert.equal(label('별거', 'en'), '');
  assert.equal(label('이혼소송', 'de'), '');
});
