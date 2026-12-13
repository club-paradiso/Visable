const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const disk = 'visable.preparation.v1';
const tab = disk + '.tab';
function area() {
  const values = new Map();
  return {
    locked: false,
    getItem: (key) => values.get(key) ?? null,
    setItem(key, value) {
      if (this.locked) throw new Error('quota');
      values.set(key, String(value));
    },
    removeItem(key) {
      if (this.locked) throw new Error('blocked');
      values.delete(key);
    },
  };
}
function workspace(localStorage = area(), sessionStorage = area(), clone = structuredClone) {
  const files = ['preparation-store', 'preparation-evidence'];
  const context = vm.createContext({ crypto, structuredClone: clone, localStorage, sessionStorage });
  for (const file of files) vm.runInContext(fs.readFileSync('assets/js/' + file + '.js', 'utf8'), context);
  return { localStorage, sessionStorage, prep: context.VisablePrep, evidence: context.VisableEvidence };
}

test('failed local and tab transfers preserve the origin and active task', () => {
  const { prep, localStorage, sessionStorage } = workspace();
  assert.ok(prep.add('address'));
  const a = prep.get().task;
  assert.ok(prep.put(a, true));
  assert.ok(prep.add('extension', 'D-2-1'));
  const b = prep.get().task;
  const original = [localStorage.getItem(disk), sessionStorage.getItem(tab)];
  sessionStorage.locked = true;
  assert.equal(prep.put(a, false), false);
  assert.equal(prep.get().task.id, b.id);
  assert.equal(prep.put(b, true), false);
  assert.equal(prep.get().persistent, false);
  assert.deepEqual([localStorage.getItem(disk), sessionStorage.getItem(tab)], original);
  sessionStorage.locked = false;
  localStorage.locked = true;
  assert.equal(prep.put(b, true), false);
  assert.equal(prep.put(a, false), false);
  assert.equal(prep.get().task.id, b.id);
  assert.deepEqual([localStorage.getItem(disk), sessionStorage.getItem(tab)], original);
  localStorage.locked = false;
  assert.ok(prep.put(b, true));
  assert.ok(prep.put(a, false));
  const reopened = workspace(localStorage, sessionStorage).prep;
  assert.equal(reopened.get().task.id, a.id);
  assert.equal(reopened.get().persistent, false);
  assert.equal(reopened.summary().length, 2);
  reopened.select(b.id);
  assert.equal(reopened.get().persistent, true);
});

test('stale tabs cannot clear newer tasks or move a stale version over a newer one', () => {
  const { prep, localStorage, sessionStorage } = workspace();
  assert.ok(prep.add('registration', 'D-2-1'));
  const a = prep.get().task;
  assert.ok(prep.put(a, true));
  const other = workspace(localStorage).prep;
  assert.ok(other.put({ ...other.get().task, current: 'E-7-1' }));
  const changed = localStorage.getItem(disk);
  assert.equal(prep.put(a, false), false);
  assert.equal(prep.erase(), false);
  assert.equal(prep.error(), 'conflict');
  assert.equal(localStorage.getItem(disk), changed);
  assert.equal(JSON.parse(sessionStorage.getItem(tab)).tasks.length, 0);
});

test('unknown versions cannot be overwritten by a second task in the same tab', () => {
  const { prep, sessionStorage } = workspace();
  const future = JSON.stringify({ schema: 300, tasks: [] });
  sessionStorage.setItem(tab, future);
  assert.ok(prep.add('registration', 'D-2-1'));
  assert.equal(sessionStorage.getItem(tab), future);
  assert.ok(prep.error());
});

test('progress measures only applicable items and detects removed rows and edition changes', () => {
  const { prep, evidence } = workspace();
  assert.ok(prep.add('extension', 'D-2-1'));
  const original = prep.get().task;
  const info = evidence.get('extension', original.current, 'ko');
  const initial = prep.assess(original.id, info);
  assert.equal(initial.canEdit, false);
  const items = Object.fromEntries(initial.rows.map(({ r, state }) => [r.id, { ...state, checked: true }]));
  const task = { ...original, version: info.version, confirmed: true, items };
  assert.ok(prep.put(task));
  assert.ok(prep.add('registration'));
  const active = prep.get().task.id;
  const summary = prep.assess(task.id, info);
  assert.equal(summary.done, summary.count);
  assert.ok(summary.pending > 0);
  assert.equal(summary.done + summary.pending, info.requirements.length);
  assert.equal(summary.stale, false);
  for (const issue of [{ version: '2020.01' }, { requirements: info.requirements.slice(0, -1) }]) {
    const progress = prep.assess(task.id, { ...info, ...issue });
    assert.equal(progress.stale, true);
    assert.equal(progress.canEdit, false);
  }
  assert.equal(prep.get().task.id, active);
  assert.equal(prep.assess('missing', info), null);
});

test('older browsers without structuredClone keep an isolated copy of each task', () => {
  const { prep } = workspace(area(), area(), null);
  assert.equal(prep.get(), undefined);
  assert.ok(prep.add('extension', 'D-2-1'));
  const { task } = prep.get();
  task.current = 'E-7';
  assert.equal(prep.get().task.current, 'D-2-1');
});
