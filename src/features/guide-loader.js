/**
 * Keep eligibility rules, translations and DOM code in the original tools.
 * These matchers choose when to fetch a tool, never a status or an outcome.
 */
const F4_QUERY = /f-?4|재외동포|동포\s*비자/i;
const EXTRA_TRIGGERS = [
  '거소증',
  '국내거소',
  '거소신고',
  'fbi',
  '범죄경력',
  '아포스티유',
  '영사확인',
  '국적상실',
  '복수국적',
  '병역',
  '이중국적',
  '자격변경',
  '재외공관',
  '국내거소신고',
];

function isF4Relevant(detail) {
  const q = String((detail && detail.query) || '');
  if (F4_QUERY.test(q)) return true;
  const lower = q.toLowerCase();
  for (let i = 0; i < EXTRA_TRIGGERS.length; i++) {
    if (lower.indexOf(EXTRA_TRIGGERS[i]) !== -1) return true;
  }
  const codes = (detail && detail.codes) || [];
  return codes[0] === 'F-4' || (detail && detail.primaryCode === 'F-4');
}

const SHORT_STAY_CODE = /^(b-?1|b-?2(-?[12])?|c-?3(-?\d{1,2})?|k-?eta)$/i;
const SHORT_STAY_KEYWORDS = [
  '무사증',
  '무비자',
  '제주',
  'k-eta',
  'keta',
  '케이이티에이',
  '전자여행허가',
  '단기방문',
  '관광통과',
  '사증면제',
  '비자면제',
  '협정국',
  '단기 입국',
  '관광비자',
  '관광 비자',
];

function queryIsShortStayRelevant(detail) {
  const q = String((detail && detail.query) || '').toLowerCase();
  const qNorm = q.replace(/\s+/g, '');
  if (!q) return false;
  const tokens = q.split(/\s+/);
  for (let i = 0; i < tokens.length; i++) {
    if (SHORT_STAY_CODE.test(tokens[i])) return true;
  }
  for (let j = 0; j < SHORT_STAY_KEYWORDS.length; j++) {
    const kw = SHORT_STAY_KEYWORDS[j].replace(/\s+/g, '');
    if (qNorm.indexOf(kw) !== -1) return true;
  }
  const codes = (detail && detail.codes) || [];
  return codes.indexOf('B-1') !== -1 || codes.indexOf('B-2') !== -1 || codes.indexOf('C-3') !== -1;
}

const shortSlots = ['B-1', 'B-2', 'C-3']
  .map((code) => `.external-guide-slot[data-guide-slot="${code}"]`)
  .join(',');

// Use the same classic scripts the offline validators exercise. Require an
// exact local asset match. A query, hash or API response is never a script URL.
function tool(host, basename, read) {
  const path = 'assets/js/' + basename + '.js';
  let pending;
  let attempt = 0;
  return function load() {
    if (read()) return Promise.resolve(read());
    if (pending) return pending;
    if (host.dataset.guideScript !== path) return Promise.reject(Error('guide reference'));
    pending = new Promise((resolve, reject) => {
      const url = new URL(path, location.href);
      if (attempt) url.searchParams.set('retry', String(attempt));
      attempt++;
      const script = document.createElement('script');
      const hint = document.createElement('link');
      const start = () => {
        window.removeEventListener('load', start);
        hint.onload = hint.onerror = null;
        script.onload = script.onerror = finish;
        script.src = url.href;
        document.head.append(script);
      };
      const finish = () => {
        clearTimeout(deadline);
        window.removeEventListener('load', start);
        hint.onload = hint.onerror = script.onload = script.onerror = null;
        hint.remove();
        script.remove();
        const api = read();
        if (api) resolve(api);
        else reject(Error('guide unavailable'));
      };
      const deadline = setTimeout(finish, 15000);
      if (document.readyState === 'complete') return start();
      // In WebKit even an import() initiated before window.load can delay
      // that event. Fetch the selected guide early without holding the
      // document open. Reuse the browser's request once either is ready.
      window.addEventListener('load', start, { once: true });
      hint.rel = 'preload';
      hint.as = 'script';
      hint.href = url.href;
      hint.onload = start;
      hint.onerror = finish;
      document.head.append(hint);
    }).finally(() => {
      pending = null;
    });
    return pending;
  };
}

function clear(host) {
  host?.querySelector('[data-guide-progress]')?.remove();
  host?.removeAttribute('aria-busy');
}

function translateProgress(panel) {
  const button = panel.querySelector('button');
  const status = panel.querySelector('[role=status]');
  if (button) {
    const copy = window.VisableJourneyText?.();
    status.textContent = copy?.failed || 'Could not load this reference.';
    button.textContent = copy?.retry || 'Retry';
  } else status.textContent = tx('dataLoading');
}

/** @param {Element} host @param {(() => void) | null} [retry] */
function progress(host, retry = null) {
  clear(host);
  const panel = document.createElement('div');
  panel.dataset.guideProgress = '';
  const status = document.createElement('span');
  status.setAttribute('role', 'status');
  panel.append(status);
  if (retry) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'vs-doc-open';
    button.onclick = retry;
    panel.append(' ', button);
    const site = document.createElement('a');
    site.href = 'https://www.hikorea.go.kr/';
    site.target = '_blank';
    site.rel = 'noopener noreferrer';
    site.textContent = 'HiKorea';
    const phone = document.createElement('a');
    phone.href = 'tel:1345';
    phone.textContent = '1345';
    panel.append(' ', site, ' · ', phone);
  } else {
    host.setAttribute('aria-busy', 'true');
  }
  if (host.id === 'f4RouteGuide') status.id = 'f4RouteGuideTitle';
  translateProgress(panel);
  host.append(panel);
}

// Mount the shell immediately so Back, Escape and focus restoration work
// during a slow first visit. A settled script replaces the temporary open()
// on window. Only the most recent still-open request may populate its body.
function opener(host, overlay, load) {
  let revision = 0;
  const invalidate = () => {
    revision++;
    clear(host);
  };
  // The real API is callable between script evaluation and script.onload.
  // A second open in that interval must win over the first pending request.
  overlay.addEventListener('visable:guide-open', invalidate);
  overlay.addEventListener('visable:close', invalidate);
  return function open(options) {
    const request = ++revision;
    const current = () => revision === request && overlay.classList.contains('active');
    window.Visable.modals.openModal(overlay.id);
    if (host.contains(document.activeElement)) {
      overlay.querySelector('.modal-close')?.focus({ preventScroll: true });
    }
    progress(host);
    load()
      .then((api) => {
        if (!current()) return;
        clear(host);
        api.open(options);
      })
      .catch(() => {
        if (current()) progress(host, () => open(options));
      });
  };
}

export function installGuideLoaders() {
  const short = document.getElementById('shortStayChecker');
  const visit = document.getElementById('hikoreaGuideBody');
  const f4 = document.getElementById('f4RouteGuide');
  const shortOverlay = document.getElementById('shortStayModalOverlay');
  const visitOverlay = document.getElementById('hikoreaGuideOverlay');
  if (!short || !visit || !f4 || !shortOverlay || !visitOverlay) return;
  const loadShort = tool(
    short,
    'short-stay-checker',
    () => window.ParadisoShortStay?.showForSearch && window.ParadisoShortStay,
  );
  const loadVisit = tool(
    visit,
    'hikorea-reservation-helper',
    () => window.ParadisoReservationHelper?.computeReservationPath && window.ParadisoReservationHelper,
  );
  const loadF4 = tool(
    f4,
    'f4-route-guide',
    () => window.ParadisoF4Guide?.showForSearch && window.ParadisoF4Guide,
  );
  window.ParadisoShortStay ??= {
    open: opener(short, shortOverlay, loadShort),
    close: () => window.Visable.modals.closeModal(shortOverlay.id),
  };
  window.ParadisoReservationHelper ??= { open: opener(visit, visitOverlay, loadVisit) };

  window.addEventListener('paradiso-language-applied', () => {
    document.querySelectorAll('[data-guide-progress]').forEach(translateProgress);
  });
  let search = 0;
  const reset = () => {
    search++;
    window.ParadisoF4Guide?.clearSearch();
    clear(f4);
    f4.hidden = true;
  };
  document.addEventListener('paradiso:landing-reset', reset);
  document.addEventListener('paradiso:results-rendered', (event) => {
    reset();
    const token = search;
    const current = () => search === token;
    const detail = /** @type {CustomEvent} */ (event).detail || {};
    if (isF4Relevant(detail)) {
      const show = () => {
        clear(f4);
        loadF4()
          .then((api) => {
            if (current()) return api.showForSearch(detail, current);
          })
          .catch(() => {
            if (!current()) return;
            f4.hidden = false;
            progress(f4, show);
          });
      };
      show();
    }
    if (queryIsShortStayRelevant(detail) || document.querySelector(shortSlots)) {
      loadShort()
        .then((api) => {
          if (current()) api.showForSearch(detail);
        })
        .catch(() => {
          if (!current()) return;
          for (const slot of document.querySelectorAll(shortSlots)) {
            progress(slot, () => window.ParadisoShortStay.open());
          }
        });
    }
  });
}
