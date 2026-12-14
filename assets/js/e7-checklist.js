/* The pilot checklist mixes requirements, evidence and warnings. Only rows
 * explicitly tagged as documents participate in a My Stay record. No input
 * from the self-check forms, answers about restrictions, names or files. */
(function (root) {
  'use strict';
  const store = root.VisableChecklistProgress;
  const transfer = root.VisablePreparationTransfer?.take();
  const drafts = new Map();
  // A blocked chunk must not disable the printable list. Create a new
  // same-origin request on explicit retry, even after a failed script.
  let inFlight;
  async function captions(lang) {
    if (root.VisableChecklistText?.(lang)?.jobScope) return root.VisableChecklistText(lang);
    if (!inFlight) {
      inFlight = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'assets/js/checklist-copy.js';
        script.referrerPolicy = 'no-referrer';
        const finish = (done) => {
          clearTimeout(timer);
          script.onload = script.onerror = null;
          script.remove();
          done();
        };
        const timer = setTimeout(() => finish(reject), 8000);
        script.onload = () => finish(resolve);
        script.onerror = () => finish(reject);
        document.head.append(script);
      }).finally(() => {
        inFlight = null;
      });
    }
    await inFlight;
    const copy = root.VisableChecklistText?.(lang);
    if (!copy?.jobScope) throw Error();
    return copy;
  }
  let pending = transfer?.params?.get('reference');
  let missing = transfer?.missing;
  function resume() {
    const token = pending || history.state?.e7SavedList;
    const report = missing;
    pending = null;
    missing = false;
    if (report) return { missing: true };
    if (!store || !token) return null;
    const record = store.list().find((entry) => entry.guide && store.fingerprint(entry.id) === token);
    if (!record) return { missing: true };
    remember(record.id);
    return { ...record.guide, code: record.code };
  }
  function remember(id) {
    if (!location.hash.startsWith('#check')) return;
    const state = { ...history.state };
    if (id) state.e7SavedList = store.fingerprint(id);
    else delete state.e7SavedList;
    if (state.e7SavedList !== history.state?.e7SavedList) history.replaceState(state, '');
  }
  function mount({ list, bar, occupation, code, apply, who, edition, sync, retry, failed }) {
    const lang = document.documentElement.lang;
    if (!store) return;
    const id = `job-${occupation}-${apply}-${who}`;
    if (!store.guide(id)) return;
    const boxes = [...list.querySelectorAll('.ci[data-document] input[type=checkbox]')];
    if (!boxes.length) return;
    const labels = boxes.map(
      (box, i) => i + '|' + box.closest('.ci').querySelector('[data-source-label]').textContent.trim(),
    );
    const item = { id, status_code: code, source_section: edition, required_text: labels };
    let before = store.read(id);
    const key = store.fingerprint(JSON.stringify([id, edition, labels]));
    const draft = drafts.get(key);
    if (draft) before = draft.before;
    let checked = store.markSet(before, item, labels);
    const blocked = () => before.error || checked.review;
    const initial = draft?.labels || checked.labels;
    boxes.forEach((box, i) => {
      box.checked = initial.includes(labels[i]);
    });
    sync();

    function selection() {
      return labels.filter((label, i) => boxes[i].checked);
    }
    function dirty() {
      return selection().join('\n') !== checked.labels.join('\n');
    }
    let refresh = () => {};
    list.addEventListener('change', (event) => {
      if (!boxes.includes(event.target)) return;
      if (dirty()) drafts.set(key, { labels: selection(), before });
      else drafts.delete(key);
      refresh();
    });
    const panel = document.createElement('section');
    panel.className = 'job-record noprint';
    const create = (node, tag, content) => {
      const el = document.createElement(tag);
      if (content) el.textContent = content;
      node.append(el);
      return el;
    };
    // Load shared checklist captions only when the guide has a list.
    // Progress restoration above never waits on a translation request.
    async function actionsForList() {
      if (panel.getAttribute('aria-busy') === 'true') return;
      panel.setAttribute('aria-busy', 'true');
      try {
        const copy = await captions(lang);
        if (!list.isConnected) return;
        const focused = panel.contains(document.activeElement);
        panel.replaceChildren();
        render(copy);
        if (focused) panel.querySelector('button:not(:disabled),a')?.focus();
      } catch {
        panel.replaceChildren();
        create(panel, 'p', failed);
        const again = create(panel, 'button', retry);
        again.type = 'button';
        again.className = 'btn sm sec';
        again.onclick = actionsForList;
      } finally {
        panel.removeAttribute('aria-busy');
      }
    }
    function render(copy) {
      const overall = document.createElement('span');
      overall.className = 'reviewed';
      overall.textContent = copy.jobCheck;
      bar.prepend(overall);
      bar.querySelector('progress').setAttribute('aria-label', copy.jobCheck);
      const heading = create(panel, 'h3');
      heading.id = 'job-record-title';
      panel.setAttribute('aria-labelledby', heading.id);
      const note = create(panel, 'p');
      note.className = 'fine';
      const status = create(panel, 'p');
      status.setAttribute('role', 'status');
      const actions = create(panel, 'div');
      actions.className = 'row';
      function button(label, run, action) {
        const button = create(actions, 'button', label);
        button.type = 'button';
        button.className = 'btn sm sec';
        button.dataset.record = action;
        button.addEventListener('click', run);
        return button;
      }
      const jump = document.createElement('button');
      jump.className = 'btn sm sec noprint job-jump';
      jump.type = 'button';
      jump.onclick = () => {
        panel.tabIndex = -1;
        panel.focus({ preventScroll: true });
        panel.scrollIntoView({ block: 'start' });
      };
      const last = boxes[boxes.length - 1];
      (last.closest('.job-doc') || last.closest('.ci')).after(jump);
      function update(message) {
        const modified = dirty();
        const count = document.createElement('bdi');
        count.dir = 'ltr';
        count.textContent = selection().length + ' / ' + boxes.length;
        heading.replaceChildren(copy.jobRecord + ' · ', count);
        jump.replaceChildren((modified ? copy.jobRecord : copy.jobDocs) + ' · ', count.cloneNode(true));
        note.textContent = copy.jobScope + ' ' + copy.notice;
        saveTab.disabled = !!blocked() || (!modified && !!before.record && !before.persistent);
        saveDevice.disabled = !!blocked() || (!modified && before.persistent);
        clear.hidden = !before.record || !!before.error;
        const mode = before.record ? (before.persistent ? copy.device : copy.tab) : '';
        status.textContent =
          message ||
          (before.error ? copy.changed : checked.review ? copy.review : modified ? copy.jobDirty : mode);
        status.hidden = !status.textContent;
      }
      function save(persistent) {
        if (blocked()) return;
        const next = store.save(before, item, labels, new Set(selection()), persistent);
        if (next.error || !next.record) {
          update(next.error === 'blocked' ? copy.error : copy.changed);
          return;
        }
        before = next;
        checked = store.markSet(before, item, labels);
        drafts.delete(key);
        remember(id);
        update(copy.jobSaved + ' ' + (persistent ? copy.device : copy.tab));
        status.tabIndex = -1;
        status.focus({ preventScroll: true });
      }
      const saveTab = button(copy.jobTab, () => save(false), 'tab');
      const saveDevice = button(copy.save, () => save(true), 'device');
      const clear = button(
        copy.remove,
        () => {
          if (!before.record || !root.confirm(copy.clear + ' ' + code)) return;
          const next = store.erase(before);
          if (next.error || next.record) {
            update(copy.changed);
            return;
          }
          before = next;
          checked = store.markSet(before, item, labels);
          drafts.delete(key);
          remember(null);
          boxes.forEach((box) => {
            box.checked = false;
          });
          sync();
          update();
          saveTab.focus();
        },
        'clear',
      );
      const go = create(actions, 'a', copy.stay);
      go.href = 'prepare.html?lang=' + encodeURIComponent(document.documentElement.lang) + '#my-checklists';
      go.className = 'btn sm sec';
      refresh = () => update();
      update();
    }
    bar.after(panel);
    actionsForList();
  }
  root.VisableJobList = Object.freeze({ mount, resume, captions, forget: () => remember(null) });
})(window);
