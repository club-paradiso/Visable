import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import terms from '../../assets/js/checklist-terms.js';

const read = (name) => JSON.parse(readFileSync(new URL('../../' + name, import.meta.url), 'utf8'));
const lines = ['extension', 'registration', 'change'].flatMap((procedure) =>
  read(`data/immigration-checklists/${procedure}-202609.json`).items.map((item) => item.required_text),
);
const master = new Map(read('doc_master.json').map((record) => [record.id, record.ko_name]));

test('every reading link is anchored to a published checklist line and existing document master name', () => {
  const seen = new Set();
  for (const [label, ...links] of terms.entries) {
    const key = label.replace(/\s+/g, '');
    assert.ok(key && !seen.has(key), label);
    seen.add(key);
    assert.ok(
      lines.some((line) => line.includes(label)),
      label,
    );
    assert.doesNotMatch(label, /면제|생략|불요|제외|불필요|않(?:음|은)|불가/);
    assert.ok(links.length > 0 && links.length === new Set(links).size, label);
    for (const id of links) {
      assert.ok(master.has(id), id);
      assert.doesNotMatch(id, /form|passport|doc_id$|fee/);
    }
    assert.deepEqual(terms.related(label), links, label);
    assert.deepEqual(terms.related(key), links, label);
    assert.deepEqual(terms.related(label + ' 면제'), [], label);
    assert.deepEqual(terms.related('제외 ' + label), [], label);
  }
  assert.ok(seen.size >= 107);
});

test('full words, punctuation and choices are retained. A different line receives no guess', () => {
  const label = '학위 원본·사본 또는 경력';
  const list = terms.related(label);
  assert.deepEqual(list, ['doc_degree', 'doc_career']);
  list.pop();
  assert.equal(terms.related(label).length, 2);
  for (const word of [
    '학위 원본 사본 또는 경력',
    '학위 원본·사본 및 경력',
    '학위',
    '신분증',
    '최종학력',
    '건강진단서',
    null,
  ]) {
    assert.deepEqual(terms.related(word), []);
  }
});
