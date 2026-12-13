// @ts-nocheck
/**
 * Registered-agent finder and designated-hospital finder (Phase 3, moved verbatim from
 * index.html lines 25572-25775 and 25574-25773).
 * On first open, fetch data/agent_registry_2026-04-30.json and
 * data/designated_medical_institutions_2026_11_02.json with cache:'no-cache', use the inline globals
 * tx(), localizeRegion() and the paradiso-language-applied event, and expose window.updateAgentFinderLanguage /
 * window.updateMedFinderLanguage for applyLanguage() (compatibility surface, ADR-009).
 * Opening a finder is the only trigger for the first request. Reopening a loaded
 * finder keeps its filters. A failed request offers the existing retry button.
 * tests/golden/specs/finders.spec.mjs.
 */

import {directoryText, makeMatcher, regionAliases, telephone} from '../../assets/js/area-lookup.js';

function districtFromAddress(address) {
  return String(address || '').trim().split(/\s+/)[1] || '';
}
function nextResult(list, index) {
  const heading=list.children[index]?.querySelector('h3');
  if (!heading) return;
  heading.tabIndex=-1;
  heading.focus();
  heading.scrollIntoView({block:'nearest'});
}
function bindResultKey(input, list) {
  input.addEventListener('keydown', event=>{
    if (!event.isComposing && event.key==='Enter' && list.childElementCount) {
      event.preventDefault();
      nextResult(list,0);
    }
  });
}
function regionLabel(region) {
  const local = typeof localizeRegion==='function' ? localizeRegion(region) : region;
  const hint = regionAliases(region)[2];
  return local===region && hint && document.documentElement.lang!=='ko' ? hint+' · '+region : local;
}

// ── Registered immigration agent finder ──
/* 광주광역시 + 전라남도 → 전남광주통합특별시. The registry and the designated-hospital
   list are source files dated before/around the merger and still carry the old
   region names, so the data stays untouched and the finders group them here: one
   "광주·전남" choice matches every record of the old regions or the new name. */
const MERGED_REGION = '전남광주통합특별시';
const MERGED_MEMBERS = ['광주광역시', '전라남도', '광주', '전남', '전남광주', MERGED_REGION];
function regionKey(name) { const n = String(name == null ? '' : name).trim(); return MERGED_MEMBERS.indexOf(n) >= 0 ? MERGED_REGION : n; }
(function initAgentFinder() {
  const root = document.getElementById('agentFinder');
  if (!root) return;
  const regionSel = document.getElementById('agentFinderRegion');
  const keywordIn = document.getElementById('agentFinderKeyword');
  const countEl = document.getElementById('agentFinderCount');
  const listEl = document.getElementById('agentFinderList');
  const emptyEl = document.getElementById('agentFinderEmpty');
  const errorEl = document.getElementById('agentFinderError');
  const retryBtn = document.getElementById('agentFinderRetry');
  const promptEl = document.getElementById('agentFinderPrompt');
  const loadingEl = document.getElementById('agentFinderLoading');
  const moreEl = document.getElementById('agentFinderMore');
  const showMoreBtn = document.getElementById('agentFinderShowMore');
  let dataset = { agencies: [], regions: [], meta: {} };
  const PAGE_SIZE = 12;
  let filteredAgencies = [];
  let visibleCount = 0;
  const reset = document.getElementById('agentFinderClear');
  const directory = document.getElementById('allOffices');
  const searchable = new WeakMap();

  function escapeText(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'absolute';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        const previous = document.activeElement;
        try {
          ta.select();
          const ok = document.execCommand && document.execCommand('copy');
          ok ? resolve() : reject(new Error('copy command failed'));
        } finally {
          ta.remove();
          previous?.focus({ preventScroll: true });
        }
      } catch (err) { reject(err); }
    });
  }
  function buildCard(a) {
    const name = escapeText(a.name);
    const region = escapeText([a.province_short || a.region1 || a.province, a.region2 || a.city_or_district].filter(Boolean).join(' · '));
    const address = a.address ? escapeText(a.address) : '';
    const phone = (a.phone || '').trim();
    const displayPhone = (a.display_phone || phone).trim();
    const phoneSafe = telephone(phone);
    const q = encodeURIComponent(a.map_query || a.address || a.name || '');
    const naverHref = 'https://map.naver.com/p/search/' + q;
    const kakaoHref = 'https://map.kakao.com/link/search/' + q;
    const phoneBtn = phoneSafe
      ? '<a href="tel:' + escapeText(phoneSafe) + '" rel="nofollow">' + escapeText(tx('agentPhone', { phone: displayPhone })) + '</a>'
      : '<span>' + escapeText([displayPhone,tx('finderNoPhone')].filter(Boolean).join(' · ')) + '</span>';
    const copyBtn = address
      ? '<button type="button" data-agent-copy="' + escapeText(a.address) + '">' + escapeText(tx('agentCopyAddress')) + '</button>'
      : '';
    return ''
      + '<li class="p-agent-finder__card">'
      +   '<span class="p-agent-finder__region">' + region + '</span>'
      +   '<h3>' + name + '</h3>'
      +   (address ? '<address>' + address + '</address>' : '')
      +   '<div class="p-agent-finder__actions">'
      +     '<a href="' + naverHref + '" target="_blank" rel="noopener noreferrer">' + escapeText(tx('agentNaver')) + '</a>'
      +     '<a href="' + kakaoHref + '" target="_blank" rel="noopener noreferrer">' + escapeText(tx('agentKakao')) + '</a>'
      +     copyBtn
      +     phoneBtn
      +   '</div>'
      + '</li>';
  }
  function renderSlice() {
    const slice = filteredAgencies.slice(0, visibleCount);
    if (filteredAgencies.length === 0) {
      listEl.innerHTML = '';
      emptyEl.hidden = false;
      countEl.textContent = '';
      moreEl.hidden = true;
    } else {
      emptyEl.hidden = true;
      listEl.innerHTML = slice.map(buildCard).join('');
      if (visibleCount >= filteredAgencies.length) {
        countEl.textContent = tx('agentCountAll', { count: filteredAgencies.length });
        moreEl.hidden = true;
      } else {
        countEl.textContent = tx('agentCountShowing', { showing: slice.length, total: filteredAgencies.length });
        moreEl.hidden = false;
      }
    }
  }
  function applyFilter() {
    if (!dataset.agencies.length) return;
    const region = regionSel.value;
    const kw = (keywordIn.value || '').trim().toLowerCase();
    const hasSearch = !!(region || kw);
    reset.hidden = !hasSearch;
    for (const pill of jejuFilterEl?.querySelectorAll('[data-region]') || []) {
      const selected = pill.dataset.region === region;
      pill.setAttribute('aria-pressed', String(selected));
      pill.classList.toggle('jeju-pill-active', selected);
    }
    if (!hasSearch) {
      promptEl.hidden = false;
      listEl.innerHTML = '';
      countEl.textContent = tx('agentTotalCount', { count: dataset.agencies.length }) || `총 ${dataset.agencies.length}개 기관`;
      emptyEl.hidden = true;
      moreEl.hidden = true;
      return;
    }
    promptEl.hidden = true;
    const matches = makeMatcher(kw);
    filteredAgencies = dataset.agencies.filter(a => {
      const province = a.region1 || a.province;
      if (region && regionKey(province) !== regionKey(region)) return false;
      if (!kw) return true;
      if (!searchable.has(a)) searchable.set(a, directoryText(province, a.region2 || a.city_or_district || districtFromAddress(a.address), a.name, a.address, a.phone, a.normalized_search_text));
      return matches(searchable.get(a));
    });
    visibleCount = PAGE_SIZE;
    renderSlice();
  }
  function populateRegions(regions) {
    regionSel.querySelectorAll('option:not([value=""])').forEach(function (opt) { opt.remove(); });
    const seen = {};
    regions = regions.map(regionKey).filter(function (r) { return seen[r] ? false : (seen[r] = true); });
    const opts = regions.map(function (r) {
      // Value stays the Korean canonical (filtering keys on it); only the label localizes.
      return '<option value="' + escapeText(r) + '">' + escapeText(regionLabel(r)) + '</option>';
    }).join('');
    regionSel.insertAdjacentHTML('beforeend', opts);
  }
  window.updateAgentFinderLanguage = function () {
    if (regionSel) {
      const allOption = regionSel.querySelector('option[value=""]');
      if (allOption) allOption.textContent = tx('agentRegionAll');
    }
    for (const option of regionSel.options) if (option.value) option.textContent=regionLabel(option.value);
    if (directory) {
      const locale=document.documentElement.lang;
      directory.textContent=window.VisableJourneyText?.().offices || tx('agentTitle');
      directory.href='agency-directory/index.html'+(locale && locale!=='ko'?'?lang='+encodeURIComponent(locale):'');
    }
    if (dataset.agencies.length) applyFilter();
  };
  function showError() {
    errorEl.hidden = false;
    listEl.innerHTML = '';
    countEl.textContent = '';
    emptyEl.hidden = true;
    promptEl.hidden = true;
    loadingEl.hidden = true;
    moreEl.hidden = true;
  }
  listEl.addEventListener('click', function (ev) {
    const btn = ev.target.closest('button[data-agent-copy]');
    if (!btn) return;
    ev.preventDefault();
    const addr = btn.getAttribute('data-agent-copy') || '';
    if (!addr) return;
    copyToClipboard(addr).then(function () {
      if (typeof showToast === 'function') showToast(tx('agentCopied'), 'success');
    }).catch(function () {
      if (typeof showToast === 'function') showToast(tx('agentCopyFailed'), 'warning');
    });
  });
  showMoreBtn.addEventListener('click', function () {
    visibleCount += PAGE_SIZE;
    renderSlice();
    nextResult(listEl, visibleCount-PAGE_SIZE);
  });
  regionSel.addEventListener('change', applyFilter);
  keywordIn.addEventListener('input', applyFilter);
  bindResultKey(keywordIn, listEl);
  reset.addEventListener('click', () => {
    regionSel.value='';
    keywordIn.value='';
    applyFilter();
    keywordIn.focus();
  });
  const jejuFilterEl = document.getElementById('jejuRegionFilter');
  if (jejuFilterEl) {
    jejuFilterEl.addEventListener('click', function (ev) {
      const pill = ev.target.closest('.jeju-region-pill');
      if (!pill) return;
      const province = pill.dataset.region || '';
      regionSel.value = province;
      applyFilter();
    });
  }

  function loadDataset() {
    regionSel.hidden = true;
    jejuFilterEl?.querySelectorAll('button').forEach(button => { button.disabled = true; });
    loadingEl.hidden = false;
    promptEl.hidden = true;
    errorEl.hidden = true;
    Visable.data.fetchJsonWithTimeout('data/agent_registry_2026-04-30.json', 20000, { cache: 'no-cache' })
      .then(function (json) {
        if (!Array.isArray(json?.regions) || !Array.isArray(json?.agencies) || !json.agencies.length ||
            json.agencies.some(row => !row?.name || !(row.region1 || row.province))) {
          throw new Error('Invalid directory');
        }
        loadingEl.hidden = true;
        dataset.meta = json && json._meta ? json._meta : {};
        dataset.regions = Array.isArray(json && json.regions) ? json.regions : [];
        dataset.agencies = Array.isArray(json && json.agencies) ? json.agencies : [];
        populateRegions(dataset.regions);
        regionSel.hidden = false;
        jejuFilterEl?.querySelectorAll('button').forEach(button => { button.disabled = false; });
        window.updateAgentFinderLanguage();
      })
      .catch(function () {
        loadingEl.hidden = true;
        showError();
      });
  }
  if (retryBtn) retryBtn.addEventListener('click', loadDataset);
  loadingEl.setAttribute('role', 'status');
  root.closest('[role="dialog"]').addEventListener('visable:open', loadDataset, { once: true });
})();

// ── Ministry of Justice designated medical institution finder ──
(function initMedFinder() {
  const root = document.getElementById('medFinder');
  if (!root) return;
  const chipsEl = document.getElementById('medFinderChips');
  const keywordIn = document.getElementById('medFinderKeyword');
  const clearBtn = document.getElementById('medFinderClear');
  const countEl = document.getElementById('medFinderCount');
  const listEl = document.getElementById('medFinderList');
  const emptyEl = document.getElementById('medFinderEmpty');
  const errorEl = document.getElementById('medFinderError');
  const retryBtn = document.getElementById('medFinderRetry');
  const promptEl = document.getElementById('medFinderPrompt');
  const loadingEl = document.getElementById('medFinderLoading');
  const moreEl = document.getElementById('medFinderMore');
  const showMoreBtn = document.getElementById('medFinderShowMore');
  let dataset = { institutions: [], meta: {} };
  const PAGE_SIZE = 20;
  let filteredInstitutions = [];
  let visibleCount = 0;
  let activeRegion = '';
  const searchable = new WeakMap();
  const regionSelect = document.getElementById('medFinderRegion');
  const purpose = document.getElementById('medPurpose');
  const reminder = document.getElementById('medReminder');
  // The source has no per-hospital exam availability. This selector changes
  // what to ask on the call, never which institutions are on the official list.
  function showPurpose() {
    reminder.hidden=!purpose.value;
    reminder.textContent=purpose.value ? tx('medScope')+' '+purpose.selectedOptions[0].textContent+' · '+tx('medAsk') : '';
    const note=document.getElementById('medFinderE2Update');
    if (purpose.value==='e2') note.open=true;
    for (const label of listEl.querySelectorAll('.p-med-finder__call')) label.textContent=callNote();
  }
  function callNote() {
    return purpose.value ? purpose.selectedOptions[0].textContent+' · '+tx('medAsk') : '';
  }
  purpose.addEventListener('change',showPurpose);
  regionSelect.addEventListener('change',()=>setActiveChip(regionSelect.value));

  function escapeText(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'absolute';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        const previous = document.activeElement;
        try {
          ta.select();
          const ok = document.execCommand && document.execCommand('copy');
          ok ? resolve() : reject(new Error('copy command failed'));
        } finally {
          ta.remove();
          previous?.focus({ preventScroll: true });
        }
      } catch (err) { reject(err); }
    });
  }
  function buildCard(inst) {
    const name = escapeText(inst.institution_name);
    const region = escapeText(inst.region);
    const address = inst.address ? escapeText(inst.address) : '';
    const phone = (inst.phone || '').trim();
    const phoneSafe = telephone(phone);
    const mapQuery = encodeURIComponent((inst.institution_name || '') + ' ' + (inst.address || ''));
    const naverHref = 'https://map.naver.com/p/search/' + mapQuery;
    const kakaoHref = 'https://map.kakao.com/link/search/' + mapQuery;
    const phoneBtn = phoneSafe
      ? '<a href="tel:' + escapeText(phoneSafe) + '" rel="nofollow">' + escapeText(tx('medPhone', { phone: phone })) + '</a>'
      : '<span>' + escapeText([phone,tx('finderNoPhone')].filter(Boolean).join(' · ')) + '</span>';
    const copyBtn = address
      ? '<button type="button" data-med-copy="' + escapeText(inst.address) + '">' + escapeText(tx('medCopyAddress')) + '</button>'
      : '';
    return ''
      + '<li class="p-med-finder__card">'
      +   '<span class="p-med-finder__region">' + region + '</span>'
      +   '<h3>' + name + '</h3>'
      +   (address ? '<address>' + address + '</address>' : '')
      +   '<div class="p-med-finder__actions">'
      +     copyBtn
      +     phoneBtn
      +     '<a href="' + naverHref + '" target="_blank" rel="noopener noreferrer">' + escapeText(tx('agentNaver')) + '</a>'
      +     '<a href="' + kakaoHref + '" target="_blank" rel="noopener noreferrer">' + escapeText(tx('agentKakao')) + '</a>'
      +   '</div>'
      +   '<p class="p-med-finder__call">' + escapeText(callNote()) + '</p>'
      +   '<details class="p-med-finder__card-source"><summary>' + escapeText([window.VisableJourneyText?.().source, inst.source_date].filter(Boolean).join(' · ')) + '</summary>'
      +   escapeText(tx('medSourceNote')) + '</details>'
      + '</li>';
  }
  function renderSlice() {
    const slice = filteredInstitutions.slice(0, visibleCount);
    if (filteredInstitutions.length === 0) {
      listEl.innerHTML = '';
      emptyEl.hidden = false;
      countEl.textContent = '';
      moreEl.hidden = true;
    } else {
      emptyEl.hidden = true;
      listEl.innerHTML = slice.map(buildCard).join('');
      if (visibleCount >= filteredInstitutions.length) {
        countEl.textContent = tx('medCountAll', { count: filteredInstitutions.length });
        moreEl.hidden = true;
      } else {
        countEl.textContent = tx('medCountShowing', { showing: slice.length, total: filteredInstitutions.length });
        moreEl.hidden = false;
      }
    }
  }
  function applyFilter() {
    if (!dataset.institutions.length) return;
    const kw = (keywordIn.value || '').trim().toLowerCase();
    const hasSearch = !!(activeRegion || kw.length >= 2);
    if (clearBtn) clearBtn.hidden = !(activeRegion || kw);
    if (!hasSearch) {
      promptEl.hidden = false;
      listEl.innerHTML = '';
      countEl.textContent = tx('medTotalCount', { count: dataset.institutions.length });
      emptyEl.hidden = true;
      moreEl.hidden = true;
      return;
    }
    promptEl.hidden = true;
    const regionSet = new Set((dataset.regions || []).map(regionKey));
    const kwRaw = (keywordIn.value || '').trim();
    const kwIsRegion = kwRaw.length > 0 && regionSet.has(regionKey(kwRaw));
    const matches = makeMatcher(kw);
    filteredInstitutions = dataset.institutions.filter(inst => {
      if (activeRegion && regionKey(inst.region) !== regionKey(activeRegion)) return false;
      if (kwIsRegion) return regionKey(inst.region) === regionKey(kwRaw);
      if (kw.length < 2) return true;
      if (!searchable.has(inst)) searchable.set(inst, directoryText(inst.region, districtFromAddress(inst.address), inst.institution_name, inst.address, inst.phone));
      return matches(searchable.get(inst));
    });
    visibleCount = PAGE_SIZE;
    renderSlice();
  }
  function setActiveChip(region) {
    activeRegion = region;
    regionSelect.value=region;
    if (chipsEl) {
      chipsEl.querySelectorAll('.p-med-finder__chip').forEach(function (btn) {
        btn.setAttribute('aria-pressed', btn.getAttribute('data-med-region') === region ? 'true' : 'false');
      });
    }
    applyFilter();
  }
  window.updateMedFinderLanguage = function () {
    for (const option of regionSelect.options) if(option.value) option.textContent=regionLabel(option.value);
    showPurpose();
    if (dataset.institutions.length) applyFilter();
  };
  function showError() {
    errorEl.hidden = false;
    listEl.innerHTML = '';
    countEl.textContent = '';
    emptyEl.hidden = true;
    promptEl.hidden = true;
    loadingEl.hidden = true;
    moreEl.hidden = true;
  }
  if (chipsEl) {
    chipsEl.addEventListener('click', function (ev) {
      const chip = ev.target.closest('.p-med-finder__chip');
      if (!chip) return;
      const region = chip.getAttribute('data-med-region') || '';
      setActiveChip(activeRegion === region ? '' : region);
    });
  }
  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      keywordIn.value = '';
      setActiveChip('');
      keywordIn.focus();
    });
  }
  listEl.addEventListener('click', function (ev) {
    const btn = ev.target.closest('button[data-med-copy]');
    if (!btn) return;
    ev.preventDefault();
    const addr = btn.getAttribute('data-med-copy') || '';
    if (!addr) return;
    copyToClipboard(addr).then(function () {
      if (typeof showToast === 'function') showToast(tx('medCopied'), 'success');
    }).catch(function () {
      if (typeof showToast === 'function') showToast(tx('medCopyFailed'), 'warning');
    });
  });
  if (showMoreBtn) {
    showMoreBtn.addEventListener('click', function () {
      visibleCount += PAGE_SIZE;
      renderSlice();
      nextResult(listEl,visibleCount-PAGE_SIZE);
    });
  }
  keywordIn.addEventListener('input', applyFilter);
  bindResultKey(keywordIn, listEl);

  function loadDataset() {
    loadingEl.hidden = false;
    promptEl.hidden = true;
    errorEl.hidden = true;
    Visable.data.fetchJsonWithTimeout('data/designated_medical_institutions_2026_11_02.json', 20000, { cache: 'no-cache' })
      .then(function (json) {
        if (!Array.isArray(json?.regions) || !Array.isArray(json?.institutions) || !json.institutions.length ||
            json.institutions.some(row => !row?.institution_name || !row.region)) {
          throw new Error('Invalid directory');
        }
        loadingEl.hidden = true;
        dataset.meta = json && json._meta ? json._meta : {};
        dataset.institutions = Array.isArray(json && json.institutions) ? json.institutions : [];
        dataset.regions = json.regions;
        regionSelect.options.length=1;
        for (const region of new Set(dataset.regions.map(regionKey))) regionSelect.add(new Option(regionLabel(region),region));
        regionSelect.disabled=false;
        setActiveChip(activeRegion);
      })
      .catch(function () {
        loadingEl.hidden = true;
        showError();
      });
  }
  if (retryBtn) retryBtn.addEventListener('click', loadDataset);
  loadingEl.setAttribute('role', 'status');
  root.closest('[role="dialog"]').addEventListener('visable:open', loadDataset, { once: true });
})();
