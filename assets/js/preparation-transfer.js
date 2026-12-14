/* A same-tab transfer of public catalogue choices. No dates, free text,
   answers, IDs for people or application numbers. A bookmark may still
   point to a published procedure, status chapter or checklist scenario. */
(() => {
  'use strict';
  const key = 'visable.preparation.once.v1';
  const fields = new WeakMap();
  const routes = new Map([
    [
      'prepare.html',
      ['extension', 'registration', 'address', 'card_reissue', 'status_change', 'naturalization'],
    ],
    ['immigration-checklists.html', ['extension', 'registration', 'change']],
    ['e7-guide.html', ['e7-guide']],
  ]);
  const focus = new Set(['#schedule', '#checklist', '#conditions', '#documents', '#sources']);
  const language = (value) =>
    /^(ko|en|zh-CN|zh-TW|ja|vi|id|tl|ru|fr|es|ar|de|tr|uk)$/.test(value) ? value : '';
  function route(url) {
    if (url.origin !== location.origin) return '';
    for (const name of routes.keys()) if (url.pathname === new URL(name, location.href).pathname) return name;
    return '';
  }
  function code(s) {
    return (
      typeof s === 'string' &&
      /^[A-H]-\d{1,2}(-[0-9A-Z]{1,6})?$/.test(s) &&
      (!window.VisablePrep || window.VisablePrep.code(s))
    );
  }
  function extract(to, params) {
    const procedure = params.get('procedure');
    if (!routes.get(to)?.includes(procedure)) return null;
    const values = { procedure };
    if (to === 'e7-guide.html') {
      const reference=params.get('reference');
      if (typeof reference !== 'string' || !/^[a-f0-9]{16}$/.test(reference)) return null;
      return { procedure, reference };
    }
    if (to === 'prepare.html') {
      if (params.get('from') === 'search') values.from = 'search';
      if (procedure === 'card_reissue' || procedure === 'naturalization') return values;
      for (const name of ['current', 'target']) if (code(params.get(name))) values[name] = params.get(name);
      if (!values.current && params.get('status') === 'unknown') values.status = 'unknown';
      const scenario = params.get('scenario');
      if (values.current && /^[er]-\d{4}$/.test(scenario) && scenario[0] === procedure[0])
        values.scenario = scenario;
    } else {
      if (code(params.get('code'))) values.code = params.get('code');
      const scenario = params.get('scenario');
      if (/^[erc]-\d{4}$/.test(scenario) && scenario[0] === procedure[0]) values.scenario = scenario;
    }
    return values;
  }
  function clean(url) {
    const dest = new URL(route(url), location.href);
    const lang = language(url.searchParams.get('lang')) || language(document.documentElement.lang);
    if (lang) dest.searchParams.set('lang', lang);
    if (route(url) === 'e7-guide.html') dest.hash = '#check';
    else if (focus.has(url.hash)) dest.hash = url.hash;
    return dest;
  }
  // Personalized links never carry these choices in their href, even
  // before activation. Opening in a different tab yields a blank picker.
  function bind(link) {
    const url = new URL(link.href, location.href);
    const to = route(url);
    const values = extract(to, url.searchParams);
    if (!values) return link;
    const dest = clean(url);
    link.href = dest.pathname.split('/').pop() + dest.search + dest.hash;
    fields.set(link, { to, values });
    return link;
  }
  // No saved list identifier is placed in the link, including before
  // activation. A lookup token can only locate an existing local list.
  function bindGuide(link, id) {
    const progress = window.VisableChecklistProgress;
    const to = route(new URL(link.href, location.href));
    if (to === 'e7-guide.html' && progress?.guide?.(id)) {
      fields.set(link,{to, values:{procedure:'e7-guide',reference:progress.fingerprint(id)}});
    }
    return link;
  }
  function activate(event) {
    if (event.defaultPrevented || !(event.target instanceof Element)) return;
    const link = event.target.closest('a[href]');
    if (!link || link.hasAttribute('download')) return;
    const url = new URL(link.href, location.href);
    const to = route(url);
    if (!to) return;
    const bound = fields.get(link);
    // Keep the public search result's scenario catalogue address shareable.
    // The private My Stay, pathway and guide links are bound explicitly.
    if (!bound && to === 'e7-guide.html') return;
    if (!bound && to === 'immigration-checklists.html' && !link.closest('#easyStart')) return;
    const values = bound?.to === to ? bound.values : extract(to, url.searchParams);
    if (!values) return;
    if (
      !bound &&
      !values.current &&
      !values.target &&
      !values.status &&
      !values.scenario &&
      !values.code &&
      !['status_change', 'naturalization', 'card_reissue'].includes(values.procedure)
    )
      return;
    const dest = clean(url);
    if (
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.metaKey ||
      event.button !== 0 ||
      link.target === '_blank'
    ) {
      if (!bound && event.button !== 2) {
        event.preventDefault();
        window.open(dest.href, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    event.preventDefault();
    try {
      sessionStorage.setItem(key, JSON.stringify({ to, at: Date.now(), values }));
      dest.searchParams.set('via', 'tab');
    } catch {
      // Never retry a blocked write by putting selections into the URL.
      dest.searchParams.set('via', 'missing');
    }
    location.assign(dest.href);
  }
  function receive() {
    const url = new URL(location.href);
    const to = route(url);
    const via = url.searchParams.get('via');
    if (!to || !['tab', 'missing'].includes(via)) return null;
    const dest = clean(url);
    history.replaceState(history.state, '', dest.href);
    if (via === 'tab') {
      try {
        const raw = sessionStorage.getItem(key);
        sessionStorage.removeItem(key);
        if (raw && raw.length <= 512) {
          const packet = JSON.parse(raw);
          const age = Date.now() - packet.at;
          if (
            packet.to === to &&
            Number.isFinite(packet.at) &&
            age >= 0 &&
            age < 60000 &&
            packet.values &&
            Object.getPrototypeOf(packet.values) === Object.prototype
          ) {
            const values = extract(to, new URLSearchParams(packet.values));
            if (
              values &&
              Object.keys(values).length === Object.keys(packet.values).length &&
              Object.entries(values).every(([k, v]) => v === packet.values[k])
            ) {
              const params = dest.searchParams;
              for (const [k, v] of Object.entries(values)) params.set(k, v);
              return { params, missing: false };
            }
          }
        }
      } catch {
        /* Let the user reselect. */
      }
    }
    return { params: dest.searchParams, missing: true };
  }
  let pending = receive();
  function take() {
    const received = pending;
    pending = null;
    return received;
  }
  window.addEventListener('click', activate);
  window.addEventListener('auxclick', activate);
  window.VisablePreparationTransfer = Object.freeze({ bind, bindGuide, take });
})();
