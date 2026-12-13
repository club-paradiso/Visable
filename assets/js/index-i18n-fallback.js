/*
 * Supplement to tx() for exact Korean labels on older job, fee, document
 * and form surfaces. The eleven optional dictionaries live separately so
 * Korean, English and both Chinese variants need none of their text.
 * Never translate arbitrary text or unverified official terminology.
 */
(function (global) {
  'use strict';
  const locales = new Set(['ja', 'vi', 'tl', 'id', 'ru', 'fr', 'es', 'ar', 'de', 'tr', 'uk']);
  const DICT = Object.create(null);
  const reads = new Map();
  const translated = new WeakMap();
  let active = null;
  let observer;
  let revision = 0;

  // Start in parallel with the UI pack. Reads cache data only. The language
  // controller owns activation, even when two requests resolve out of order.
  function prepare(code) {
    if (!locales.has(code)) return Promise.resolve(true);
    if (!reads.has(code)) {
      const url = './data/i18n/index-extra/' + code + '.json';
      const read = global.Visable.data
        .fetchJsonWithTimeout(url, 10000)
        .then((dict) => {
          if (!dict || typeof dict !== 'object' || Array.isArray(dict)) return false;
          const entries = Object.entries(dict);
          if (
            !entries.length ||
            !entries.every(([key, value]) => /[가-힣]/.test(key) && typeof value === 'string' && value.trim())
          )
            return false;
          DICT[code] = Object.assign(Object.create(null), dict);
          return true;
        })
        .catch(() => false);
      reads.set(code, read);
    }
    return reads.get(code);
  }

  const ignore =
    'script,style,textarea,input,noscript,code,option,[contenteditable],[translate="no"],#languageMenu,' +
    '#languageBtn,#cityMenu,[lang="en"],[data-i18n-keep]';
  function processText(node) {
    const text = node.nodeValue;
    const previous = translated.get(node);
    // Restore only what we still own. Never roll back a more recent edit or
    // the application's own updated translation of a surviving text node.
    const source = previous && text === previous.value ? previous.source : text;
    if (!source || !/[가-힣]/.test(source) || !node.parentElement || node.parentElement.closest(ignore))
      return;
    const value = DICT[active]?.[source.trim()] || source;
    if (value === source) translated.delete(node);
    else translated.set(node, { source, value });
    if (text !== value) node.nodeValue = value;
  }

  function walk(root) {
    if (!root) return;
    if (root.nodeType === Node.TEXT_NODE) {
      processText(root);
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(ignore)) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) processText(walker.currentNode);
  }

  function activate(code) {
    if (active === code) return;
    observer?.disconnect();
    active = code;
    walk(document.body);
    if (!active || !global.MutationObserver) return;
    if (!observer) {
      observer = new MutationObserver((records) => {
        for (const m of records) {
          if (m.type === 'characterData') processText(m.target);
          else m.addedNodes.forEach(walk);
        }
      });
    }
    observer.observe(document.body, { subtree: true, childList: true, characterData: true });
  }

  function setLang(code) {
    const turn = ++revision;
    if (!locales.has(code)) {
      activate(null);
      return Promise.resolve(true);
    }
    if (DICT[code]) {
      activate(code);
      return Promise.resolve(true);
    }
    activate(null);
    const request = prepare(code);
    return request.then((ok) => {
      if (!ok && reads.get(code) === request) reads.delete(code); // allow a fresh selection to retry
      if (ok && turn === revision) activate(code);
      return ok;
    });
  }

  global.ParadisoIndexFallback = { setLang, prepare, DICT };
})(typeof window !== 'undefined' ? window : this);
