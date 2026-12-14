/**
 * Public landing dialogs. Deep links still use their published fragments.
 * Opening a tool in a search or directory adds one in-page history entry
 * containing only its catalogue ID. Never serialize a draft, result, field,
 * question or selected office. The originating page owns the rest of its state.
 */
const routes = [
  ['office', 'prepare-office', 'jurisdictionModalOverlay'],
  ['reservation', 'prepare-visit', 'hikoreaGuideOverlay'],
  ['reminders', 'prepare-reminders', 'reminderDialog'],
  ['jobs', 'job-codes', 'jobCodeModalOverlay'],
  ['agencies', 'agencies', 'agentFinderModalOverlay'],
  ['hospitals', 'designated-hospitals', 'medFinderModalOverlay'],
  ['short', 'short-stay', 'shortStayModalOverlay'],
  ['docs', 'document-library', 'documentLibrary'],
  ['faq', 'questions', 'faqModalOverlay'],
].map(([id, name, panel]) => ({ id, hash: '#' + name, panel }));

// Citations have no public fragment or catalogue button. A history entry
// only records that a reader was open. The edition, page, passage and scroll
// offset belong to the in-memory callback for the current document.
const citation = { id: 'citation', panel: 'civicPageDialog' };
const panels = [...routes, citation];

function fromHash() {
  const hash = location.hash === '#reminderSection' ? '#prepare-reminders' : location.hash;
  return routes.find((item) => item.hash === hash);
}
function fromHistory() {
  return panels.find((item) => item.id === history.state?.vsTool);
}

function visible(button) {
  return button?.isConnected && button.getClientRects().length && !button.closest('[inert]');
}
function restoreFocus(origin) {
  // Some triggers (autocomplete options and the early, pre-hydration
  // controls) no longer exist. Avoid pulling up the keyboard on return.
  const back =
    visible(origin) && origin !== document.body && !origin.matches('[data-cs-sug], #civicQuery')
      ? origin
      : [
          ...document.querySelectorAll(
            '#csToolMatch button, #civicSearchForm .cs-submit, #csTools summary, #searchForm [type=submit]',
          ),
        ].find(visible);
  if (!back) return;
  back.focus({ preventScroll: true });
  const rect = back.getBoundingClientRect();
  if (rect.bottom <= 0 || rect.top >= innerHeight)
    back.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

export function bindToolNavigation() {
  let active, trigger, switching, closing, resumeCitation;
  let ready = false;
  let leaving = false;
  const catalogue = (id) => document.querySelector('#csTools [data-tool-id="' + id + '"]');
  const opens = new Map();

  // Safari does not necessarily focus a tapped button. Remember the element
  // for this activation only, even when it delegates to another button.
  window.addEventListener(
    'click',
    (event) => {
      if (!event.isTrusted || switching || !(event.target instanceof Element)) return;
      const button = event.target.closest('a,button,[role="option"],[role="button"]');
      if (!button || button.closest('[role=dialog],dialog')) return;
      trigger = button;
      setTimeout(() => {
        if (trigger === button) trigger = null;
      }, 0);
    },
    true,
  );

  function show(route) {
    if (!ready || !route || active?.route === route) return;
    switching = true;
    try {
      if (route === citation) {
        if (resumeCitation && visible(opens.get(route))) {
          resumeCitation();
        } else {
          // A reload or a new result invalidates the in-memory source.
          resumeCitation = null;
          opens.delete(route);
          const rest = { ...history.state };
          delete rest.vsTool;
          try {
            history.replaceState(rest, '');
          } catch {
            /* A blocked write must not reopen a stale source. */
          }
        }
        return;
      }
      const button = catalogue(route.id);
      if (!(button instanceof HTMLElement)) return;
      // Reuse the delegated action so keyboard, search and bookmarked links
      // run the same initializers, data validation and offline recovery.
      button.click();
    } finally {
      switching = false;
    }
  }

  function opened(event) {
    const panel = event.target;
    const route = panels.find((item) => item.panel === panel.id);
    if (!route || active) return; // A library on top of another tool is a child of that tool.
    if (route === citation && typeof event.detail?.resume !== 'function') return;
    const direct = fromHash() === route;
    const origin = direct
      ? null
      : switching
        ? opens.get(route)
        : event.detail?.opener || trigger || document.activeElement;
    const prior = closing;
    closing = null;
    const entry = { route, panel, direct, origin, url: location.href, owned: false };
    active = entry;
    if (!direct && !switching) {
      try {
        history.pushState({ ...history.state, vsTool: route.id }, '', location.href);
        entry.owned = true;
        opens.set(route, visible(origin) ? origin : null);
        if (route === citation) resumeCitation = event.detail.resume;
      } catch {
        /* Storage restrictions cannot prevent opening or closing. */
      }
    } else if (!direct) {
      // Only navigate backward for entries we created in this document.
      entry.owned = opens.has(route);
    }
    if (prior && !visible(origin)) entry.origin = prior.origin;
    requestAnimationFrame(() => {
      if (
        active !== entry ||
        panel.contains(document.activeElement) ||
        document.querySelector('dialog[open]:not(#' + panel.id + ')')
      )
        return;
      const button = [...panel.querySelectorAll('button:not([disabled])')].find(visible);
      button?.focus({ preventScroll: true });
    });
  }

  function closed(event) {
    if (active?.panel !== event.target) return;
    const entry = active;
    active = null;
    if (leaving) return;
    if (!switching && entry.url === location.href) {
      if (entry.direct || !entry.owned) {
        // If the panel could not push an entry there is nothing to undo.
        if (entry.direct || fromHistory() === entry.route) {
          const rest = { ...history.state };
          delete rest.vsTool;
          try {
            history.replaceState(rest, '', entry.direct ? location.pathname + location.search : location.href);
          } catch {
            /* The user can still dismiss the panel without history access. */
          }
        }
      } else if (fromHistory() === entry.route) {
        closing = entry;
        // A tool may hand off to a second one (office → visit) or submit a
        // search in the same action. Don't undo a new navigation.
        queueMicrotask(() => {
          if (closing === entry && fromHistory() === entry.route && entry.url === location.href)
            history.back();
        });
      }
    }
    // The modal itself may already have focused its trigger. While the
    // history traversal settles the user can start a new interaction.
    const returned = document.activeElement;
    requestAnimationFrame(() => {
      if (active || document.querySelector('dialog[open],.modal-overlay.active')) return;
      const current = document.activeElement;
      if (current !== returned && current !== document.body && visible(current)) return;
      restoreFocus(entry.origin);
    });
  }

  function closeForNavigation() {
    if (!active) return;
    const { panel } = active;
    switching = true;
    try {
      if (panel.id === 'reminderDialog') window.VisableReminderDialog?.close();
      else if (panel.tagName === 'DIALOG' && typeof panel.close === 'function') panel.close();
      else window.closeModal(panel.id);
      // Native close events are queued. Finish the transition synchronously.
      if (active?.panel === panel) closed({ target: panel });
    } finally {
      switching = false;
    }
  }

  function restore() {
    const route = fromHash() || fromHistory();
    if (active && active.route !== route) closeForNavigation();
    if (route && !active) show(route);
  }

  document.addEventListener('visable:open', opened, true);
  document.addEventListener('visable:close', closed, true);
  // The standalone reminder opens during parsing. Adopt it as soon as we can
  // observe close events, even when translations are still in flight.
  const reminder = document.querySelector('dialog#reminderDialog[open]');
  if (reminder) opened({ target: reminder });
  window.addEventListener(
    'popstate',
    (event) => {
      const previous = active || closing;
      closing = null;
      // Same-document panel transitions don't change search, route or filter.
      // Let unrelated history changes be handled by their respective owners.
      if (previous?.url === location.href || (fromHistory() && !fromHash()))
        Object.assign(event, { visablePanelOnly: true });
      restore();
    },
    true,
  );
  window.addEventListener('hashchange', restore);
  window.addEventListener(
    'pagehide',
    () => {
      leaving = true;
    },
    true,
  );
  window.addEventListener('pageshow', (event) => {
    leaving = false;
    if (event.persisted) restore();
  });
  document.addEventListener(
    'visable:landing-actions-ready',
    () => {
      ready = true;
      restore();
    },
    { once: true },
  );
}
