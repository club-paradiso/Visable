// @ts-nocheck
/**
 * Registered-agent finder and designated-hospital finder (Phase 3, moved verbatim from
 * index.html lines 25572-25775 and 25574-25773).
 * On first open, fetch data/agent_registry_2026-04-30.json and
 * data/designated_medical_institutions_2026_11_30.json with cache:'no-cache', use the inline globals
 * tx(), localizeRegion() and the paradiso-language-applied event, and expose window.updateAgentFinderLanguage /
 * window.updateMedFinderLanguage for applyLanguage() (compatibility surface, ADR-009).
 * Opening a finder is the only trigger for the first request. Reopening a loaded
 * finder keeps its filters. A failed request offers the existing retry button.
 * tests/golden/specs/finders.spec.mjs.
 */

// ── Registered immigration agent finder ──
/* 광주광역시 + 전라남도 → 전남광주통합특별시. The registry and the designated-hospital
   list are source files dated before/around the merger and still carry the old
   region names, so the data stays untouched and the finders group them here: one
   "광주·전남" choice matches every record of the old regions or the new name. */
const MERGED_REGION = '전남광주통합특별시';
const MERGED_MEMBERS = ['광주광역시', '전라남도', '광주', '전남', '전남광주', MERGED_REGION];
function regionKey(name) { const n = String(name == null ? '' : name).trim(); return MERGED_MEMBERS.indexOf(n) >= 0 ? MERGED_REGION : n; }
/* Compound everyday queries ("전남 목포 건강검진", "광주 병원", "경기도 광주시"):
   every token must match; a token that names a region matches that region
   (광주/전남 keep their old 관할 scope, 전남광주 means the whole merged
   region), category words are
   ignored, and 광주시 stays a city token so 경기도 광주시 never resolves to
   the merged region. */
const REGION_ALIASES = { '서울': '서울', '서울특별시': '서울', '부산': '부산', '부산광역시': '부산', '대구': '대구', '대구광역시': '대구', '인천': '인천', '인천광역시': '인천', '대전': '대전', '대전광역시': '대전', '울산': '울산', '울산광역시': '울산', '세종': '세종', '세종특별자치시': '세종', '경기': '경기', '경기도': '경기', '강원': '강원', '강원특별자치도': '강원', '충북': '충북', '충청북도': '충북', '충남': '충남', '충청남도': '충남', '전북': '전북', '전북특별자치도': '전북', '경북': '경북', '경상북도': '경북', '경남': '경남', '경상남도': '경남', '제주': '제주', '제주특별자치도': '제주', '광주': '광주', '광주광역시': '광주', '전남': '전남', '전라남도': '전남', '전남광주': MERGED_REGION, '전남광주통합특별시': MERGED_REGION, '광주특별시': MERGED_REGION };
const QUERY_STOPWORDS = new Set(['병원', '건강검진', '의료기관', '검진', 'hospital', 'clinic', 'medical']);
function tokenMatch(query, regionName, haystack) {
  const tokens = String(query || '').trim().toLowerCase().split(/\s+/).filter((t) => t && !QUERY_STOPWORDS.has(t));
  if (!tokens.length) return true;
  const hay = String(haystack || '').toLowerCase();
  return tokens.every((token) => {
    const region = REGION_ALIASES[token];
    if (region) { const rn = REGION_ALIASES[String(regionName || '').trim()] || String(regionName || '').trim(); return region === MERGED_REGION ? regionKey(regionName) === MERGED_REGION : rn === region; }
    return hay.indexOf(token) !== -1;
  });
}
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
  let selectedJejuCity = '';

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
    const phoneSafe = phone.replace(/[^0-9+\-]/g, '');
    const q = encodeURIComponent(a.map_query || a.address || a.name || '');
    const naverHref = 'https://map.naver.com/p/search/' + q;
    const kakaoHref = 'https://map.kakao.com/link/search/' + q;
    const phoneBtn = phone
      ? '<a href="tel:' + escapeText(phoneSafe) + '" rel="nofollow">' + escapeText(tx('agentPhone', { phone: displayPhone })) + '</a>'
      : '';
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
    const hasSearch = !!(region || kw || selectedJejuCity);
    if (!hasSearch) {
      promptEl.hidden = false;
      listEl.innerHTML = '';
      countEl.textContent = tx('agentTotalCount', { count: dataset.agencies.length }) || `총 ${dataset.agencies.length}개 기관`;
      emptyEl.hidden = true;
      moreEl.hidden = true;
      return;
    }
    promptEl.hidden = true;
    filteredAgencies = dataset.agencies.filter(function (a) {
      if (region && regionKey(a.region1 || a.province) !== regionKey(region)) return false;
      if (selectedJejuCity && (a.region2 || a.city_or_district) !== selectedJejuCity) return false;
      if (!kw) return true;
      const hay = (a.normalized_search_text || ((a.name || '') + ' ' + (a.address || '') + ' ' + (a.phone || '') + ' ' + (a.display_phone || '') + ' ' + (a.region1 || '') + ' ' + (a.region2 || '')));
      return tokenMatch(kw, a.region1 || a.province, hay);
    });
    visibleCount = PAGE_SIZE;
    renderSlice();
  }
  function populateRegions(regions) {
    regionSel.querySelectorAll('option:not([value=""])').forEach(function (opt) { opt.remove(); });
    const localize = (typeof localizeRegion === 'function') ? localizeRegion : function (r) { return r; };
    const seen = {};
    regions = regions.map(regionKey).filter(function (r) { return seen[r] ? false : (seen[r] = true); });
    const opts = regions.map(function (r) {
      // Value stays the Korean canonical (filtering keys on it); only the label localizes.
      return '<option value="' + escapeText(r) + '">' + escapeText(localize(r)) + '</option>';
    }).join('');
    regionSel.insertAdjacentHTML('beforeend', opts);
  }
  window.updateAgentFinderLanguage = function () {
    if (regionSel) {
      const allOption = regionSel.querySelector('option[value=""]');
      if (allOption) allOption.textContent = tx('agentRegionAll');
    }
    if (typeof localizeFinderRegions === 'function') localizeFinderRegions();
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
  });
  regionSel.addEventListener('change', applyFilter);
  keywordIn.addEventListener('input', applyFilter);
  window.addEventListener('paradiso-language-applied', applyFilter);
  const jejuFilterEl = document.getElementById('jejuRegionFilter');
  if (jejuFilterEl) {
    jejuFilterEl.addEventListener('click', function (ev) {
      const pill = ev.target.closest('.jeju-region-pill');
      if (!pill) return;
      const province = pill.dataset.region || '';
      selectedJejuCity = '';
      regionSel.value = province;
      jejuFilterEl.querySelectorAll('.jeju-region-pill').forEach(function (p) {
        p.classList.toggle('jeju-pill-active', p === pill);
        p.setAttribute('aria-pressed', p === pill ? 'true' : 'false');
      });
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
        if (!Array.isArray(json?.regions) || !Array.isArray(json?.agencies) || !json.agencies.length) {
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
        applyFilter();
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
    const phoneSafe = phone.replace(/[^0-9+\-]/g, '');
    const mapQuery = encodeURIComponent((inst.institution_name || '') + ' ' + (inst.address || ''));
    const naverHref = 'https://map.naver.com/p/search/' + mapQuery;
    const kakaoHref = 'https://map.kakao.com/link/search/' + mapQuery;
    const phoneBtn = phoneSafe
      ? '<a href="tel:' + escapeText(phoneSafe) + '" rel="nofollow">' + escapeText(tx('medPhone', { phone: phone })) + '</a>'
      : '';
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
      +   '<p class="p-med-finder__card-source">' + escapeText(tx('medSourceNote')) + '</p>'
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
    filteredInstitutions = dataset.institutions.filter(function (inst) {
      if (activeRegion && regionKey(inst.region) !== regionKey(activeRegion)) return false;
      if (kw.length < 2) return true;
      const hay = (inst.institution_name || '') + ' ' + (inst.address || '') + ' ' + (inst.region || '') + ' ' + (inst.phone || '');
      return tokenMatch(kw, inst.region, hay);
    });
    visibleCount = PAGE_SIZE;
    renderSlice();
  }
  function setActiveChip(region) {
    activeRegion = region;
    if (chipsEl) {
      chipsEl.querySelectorAll('.p-med-finder__chip').forEach(function (btn) {
        btn.setAttribute('aria-pressed', btn.getAttribute('data-med-region') === region ? 'true' : 'false');
      });
    }
    applyFilter();
  }
  window.updateMedFinderLanguage = function () {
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
    });
  }
  keywordIn.addEventListener('input', applyFilter);
  window.addEventListener('paradiso-language-applied', applyFilter);

  function loadDataset() {
    loadingEl.hidden = false;
    promptEl.hidden = true;
    errorEl.hidden = true;
    Visable.data.fetchJsonWithTimeout('data/designated_medical_institutions_2026_11_30.json', 20000, { cache: 'no-cache' })
      .then(function (json) {
        if (!Array.isArray(json?.regions) || !Array.isArray(json?.institutions) || !json.institutions.length) {
          throw new Error('Invalid directory');
        }
        loadingEl.hidden = true;
        dataset.meta = json && json._meta ? json._meta : {};
        dataset.institutions = Array.isArray(json && json.institutions) ? json.institutions : [];
        dataset.regions = Array.isArray(json && json.regions) ? json.regions : [];
        applyFilter();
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
