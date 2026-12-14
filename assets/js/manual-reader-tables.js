/* Reader-only affordances. Never change the published table or infer a
 * procedure from a column count. The reviewed arrow sequences below have
 * one linear heading row and at most one row of matching descriptions. */
(function (root) {
  'use strict';
  const linear = new Set([
    'D-2.s.4.0',
    'D-2.v.3.0',
    'D-2.v.4.0',
    'F-2.s.6.16',
    'F-2.s.6.20',
    'F-2.s.6.23',
    'D-4.v.3.4',
    'D-4.v.3.5',
    'D-4.v.3.8',
  ]);
  const editions = { s: '2026-12-04', v: '2026-11-06' };
  const arrow = /^(?:→|⇨|▶)$/;
  function parts(table) {
    const rows = table.rows;
    // The reader inserts glossary buttons only after source sanitization.
    // Their delegated click handler also works in the step view.
    if (
      !rows.length ||
      rows.length > 2 ||
      table.querySelector('a,img,table,button:not(.gl[data-g]),ul,ol,[id],[tabindex]')
    )
      return;
    const first = Array.from(rows[0].cells);
    if (
      first.length < 3 ||
      first.length % 2 !== 1 ||
      first.some(
        (cell, i) =>
          cell.tagName !== 'TH' ||
          cell.colSpan !== 1 ||
          !cell.textContent.trim() ||
          arrow.test(cell.textContent.trim()) !== (i % 2 === 1) ||
          (i % 2 === 0 && cell.rowSpan !== 1),
      )
    )
      return;
    const titles = first.filter((_, i) => i % 2 === 0);
    const connectors = first.filter((_, i) => i % 2 === 1);
    let detail = [];
    if (rows[1]) {
      const cells = Array.from(rows[1].cells);
      if (cells.some((c) => c.tagName !== 'TD' || c.colSpan !== 1 || c.rowSpan !== 1)) return;
      if (cells.length === titles.length && connectors.every((c) => c.rowSpan === 2)) {
        detail = cells;
      } else if (
        cells.length === first.length &&
        connectors.every((c) => c.rowSpan === 1) &&
        cells.every((c, i) => i % 2 === 0 || !c.textContent.trim())
      ) {
        detail = cells.filter((_, i) => i % 2 === 0);
      } else return;
      if (detail.some((cell) => !cell.textContent.trim())) return;
    }
    return { titles, connectors, detail };
  }

  function element(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    return node;
  }

  function copyCell(tag, cell) {
    const block = element(tag);
    // Keep the original line breaks. Only copy from the sanitized excerpt.
    for (const child of cell.childNodes) block.append(child.cloneNode(true));
    return block;
  }
  function sequence(box, source, words, lang, showTable) {
    const section = element('div', 'mr-sequence');
    const control = element('button', 'mr-sequence-toggle');
    control.type = 'button';
    control.lang = lang;
    control.dir = lang === 'ar' ? 'rtl' : 'ltr';
    const steps = element('ol', 'mr-steps');
    source.titles.forEach((title, i) => {
      const step = element('li');
      step.append(copyCell('strong', title));
      if (source.detail[i]) step.append(copyCell('p', source.detail[i]));
      steps.append(step);
    });
    // These are direction arrows, not column headers.
    for (const cell of source.connectors) cell.setAttribute('aria-hidden', 'true');
    section.append(control, steps);
    box.before(section);
    function display(table) {
      steps.hidden = table;
      box.hidden = !table;
      control.textContent = table ? words.steps : words.table;
    }
    display(showTable);
    control.addEventListener('click', () => display(box.hidden));
    return steps;
  }

  function buttons(box, words, lang, id) {
    const nav = element('div', 'mr-table-scroll');
    nav.dir = 'ltr';
    nav.lang = lang;
    const hint = element('span', '', words.scroll);
    hint.dir = lang === 'ar' ? 'rtl' : 'ltr';
    hint.id = 'mr-table-hint-' + id;
    const side = (direction, label) => {
      const button = element('button');
      const ns = 'http://www.w3.org/2000/svg';
      const icon = document.createElementNS(ns, 'svg');
      icon.setAttribute('aria-hidden', 'true');
      icon.setAttribute('viewBox', '0 0 24 24');
      icon.setAttribute('width', '22');
      icon.setAttribute('height', '22');
      const arrow = document.createElementNS(ns, 'path');
      arrow.setAttribute('d', direction === 1 ? 'M4 12h16m-7-7 7 7-7 7' : 'M20 12H4m7-7-7 7 7 7');
      arrow.setAttribute('stroke', 'currentColor');
      arrow.setAttribute('stroke-width', '2');
      arrow.setAttribute('fill', 'none');
      icon.append(arrow);
      button.append(icon);
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.addEventListener('click', () => {
        box.scrollLeft += Math.floor(box.clientWidth * 0.72) * direction;
      });
      return button;
    };
    const prev = side(-1, words.left);
    const next = side(1, words.right);
    nav.append(prev, hint, next);
    box.before(nav);
    function refresh() {
      // Keep keyboard focus on the button after reaching the edge.
      prev.setAttribute('aria-disabled', String(box.scrollLeft <= 1));
      next.setAttribute('aria-disabled', String(box.scrollLeft + box.clientWidth >= box.scrollWidth - 1));
    }
    box.addEventListener('scroll', refresh, { passive: true });
    return { nav, hint, refresh };
  }

  function mount(wrap, { key, tab, date, words, lang, saved = [] }) {
    const records = new Map();
    const controls = new Map();
    const boxes = new Set();
    // Classify before measuring. A one-cell inset in the manual has no
    // row/column relationships to announce, even if it contains a real table.
    for (const sec of wrap.querySelectorAll(':scope > .sec')) {
      const tables = sec.querySelectorAll('.sec-body table');
      tables.forEach((table, index) => {
        const box = table.parentElement;
        const id = [key, tab, sec.id.slice(1), index].join('.');
        if (table.rows.length === 1 && table.rows[0].cells.length === 1) {
          table.setAttribute('role', 'presentation');
        }
        if (!box.classList.contains('tw') || boxes.has(box)) return;
        boxes.add(box);
        const previous = saved[records.size];
        const source = editions[tab] === date && linear.has(id) ? parts(table) : null;
        const steps = source ? sequence(box, source, words, lang, !!previous?.original) : null;
        records.set(box, { steps, table, previous });
      });
    }

    function resize(targets) {
      const changes = [];
      for (const box of targets) {
        const wide = box.clientWidth > 0 && box.scrollWidth - box.clientWidth > 1;
        changes.push([box, wide]);
      }
      for (const [box, wide] of changes) {
        let ui = controls.get(box);
        if (wide && !ui) {
          ui = buttons(box, words, lang, controls.size);
          controls.set(box, ui);
        }
        if (ui) ui.nav.hidden = !wide;
        if (wide) {
          box.tabIndex = 0;
          box.setAttribute('role', 'group');
          box.setAttribute('aria-labelledby', ui.hint.id);
          ui.refresh();
        } else if (box.hasAttribute('tabindex')) {
          box.removeAttribute('tabindex');
          box.removeAttribute('role');
          box.removeAttribute('aria-labelledby');
        }
      }
    }
    resize(boxes);
    const observer =
      typeof ResizeObserver === 'function'
        ? new ResizeObserver((entries) => {
            const affected = new Set();
            for (const { target } of entries) {
              const box = boxes.has(target) ? target : target.parentElement;
              if (boxes.has(box)) affected.add(box);
            }
            resize(affected);
          })
        : null;
    for (const [box, record] of records) {
      if (record.previous?.left > 0) box.scrollLeft = record.previous.left;
      observer?.observe(box);
      observer?.observe(record.table);
    }
    const resizeAll = () => resize(boxes);
    if (!observer) {
      window.addEventListener('resize', resizeAll);
      wrap.addEventListener('toggle', resizeAll, true);
      wrap.addEventListener('click', resizeAll);
    }
    return {
      snapshot: () =>
        Array.from(records, ([box, record]) => ({ left: box.scrollLeft, original: !!record.steps?.hidden })),
      disconnect() {
        observer?.disconnect();
        if (!observer) {
          window.removeEventListener('resize', resizeAll);
          wrap.removeEventListener('toggle', resizeAll, true);
          wrap.removeEventListener('click', resizeAll);
        }
        boxes.clear();
        records.clear();
        controls.clear();
      },
    };
  }
  root.VisableManualTables = Object.freeze({ mount });
})(window);
