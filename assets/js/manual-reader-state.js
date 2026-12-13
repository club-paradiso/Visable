/* An edition and a chapter are not sufficient to identify a checklist.
   Also bind the item order to the text the reader actually checked. */
(function (root) {
  'use strict';
  const prefix = 'visable:manual-reader:';
  const check = prefix+'marks-v2:';
  function raw(area, key) {
    try { return root[area].getItem(key); } catch { return undefined; }
  }
  function parse(value) {
    try { return JSON.parse(value); } catch { return null; }
  }
  const get = (area, key) => parse(raw(area, key));
  function save(area, key, value) {
    try {
      if (value == null) root[area].removeItem(key);
      else root[area].setItem(key, JSON.stringify(value));
      return true;
    } catch { return false; }
  }
  function fingerprint(labels) {
    let value = 2166136261;
    const str = JSON.stringify(labels.map(text => text.replace(/\s+/g,' ').trim()));
    for (let i=0;i<str.length;i++) value = Math.imul(value ^ str.charCodeAt(i), 16777619);
    return (value >>> 0).toString(36);
  }
  function checklist(base, edition, labels) {
    const key = check + [edition,base,fingerprint(labels)].join(':');
    const valid = list => Array.isArray(list) && list.length <= labels.length && new Set(list).size === list.length &&
        list.every(n => Number.isInteger(n) && n >= 0 && n < labels.length);
    const legacy = get('localStorage',prefix+'ck:'+base);
    const source = raw('localStorage',key);
    const saved = parse(source);
    const recent = get('sessionStorage',key);
    let local = valid(saved) && saved.length>0;
    let shadow = valid(saved) ? source : null;
    const initial = local ? saved : valid(recent) ? recent : [];
    const dirty = () => raw('localStorage',key) !== shadow;
    function update(indices,keep=local) {
      if (!valid(indices)) return false;
      const value = indices.length ? indices : null;
      if (local || keep) {
        // Do not overwrite another tab's edits or malformed data.
        if (dirty() || !save('localStorage',key,keep ? value : null)) return false;
        local = !!(keep && value);
        shadow = local ? JSON.stringify(value) : null;
      }
      return save('sessionStorage',key,local ? null : value) || local;
    }
    return { initial, previous:Array.isArray(legacy) && legacy.length > 0, update, get device(){ return local; } };
  }
  function clearChecks() {
    let ok = true;
    for(const area of ['localStorage','sessionStorage']) {
      try {
        const store = root[area];
        const keys = Array.from({length:store.length},(_,i)=>store.key(i));
        for(const key of keys) if (key && (key.startsWith(check) || key.startsWith(prefix+'ck:'))) {
          if (!save(area,key,null)) ok = false;
        }
      } catch { ok = false; }
    }
    return ok;
  }
  // The free-text manual search is held only in the active page.
  const task = () => get('sessionStorage',prefix+'task-v2') ?? get('localStorage',prefix+'task');
  const choose = value => save('sessionStorage',prefix+'task-v2',value || '');
  root.VisableManualState = Object.freeze({checklist,clearChecks,task,choose});
})(typeof window === 'undefined' ? globalThis : window);
