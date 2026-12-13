const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = require('../../data/status-guidance-202609.json').codes;
const runtime = vm.createContext({ crypto, structuredClone });
runtime.window = runtime;
for (const file of ['store', 'codes', 'select'])
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '../../assets/js/preparation-' + file + '.js'), 'utf8'),
    runtime,
  );
const { PrepCodePicker: picker, PrepStatusCodes: ref, VisablePrep: store } = runtime;
const locales = Object.keys(ref.copy);
test('standalone My Stay field and manual history cover all 258 public codes in 15 languages', () => {
  assert.equal(locales.length, 15);
  assert.equal(store.codes.length, 258);
  assert.deepEqual(Object.keys(ref.codes).sort(), Array.from(store.codes).sort());
  for (const lang of locales) {
    const history = new Map(picker.options('code', '', lang));
    const current = new Map(picker.options('current', '', lang));
    const target = new Map(picker.options('target', '', lang));
    assert.equal(history.size, 258);
    for (const code of store.codes) {
      const info = source[code],
        parent = source[info.parent];
      const ref = parent && parent.lifecycle !== 'active' ? parent : info;
      assert.ok(picker.name(code, lang), lang + ' ' + code);
      assert.ok(history.get(code).includes(picker.name(code, lang)));
      assert.doesNotMatch(history.get(code), /undefined|null|\[object/);
      assert.equal(target.has(code), ref.lifecycle === 'active', lang + ' ' + code);
      assert.equal(current.has(code), ref.lifecycle !== 'abolished');
      assert.equal(picker.usable(code, 'current'), ['active', 'legacy_holders_only'].includes(ref.lifecycle));
      const notice = picker.caution(code, lang);
      assert.equal(Boolean(notice), ref.lifecycle !== 'active');
      assert.doesNotMatch(notice, /undefined|null|[{}]/);
      if (ref.temporal?.effective_to && ref.lifecycle !== 'active')
        assert.ok(notice.includes(ref.temporal.effective_to));
    }
  }
});
test('H-2 applies to existing holders even if the child alone would appear active. Never assign a successor.', () => {
  assert.equal(picker.usable('H-2-7', 'target'), false);
  assert.ok(picker.usable('H-2-7', 'current'));
  assert.match(picker.caution('H-2-7', 'en'), /2026-02-12/);
  assert.match(picker.caution('F-2-6', 'ko'), /F-2-99/);
  assert.match(picker.caution('D-3-1', 'ko'), /2006-12-31/);
  for (const code of ['H-2', 'H-2-7', 'D-3-1', 'F-2-6', 'E-7-M']) {
    const previous = new Map(picker.options('target', code, 'ko'));
    assert.ok(previous.has(code));
    assert.equal(picker.usable(code, 'target'), false);
    assert.equal(new Map(picker.options('target', '', 'ko')).has(code), false);
  }
  for (const code of ['constructor', '__proto__', 'unknown', 'Z-0', '<img>']) {
    assert.equal(picker.allowed(code, 'current'), false);
    assert.equal(picker.usable(code, 'target'), false);
    assert.equal(new Map(picker.options('target', code, 'ko')).has(code), false);
  }
});
test('offline names use all 221 subtype headings in each pack, including the traditional script variant', () => {
  const zh = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../../assets/js/zh-traditional.js'), 'utf8'), zh);
  for (const lang of locales) {
    const { statusSubtypes } = require('../../data/i18n/' + (lang === 'zh-TW' ? 'zh-CN' : lang) + '.json');
    const headings = Object.entries(statusSubtypes);
    assert.equal(headings.length, 221);
    for (const [code, text] of headings) {
      const heading = lang === 'zh-TW' ? zh.ParadisoZhT.convert(text) : text;
      assert.equal(source[code].kind, 'substatus');
      assert.equal(ref.codes[code].names[lang], heading, lang + ' ' + code);
      assert.equal(picker.name(code, lang), heading, lang + ' ' + code);
    }
  }
});
