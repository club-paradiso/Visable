/* A personal record can outlive a status classification. Read old selections
   verbatim. The optional finder and the native field have identical scope.
   Neither the filter text nor the selected code goes into browser history. */
(function (global) {
  'use strict';
  const source = global.PrepStatusCodes;
  if (!source?.codes || !source?.copy) return;
  const { codes, copy } = source;
  const plain = (s) =>
    s
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s·\u2010-\u2015-]/g, '');
  const isolate = (s) => '\u2066' + s + '\u2069';
  const row = (code) => (Object.prototype.hasOwnProperty.call(codes, code) ? codes[code] : null);
  function scope(code) {
    const record = row(code);
    if (!record) return null;
    const parent = row(record.parent);
    return parent?.lifecycle ? parent : record;
  }
  function review(code, lang) {
    return global.VisableStatusLabels?.review?.(code,lang,row(code)?.names.ko);
  }
  function allowed(code, role) {
    const record = scope(code);
    if (!record) return false;
    if (role === 'code') return true; // Manually recorded history.
    if (role === 'target') return !record.lifecycle && !review(code)?.older;
    return role === 'current' && record.lifecycle !== 'abolished';
  }
  function usable(code, role) {
    return !code || (allowed(code, role) && scope(code).lifecycle !== 'unverified' && !review(code)?.older);
  }
  function caution(code, lang) {
    const r = scope(code);
    if (!r?.lifecycle) return review(code,lang)?.message || '';
    const t = copy[lang] || copy.en;
    const warning =
      r.lifecycle === 'legacy_holders_only' && r.date
        ? code === 'D-3-1'
          ? t.scopeRegistered
          : t.scopeExisting
        : r.lifecycle === 'abolished' && r.date && r.next
          ? t.scopeRetired
          : t.scopeUnchecked;
    return warning.replace('{date}', () => isolate(r.date)).replace('{next}', () => isolate(r.next));
  }
  function name(code, lang) {
    const names = row(code)?.names;
    const label = names?.[lang] || global.VisableStatusLabels?.get(code, lang) || names?.en || names?.ko || '';
    return global.VisableStatusLabels?.display?.(code, lang, label) || label;
  }
  // Checklists need only the public directory. They neither load the
  // personal store nor read a current status to select a scenario.
  global.VisableStatusDirectory = Object.freeze({ name, caution, names:code => row(code)?.names });

  const store = global.VisablePrep;
  if (!store || !store.codes.every((code) => source.codes[code]?.names?.ko)) return;
  const families = store.codes.filter((code) => !codes[code].parent);
  const children = new Map(families.map((parent) => [parent, []]));
  for (const code of store.codes) if (codes[code].parent) children.get(codes[code].parent).push(code);
  const all = families.flatMap((code) => [code, ...children.get(code)]);

  function options(role, previous, lang) {
    const t = copy[lang] || copy.en;
    return all
      .filter((code) => allowed(code, role) || code === previous)
      .map((code) => {
        const note = scope(code).lifecycle === 'unverified' || review(code,lang)?.separate ? ' · ' + t.refReview : '';
        return [code, code + ' · ' + name(code, lang) + note];
      });
  }

  function el(parent, tag, label = '', cls = '') {
    const item = document.createElement(tag);
    if (label) item.textContent = label;
    if (cls) item.className = cls;
    parent.append(item);
    return item;
  }
  function button(parent, label, action, cls = '') {
    const item = el(parent, 'button', label, cls);
    item.type = 'button';
    item.onclick = action;
    return item;
  }
  // Keep a standard select on every device. The companion reader groups by
  // activity and opens a short list of subtypes only after a family is chosen.
  function attach(select, role, lang) {
    const t = copy[lang] || copy.en;
    const label = select.parentElement;
    const field = document.createElement('div');
    field.className = 'prep-code-field';
    label.replaceWith(field);
    const heading = el(field, 'div', '', 'prep-code-title');
    heading.append(label);
    label.htmlFor = select.id;
    field.append(select);
    const finder = button(heading, t.statusFindCode, () => open(select, role, lang, finder), 'quiet');
    finder.id = select.id + '-find';
    finder.setAttribute('aria-label', t.statusFindCode + ' · ' + label.textContent);
    finder.setAttribute('aria-haspopup', 'dialog');
    const note = el(field, 'small', '', 'prep-code-note');
    note.id = select.id + '-note';
    note.setAttribute('role', 'status');
    function update() {
      // In RTL, keep the leading code visible when a long label is clipped.
      select.dir = row(select.value) ? 'ltr' : 'auto';
      note.textContent = caution(select.value, lang);
      note.hidden = !note.textContent;
      if (note.hidden) select.removeAttribute('aria-describedby');
      else select.setAttribute('aria-describedby', note.id);
    }
    select.addEventListener('change', update);
    update();
  }

  function open(select, role, lang, finder) {
    if (document.getElementById('prep-code-finder')) return;
    const t = copy[lang] || copy.en;
    const list = all.filter((code) => allowed(code, role));
    const names = new Map(
      list.map((code) => [code, [name(code, lang), ...Object.values(codes[code].names), t.examples[code] || ''].map(plain)]),
    );
    const native = typeof document.createElement('dialog').showModal === 'function';
    const panel = el(
      native ? document.body : finder.closest('.prep-code-field'),
      native ? 'dialog' : 'section',
      '',
      'prep-code-finder',
    );
    panel.id = 'prep-code-finder';
    panel.setAttribute('aria-labelledby', 'prep-code-heading');
    if (!native) panel.setAttribute('role', 'dialog');
    const top = el(panel, 'div', '', 'prep-code-title');
    const title = el(top, 'h2', select.getAttribute('aria-label'));
    title.id = 'prep-code-heading';
    title.tabIndex = -1;
    // On touch screens give the activity examples the full viewport until
    // someone taps Search. Physical keyboard users can type immediately.
    const touch = global.matchMedia?.('(pointer: coarse)').matches;
    if (touch) title.setAttribute('autofocus', '');
    button(top, t.closeModal, () => finish());
    const search = el(panel, 'label', t.statusFindByName, 'prep-code-query');
    const input = el(search, 'input');
    input.type = 'search';
    input.autocomplete = 'off';
    input.dir = 'auto';
    input.spellcheck = false;
    input.maxLength = 80;
    input.setAttribute('aria-controls', 'prep-code-options');
    const actions = el(panel, 'div', '', 'prep-code-title');
    const reset = button(
      actions,
      t.statusAllFamilies,
      () => {
        const last = group;
        group = '';
        if (!last) input.value = '';
        render();
        (results.querySelector('[data-family="' + last + '"]') || input).focus();
      },
      'quiet',
    );
    const status = el(actions, 'span');
    status.setAttribute('role', 'status');
    const results = el(panel, 'div', '', 'prep-code-options');
    results.id = 'prep-code-options';
    let group = '',
      pushed = false,
      closed = false;
    const pop = () => finish('', true);
    const leave = () => finish('', true, true);
    function finish(code = '', back = false, leaving = false) {
      if (closed) return;
      closed = true;
      global.removeEventListener('popstate', pop);
      global.removeEventListener('pagehide', leave);
      input.value = '';
      if (native && panel.open) panel.close();
      panel.remove();
      if (!back && pushed && history.state?.prepCodeFinder) history.back();
      if (leaving) return;
      if (!code) {
        finder.focus({ preventScroll: true });
        return;
      }
      if (!allowed(code, role)) return;
      const previous = select.value;
      select.value = code;
      if (select.value !== code) {
        select.value = previous;
        return;
      }
      select.focus({ preventScroll: true });
      if (previous !== code) select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function show(code) {
      const types = children.get(code)?.filter((c) => allowed(c, role)) || [];
      const expand = types.length > 0 && !group;
      const item = button(
        results,
        '',
        () => {
          if (!expand) {
            finish(code);
            return;
          }
          group = code;
          render();
          results.querySelector('button')?.focus();
        },
        'prep-code-result',
      );
      item.dataset[expand ? 'family' : 'choice'] = code;
      const label = el(item, 'strong');
      el(label, 'bdi', code).dir = 'ltr';
      const title = el(label, 'span', name(code, lang));
      title.lang = codes[code].names[lang] || global.VisableStatusLabels?.get(code, lang)
        ? lang
        : codes[code].names.en ? 'en' : 'ko';
      title.dir = 'auto';
      if (expand)
        el(item, 'small', t.statusTypeCount.replace('{n}', String(types.length)), 'prep-code-count');
      if (!group && t.examples[code]) el(item, 'small', t.example + ' · ' + t.examples[code]);
      if (group === code) el(item, 'span', t.statusChooseFamily.replace('{code}', isolate(code)));
      const note = caution(code, lang);
      if (note) el(item, 'small', note, 'prep-code-note');
    }
    function render() {
      const query = plain(input.value);
      let hits;
      if (group) hits = [group, ...children.get(group).filter((c) => allowed(c, role))];
      else if (!query) hits = families.filter((c) => allowed(c, role));
      else {
        const matches = list.filter(
          (code) => plain(code).startsWith(query) || names.get(code).some((term) => term.includes(query)),
        );
        const exact = matches.find((code) => plain(code) === query);
        hits = exact ? [exact, ...matches.filter((c) => c !== exact && codes[c].parent !== exact)] : matches;
      }
      results.replaceChildren();
      reset.hidden = !(group || query);
      status.textContent = hits.length
        ? t.resultCount.replace('{count}', String(hits.length))
        : t.resultEmptyTitle;
      hits.forEach(show);
      if (!hits.length) {
        el(results, 'p', global.PrepScope.copy(lang).hint);
        el(results, 'a', '1345').href = 'tel:1345';
      }
      results.scrollTop = 0;
    }
    input.oninput = () => {
      group = '';
      render();
    };
    panel.onkeydown = (event) => {
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        finish();
      }
      if (event.key === 'Enter' && event.target === input) event.preventDefault();
    };
    panel.addEventListener('cancel', (event) => {
      event.preventDefault();
      finish();
    });
    panel.addEventListener('close', () => finish());
    render();
    if (native) panel.showModal();
    try {
      history.pushState({ ...history.state, prepCodeFinder: true }, '');
      pushed = true;
    } catch {
      /* Close and Escape work even when history writes are disabled. */
    }
    global.addEventListener('popstate', pop);
    global.addEventListener('pagehide', leave);
    (touch ? title : input).focus();
  }
  global.PrepCodePicker = Object.freeze({ options, attach, allowed, usable, caution, name });
})(window);
