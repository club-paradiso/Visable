// History.state receives only a position. The actual flow lives in this
// document, so reloads and unrelated pages cannot recover a search or draft.
((win) => {
  'use strict';
  function create({ root, restore }) {
    const { history, document } = win;
    const frames = new Map();
    let first = 0,
      cursor = 0,
      suspended = false;
    const active = () => history.state?.wmView === cursor;
    const stamp = (replace) => {
      try {
        const state = { ...history.state, wmView: cursor };
        if (replace) history.replaceState(state, '');
        else history.pushState(state, '');
      } catch {
        suspended = true;
      }
    };
    const enabled = () => !suspended && root.isConnected;
    function enter(page, replace = false) {
      if (!enabled()) return;
      const initial = frames.size === 0;
      if (!initial && !replace) {
        for (const key of frames.keys()) if (key > cursor) frames.delete(key);
        cursor++;
        // Keep bounded, in-memory UI history. The index is never evidence for
        // a status, nor is an old page allowed to send a new model request.
        if (cursor - first > 32) frames.delete(first++);
      }
      frames.set(cursor, { page });
      stamp(initial || replace);
    }
    function leave() {
      const frame = frames.get(cursor);
      if (!frame || frame.sheet || !enabled()) return;
      frame.top = win.scrollY;
      frame.scroller = root.closest('.wm-workspace-main')?.scrollTop || 0;
      frame.filter = root.querySelector('.wm-search')?.value;
      frame.draft = root.querySelector('.wm-ai-input')?.value;
    }
    function back() {
      if (!enabled() || !active() || !frames.has(cursor - 1)) return false;
      history.back();
      return true;
    }
    function reset() {
      frames.clear();
      first = cursor = cursor + 1;
    }
    // A document shown as a modal is one reversible view. Browser Back
    // dismisses it and restores the exact row, without repainting the list.
    root.addEventListener('click', (event) => {
      const trigger = event.target.closest?.('.wm-doc-help');
      if (!trigger || !enabled()) return;
      win.setTimeout(() => {
        const dialog = document.getElementById('documentLibrary');
        const current = frames.get(cursor);
        if (!dialog?.open || !current || current.sheet || !trigger.isConnected) return;
        enter(current.page);
        const sheet = frames.get(cursor);
        sheet.sheet = trigger;
        const close = () => {
          if (frames.get(cursor) === sheet && active()) back();
        };
        dialog.addEventListener('close', close, { once: true });
        sheet.onClose = close;
      }, 0);
    });
    win.addEventListener('popstate', (event) => {
      if (!enabled()) return;
      const target = event.state?.wmView;
      if (cursor === target || !frames.has(target)) return;
      const previous = frames.get(cursor),
        next = frames.get(target);
      leave();
      cursor = target;
      if (previous?.sheet) {
        const dialog = document.getElementById('documentLibrary');
        dialog?.removeEventListener('close', previous.onClose);
        if (dialog?.open) dialog.close();
        if (previous.page === next.page && !next.sheet) return;
      }
      if (next.sheet && next.sheet.isConnected) {
        next.sheet.click();
        document.getElementById('documentLibrary')?.addEventListener('close', next.onClose, { once: true });
        return;
      }
      restore(next.page, next.filter, next.draft);
      if (next.top !== undefined)
        win.requestAnimationFrame(() => {
          if (cursor !== target) return;
          win.scrollTo({ top: next.top, behavior: 'instant' });
          const panel = root.closest('.wm-workspace-main');
          if (panel) panel.scrollTop = next.scroller;
        });
    });
    return { enter, leave, back, reset };
  }
  win.VisableWaymakerTrail = Object.freeze({ create });
})(window);
