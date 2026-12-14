/* Public search choices over the resolved model. The resolver owns all
 * claims. Never create document rows, fee amounts or eligibility here. */
(function () {
  'use strict';
  const steps = new Set(['procedure', 'resolved', 'source-only', 'unresolved']);
  const sections = new Map([
    ['guide', '#sgAnswerTitle'],
    ['docs', '#sgDocsTitle'],
    ['fee', '#sgFeeTitle'],
    ['source', '#sgEvidence > summary'],
    ['status', '#rlist'],
  ]);
  // Values in history are local navigation, never part of a question or a form.
  const persist = (patch) => {
    try {
      history.replaceState({ ...history.state, ...patch }, '');
    } catch (_) {
      /* transient UI */
    }
  };
  function canList(step, state) {
    if (
      !steps.has(step.kind) ||
      state.history.length ||
      state.procedure ||
      state.status ||
      state.askStatus ||
      state.variant ||
      state.readingPart ||
      sections.has(state.openPart) ||
      step.unknown ||
      state.quick ||
      typeof tx !== 'function'
    )
      return false;
    const h = history.state || {};
    if (h.sgDetail || h.sgDirect || sections.has(h.sgRead)) return false;
    // Existing public ?q= bookmarks remain a direct path to their guide.
    if (!h.searchKey && !h.paradisoQuery && new URLSearchParams(location.search).has('q')) return false;
    return !!(window.VisableCivicSearch?.label && window.VisableJourneyText);
  }
  function node(parent, tag, css, text) {
    const el = document.createElement(tag);
    el.className = css || '';
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }
  const procedureIndex = {
    visa_issuance: 0,
    visa_issuance_confirmation: 1,
    status_change: 2,
    extension: 3,
    status_grant: 4,
    registration: 5,
    activities_outside_status: 6,
    workplace_change: 7,
    reentry: 8,
    part_time_work: 9,
  };
  const special = {
    residence_report: 'matchAddress',
    card_reissue: 'matchCard',
    registration_info_report: 'matchChanges',
    workplace_report: 'matchWork',
    electronic_visa: 'matchDigital',
    program_condition_change: 'matchProgram',
  };
  function labelFor(procedure, lookup) {
    if (Object.hasOwn(special, procedure)) return lookup(special[procedure]);
    const labels = lookup('procedureLabels');
    return Array.isArray(labels) && labels[procedureIndex[procedure]];
  }
  function title(model) {
    if (model.procedure === 'registration' && /^F-4(?:-|$)/.test(model.status || '')) {
      const label = window.VisableChecklistText?.(document.documentElement.lang)?.f4;
      if (label) return label;
    }
    return labelFor(model.procedure, tx) || model.procedureLabel;
  }
  // A suggested subtype or inferred code is not a confirmed match.
  function hasStatusCard(model, step) {
    return !!model.status && model.state === 'SUPPORTED' && !model.referenceOnly &&
      !model.statusInferred && !model.subtypeSuggested && !step.unknown &&
      step.kind !== 'source-only' && step.kind !== 'unresolved';
  }
  function mount(host, model, step, links, open) {
    const t = window.VisableJourneyText();
    const civic = window.VisableCivicSearch.label;
    const root = node(host, 'section', 'sr-choices');
    root.id = 'sgMatches';
    root.lang = document.documentElement.lang;
    root.dir = root.lang === 'ar' ? 'rtl' : 'ltr';
    root.setAttribute('aria-labelledby', 'sgMatchesTitle');
    const head = node(root, 'div', 'sr-head');
    const heading = node(head, 'h2', '', tx('matchResults'));
    heading.id = 'sgMatchesTitle';
    heading.tabIndex = -1;
    const select = node(head, 'select');
    select.setAttribute('aria-label', tx('matchFilter'));
    const names = {
      all: t.all,
      guide: t.guide,
      status: t.status,
      docs: tx('nextActionDocsKicker'),
      tool: t.tool,
      source: t.source,
    };
    const list = node(root, 'ul', 'sr-list');
    const rows = [];
    function row(group, key, name, tip, url) {
      const li = node(list, 'li');
      const a = node(li, url ? 'a' : 'button', 'sr-row');
      a.dataset.result = key;
      if (url) a.href = url;
      else {
        a.type = 'button';
        if (key === 'status') a.dataset.sgAction = 'legacy-card';
        else if (sections.has(key)) a.onclick = () => open(key);
      }
      const body = node(a, 'span', 'sr-text');
      node(body, 'strong', '', name);
      if (tip) node(body, 'span', 'sr-tip', tip);
      node(a, 'span', 'sr-type', names[group]);
      rows.push({ group, li, a, key });
      return a;
    }
    const no = model.state === 'NOT_APPLICABLE';
    const limited =
      step.kind === 'unresolved' ||
      model.referenceOnly ||
      model.subtypeSuggested ||
      model.statusInferred ||
      (model.state && model.state !== 'SUPPORTED');
    const sourceOnly = step.kind === 'source-only' || model.state === 'SOURCE_ONLY';
    const visa = links.portal;
    const description = no
      ? tx('matchNo')
      : limited
        ? tx('matchLimit')
        : step.inherited
          ? tx('matchBase')
          : tx('matchWhat');
    const primary = row('guide', 'guide', title(model) || t.guide, description);
    if (no || limited) primary.classList.add('sr-check');
    function evidence() {
      if (model.evidence?.length) row('source', 'source', sourceOnly ? civic('reader') : tx('matchEvidence'));
    }
    if (sourceOnly || limited) evidence();
    if (!model.referenceOnly && !no && !sourceOnly && model.entry && model.documentGroups?.length && !model.subtypeSuggested)
      row('docs', 'docs', tx('matchDocs'));
    if (model.fees && !model.referenceOnly && !no && !sourceOnly) row('guide', 'fee', tx('feeDefaultLabel'));
    if (!sourceOnly && !limited) evidence();
    if (visa) {
      const portal = row('source', 'portal', visa + ' ↗', null, 'https://www.visa.go.kr/');
      portal.rel = 'noopener noreferrer';
      portal.target = '_blank';
    }
    if (!no && !sourceOnly && !limited && !visa) {
      if (links.form && links.form.includes('?')) row('tool', 'form', civic('paperwork'), null, links.form);
      const visit = row('tool', 'visit', civic('reservation'));
      visit.dataset.action = 'open-hikorea-guide';
      if (model.status && !model.statusInferred) visit.dataset.vcode = model.status;
    }
    if (hasStatusCard(model, step)) {
      const label = ['ko', 'en'].includes(root.lang) ? links.statusLabel : t.detail;
      row('status', 'status', model.status + ' · ' + label);
    }
    const follow = row('tool', 'waymaker', 'Waymaker', null, links.ai);
    follow.dataset.sgAction = 'followup';
    const filters = Object.keys(names).filter((k) => k === 'all' || rows.some((r) => r.group === k));
    for (const key of filters) node(select, 'option', '', names[key]).value = key;
    function apply() {
      for (const r of rows) r.li.hidden = select.value !== 'all' && select.value !== r.group;
    }
    const prev = history.state || {};
    if (filters.includes(prev.sgFilter)) select.value = prev.sgFilter;
    apply();
    select.onchange = () => {
      apply();
      persist({ sgFilter: select.value, sgResult: null, sgResultY: 0 });
    };
    list.addEventListener(
      'click',
      (e) => {
        const a = e.target.closest('.sr-row');
        if (a) persist({ sgResult: a.dataset.result, sgResultY: Math.round(scrollY) });
      },
      true,
    );
    const prior = rows.find((r) => r.key === prev.sgResult && !r.li.hidden);
    if (prior)
      requestAnimationFrame(() => {
        if (!prior.a.isConnected || (history.state?.sgKey && history.state.sgKey !== prev.sgKey)) return;
        // After Forward/Reload, the hidden card header can keep focus
        // through this frame. Never take it away from a visible control.
        const active = document.activeElement;
        const hiddenCard = active?.closest('#rlist') && !active.getClientRects().length;
        if ((active !== document.body && !hiddenCard) || document.querySelector('dialog[open]')) return;
        prior.a.focus({ preventScroll: true });
        if (Number.isInteger(prev.sgResultY))
          window.scrollTo({ top: Math.max(0, prev.sgResultY), behavior: 'instant' });
      });
    const tail = host.querySelector('.sg-disclaimer');
    if (tail) tail.before(root);
  }
  function open(state, key) {
    if (!sections.has(key)) return;
    state.openPart = state.readingPart = key;
    if (!state.entryKey) return;
    try {
      const next = { ...history.state, sgRead: key };
      for (const k of ['sgKey', 'sgResult', 'sgResultY', 'sgFilter']) delete next[k];
      history.pushState(next, '');
    } catch (_) {
      /* same-page return is still available */
    }
  }
  function reader(host, state, model, step, rebuild) {
    const part = state.readingPart || history.state?.sgRead;
    if (!sections.has(part)) return;
    const back = document.createElement('button');
    back.type = 'button';
    back.className = 'sg-link sg-return sr-return';
    back.textContent = tx('matchResults');
    back.lang = document.documentElement.lang;
    back.onclick = () => {
      if (history.state?.sgRead && history.length > 1) history.back();
      else {
        state.openPart = state.readingPart = null;
        rebuild();
      }
    };
    host.querySelector('.sg-interp')?.prepend(back);
    if (part === 'status') return;
    const target = host.querySelector(sections.get(part)) || host.querySelector('#sgAnswerTitle');
    if (!target) return;
    const section = target.closest('section') || target;
    if (part !== 'guide' && target.id !== 'sgAnswerTitle') {
      const context = document.createElement('div');
      context.className = 'sr-context';
      context.lang = document.documentElement.lang;
      context.dir = context.lang === 'ar' ? 'rtl' : 'ltr';
      const jump = node(context, 'button', 'sg-link sg-return sr-jump', tx('matchResults'));
      jump.type = 'button';
      jump.onclick = back.onclick;
      const info = node(context, 'span', 'sr-ref');
      info.id = 'sgSectionContext';
      if (model.status && !model.statusInferred) node(info, 'bdi', '', model.status);
      node(info, 'span', '', title(model));
      if (model.referenceOnly) node(info, 'span', 'sr-scope', tx('scopeReference'));
      else if (step.inherited) node(info, 'span', 'sr-scope', tx('matchBase'));
      else if (model.statusInferred || (model.state && model.state !== 'SUPPORTED'))
        node(info, 'span', 'sr-scope', tx('matchLimit'));
      section.prepend(context);
      target.setAttribute('aria-describedby', info.id);
    }
    if (!state.openPart) return;
    if (part === 'source') {
      const evidence = host.querySelector('#sgEvidence');
      if (evidence) evidence.open = true;
    }
    if (target.tagName !== 'SUMMARY') target.tabIndex = -1;
    requestAnimationFrame(() => {
      if (!target.isConnected) return;
      // The wide layout reparents the existing guide and sidebar blocks.
      // Finish that move before reading their geometry or focusing a child.
      window.VisableThemeLayout?.apply();
      state.openPart = null;
      target.focus({ preventScroll: true });
      if (part === 'guide' || target.id === 'sgAnswerTitle') {
        window.scrollTo({ top: 0, behavior: 'instant' });
        return;
      }
      if (window.VisableCivicSearch.alignReading) window.VisableCivicSearch.alignReading(section);
      else section.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
  }
  window.VisableSearchChoices = Object.freeze({ canList, hasStatusCard, mount, open, reader, title, labelFor });
})();
