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

test('the v1 task array remains readable alongside optional guides, without duplicating any row', () => {
  const { prep, localStorage, sessionStorage } = workspace();
  prep.add('registration', 'D-2-1');
  prep.put(prep.get().task, true);
  const old = JSON.parse(localStorage.getItem(disk)).tasks;
  assert.equal(prep.add('naturalization', 'D-2'), false);
  assert.equal(prep.add('card_reissue', '', 'E-7-1'), false);
  assert.equal(prep.add('other'), false);
  assert.ok(prep.add('card_reissue'));
  assert.ok(prep.put(prep.get().task, true));
  const stored = JSON.parse(localStorage.getItem(disk));
  assert.deepEqual(stored.tasks, old);
  assert.equal(stored.guides.length, 1);
  assert.equal(stored.guides[0].procedure, 'card_reissue');
  assert.ok(prep.add('status_change', 'D-2-2', 'E-7-1'));
  assert.ok(prep.add('naturalization'));
  const fresh = workspace(localStorage, sessionStorage).prep;
  assert.deepEqual(
    Array.from(fresh.summary(), (t) => t.procedure).sort(),
    ['registration', 'card_reissue', 'status_change', 'naturalization'].sort(),
  );
  assert.equal(fresh.calendarTasks().length, 4);
  assert.equal(new Set(fresh.calendarTasks().map((t) => t.id)).size, 4);
  assert.ok(fresh.erase());
  assert.equal(localStorage.getItem(disk), null);
  assert.equal(sessionStorage.getItem(tab), null);
});

test('corrupt or duplicated guide rows cannot bypass task validation or replace an older copy', () => {
  const { prep, localStorage } = workspace();
  assert.ok(prep.add('registration', 'D-2-1'));
  const task = prep.get().task;
  for (const extra of [
    { ...task, procedure: 'card_reissue', current: '', raw: 'personal' },
    { ...task, procedure: 'registration' },
    { ...task, procedure: 'status_change' },
  ]) {
    const snapshot = JSON.stringify({ schema: 1, tasks: [task], guides: [extra] });
    localStorage.setItem(disk, snapshot);
    const fresh = workspace(localStorage).prep;
    assert.equal(fresh.summary().length, 0);
    assert.ok(fresh.error());
    assert.equal(fresh.put(task, true), false);
    assert.equal(localStorage.getItem(disk), snapshot);
  }
});
