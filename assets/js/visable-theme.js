/* Public release: one skin. Do not read, migrate or overwrite dormant
 * skin choices. Brightness is an independent per-page setting. */
(function () {
  'use strict';
  var root = document.documentElement;
  var current = 'default';
  root.setAttribute('data-vt', current);

  /* Page id for page-scoped skin rules (visable-theme-legacy.css). */
  (function () {
    var parts = location.pathname.split('/').filter(Boolean);
    var last = parts.length ? parts[parts.length - 1] : '';
    var id = /\.html$/.test(last) ? last.replace(/\.html$/, '') : (last || 'index');
    if (id === 'index' && parts.length > 1) id = parts[parts.length - 2];
    root.setAttribute('data-vt-page', id);
  })();

  // Reference pages use the same brightness as Search, independent of
  // dormant skins. A blocked storage read keeps the default light palette.
  if (['immigration-checklists','enforcement'].includes(root.getAttribute('data-vt-page'))) {
    var system = window.matchMedia?.('(prefers-color-scheme: dark)');
    var applyBrightness = function () {
      var choice = '';
      try { choice = localStorage.getItem('paradiso:brightness'); } catch {}
      if (choice === 'dark' || (choice === 'system' && system?.matches)) root.dataset.theme='dark';
      else root.removeAttribute('data-theme');
    };
    applyBrightness();
    system?.addEventListener?.('change',applyBrightness);
    window.addEventListener('pageshow',applyBrightness);
    window.addEventListener('storage',function (e) {
      if (!e.key || e.key==='paradiso:brightness') applyBrightness();
    });
  }

  /* Knowledge Studio follows the OS colour scheme with no brightness attribute;
     expose it so the skins pick their dark face there too. */
  if (root.getAttribute('data-vt-page') === 'knowledge-studio' && window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var syncScheme = function () { if (mq.matches) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme'); };
    syncScheme();
    if (mq.addEventListener) mq.addEventListener('change', syncScheme); else if (mq.addListener) mq.addListener(syncScheme);
  }

  // Follow the selected product locale; the shared packs supply light/dark.
  function lang() {
    var loc = root.lang || 'ko';
    var pack = typeof UI_TRANSLATIONS !== 'undefined' && UI_TRANSLATIONS[loc === 'zh-TW' ? 'zh-CN' : loc];
    var ko = loc === 'ko';
    return {
      title: document.querySelector('[data-vt-open]')?.getAttribute('aria-label') || (ko ? '밝기' : 'Brightness'),
      close: pack?.civic?.close || (ko ? '닫기' : 'Close'),
      light: pack?.themeLight || (ko ? '라이트 모드' : 'Light'),
      dark: pack?.themeDark || (ko ? '다크 모드' : 'Dark')
    };
  }

  function isDark() {
    var b = document.body;
    return (b && b.getAttribute('data-theme') === 'dark') || root.getAttribute('data-theme') === 'dark';
  }

  var WORDMARK_LIGHT = 'assets/brand/logos/visable-wordmark-blue.svg';
  function syncWordmarks() {
    var imgs = document.querySelectorAll('img[src*="visable-wordmark"], img[data-vt-src]');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      var orig = img.getAttribute('data-vt-src');
      if (!orig) {
        orig = img.getAttribute('src');
        // Only the default ink wordmark is swapped; white/green variants are the page's own dark handling.
        if (!/visable-wordmark\.svg/.test(orig)) continue;
        img.setAttribute('data-vt-src', orig);
      }
      var want = current && !isDark() ? orig.replace(/assets\/brand\/visable-wordmark\.svg/, WORDMARK_LIGHT) : orig;
      if (img.getAttribute('src') !== want) img.setAttribute('src', want);
    }
  }

  function syncMeta() {
    var m = document.querySelector('meta[name="theme-color"]');
    if (!m || !current) return;
    var v = getComputedStyle(root).getPropertyValue('--vs-meta').trim();
    var bodyV = document.body ? getComputedStyle(document.body).getPropertyValue('--vs-meta').trim() : '';
    if (bodyV || v) m.setAttribute('content', bodyV || v);
  }

  /* Brightness lives on each page's own control; the panel only mirrors and
     drives it, so theme and brightness never change each other. */
  function syncBrightnessSeg() {
    var dark = isDark();
    var segs = document.querySelectorAll('.vt-seg button');
    for (var i = 0; i < segs.length; i++) {
      var want = segs[i].getAttribute('data-bright') === 'dark';
      segs[i].setAttribute('aria-pressed', want === dark ? 'true' : 'false');
    }
  }
  /* Programmatic clicks on the page's own brightness control must not be
     read as an outside click that closes the panel. */
  var internalClick = false;
  function clickInternal(el) { internalClick = true; try { el.click(); } finally { internalClick = false; } }
  function setBrightness(dark) {
    if (isDark() === dark) return;
    var direct = document.querySelector('[data-action="set-brightness"][data-brightness="' + (dark ? 'dark' : 'light') + '"]');
    if (direct) clickInternal(direct);
    if (isDark() !== dark && typeof window.toggleTheme === 'function') window.toggleTheme();
    if (isDark() !== dark) {
      var existing = document.getElementById('mainThemeBtn');
      if (existing) clickInternal(existing);
    }
    syncBrightnessSeg();
  }

  function relabel() {
    var c = lang();
    var quickTitle = document.getElementById('vtCivicTitle');
    if (quickTitle) quickTitle.textContent = c.title;
    document.querySelectorAll('.vt-pop-close').forEach(function (x) { x.setAttribute('aria-label', c.close); });
    document.querySelectorAll('.vt-bright').forEach(function (row) { labelBrightness(row, c); });
    syncBrightnessSeg();
  }

  /* Shared panel head: title + close button (44px). */
  function buildHead(c, titleId, onClose) {
    var head = document.createElement('div');
    head.className = 'vt-pop-head';
    var h = document.createElement('h2');
    h.id = titleId;
    h.textContent = c.title;
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'vt-pop-close';
    x.setAttribute('aria-label', c.close);
    x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    x.addEventListener('click', onClose);
    head.appendChild(h);
    head.appendChild(x);
    return head;
  }

  function buildBrightness(c) {
    var row = document.createElement('div');
    row.className = 'vt-bright';
    row.innerHTML = '<span class="vt-seg" role="group" aria-labelledby="vtCivicTitle">' +
      '<button type="button" data-bright="light" aria-pressed="false"></button>' +
      '<button type="button" data-bright="dark" aria-pressed="false"></button></span>';
    row.querySelectorAll('.vt-seg button').forEach(function (b) {
      b.addEventListener('click', function () { setBrightness(b.getAttribute('data-bright') === 'dark'); });
    });
    labelBrightness(row, c);
    return row;
  }
  function labelBrightness(row, c) {
    var lb = row.querySelector('[data-bright="light"]'); if (lb) lb.textContent = c.light;
    var db = row.querySelector('[data-bright="dark"]'); if (db) db.textContent = c.dark;
  }
  function mountCivicPicker(c) {
    if (!document.getElementById('civicLanding') || document.getElementById('vtCivicPop')) return;
    var opener = null;
    var scrim = document.createElement('div');
    scrim.className = 'vt-scrim';
    scrim.hidden = true;
    var pop = document.createElement('div');
    pop.id = 'vtCivicPop';
    pop.className = 'vt-pop vt-civic-pop';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-modal', 'false');
    pop.setAttribute('aria-labelledby', 'vtCivicTitle');
    pop.hidden = true;
    pop.appendChild(buildHead(c, 'vtCivicTitle', function () { close(true); }));
    pop.appendChild(buildBrightness(c));
    document.body.appendChild(scrim);
    document.body.appendChild(pop);

    function narrow() { return window.matchMedia ? window.matchMedia('(max-width: 600px)').matches : window.innerWidth <= 600; }
    function setExpanded(open) {
      document.querySelectorAll('[data-vt-open]').forEach(function (b) {
        b.setAttribute('aria-expanded', open && b === opener ? 'true' : 'false');
      });
    }
    // Popover placement is the shared anchoring (assets/js/anchored-overlay.js): under the opener, end-aligned,
    // kept inside the viewport and re-placed on scroll/resize. ≤600px the stylesheet makes it a bottom sheet.
    var stopTrack = null;
    function popover() { return !narrow(); }
    function close(focus) {
      if (pop.hidden) return;
      if (stopTrack) { stopTrack(); stopTrack = null; }
      pop.hidden = true;
      scrim.hidden = true;
      setExpanded(false);
      if (focus && opener && opener.isConnected) opener.focus();
    }
    function open(btn) {
      opener = btn;
      pop.hidden = false;
      scrim.hidden = !narrow();
      pop.setAttribute('aria-modal', narrow() ? 'true' : 'false');
      syncBrightnessSeg();
      relabel();
      if (stopTrack) stopTrack();
      stopTrack = window.VisableOverlay ? window.VisableOverlay.track(pop, opener, { when: popover }) : null;
      setExpanded(true);
      var selected = pop.querySelector('[data-bright][aria-pressed="true"]');
      if (selected) selected.focus({ preventScroll: true });
    }

    document.addEventListener('click', function (e) {
      if (internalClick) return;
      var btn = e.target.closest('[data-vt-open]');
      if (btn) {
        e.preventDefault();
        if (!pop.hidden && btn === opener) close(true);
        else open(btn);
        return;
      }
      if (!pop.hidden && !pop.contains(e.target)) close(false);
    });
    document.addEventListener('keydown', function (e) {
      if (pop.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); close(true); return; }
      // Keep keyboard focus inside the sheet while it is modal.
      if (e.key === 'Tab' && pop.getAttribute('aria-modal') === 'true') {
        var f = pop.querySelectorAll('button:not([disabled])');
        var vis = Array.prototype.filter.call(f, function (el) { return el.tabIndex !== -1; });
        if (!vis.length) return;
        var first = vis[0], last = vis[vis.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    });
    window.addEventListener('resize', function () { if (!pop.hidden) { scrim.hidden = !narrow(); pop.setAttribute('aria-modal', narrow() ? 'true' : 'false'); } });
  }

  function mount() {
    var c = lang();
    mountCivicPicker(c);
    relabel();
    syncBrightnessSeg();
    syncWordmarks();
    syncMeta();
    // Brightness toggles and late-rendered headers: keep wordmark + meta in step.
    if (window.MutationObserver) {
      var pending = false;
      var mo = new MutationObserver(function () {
        if (pending) return;
        pending = true;
        (window.requestAnimationFrame || setTimeout)(function () { pending = false; syncWordmarks(); syncMeta(); syncBrightnessSeg(); });
      });
      mo.observe(document.body, { attributes: true, attributeFilter: ['data-theme'], childList: true, subtree: true });
      mo.observe(root, { attributes: true, attributeFilter: ['data-theme', 'lang'] });
      new MutationObserver(relabel).observe(root, { attributes: true, attributeFilter: ['lang'] });
    }
  }

  window.VisableTheme = { get: function () { return current; }, set: function () { root.setAttribute('data-vt', current); }, themes: [current] };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
