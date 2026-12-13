/* The saved reminder form lives once, in a native dialog outside the home renderer. */
(function () {
  'use strict';
  var dialog = document.getElementById('reminderDialog');
  if (!dialog) return;
  var state = null;
  var restoreFrame = 0, pendingRestore = null;
  function finish(leaving) {
    if (!state) return;
    var previous = state;
    state = null;
    // Native dialog closing restores focus itself. Finish after that browser
    // step, before the next paint, so it cannot scroll the underlying page.
    pendingRestore = function () {
      restoreFrame = 0;
      pendingRestore = null;
      if (!previous.locked) document.documentElement.classList.remove('vs-reminder-open', 'vs-reminder-gutter');
      var opener = previous.opener && previous.opener.isConnected ? previous.opener : document.querySelector('.cs-tools-core [data-cs-tool="reminders"]');
      if (opener) {
        if (!previous.suggestion) opener.setAttribute('aria-expanded', 'false');
        opener.focus({ preventScroll: true });
      }
      window.scrollTo({ left: previous.x, top: previous.y, behavior: 'instant' });
      document.documentElement.style.scrollBehavior = previous.scrollBehavior;
    };
    restoreFrame = requestAnimationFrame(pendingRestore);
    // Let shared navigation choose the final visible return target after
    // the native scroll and focus restoration above.
    dialog.dispatchEvent(new Event('visable:close'));
    // A user may dismiss the legacy link before the main module binds, or
    // while it is offline. The shared router normally consumes the fragment
    // synchronously. Never erase a newer destination or an entry on pagehide.
    if (!leaving && previous.legacy && location.hash === '#reminderSection') {
      try { history.replaceState(history.state, '', location.pathname + location.search); }
      catch (_) { /* A denied history operation must not block dismissal. */ }
    }
  }
  function open(trigger) {
    if (dialog.open) return;
    if (typeof dialog.showModal !== 'function' || typeof dialog.close !== 'function') {
      // Use the working calendar page if this browser has no modal dialog.
      // Consume a direct fragment so Back cannot re-enter a redirect loop.
      var requested = new URLSearchParams(location.search).get('lang') || document.documentElement.lang;
      var supported = /^(ko|en|zh-CN|zh-TW|vi|id|ja|tl|ru|fr|es|ar|de|tr|uk)$/.test(requested);
      var path = 'prepare.html' + (supported ? '?lang=' + requested : '') + '#stay-schedule';
      if (location.hash === '#reminderSection' || location.hash === '#prepare-reminders') location.replace(path);
      else location.assign(path);
      return;
    }
    if (pendingRestore) { cancelAnimationFrame(restoreFrame); pendingRestore(); }
    var suggestion = trigger && trigger.matches('[data-cs-sug]');
    state = {
      // A suggestion row is removed as soon as it is chosen. Return to
      // the submit button without refocusing the input and mobile keyboard.
      suggestion: suggestion,
      legacy: location.hash === '#reminderSection',
      opener: suggestion ? document.querySelector('#civicSearchForm .cs-submit') : trigger || document.activeElement,
      x: window.scrollX, y: window.scrollY,
      locked: document.documentElement.classList.contains('vs-reminder-open'),
      scrollBehavior: document.documentElement.style.scrollBehavior
    };
    document.documentElement.style.scrollBehavior = 'auto';
    window.scrollTo({ left: state.x, top: state.y, behavior: 'instant' });
    // A forced gutter on an overlay scrollbar narrows the directory and
    // changes the point saved by the browser when opening a history entry.
    var root = document.documentElement;
    if (!state.locked) root.classList.toggle('vs-reminder-gutter', window.innerWidth > root.clientWidth);
    root.classList.add('vs-reminder-open');
    dialog.showModal();
    dialog.dispatchEvent(new CustomEvent('visable:open', { detail: { opener: state.opener } }));
    if (state.opener && !state.suggestion) state.opener.setAttribute('aria-expanded', 'true');
    dialog.querySelector('[data-vs-reminder-close]').focus({ preventScroll: true });
    if (dialog.querySelector('.vs-reminder-content')) dialog.querySelector('.vs-reminder-content').scrollTop = 0;
  }
  function close() {
    if (dialog.open) dialog.close();
    finish();
  }
  dialog.querySelector('[data-vs-reminder-close]').addEventListener('click', close);
  document.addEventListener('click', function (event) {
    var trigger = event.target.closest && event.target.closest('[data-action="reveal-home-section"][data-target="reminderSection"]');
    // Let the combobox dismiss its sheet first. The normal delegated
    // reveal-home-section action opens the same dialog during bubbling.
    if (!trigger || trigger.matches('[data-cs-sug]')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open(trigger);
  }, true);
  dialog.addEventListener('cancel', function (event) { event.preventDefault(); close(); });
  dialog.addEventListener('close', function () { if (!dialog.open) finish(); });
  dialog.addEventListener('click', function (event) {
    if (event.target !== dialog) return;
    var rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
  });
  document.addEventListener('keydown', function (event) {
    if (dialog.open && event.key === 'Tab') {
      var controls = Array.from(dialog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'))
        .filter(function (el) { return !el.hidden && el.getClientRects().length > 0; });
      if (controls.length) {
        // Safari can skip buttons in its default Tab order. Keep every popup
        // control reachable and prevent focus from escaping to browser chrome.
        var current = controls.indexOf(document.activeElement);
        var next = current < 0 ? (event.shiftKey ? controls.length - 1 : 0) : (current + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
        event.preventDefault();
        controls[next].focus({ preventScroll: true });
        controls[next].scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      }
    }
    if (dialog.open && event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); close();
    }
  }, true);
  window.addEventListener('pagehide', function () {
    if (dialog.open) dialog.close();
    finish(true);
    if (pendingRestore) { cancelAnimationFrame(restoreFrame); pendingRestore(); }
  });
  function openHash() { if (location.hash === '#reminderSection') open(); }
  window.addEventListener('hashchange', openHash);
  openHash();
  window.VisableReminderDialog = { open: open, close: close };
})();
