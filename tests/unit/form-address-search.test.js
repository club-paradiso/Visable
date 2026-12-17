'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const addr = require('../../assets/js/form-address-search.js');

test('uses the 2026 official Kakao Postcode CDN domain', () => {
  assert.equal(
    addr.SCRIPT_URL,
    'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'
  );
});

test('supports all Korean address fields and excludes overseas/non-address fields', () => {
  const supported = [
    ['F01', 'korean_address'],
    ['F01', 'new_address'],
    ['F04', 'residence_korea'],
    ['F06', 'r_addr'],
    ['F07', 'a_addr'],
    ['F07', 'g_addr'],
    ['F07', 'g_work_addr'],
    ['F08', 'new_address'],
    ['F11', 'address'],
    ['F12', 'address_korea'],
    ['F13', 'address'],
  ];
  for (const [formId, key] of supported) {
    assert.equal(addr.supports(formId, key), true, `${formId}.${key} should be supported`);
  }

  const excluded = [
    ['F01', 'home_addr'],
    ['F01', 'email'],
    ['F04', 'overseas_addr'],
    ['F12', 'address_home'],
    ['F10', 'prev_addr'],
    ['F99', 'korean_address'],
    [null, 'korean_address'],
  ];
  for (const [formId, key] of excluded) {
    assert.equal(addr.supports(formId, key), false, `${formId}.${key} should not be supported`);
  }
});

test('formatAddress formats road address, reference items, and detail address cleanly', () => {
  const sample = {
    userSelectedType: 'R',
    roadAddress: '서울특별시 강남구 테헤란로 152',
    jibunAddress: '서울특별시 강남구 역삼동 737',
    bname: '역삼동',
    buildingName: '강남파이낸스센터',
    apartment: 'N',
  };
  assert.equal(
    addr.formatAddress(sample, ''),
    '서울특별시 강남구 테헤란로 152 (역삼동)'
  );
  assert.equal(
    addr.formatAddress(sample, '  15층   1501호 '),
    '서울특별시 강남구 테헤란로 152, 15층 1501호 (역삼동)'
  );

  const apt = {
    userSelectedType: 'R',
    roadAddress: '경기도 수원시 영통구 광교로 145',
    bname: '이의동',
    buildingName: '광교아파트',
    apartment: 'Y',
  };
  assert.equal(
    addr.formatAddress(apt, '102동 1502호'),
    '경기도 수원시 영통구 광교로 145, 102동 1502호 (이의동, 광교아파트)'
  );

  const jibun = {
    userSelectedType: 'J',
    roadAddress: '서울특별시 종로구 세종대로 209',
    jibunAddress: '서울특별시 종로구 세종로 77-6',
    bname: '세종로',
    buildingName: '정부서울청사',
    apartment: 'N',
  };
  assert.equal(
    addr.formatAddress(jibun, '3층'),
    '서울특별시 종로구 세종로 77-6, 3층'
  );
});

test('all 14 i18n packs provide every required key without blanks', () => {
  const locales = ['ko', 'en', 'zh-CN', 'ja', 'vi', 'tl', 'id', 'ru', 'fr', 'es', 'ar', 'de', 'tr', 'uk'];
  for (const locale of locales) {
    assert.ok(Array.isArray(addr.COPY[locale]), `missing locale ${locale}`);
    assert.equal(addr.COPY[locale].length, addr.KEYS.length, `key count mismatch for ${locale}`);
    for (const key of addr.KEYS) {
      const value = addr.copy(locale, key);
      assert.ok(typeof value === 'string' && value.trim().length > 0, `empty copy for ${locale}.${key}`);
    }
  }
});

const engine = require('../../assets/js/form-engine.js');
const defs = require('../../data/form_definitions.json').forms;

test('each supported field uses its real schema limit; exact limit and one over', () => {
  for (const [id, keys] of Object.entries(addr.TARGET_KEYS)) {
    for (const key of keys) {
      const fd = defs[id].fields.find((field) => field.key === key);
      assert.ok(fd && Number.isInteger(fd.maxLen) && fd.maxLen > 0, id + '.' + key);
      const data = { userSelectedType: 'R', roadAddress: '제주시 문연로 6', bname: '연동', apartment: 'Y', buildingName: '테스트아파트' };
      const prefixLength = addr.formatAddress(data, 'X').length - 1;
      const detail = '1'.repeat(fd.maxLen - prefixLength);
      const exact = addr.formatAddress(data, detail);
      const over = addr.formatAddress(data, detail + '호');
      assert.equal(exact.length, fd.maxLen);
      assert.equal(addr.fitsLimit(exact, fd.maxLen), true);
      assert.equal(engine.normalizeValue(fd, exact), exact);
      assert.equal(addr.fitsLimit(over, fd.maxLen), false);
      // Documents the pre-fix failure if a caller were to bypass the guard.
      assert.notEqual(engine.normalizeValue(fd, over), over);
    }
  }
});

test('limit counts normalized detail, separator, references, and UTF-16 units', () => {
  const data = { userSelectedType: 'R', roadAddress: '도로 1', bname: '연동' };
  const normalized = addr.formatAddress(data, '  1동   2호  ');
  assert.equal(normalized, '도로 1, 1동 2호 (연동)');
  assert.ok(addr.fitsLimit(normalized, normalized.length));
  assert.ok(!addr.fitsLimit(normalized, normalized.length - 1));
  const supplementary = addr.formatAddress(data, '😀');
  assert.equal(supplementary.length, addr.formatAddress(data, 'X').length + 1);
  assert.ok(!addr.fitsLimit(supplementary, supplementary.length - 1));
  const baseOnly = addr.formatAddress({ userSelectedType: 'J', jibunAddress: '가'.repeat(61) }, '');
  assert.ok(!addr.fitsLimit(baseOnly, 60));
  assert.ok(addr.fitsLimit(normalized, undefined));
});

test('localized limit messages interpolate actual usage and target limit', () => {
  for (const locale of [...Object.keys(addr.COPY), 'zh-TW']) {
    const count = addr.copy(locale, 'lengthStatus', { used: 61, max: 60 });
    assert.match(count, /61/);
    assert.match(count, /60/);
    assert.doesNotMatch(count, /\{(?:used|max)\}/);
    assert.ok(addr.copy(locale, 'lengthError').trim());
    assert.ok(addr.copy(locale, 'printError').trim());
  }
});

test('F01 derived address points to the active editor field for PDF fit warnings', () => {
  const f = defs.F01;
  const v = engine.initialValues(f);
  v.app_type = 'sojourn_extension';
  v.korean_address = '제주시 문연로 6';
  assert.equal(engine.overlayValues(f, v).addr_korea, v.korean_address);
  assert.equal(engine.overlayToField(f, v).addr_korea, 'korean_address');
  v.app_type = 'address_change';
  v.new_address = '제주시 문연로 7';
  assert.equal(engine.overlayValues(f, v).addr_korea, v.new_address);
  assert.equal(engine.overlayToField(f, v).addr_korea, 'new_address');
});
