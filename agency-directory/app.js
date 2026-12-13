const CHO = [
    'ㄱ',
    'ㄲ',
    'ㄴ',
    'ㄷ',
    'ㄸ',
    'ㄹ',
    'ㅁ',
    'ㅂ',
    'ㅃ',
    'ㅅ',
    'ㅆ',
    'ㅇ',
    'ㅈ',
    'ㅉ',
    'ㅊ',
    'ㅋ',
    'ㅌ',
    'ㅍ',
    'ㅎ',
  ],
  S = { q: '', p: '', c: '', sort: 'rel', dup: false, view: 'list', field: false },
  $ = (x) => document.getElementById(x),
  E = {
    q: $('q'),
    clear: $('clear'),
    suggest: $('suggest'),
    p: $('prov'),
    c: $('city'),
    sort: $('sort'),
    dup: $('dup'),
    regions: $('regions'),
    recent: $('recent'),
    meta: $('meta'),
    list: $('list'),
    empty: $('empty'),
    more: $('more'),
    mw: $('morewrap'),
    active: $('active'),
    loading: $('loading'),
    toast: $('toast'),
    toTop: $('toTop'),
  };
let data = [],
  show = 40,
  results = [],
  si = -1;
const short = {
    서울특별시: '서울',
    부산광역시: '부산',
    대구광역시: '대구',
    인천광역시: '인천',
    광주광역시: '광주',
    대전광역시: '대전',
    울산광역시: '울산',
    세종특별자치시: '세종',
    경기도: '경기',
    강원특별자치도: '강원',
    충청북도: '충북',
    충청남도: '충남',
    전북특별자치도: '전북',
    전라남도: '전남',
    경상북도: '경북',
    경상남도: '경남',
    제주특별자치도: '제주',
  },
  nf = new Intl.NumberFormat('ko-KR'),
  co = new Intl.Collator('ko-KR');
let area,
  t,
  text,
  loading = true;
const i18n = window.VisableI18n;
const lang = () => i18n?.getLocale() || 'ko';
const counts = new Map();

function esc(x) {
  return String(x)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
function norm(x) {
  return String(x || '')
    .toLowerCase()
    .normalize('NFKC')
    .replace(/[\s\-().,·/\\]/g, '');
}
function cho(x) {
  let o = '';
  for (const c of String(x || '')) {
    let n = c.charCodeAt(0);
    if (n >= 44032 && n <= 55203) o += CHO[Math.floor((n - 44032) / 588)];
    else if (/[ㄱ-ㅎ]/.test(c)) o += c;
  }
  return o;
}
function province(a) {
  return Object.keys(short).find((p) => a.startsWith(p)) || a.split(' ')[0] || '미상';
}
function city(a, p) {
  let x = a.split(' ');
  return p === '세종특별자치시' ? p : x[1] || '미상';
}
function phone(x) {
  let d = String(x).replace(/\D/g, '');
  if (d.startsWith('02') && (d.length === 9 || d.length === 10))
    return d.length === 9
      ? d.replace(/(\d{2})(\d{3})(\d{4})/, '$1-$2-$3')
      : d.replace(/(\d{2})(\d{4})(\d{4})/, '$1-$2-$3');
  if (d.startsWith('050') && d.length === 12) return d.replace(/(\d{4})(\d{4})(\d{4})/, '$1-$2-$3');
  if (d.length === 11) return d.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
  if (d.length === 10) return d.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
  if (d.length === 8) return d.replace(/(\d{4})(\d{4})/, '$1-$2');
  return x;
}
function prep(r, i) {
  let [n, a, t, d = 1] = r,
    p = province(a),
    c = city(a, p);
  return {
    i: i + 1,
    n,
    a,
    t,
    d,
    p,
    c,
    N: norm(n),
    A: norm(a),
    X: norm(n + a + t + p + c) + '|' + (area?.directoryText(p, c) || ''),
    C: cho(n + a),
  };
}
function terms() {
  return S.q.trim().split(/\s+/).filter(Boolean);
}
function match(r, ts) {
  return ts.every((t) => (/^[ㄱ-ㅎ]+$/.test(t) ? r.C.includes(t) : r.X.includes(norm(t))));
}
function score(r, ts) {
  let z = 0;
  for (const t of ts) {
    if (/^[ㄱ-ㅎ]+$/.test(t)) z += r.C.startsWith(t) ? 25 : 15;
    else {
      let x = norm(t);
      z += r.N === x ? 70 : r.N.startsWith(x) ? 42 : r.N.includes(x) ? 28 : r.A.includes(x) ? 16 : 5;
    }
  }
  return z;
}
// Match the raw value and escape each fragment exactly once. Never
// run a user-provided search over markup, including an earlier highlight.
function hi(x) {
  const words = terms().filter((t) => !/^[ㄱ-ㅎ]+$/.test(t));
  if (!words.length) return esc(x);
  const re = new RegExp(
    '(' + words.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')',
    'gi',
  );
  return String(x)
    .split(re)
    .map((part, i) => (i % 2 ? '<mark>' + esc(part) + '</mark>' : esc(part)))
    .join('');
}
function base() {
  if (!S.dup) return data;
  let a = [];
  for (const r of data) for (let i = 0; i < r.d; i++) a.push(r);
  return a;
}
function get() {
  let ts = terms(),
    a = base().filter((r) => (!S.p || r.p === S.p) && (!S.c || r.c === S.c) && (!ts.length || match(r, ts)));
  if (S.sort === 'name') a.sort((x, y) => co.compare(x.n, y.n));
  else if (S.sort === 'addr') a.sort((x, y) => co.compare(x.a, y.a));
  else if (ts.length) a.sort((x, y) => score(y, ts) - score(x, ts) || x.i - y.i);
  else a.sort((x, y) => x.i - y.i);
  return a;
}
function toast(x) {
  E.toast.textContent = x;
  E.toast.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => E.toast.classList.remove('show'), 1700);
}
async function copy(value, message) {
  try {
    await navigator.clipboard.writeText(value);
    toast(message);
  } catch {
    window.prompt(t.selectCopy, value);
  }
}
// Never serialize the typed search or arbitrary URL values to history or a shared link.
function publicUrl() {
  const p = new URLSearchParams();
  if (lang() !== 'ko') p.set('lang', lang());
  if (S.field) p.set('mode', 'field');
  if (S.p) p.set('p', S.p);
  if (S.c) p.set('c', S.c);
  if (S.sort !== 'rel') p.set('s', S.sort);
  if (S.dup) p.set('d', '1');
  if (S.view === 'grid') p.set('v', 'g');
  return location.pathname + (p.toString() ? '?' + p : '');
}
function url() {
  if (location.protocol === 'file:') return;
  const next = publicUrl();
  if (next !== location.pathname + location.search) history.replaceState(null, '', next);
}
function provinceName(province, compact = false) {
  const name = area?.regionAliases(province)[2];
  if (!name || lang() === 'ko') return compact ? short[province] || province : province;
  return compact ? name : name + ' · ' + province;
}
function translate() {
  t = window.directoryLabels(lang());
  text = window.VisableJourneyText(lang());
  document.querySelectorAll('[data-label]').forEach((el) => {
    el.textContent = t[el.dataset.label];
  });
  for (const [key, label] of Object.entries({
    q: t.hint,
    suggest: t.results,
    prov: t.province,
    city: t.district,
    sort: t.sort,
    clear: t.clear,
    locale: t.language,
    listv: t.list,
    gridv: t.grid,
    toTop: t.top,
  })) {
    $(key).setAttribute('aria-label', label);
  }
  for (const link of document.querySelectorAll('.staff-link a')) {
    link.search = lang() === 'ko' ? '' : '?lang=' + encodeURIComponent(lang());
  }
  E.q.placeholder = t.hint;
  $('search').textContent = text.search;
  document.body.classList.toggle('field', S.field);
  document.title = $('pageTitle').textContent = S.field
    ? t.fieldName
    : lang() === 'ko'
      ? '민원신청대행 등록기관 찾기'
      : text.offices;
  $('fieldBadge').hidden = !S.field;
  $('fieldNote').hidden = !S.field;
  if (lang() !== 'ko') {
    $('fieldBadge').textContent = text.offices;
    $('fieldNote').textContent = t.note;
  } else {
    $('fieldBadge').textContent = '출입국 현장 안내';
    $('fieldNote').textContent =
      '등록된 행정사(민원신청대행) 사무소만 검색할 수 있어요. 휴대폰으로 기관명·지역·전화번호를 검색해 위치와 연락처를 확인하세요.';
  }
  E.p.options[0].textContent = t.province;
  for (const option of E.p.options) if (option.value) option.textContent = provinceName(option.value);
  for (const [i, label] of [t.relevance, t.name, t.address].entries()) E.sort.options[i].textContent = label;
  E.regions.innerHTML = [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(
      ([province, total]) =>
        `<button class="chip" data-p="${esc(province)}">${esc(provinceName(province, true))} ${nf.format(total)}</button>`,
    )
    .join('');
  recent();
  if (loading) E.meta.textContent = E.loading.textContent = t.loading;
}
function cities() {
  E.c.replaceChildren(new Option(t.district, ''));
  if (!S.p) {
    E.c.disabled = true;
    S.c = '';
    return;
  }
  let a = [...new Set(data.filter((r) => r.p === S.p).map((r) => r.c))].sort(co.compare);
  for (const c of a) {
    const hint = lang() === 'ko' ? '' : area?.districtHint(c);
    E.c.add(new Option(hint ? hint + ' · ' + c : c, c));
  }
  E.c.disabled = false;
  if (!a.includes(S.c)) S.c = '';
  E.c.value = S.c;
}
function sync() {
  E.q.value = S.q;
  E.clear.hidden = !S.q;
  E.p.value = S.p;
  cities();
  E.sort.value = S.sort;
  E.dup.classList.toggle('on', S.dup);
  E.dup.textContent = S.dup ? t.duplicate : t.unique;
  E.dup.setAttribute('aria-pressed', String(S.dup));
  for (const view of ['list', 'grid']) $(view + 'v').setAttribute('aria-pressed', String(S.view === view));
  document.body.classList.toggle('grid', S.view === 'grid');
  $('listv').classList.toggle('on', S.view === 'list');
  $('gridv').classList.toggle('on', S.view === 'grid');
  document.querySelectorAll('[data-p]').forEach((b) => {
    const on = b.dataset.p === S.p;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
  });
}
function af() {
  let a = [];
  if (S.q) a.push(['q', text.search + ' · ' + S.q]);
  if (S.p) a.push(['p', provinceName(S.p, true)]);
  if (S.c) a.push(['c', S.c]);
  if (S.dup) a.push(['d', t.duplicate]);
  E.active.innerHTML = a
    .map(
      (x) =>
        `<span class="af">${esc(x[1])}<button aria-label="${esc(t.clear)} · ${esc(x[1])}" data-r="${x[0]}">×</button></span>`,
    )
    .join('');
  E.active.hidden = !a.length;
}
function card(r) {
  const duplicated = r.d > 1 && !S.dup ? `<span class="badge dup">${esc(t.rows)} ${r.d}</span>` : '';
  const q = encodeURIComponent(r.a);
  const tel = area ? area.telephone(r.t) : /^(?:0\d{8,10}|050\d{9}|1\d{7})$/.test(r.t) ? r.t : '';
  const phoneText = tel ? phone(r.t) : r.t;
  const contact = tel
    ? `<a class="phone" dir="ltr" href="tel:${tel}">${hi(phoneText)}</a>`
    : `<span dir="ltr">${esc(phoneText)}</span> · ${esc(t.noPhone)}`;
  return `<article class="card">
    <div><h3 lang="ko" dir="ltr">${hi(r.n)}</h3>
    <div class="badges"><span class="badge">${esc(provinceName(r.p, true))}</span><span class="badge" lang="ko">${esc(r.c)}</span>${duplicated}</div></div>
    <div><p class="addr" lang="ko" dir="ltr">${hi(r.a)}</p>${contact}</div>
    <div class="acts">
    ${tel ? `<a class="act call" href="tel:${tel}">${esc(t.call)}</a>` : ''}
    <a class="act" target="_blank" rel="noopener noreferrer" href="https://map.naver.com/p/search/${q}">${esc(t.map)}</a>
    <button class="act cp" data-x="${esc(r.n + '\n' + r.a + '\n' + phoneText)}">${esc(t.copy)}</button>
    </div></article>`;
}
function render() {
  results = get();
  let a = results.slice(0, show);
  E.loading.hidden = true;
  E.list.hidden = !a.length;
  E.empty.hidden = !!a.length;
  E.list.innerHTML = a.map(card).join('');
  E.meta.textContent =
    lang() === 'ko'
      ? `${nf.format(results.length)}개 중 ${nf.format(a.length)}개 표시`
      : `${nf.format(a.length)} / ${nf.format(results.length)}`;
  $('csv').disabled = !results.length;
  E.mw.hidden = !results.length || a.length >= results.length;
  E.more.textContent = text.more + ' · ' + nf.format(Math.min(40, results.length - a.length));
  af();
  url();
}
// Previous persistent searches may contain addresses or phone numbers.
// Keep the old key untouched and show only searches from this open page.
let recentSearches = [];
function recent(q) {
  if (q) recentSearches = [q, ...recentSearches.filter((x) => x !== q)].slice(0, 5);
  E.recent.innerHTML =
    '<span>' +
    esc(t.page) +
    '</span>' +
    recentSearches.map((x) => `<button class="chip rq" data-q="${esc(x)}">${esc(x)}</button>`).join('');
  E.recent.hidden = recentSearches.length === 0;
}
function closeSuggestions() {
  E.suggest.hidden = true;
  E.q.setAttribute('aria-expanded', 'false');
  E.q.removeAttribute('aria-activedescendant');
  si = -1;
}
// Suggestions always respect the current district, sort and duplicate policy.
// Reuse the current filtered rows rather than sorting the register twice.
function suggestions() {
  closeSuggestions();
  if (!S.q.trim() || !results.length) return;
  E.suggest.innerHTML = results
    .slice(0, 6)
    .map(
      (r, i) =>
        `<button type="button" class="sitem" role="option" tabindex="-1" id="agency-option-${i}"
      aria-selected="false" data-n="${esc(r.n)}"><b lang="ko">${esc(r.n)}</b><small lang="ko">${esc(r.a)}</small></button>`,
    )
    .join('');
  E.suggest.hidden = false;
  E.q.setAttribute('aria-expanded', 'true');
}
function showResults() {
  const target = results.length ? E.list : E.empty;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}
function rerender() {
  closeSuggestions();
  show = 40;
  sync();
  render();
}
$('form').onsubmit = (e) => {
  e.preventDefault();
  S.q = E.q.value.trim();
  recent(S.q);
  closeSuggestions();
  rerender();
  showResults();
};
E.q.oninput = () => {
  S.q = E.q.value;
  E.clear.hidden = !S.q;
  show = 40;
  render();
  suggestions();
};
E.q.onkeydown = (e) => {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Tab') closeSuggestions();
  if (E.suggest.hidden && e.key === 'ArrowDown') suggestions();
  if (E.suggest.hidden) return;
  let a = [...E.suggest.children];
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    si = Math.min(si + 1, a.length - 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    si = Math.max(si - 1, 0);
  } else if (e.key === 'Enter' && si >= 0 && a[si]) {
    e.preventDefault();
    S.q = a[si].dataset.n;
    recent(S.q);
    closeSuggestions();
    rerender();
    showResults();
  } else if (e.key === 'Escape') {
    e.preventDefault();
    closeSuggestions();
  } else return;
  a.forEach((b, i) => {
    b.classList.toggle('sel', i === si);
    b.setAttribute('aria-selected', String(i === si));
  });
  if (a[si]) {
    E.q.setAttribute('aria-activedescendant', a[si].id);
    a[si].scrollIntoView({ block: 'nearest' });
  }
};
E.clear.onclick = () => {
  S.q = '';
  closeSuggestions();
  E.q.focus();
  rerender();
};
E.suggest.onclick = (e) => {
  let b = e.target.closest('.sitem');
  if (b) {
    S.q = b.dataset.n;
    recent(S.q);
    closeSuggestions();
    rerender();
    showResults();
  }
};
E.p.onchange = () => {
  S.p = E.p.value;
  S.c = '';
  rerender();
};
E.c.onchange = () => {
  S.c = E.c.value;
  rerender();
};
E.sort.onchange = () => {
  S.sort = E.sort.value;
  rerender();
};
E.dup.onclick = () => {
  S.dup = !S.dup;
  rerender();
};
E.regions.onclick = (e) => {
  let b = e.target.closest('[data-p]');
  if (b) {
    S.p = S.p === b.dataset.p ? '' : b.dataset.p;
    S.c = '';
    rerender();
  }
};
E.recent.onclick = (e) => {
  let b = e.target.closest('.rq');
  if (b) {
    S.q = b.dataset.q;
    rerender();
  }
};
E.active.onclick = (e) => {
  let k = e.target.dataset.r;
  if (!k) return;
  if (k === 'q') S.q = '';
  if (k === 'p') {
    S.p = '';
    S.c = '';
  }
  if (k === 'c') S.c = '';
  if (k === 'd') S.dup = false;
  rerender();
};
$('reset').onclick = () => {
  recentSearches = [];
  recent();
  closeSuggestions();
  Object.assign(S, { q: '', p: '', c: '', sort: 'rel', dup: false, view: 'list' });
  rerender();
};
$('share').onclick = () => copy(location.origin + publicUrl(), t.shareDone);
$('csv').onclick = () => {
  let rows = [
      ['기관명', '주소', '전화번호', '시도', '시군구'],
      ...results.map((r) => [r.n, r.a, r.t, r.p, r.c]),
    ],
    s = '﻿' + rows.map((r) => r.map((x) => `"${String(x).replaceAll('"', '""')}"`).join(',')).join('\r\n'),
    a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv' }));
  a.download = '민원신청대행_등록기관_검색결과.csv';
  a.click();
  URL.revokeObjectURL(a.href);
};
E.more.onclick = () => {
  const next = show;
  show += 40;
  render();
  const heading = E.list.children[next]?.querySelector('h3');
  if (heading) {
    heading.tabIndex = -1;
    heading.focus();
  }
};
E.list.onclick = async (e) => {
  let b = e.target.closest('.cp');
  if (b) await copy(b.dataset.x, t.copied);
};
$('listv').onclick = () => {
  S.view = 'list';
  rerender();
};
$('gridv').onclick = () => {
  S.view = 'grid';
  rerender();
};
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {
    e.preventDefault();
    E.q.focus();
  }
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.searchbox')) closeSuggestions();
});
let scrollTicking = false;
function onScroll() {
  if (scrollTicking) return;
  scrollTicking = true;
  requestAnimationFrame(() => {
    let y = window.scrollY || document.documentElement.scrollTop;
    if (E.toTop) E.toTop.classList.toggle('show', y > 480);
    scrollTicking = false;
  });
}
window.addEventListener('scroll', onScroll, { passive: true });
E.toTop.onclick = () => {
  window.scrollTo({ top: 0 });
  E.q.focus({ preventScroll: true });
};

// The seven offline chunks and JSON are generated from the same 2026-04-30
// register. A missing chunk, an old browser without DecompressionStream or a
// corrupt gzip stream must never silently become an empty result.
async function entries() {
  let compressed;
  try {
    const bytes = Uint8Array.from(atob(window.D.join('')), (c) => c.charCodeAt(0));
    const archive = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    compressed = await new Response(archive).json();
    if (compressed?.r?.length === 3964 && compressed.m[0] === 3967 && compressed.m[1] === 3964)
      return compressed;
  } catch {
    /* Try the same edition below. */
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    const response = await fetch('../data/agent_registry_2026-04-30.json', { signal: controller.signal });
    if (!response.ok) throw new Error('registry');
    const record = await response.json();
    if (record?._meta?.source_date !== '2026-04-30' || record.agencies?.length !== 3967)
      throw new Error('edition');
    const unique = new Map();
    for (const entry of record.agencies) {
      const row = [entry.name, entry.address, entry.phone];
      if (!row.every((value) => typeof value === 'string' && value)) throw new Error('row');
      const key = JSON.stringify(row);
      const existing = unique.get(key);
      if (existing) existing[3]++;
      else unique.set(key, [...row, 1]);
    }
    if (unique.size !== 3964) throw new Error('count');
    return { m: [record.agencies.length, unique.size], r: [...unique.values()] };
  } finally {
    clearTimeout(timer);
  }
}

function lockInputs(disabled) {
  for (const el of document.querySelectorAll(
    '#form input,#form button,.criteria button,.criteria select,.head-actions button',
  ))
    el.disabled = disabled;
}
function showFailure() {
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.className = 'util';
  retry.textContent = text.retry;
  retry.onclick = start;
  E.meta.textContent = t.failed;
  E.loading.hidden = false;
  E.loading.replaceChildren(retry);
}
async function start() {
  loading = true;
  lockInputs(true);
  translate();
  try {
    // Hangul and initials still work if the optional shared alias table is
    // unavailable in an offline copy of this self-contained directory.
    const [registry, aliases] = await Promise.all([
      entries(),
      import('../assets/js/area-lookup.js').catch(() => null),
    ]);
    area = aliases;
    data = registry.r.map(prep);
    $('sr').textContent = nf.format(registry.m[0]);
    $('su').textContent = nf.format(registry.m[1]);
    counts.clear();
    for (const r of data) counts.set(r.p, (counts.get(r.p) || 0) + 1);
    E.p.options.length = 1;
    for (const [p] of [...counts].sort((a, b) => b[1] - a[1])) E.p.add(new Option(p, p));
    // Only use province and district values that occur in the registry.
    if (!counts.has(S.p)) S.p = '';
    loading = false;
    lockInputs(false);
    translate();
    sync();
    render();
  } catch {
    loading = false;
    showFailure();
  }
}

// Remove legacy free-text parameters even on a failed data load. Never
// persist search text or put a raw query in a new link.
const bookmark = new URLSearchParams(location.search);
S.q = (bookmark.get('q') || '').slice(0, 80);
S.p = bookmark.get('p') || '';
S.c = bookmark.get('c') || '';
S.sort = ['rel', 'name', 'addr'].includes(bookmark.get('s')) ? bookmark.get('s') : 'rel';
S.dup = bookmark.get('d') === '1';
S.field = bookmark.get('mode') === 'field';
S.view = !S.field && bookmark.get('v') === 'g' ? 'grid' : 'list';
if (location.protocol !== 'file:') {
  const params = new URLSearchParams();
  if (S.field) params.set('mode', 'field');
  if (lang() !== 'ko') params.set('lang', lang());
  history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
}
const locale = $('locale');
if (i18n) {
  for (const opt of i18n.getAvailableLocales()) locale.add(new Option(opt.name, opt.code));
  locale.value = lang();
  locale.onchange = async () => {
    await i18n.setLocale(locale.value);
    translate();
    if (!loading) {
      if (data.length) rerender();
      else showFailure();
    }
  };
} else locale.hidden = true;
start();
