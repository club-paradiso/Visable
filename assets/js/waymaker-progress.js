// A Waymaker check marks a line in one specific packet, not eligibility or an
// application. Keep only opaque item/revision fingerprints. This file never
// fetches, writes to the task store or sends data to chat.
((root) => {
  'use strict';
  const prefix = 'paradiso_waymaker_checklist_v2:';
  const oldPrefix = 'paradiso_waymaker_checklist_v1:';
  const fingerprint = root.VisableChecklistProgress?.fingerprint;
  if (!fingerprint) return;
  const validCode = /^(?:[A-Z]-\d{1,2}(?:-[A-Z0-9]{1,8})?|K-STAR|REGION-S|YOUTH-STAY)$/;
  const validProcedure =
    /^(?:extension|registration|statusChange|activitiesOutsideStatus|workplaceChange|reentry|statusGrant|visaIssuance)$/;
  const keyFor = (code, proc) => (validCode.test(code) && validProcedure.test(proc) ? code + ':' + proc : '');
  const hash = (value) => fingerprint(JSON.stringify(value));
  const isHash = (value) => typeof value === 'string' && /^[0-9a-f]{16}$/.test(value);
  const isSet = (values) => Array.isArray(values) && values.length <= 256 && values.every(isHash);
  function read(place, key) {
    try {
      return root[place].getItem(key);
    } catch {
      return undefined;
    }
  }
  // Avoid replacing another tab's more recent selection, including deletions.
  function write(place, key, original, next) {
    if (original === undefined || read(place, key) !== original) return false;
    try {
      if (next === null) root[place].removeItem(key);
      else root[place].setItem(key, next);
      return read(place, key) === next;
    } catch {
      return false;
    }
  }
  function parse(raw) {
    if (!raw || raw.length > 15000) return null;
    try {
      const v = JSON.parse(raw);
      return v?.v === 2 &&
        isHash(v.revision) &&
        isSet(v.checks) &&
        isSet(v.matches) &&
        v.matches.length <= v.checks.length
        ? v
        : null;
    } catch {
      return null;
    }
  }
  const session = 'sessionStorage',
    device = 'localStorage';
  function canonical(code, proc) {
    if (!root.VisableEvidence || !['extension', 'registration'].includes(proc)) return;
    const info = root.VisableEvidence.get(proc, code, 'ko');
    if (!info?.supported || info.version !== '2026-11-02') return;
    const source = info.sources.find((s) => s.id === 'stay_manual_2026_11_02_pdf' && s.scope === code);
    if (source?.pages?.length) return { info, source };
  }
  const compare = (code, proc, info, r) => hash([code, proc, info.version, r.id, r.revision, r.labelKo]);
  // Require identical source, scope, label and disposition. Never split a
  // compound name, strip alternatives/conditions or transfer a generic form.
  function comparable(code, proc, base, item) {
    if (
      !base ||
      !item.sourceBacked ||
      (item.group !== 'common' && item.group !== 'required') ||
      item.conditionKo ||
      item.noteKo ||
      item.sourceRefs.length !== 1 ||
      item.name === '신청서'
    )
      return;
    const { info, source } = base;
    const ref = item.sourceRefs[0];
    const range = /^pp?\.\s*(\d{1,3})(?:[-–](\d{1,3}))?$/.exec(ref.pageRange);
    if (!range) return;
    const start = Number(range[1]),
      end = Number(range[2] || range[1]);
    if (end < start || end - start >= source.pages.length) return;
    for (let p = start; p <= end; p++) if (!source.pages.includes(p)) return;
    if (
      ref.sourceNameKo !== '외국인체류 안내매뉴얼' ||
      ref.evidenceLevel !== 'source_confirmed' ||
      ref.versionDate !== '2026.11' ||
      ref.sourceFamily !== 'manual'
    )
      return;
    const same = info.requirements.filter(
      (r) => r.kind === 'required' && !r.condition && r.sourceId === source.id && r.labelKo === item.name,
    );
    if (same.length === 1) return compare(code, proc, info, same[0]);
  }
  function matches(task, rows) {
    const { current: code, procedure: proc } = task,
      key = keyFor(code, proc);
    if (!task.confirmed || !key) return [];
    const record = parse(read(session, prefix + key) ?? read(device, prefix + key));
    const base = record?.matches.length && canonical(code, proc);
    if (!base || base.info.version !== task.version) return [];
    return rows.filter(
      ({ r, state }) =>
        !state.checked &&
        state.applies === 'yes' &&
        r.kind === 'required' &&
        record.matches.includes(compare(code, proc, base.info, r)),
    );
  }
  function open(packet, proc, items) {
    const code = packet.statusCode,
      id = keyFor(code, proc);
    if (!id || !items.length || items.length > 256) return;
    const key = prefix + id,
      oldKey = oldPrefix + id;
    const base = packet.documents.sourceBacked === true && canonical(code, proc);
    const lines = items.map((item) => ({
      id: item.id,
      stamp: hash([item.group, item.name, item.conditionKo, item.noteKo, item.sourceBacked, item.sourceRefs]),
      match: comparable(code, proc, base, item),
    }));
    const revision = hash([code, proc, packet.version, lines.map((x) => x.stamp)]);
    let tab = read(session, key),
      disk = read(device, key),
      old = read(device, oldKey);
    let inMemory = tab === undefined;
    let current = parse(tab ?? disk);
    const previous = current?.revision === revision ? current.checks : [];
    const checks = Object.fromEntries(
      lines.filter((x) => previous.includes(x.stamp)).map((x) => [x.id, true]),
    );
    function data() {
      const checked = lines.filter((x) => checks[x.id] === true);
      return JSON.stringify({
        v: 2,
        revision,
        checks: checked.map((x) => x.stamp),
        matches: checked.map((x) => x.match).filter(Boolean),
      });
    }
    function update() {
      const next = !disk && !Object.keys(checks).length ? null : data();
      if (!write(session, key, tab, next)) inMemory = true;
      else {
        tab = next;
        inMemory = false;
      }
    }
    function save() {
      const next = data();
      if (!write(device, key, disk, next)) return false;
      disk = next;
      if (tab && write(session, key, tab, null)) tab = null;
      return true;
    }
    // Only a user-initiated, confirmed removal may touch an existing device
    // snapshot. A legacy snapshot cannot establish a valid revision.
    function remove() {
      if (read(session, key) !== tab || read(device, key) !== disk || read(device, oldKey) !== old)
        return false;
      if (tab && !write(session, key, tab, null)) return false;
      tab = null;
      if (disk && !write(device, key, disk, null)) return false;
      disk = null;
      if (old && !write(device, oldKey, old, null)) return false;
      old = null;
      return true;
    }
    function earlier() {
      if (!old || old.length > 60000) return [];
      try {
        const marks = JSON.parse(old);
        return lines.filter((x) => marks?.[x.id] === true && !checks[x.id]).map((x) => x.id);
      } catch {
        return [];
      }
    }
    function state() {
      const saved = parse(disk);
      return {
        inMemory,
        stored: !!disk || !!old || !!tab,
        earlier: earlier(),
        stale: !!disk && saved?.revision !== revision,
        changed: !!tab && parse(tab)?.revision !== revision,
        saved: !!disk && data() === disk,
        writable: disk !== undefined,
      };
    }
    return { checks, update, save, remove, state };
  }
  root.VisablePacketProgress = Object.freeze({ open, matches });
})(window);
