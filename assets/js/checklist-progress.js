// The checklist and My Stay share one record per published scenario. Nothing
// here is evidence of submission, applicability, or an official decision.
(function (root) {
  'use strict';
  const prefix = 'visable.checklists.progress.v2.';
  const oldKey = 'visable.checklists.checked.v1';
  const procedures = { e: 'extension', r: 'registration', c: 'change' };
  const idPattern = /^[erc]-\d{4}$/;
  // E-7 pilot document rows are not scenarios in the stay manual. The
  // separate ID space keeps identical labels in different applications
  // from sharing a check. The guide validates the code against its edition.
  function guide(id) {
    if (typeof id !== 'string' || id.length > 30) return null;
    // 2842 alone cannot select the workplace procedure. Keep explicit
    // permit/report lists apart without saving any of the assessment fields.
    const workplace = /^job-2842-wc(permit|report)-(both|f|c)$/.exec(id);
    if (workplace) return { occupation:'2842', apply:'wc', kind:workplace[1], who:workplace[2] };
    const parsed = /^job-(S?[0-9]{3,5}|skilled)-(cert|extend|change|wc)-(both|f|c)$/.exec(id);
    if (!parsed || (parsed[1] === 'skilled' && parsed[2] === 'cert')) return null;
    return { occupation: parsed[1], apply: parsed[2], who: parsed[3] };
  }
  const validId = (id) => typeof id === 'string' && (idPattern.test(id) || !!guide(id));
  function matchesGuide(id, code) {
    const choice=guide(id);
    if (!choice) return true;
    if (choice.kind) return code==='E-7-1';
    return choice.occupation === 'skilled' ? code === 'E-7-4' : /^E-7-[123]$/.test(code);
  }
  const validCode = (code) =>
    typeof code === 'string' &&
    code.length <= 40 &&
    /^(?:[A-H]-\d{1,2}(?:-[0-9A-Z]{1,9})?)(?:·[A-H]-\d{1,2}(?:-[0-9A-Z]{1,9})?){0,2}$|^F-5 전체$/.test(code);
  const hashPattern = /^[0-9a-f]{16}$/;
  // Fingerprints are only for detecting content revisions. Never treat a
  // stored mark, ID or digest as a source for administrative guidance.
  function fingerprint(s) {
    let a = 2166136261,
      b = 5381;
    for (let i = 0; i < s.length; i++) {
      a = Math.imul(a ^ s.charCodeAt(i), 16777619);
      b = Math.imul(b, 33) ^ s.charCodeAt(i);
    }
    return [a, b].map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
  }
  function revision(item) {
    return fingerprint(
      JSON.stringify([
        item.id,
        item.status_code,
        item.scenario,
        item.source_line,
        item.source_section,
        item.required_text,
        item.conditional_text,
        item.note_text,
        item.application_text,
        item.review_state,
      ]),
    );
  }
  const valid = (record) =>
    record?.v === 2 &&
    validId(record.id) &&
    validCode(record.code) &&
    matchesGuide(record.id, record.code) &&
    Number.isInteger(record.total) &&
    record.total >= 1 &&
    record.total <= 256 &&
    typeof record.revision === 'string' &&
    hashPattern.test(record.revision) &&
    Array.isArray(record.marks) &&
    record.marks.length <= record.total &&
    record.marks.every((k) => typeof k === 'string' && hashPattern.test(k)) &&
    new Set(record.marks).size === record.marks.length;
  function legacy(raw, id) {
    if (raw == null) return [];
    try {
      const data = JSON.parse(raw);
      return Array.isArray(data?.[id]) ? data[id].filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
  function read(id) {
    if (!validId(id)) return { id, error: 'invalid', legacy: [] };
    let tab = null,
      device = null,
      old = null;
    try {
      tab = root.sessionStorage.getItem(prefix + id);
      device = root.localStorage.getItem(prefix + id);
      if (idPattern.test(id)) old = root.localStorage.getItem(oldKey);
    } catch {
      return { id, error: 'blocked', legacy: [] };
    }
    const state = { id, tab, device, old, legacy: legacy(old, id), persistent: device !== null };
    if (device !== null && tab !== null) return { ...state, error: 'conflict' };
    if (device === null && tab === null) return state;
    try {
      const record = JSON.parse(device ?? tab);
      if (valid(record) && record.id === id) return { ...state, record };
    } catch {
      /* Preserve unreadable records, including future versions. */
    }
    return { ...state, error: 'invalid' };
  }
  function unchanged(before, now) {
    return (
      !now.error &&
      before.id === now.id &&
      before.device === now.device &&
      before.tab === now.tab &&
      before.old === now.old
    );
  }
  function markSet(state, item, labels) {
    if (!state || state.error || state.id !== item.id) return { labels: [], review: true };
    const record = state.record;
    // Old lists used full Korean labels and do not identify a revision.
    // Offer those only for deliberate, exact, per-label import.
    if (!record) return { labels: [], review: false };
    if (
      record.revision !== revision(item) ||
      record.code !== item.status_code ||
      record.total !== labels.length
    )
      return { labels: [], review: true };
    const matches = labels.filter((s) => record.marks.includes(fingerprint(s)));
    return matches.length === record.marks.length
      ? { labels: matches, review: false }
      : { labels: [], review: true };
  }
  function has(state, item, label) {
    if (!state || state.error || state.id !== item.id || !item.required_text.includes(label)) return false;
    return state.record
      ? state.record.revision === revision(item) &&
          state.record.code === item.status_code &&
          state.record.marks.includes(fingerprint(label))
      : state.legacy.includes(label);
  }
  function save(before, item, labels, checked, persistent) {
    const record = {
      v: 2,
      id: item.id,
      code: item.status_code,
      revision: revision(item),
      total: labels.length,
      marks: labels.filter((label) => checked.has(label)).map(fingerprint),
    };
    if (!valid(record) || before.id !== item.id || before.error) return { error: 'invalid' };
    if (before.record && markSet(before, item, labels).review) return { error: 'review' };
    if (!unchanged(before, read(item.id))) return { error: 'conflict' };
    const key = prefix + item.id;
    try {
      const target = persistent ? root.localStorage : root.sessionStorage;
      const from = persistent ? root.sessionStorage : root.localStorage;
      const moving = before.record && before.persistent !== persistent;
      const value = JSON.stringify(record);
      target.setItem(key, value);
      if (target.getItem(key) !== value) return { error: 'blocked' };
      if (moving) {
        try {
          if (from.getItem(key) !== (before.device ?? before.tab)) throw Error();
          from.removeItem(key);
          if (from.getItem(key) !== null) throw Error();
        } catch {
          if (target.getItem(key) === value) target.removeItem(key);
          return { error: 'conflict' };
        }
      }
      return read(item.id);
    } catch {
      return { error: 'blocked' };
    }
  }
  // Deleting a new list and erasing its pre-upgrade copy are separate choices.
  function erase(before, onlyOld = false) {
    if (!before || before.error || !unchanged(before, read(before.id))) return { error: 'conflict' };
    try {
      if (onlyOld) {
        const data = JSON.parse(before.old);
        if (!data || Array.isArray(data) || !Array.isArray(data[before.id])) return { error: 'invalid' };
        delete data[before.id];
        if (Object.keys(data).length) root.localStorage.setItem(oldKey, JSON.stringify(data));
        else root.localStorage.removeItem(oldKey);
      } else {
        (before.persistent ? root.localStorage : root.sessionStorage).removeItem(prefix + before.id);
      }
      const state = read(before.id);
      if (onlyOld ? state.legacy.length : state.record) return { error: 'blocked' };
      return state;
    } catch {
      return { error: 'blocked' };
    }
  }
  function list() {
    const ids = new Set();
    try {
      for (const area of [root.sessionStorage, root.localStorage]) {
        for (let i = 0; i < area.length; i++) {
          const key = area.key(i);
          if (key?.startsWith(prefix) && validId(key.slice(prefix.length))) ids.add(key.slice(prefix.length));
        }
      }
    } catch {
      return [];
    }
    return [...ids]
      .sort()
      .map(read)
      .filter((s) => s.record && !s.error)
      .map(({ id, record, persistent }) => ({
        id,
        procedure: procedures[id[0]] || 'e7-guide',
        ...(guide(id) ? { guide: guide(id) } : {}),
        code: record.code,
        done: record.marks.length,
        total: record.total,
        persistent,
      }));
  }
  root.VisableChecklistProgress = Object.freeze({ read, markSet, has, save, erase, list, prefix, fingerprint, guide });
})(window);
