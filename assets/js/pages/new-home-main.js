(function () {
  "use strict";

  // ── State ──────────────────────────────────────────────────────────────
  var LANG_KEY = 'paradiso:language';
  var BRIGHT_KEY = 'paradiso:brightness';
  // Keep the site-wide order and selection even when the local guide is offline.
  var translations = window.VisableNationalityGuide;
  var translated = null;
  var languageVersion = 0;
  var releaseInitialLanguage = null;
  var LANG_ORDER = ['ko', 'en', 'zh-CN', 'zh-TW', 'ja', 'vi', 'tl', 'id', 'ru', 'fr', 'es', 'ar', 'de', 'tr', 'uk'];
  var LANG_SHORT = {
    ko: 'KO', en: 'EN', 'zh-CN': '简', 'zh-TW': '繁', ja: '日', vi: 'VI',
    tl: 'TL', id: 'ID', ru: 'RU', fr: 'FR', es: 'ES', ar: 'ع', de: 'DE', tr: 'TR', uk: 'UK'
  };
  var LANG_LABEL = {
    ko: '한국어', en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文', ja: '日本語',
    vi: 'Tiếng Việt', tl: 'Tagalog', id: 'Bahasa Indonesia', ru: 'Русский', fr: 'Français',
    es: 'Español', ar: 'العربية', de: 'Deutsch', tr: 'Türkçe', uk: 'Українська'
  };
  // Existing source editions stay intact. Only whole Korean display strings
  // can be looked up. Procedure values and route keys never pass through pick().
  function contentLocaleFor(sel) {
    if (sel === 'zh-TW' || sel === 'zh-CN') return 'zh-CN';
    if (sel === 'en') return 'en';
    return 'ko';
  }
  // Legacy Traditional Chinese conversion is retained for unavailable packs.
  var selectedLocale = initialSelection();
  var tradTW = (selectedLocale === 'zh-TW');
  var lang = contentLocaleFor(selectedLocale);
  var content = null;     // nationality_content.json
  var paths = null;       // nationality_paths.json (path catalog)
  var flows = null;       // nationality_flows.json (wizards)
  var sources = null;     // nationality_sources.json (registry)
  var chipMap = {};       // chip id -> chip
  var catMap = {};        // result-category id -> category
  var srcMap = {};        // sourceId -> source
  var lastFocus = null;
  var activeOverlay = null;
  var activeRebuild = null; // re-render hook for the open modal on language switch

  function copy(){return window.VisableNationalityText(selectedLocale);}
  function initialSelection() {
    var requested = new URLSearchParams(location.search).get('lang');
    if (LANG_ORDER.includes(requested)) return requested;
    try {
      // Read the shared global choice WITHOUT coercion: any canonical site locale
      // stays selected as-is (content falls back to ko via pick() if untranslated
      // here). Garbage/unknown falls through to the navigator hint, then ko.
      var raw = (localStorage.getItem(LANG_KEY) || '');
      if (LANG_ORDER.indexOf(raw) >= 0) return raw;
    } catch (e) {}
    try {
      if ((navigator.language || '').toLowerCase().indexOf('en') === 0) return 'en';
    } catch (e) {}
    return 'ko';
  }
  function applyTradLayer(on) {
    try { var zt = window.ParadisoZhT; if (!zt) return; if (on) { if (!zt.isActive()) zt.start(); } else if (zt.isActive()) { zt.stop(); } } catch (e) {}
  }

  function pick(node) {
    if (node == null) return '';
    if (typeof node === 'string') return node;
    if (typeof node === 'object') {
      if (translated && node.ko != null) {
        var label = translated(node.ko);
        if (label) return label;
      }
      if (node[lang] != null) return node[lang];
      if (node.ko != null) return node.ko;
      if (node.en != null) return node.en;
    }
    return '';
  }

  function resolve(root, dotted) {
    return dotted.split('.').reduce(function (acc, k) { return acc == null ? acc : acc[k]; }, root);
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  // ── Status chips ───────────────────────────────────────────────────────
  function chipHtml(id) {
    var c = chipMap[id];
    if (!c) return '';
    return '<span class="nh-chip" data-tone="' + esc(c.tone) + '"><span class="nh-chip-glyph" aria-hidden="true">' +
      esc(c.icon) + '</span>' + esc(pick(c)) + '</span>';
  }

  // ── Static text binding: elements carry a dotted content path attribute ──
  function sourceEdition() {
    return translated || tradTW ? selectedLocale : lang;
  }
  // The title, navigation and task links do not depend on the large guide.
  // Only activate the questionnaires once the original data is available.
  function renderEntry() {
    document.querySelectorAll('[data-nh]').forEach(function (node) {
      node.textContent=copy()[node.dataset.nh] || window.VisableJourneyText(selectedLocale)[node.dataset.nh];
      node.lang=selectedLocale;
      node.dir='auto';
      if (node.tagName==='BUTTON') node.disabled=!content;
    });
    document.title=copy().title + ' | New Home · Visable';
    var taskLink=document.getElementById('nhPrepare');
    if(taskLink){
      taskLink.href='prepare.html?procedure=naturalization&lang='+encodeURIComponent(selectedLocale);
      taskLink.textContent=copy().prepare;
      taskLink.lang=selectedLocale;
      window.VisablePreparationTransfer?.bind(taskLink);
    }
  }
  function applyStatic() {
    document.documentElement.lang = selectedLocale;
    // Keep the language of the evidence explicit even when the service menu
    // can offer more locales than the editorial text.
    var edition = sourceEdition();
    document.documentElement.dir = selectedLocale === 'ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('main,footer,.nh-modal-overlay').forEach(function (node) {
      node.lang = edition;
      node.dir = edition === 'ar' ? 'rtl' : 'ltr';
    });
    document.querySelector('.skip-link').textContent = pick({ko:'본문 바로가기',en:'Skip to content','zh-CN':'跳至正文'});
    document.getElementById('journeySteps').setAttribute('aria-label',
      pick({ko:'정착 여정 단계',en:'Steps to settling in','zh-CN':'定居历程'}));
    renderEntry();
    applyTradLayer(tradTW && !translated);
    document.querySelectorAll('[data-c]').forEach(function (node) {
      var val = resolve(content, node.getAttribute('data-c'));
      if (val != null) node.textContent = pick(val);
    });
    var jump = document.getElementById('nhJump');
    jump.setAttribute('aria-label',copy().sections);
    // A non-selectable caption lets someone choose the same section
    // again to return to its start after a long checklist.
    var here = document.querySelector('.nh-section-nav a[aria-current="true"]');
    var caption = new Option(here?.textContent || copy().sections, '', true, true);
    caption.hidden = true;
    caption.disabled = true;
    jump.replaceChildren(caption);
    document.querySelectorAll('.nh-section-nav a').forEach(function (link) {
      jump.add(new Option(link.textContent,link.hash.slice(1)));
    });
    jump.onchange=function(){
      var section=document.getElementById(jump.value);
      if (section) {
        section.tabIndex=-1;
        section.focus({preventScroll:true});
        if (location.hash==='#'+jump.value) scrollTo(jump.value);
        else location.hash=jump.value;
      }
      jump.selectedIndex=0;
    };
    var languageLabel = pick({ ko: '언어 선택', en: 'Choose language', 'zh-CN': '选择语言' });
    document.getElementById('nhLangMenu').setAttribute('aria-label', languageLabel);
    var langBtn = document.getElementById('langBtn');
    // Show the CURRENT selected locale, not the fallback content locale.
    if (langBtn) {
      // Same control as the Visable landing: code badge + native name.
      langBtn.innerHTML = '<span class="nh-lang-code" aria-hidden="true">' + esc(LANG_SHORT[selectedLocale] || LANG_SHORT.ko) + '</span> ' +
        '<span class="nh-lang-name">' + esc(LANG_LABEL[selectedLocale] || selectedLocale) + '</span>';
      langBtn.setAttribute('data-s2t', 'off');
      langBtn.setAttribute('aria-label', languageLabel + ' · ' + (LANG_SHORT[selectedLocale] || LANG_SHORT.ko) + ' ' + (LANG_LABEL[selectedLocale] || selectedLocale));
    }
    if (document.getElementById('nhLangMenu').classList.contains('open')) renderLangMenu();
    updateLangNote(selectedLocale);
    // Locale-aware accessibility labels. These are attributes, so applyStatic's
    // [data-c] textContent pass does not reach them — they must be swapped here so
    // English-mode screen-reader users do not hear Korean labels.
    var a11y = { brightBtn: content.ui.brightnessToggle, close: content.ui.modalClose };
    var brightBtnEl = document.getElementById('brightBtn');
    if (brightBtnEl) brightBtnEl.setAttribute('aria-label', pick(a11y.brightBtn));
    document.querySelectorAll('[data-action="close-modal"]').forEach(function (n) {
      n.setAttribute('aria-label', pick(a11y.close));
    });
  }

  // ── Renderers ────────────────────────────────────────────────────────────
  // Two tiers: the two interactive starting points (readiness check, path
  // finder) lead; the six guides/tools below read as one index. Order and copy
  // come from nationality_content.json unchanged.
  var PRIMARY_FEATURES = ['readiness', 'pathfinder'];
  function featureCard(f, index, primary) {
    var card = el('button', 'nh-card' + (primary ? ' nh-card--primary' : ''));
    card.type = 'button';
    card.setAttribute('data-action', f.action);
    card.setAttribute('data-variant', f.id);
    card.innerHTML =
      // 한 글자 타일(확정 시안 122:13-14). glyph 가 없으면 순번을 쓴다.
      '<span class="nh-card-icon" aria-hidden="true">' + esc(f.glyph || String(index + 1).padStart(2, '0')) + '</span>' +
      '<span class="nh-card-body">' +
      '<span class="nh-card-label">' + esc(pick(f.label)) + '</span>' +
      '<span class="nh-card-desc">' + esc(pick(f.desc)) + '</span>' +
      '<span class="nh-card-cta">' + esc(pick(f.cta)) + '</span>' +
      '</span>';
    return card;
  }
  function renderFeatures() {
    var grid = document.getElementById('featureGrid');
    grid.innerHTML = '';
    var start = el('div', 'nh-start');
    var index = el('div', 'nh-index');
    content.features.forEach(function (f, i) {
      var primary = PRIMARY_FEATURES.indexOf(f.id) >= 0;
      (primary ? start : index).appendChild(featureCard(f, i, primary));
    });
    grid.appendChild(start);
    grid.appendChild(index);
  }

  function renderPathway() {
    var ol = document.getElementById('pathwaySteps');
    ol.innerHTML = '';
    (pick(content.pathwayPreview.steps) || []).forEach(function (s) {
      ol.appendChild(el('li', null, esc(s)));
    });
    renderJourney();
  }

  // 정착 여정 스테퍼 — 확정 시안 123:9. 원 + 연결선 + 라벨.
  // 시안의 ✓ 는 "스크롤에 따라 한 걸음씩 그려지는 길"이라는 연출이지
  // 사용자의 실제 진행 상황이 아니다. 개인 진행이나 심사 결과로 읽히지
  // 않도록 아래에 그 뜻을 명시하고, 원 안에는 항상 단계 번호를 쓴다.
  function renderJourney() {
    var wrap = document.getElementById('journeySteps');
    if (!wrap) return;
    var stages = pick(content.pathwayPreview.stages) || [];
    wrap.innerHTML = '';
    stages.forEach(function (label, i) {
      if (i > 0) { var link = el('span', 'nh-journey-link'); link.setAttribute('aria-hidden', 'true'); wrap.appendChild(link); }
      var step = el('span', 'nh-journey-step',
        '<span class="nh-journey-dot">' + (i + 1) + '</span>' +
        '<span class="nh-journey-label">' + esc(label) + '</span>');
      step.setAttribute('role', 'listitem');
      wrap.appendChild(step);
    });
    observeJourney(wrap);
  }

  function observeJourney(wrap) {
    var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var steps = wrap.querySelectorAll('.nh-journey-step');
    var links = wrap.querySelectorAll('.nh-journey-link');
    function draw() {
      steps.forEach(function (n, i) { setTimeout(function () { n.classList.add('is-drawn'); }, reduce ? 0 : i * 140); });
      links.forEach(function (n, i) { setTimeout(function () { n.classList.add('is-drawn'); }, reduce ? 0 : 70 + i * 140); });
    }
    if (!('IntersectionObserver' in window)) { draw(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) { draw(); io.disconnect(); } });
    }, { threshold: 0.35 });
    io.observe(wrap);
  }

  // Field helpers: support both {ko,en} objects and Ko/En-suffixed fields.
  function fld(obj, base) {
    if (!obj) return '';
    if (obj[base] != null) return pick(obj[base]);
    var ko = obj[base + 'Ko'], en = obj[base + 'En'];
    if (ko != null || en != null) return pick({ ko: ko, en: en });
    return '';
  }
  function fldArr(obj, base) {
    var v = obj && obj[base];
    if (!v) return [];
    if (Array.isArray(v)) return v;
    var a = pick(v);
    return Array.isArray(a) ? a : [];
  }
  function srcTitle(s) { return (lang === 'en' && s.titleEn) ? s.titleEn : s.title; }
  function registryTitle(s) {
    return ' lang="' + (lang === 'en' && s.titleEn ? 'en' : 'ko') + '" dir="ltr"';
  }
  function registryText(value) {
    return '<bdi dir="ltr" lang="' + (lang === 'en' ? 'en' : 'ko') + '">' + esc(value) + '</bdi>';
  }
  function sourceById(id) { return srcMap[id]; }
  function sourceClassLabel(s) {
    var labels = content && content.ui && content.ui.sourceClassLabels;
    return labels && labels[s.sourceClass] ? pick(labels[s.sourceClass]) : (s.sourceType || '');
  }
  function srcChipsHtml(ids) {
    if (!ids || !ids.length) return '';
    var chips = ids.map(function (id) {
      var s = srcMap[id];
      if (!s) return '';
      return '<a class="nh-src-chip"' + registryTitle(s) + ' href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(srcTitle(s)) + '</a>';
    }).join('');
    return '<div class="nh-src-chips">' + chips + '</div>';
  }

  function lawNote(key) {
    return translations?.reference(key, pick, pick(content.ui.sourceEffectiveLabel), sourceEdition());
  }
  function richPathCardHtml(p) {
    var li = function (s) { return '<li>' + esc(s) + '</li>'; };
    var kc = fldArr(p, 'keyChecks').map(li).join('');
    // These are examples of circumstances to clarify, not eligibility
    // criteria, intake questions or items to count as prepared.
    var notes = fldArr(p, 'riskFlags').map(li).join('');
    var ask = pick({
      ko: '이럴 때는 관할기관에 확인하세요',
      en: 'Ask the relevant office if any of these apply',
      'zh-CN': '遇到以下情况，请向主管机关确认'
    });
    var ev = fldArr(p, 'requiredEvidenceGroups').length;
    var ns = fldArr(p, 'nextSteps').map(li).join('');
    var pathIndex = (paths.paths || []).findIndex(function (item) { return item.id === p.id; });
    var pathNumber = String(pathIndex >= 0 ? pathIndex + 1 : 1).padStart(2, '0');
    return '<div class="nh-path-card" data-path="' + esc(p.id) + '">' +
      '<button type="button" class="nh-path-head" aria-expanded="false">' +
      '<span class="nh-path-icon" aria-hidden="true">' + pathNumber + '</span>' +
      '<span class="nh-path-head-text"><strong>' + esc(fld(p, 'title')) + '</strong>' +
      '<span>' + esc(fld(p, 'summary')) + '</span></span>' +
      chipHtml(p.chip) +
      '<span class="nh-path-toggle" aria-hidden="true">▾</span>' +
      '</button>' +
      '<div class="nh-path-body"><div class="nh-path-detail">' +
      '<div><h5>' + esc(pick(content.ui.whoLabel)) + '</h5><ul><li>' + esc(fld(p, 'who')) + '</li></ul></div>' +
      (kc ? '<div><h5>' + esc(pick(content.ui.keyChecksLabel)) + '</h5><ul>' + kc + '</ul></div>' : '') +
      (notes ? '<div class="nh-case-notes"><h5>' + esc(ask) + '</h5><ul>' + notes + '</ul></div>' : '') +
      (ev ? '<div><h5>' + esc(pick(content.ui.evidenceLabel)) + '</h5><div class="nh-marks"></div><div class="nh-evidence"></div></div>' : '') +
      (ns ? '<div><h5>' + esc(pick(content.ui.nextStepsLabel)) + '</h5><ul>' + ns + '</ul></div>' : '') +
      '<div class="nh-path-caution">' + esc(fld(p, 'caution')) + '</div>' +
      '<div><h5>' + esc(pick(content.ui.sourcesLabel)) + '</h5>' + srcChipsHtml(p.sourceIds) + '</div>' +
      '</div></div>' +
      '</div>';
  }
  // Let readers compare exactly the same path in Korean without losing
  // their place, changing language or creating a second set of checkboxes.
  function compareGuide(host, build) {
    if (!host || sourceEdition() === 'ko') return;
    var details = el('details', 'nh-original');
    var label = pick({ko:'한국어 안내 보기',en:'Read the Korean guide','zh-CN':'查看韩文说明'});
    details.appendChild(el('summary', null, esc(label)));
    details.addEventListener('toggle', function () {
      if (!details.open || details.childElementCount > 1) return;
      var original = el('div');
      original.lang = 'ko';
      original.dir = 'ltr';
      original.setAttribute('data-s2t', 'off');
      build(original);
      details.appendChild(original);
    });
    host.after(details);
  }

  function originalPath(original, path) {
    function section(title, rows) {
      if (!Array.isArray(rows) || !rows.length) return;
      var list = el('ul');
      rows.forEach(function (line) { list.appendChild(el('li', null, esc(line))); });
      original.append(el('h5', null, esc(title)), list);
    }
    original.append(el('strong', null, esc(path.titleKo)), el('p', null, esc(path.summaryKo)));
    section(content.ui.whoLabel.ko, [path.whoKo]);
    section(content.ui.keyChecksLabel.ko, path.keyChecks?.ko);
    section('이럴 때는 관할기관에 확인하세요', path.riskFlags?.ko);
    section(content.ui.evidenceLabel.ko, path.requiredEvidenceGroups?.ko);
    section(content.ui.nextStepsLabel.ko, path.nextSteps?.ko);
    original.appendChild(el('p', null, esc(path.cautionKo)));
  }

  function wirePathCards(container, coveredPath) {
    container.querySelectorAll('.nh-path-head').forEach(function (head) {
      var card = head.closest('.nh-path-card');
      var group = card.querySelector('.nh-evidence');
      var path=pathById(card.dataset.path);
      if (group && path) {
        if ((container.id !== 'detailBody' || path.id==='family') && path.id !== coveredPath) {
          var note = lawNote(path.id);
          if (note) card.querySelector('.nh-path-detail').prepend(note);
        }
        if (fld(path,'summary') !== path.summaryKo)
          compareGuide(card.querySelector('.nh-path-caution'), function (original) { originalPath(original, path); });
        fldArr(path,'requiredEvidenceGroups').forEach(function(label,index){
          group.append(reviewItem('evidence.'+path.id+'.'+index,label));
        });
        trackReview(card.querySelector('.nh-marks'),group);
      }
      head.addEventListener('click', function () {
        var open = card.classList.toggle('open');
        head.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    });
  }

  function renderKiip() {
    var k = content.kiip;
    var box = document.getElementById('kiipBody');
    if (!box) return;
    var html = '';
    html += '<p class="nh-section-intro">' + esc(pick(k.intro)) + '</p>';
    html += '<div class="nh-kiip-card"><h3>KIIP</h3><p>' + esc(pick(k.whatIs)) + '</p></div>';
    html += '<div class="nh-kiip-card"><p>' + esc(pick(k.distinction)) + '</p></div>';
    html += '<div class="nh-sub-grid">';
    k.subsections.forEach(function (s) {
      html += '<div class="nh-sub-item"><h3>' + esc(pick(s.label)) + '</h3><p>' + esc(pick(s.desc)) + '</p>' + srcChipsHtml(s.sourceIds) + '</div>';
    });
    html += '</div>';
    var helps = (pick(k.helps) || []).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('');
    var nots = (pick(k.notClaims) || []).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('');
    var helpsTitle = pick({ko:'New Home이 돕는 것',en:'What New Home helps with','zh-CN':'New Home 能帮的'});
    var notsTitle = pick({ko:'New Home이 단정하지 않는 것',en:"What New Home won't claim",'zh-CN':'New Home 不会断定的'});
    html += '<div class="nh-cols">' +
      '<div class="nh-pill-card"><h4>' + esc(helpsTitle) + '</h4><ul class="nh-pill-list yes">' + helps + '</ul></div>' +
      '<div class="nh-pill-card"><h4>' + esc(notsTitle) + '</h4><ul class="nh-pill-list no">' + nots + '</ul></div>' +
      '</div>';
    html += '<p class="nh-inline-note">' + esc(pick(k.note)) + '</p>';
    box.innerHTML = html;
  }

  // Track only which lines the reader has reviewed in this document. Never
  // store the wizard's answers or infer that the person qualifies or filed.
  var reviewed = new Set();
  function reviewItem(key, label) {
    var row=el('label','nh-review-item');
    var box=document.createElement('input');
    box.type='checkbox';
    box.autocomplete='off';
    box.checked=reviewed.has(key);
    box.dataset.read=key;
    row.append(box,el('strong',null,esc(label)));
    return row;
  }
  function trackReview(host, list) {
    var panel=el('div','nh-review');
    panel.lang=selectedLocale;
    panel.dir=selectedLocale==='ar'?'rtl':'ltr';
    var boxes=Array.from(list.querySelectorAll('input[data-read]'));
    var status=el('output');
    var clear=el('button',null,esc(copy().clear));
    clear.type='button';
    function sync(){
      var count=boxes.filter(function(box){ return box.checked; }).length;
      status.textContent=copy().reviewed+' '+count+' / '+boxes.length;
      clear.disabled=!count;
    }
    boxes.forEach(function(box){
      box.onchange=function(){
        if (box.checked) reviewed.add(box.dataset.read);
        else reviewed.delete(box.dataset.read);
        sync();
      };
    });
    clear.onclick=function(){
      boxes.forEach(function(box){reviewed.delete(box.dataset.read); box.checked=false;});
      sync();
      boxes[0]?.focus();
    };
    panel.append(el('p',null,esc(copy().scope)),status,clear);
    host.replaceChildren(panel);
    sync();
  }

  function renderAfter() {
    var list = document.getElementById('afterList');
    list.replaceChildren();
    content.afterApproval.groups.forEach(function (g) {
      var row=document.createElement('li');
      var caution=g.caution ? ' <span class="nh-check-caution">'+esc(pick(g.caution))+'</span>' : '';
      row.append(reviewItem('after.'+g.id,pick(g.label)),el('div','nh-check-body',
        '<span>' + esc(pick(g.explain)) + ' · ' + esc(pick(g.prepare)) + caution + '</span>' +
        srcChipsHtml(g.sourceIds)));
      if (g.id === 'gazette' || g.id === 'foreign-nat') {
        var note = lawNote(g.id);
        if (note) row.querySelector('.nh-check-body').append(note);
      }
      list.append(row);
    });
    trackReview(document.getElementById('nhAfterProgress'),list);
  }

  function renderHub() {
    var grid = document.getElementById('hubGrid');
    grid.innerHTML = '';
    grid.className = '';
    // Group by stable source key, even if two captions look the same.
    var byGroup = new Map();
    content.hub.items.forEach(function (it) {
      var key = it.groupKo || '기타';
      if (!byGroup.has(key)) byGroup.set(key, []);
      byGroup.get(key).push(it);
    });
    byGroup.forEach(function (items, key) {
      var section = el('div', 'nh-hub-group');
      section.appendChild(el('p', 'nh-hub-group-title', esc(fld(items[0],'group') || key)));
      var cards = el('div', 'nh-hub-grid');
      items.forEach(function (it) {
        var b = el('button', 'nh-hub-item');
        b.type = 'button';
        b.setAttribute('data-action', 'open-hub');
        b.setAttribute('data-id', it.id);
        b.innerHTML = '<h3>' + esc(pick(it.label)) + '</h3><p>' + esc(pick(it.desc)) + '</p>';
        cards.appendChild(b);
      });
      section.appendChild(cards);
      grid.appendChild(section);
    });
  }

  function renderSources() {
    var panel = document.getElementById('sourcePanel');
    if (!panel || !sources) return;
    panel.innerHTML = '';
    var verify = pick(content.ui.verifyBadge);
    // These dates describe the checked edition. A scheduled amendment in an
    // old registry is never evidence that the law is still pending (or that a
    // particular provision applies). Keep the source notes as dated history.
    var amendment=sourceById('law-nationality-act-2026-amendment');
    var today=new Date(Date.now()+9*60*60*1000).toISOString().slice(0,10);
    var review=amendment && amendment.effectiveDate && amendment.effectiveDate<=today;
    (sources.groups || []).forEach(function (grp) {
      var items = (sources.sources || []).filter(function (s) { return s.group === grp.id; });
      if (!items.length) return;
      var wrap = el('div', 'nh-source-group');
      wrap.appendChild(el('p', 'nh-source-group-title', esc(pick(grp))));
      items.forEach(function (s) {
        var flag = s.contentVerified ? '' : '<span class="nh-source-flag">' + esc(verify) + '</span>';
        var historical = review && (s===amendment || s.sourceId==='law-nationality-act');
        var recordedBadge = s.reflection==='correction_signal_only' ? pick(content.ui.futureEffectiveBadge) : '';
        if (historical) flag += '<span class="nh-source-flag" lang="'+esc(selectedLocale)+'" dir="auto">'+esc(copy().now)+'</span>';
        else if (recordedBadge) flag += '<span class="nh-source-flag">' + esc(recordedBadge) + '</span>';
        var nav = (lang === 'en' ? s.navHintEn : s.navHintKo) || '';
        var scope = (lang === 'en' ? s.scopeEn : s.scopeKo) || '';
        var jurisdiction = (lang === 'en' ? s.jurisdictionEn : s.jurisdictionKo) || '';
        var meta = [];
        if (s.publisher) meta.push('<bdi dir="auto">' + esc(s.publisher) + '</bdi>');
        if (jurisdiction) meta.push(registryText(jurisdiction));
        if (s.sourceDate) meta.push(esc(pick(content.ui.sourceDateLabel)) + ' ' + esc(s.sourceDate));
        if (s.lastUpdated) meta.push(esc(pick(content.ui.sourceUpdatedLabel)) + ' ' + esc(s.lastUpdated));
        if (s.effectiveDate) meta.push(esc(pick(content.ui.sourceEffectiveLabel)) + ' ' + esc(s.effectiveDate));
        if (s.accessedAt) meta.push(esc(pick(content.ui.sourceAccessedLabel)) + ' ' + esc(s.accessedAt));
        wrap.appendChild(el('div', 'nh-source-card',
          '<div class="nh-source-card-top">' +
          '<a class="nh-source-link"' + registryTitle(s) + ' href="' + esc(s.url) + '" target="_blank" rel="noopener noreferrer">' + esc(historical ? srcTitle(s).split(' - ')[0] : srcTitle(s)) + '</a>' +
          '<span class="nh-source-type">' + esc(sourceClassLabel(s)) + '</span>' + flag + '</div>' +
          (historical && recordedBadge ? '<p class="nh-recorded"><span lang="'+esc(selectedLocale)+'" dir="auto">'+esc(copy().recorded)+'</span> ('+esc(s.accessedAt)+') · <q>'+esc(recordedBadge)+'</q></p>' : '') +
          (historical ? '<details class="nh-archive"><summary lang="'+esc(selectedLocale)+'" dir="auto">'+esc(copy().recorded)+' · '+esc(s.accessedAt)+'</summary><p'+registryTitle(s)+'>'+esc(srcTitle(s))+'</p>' : '') +
          (scope ? '<p class="nh-source-scope"><strong>' + esc(pick(content.ui.sourceScopeLabel)) + ':</strong> ' + registryText(scope) + '</p>' : '') +
          (nav ? '<div class="nh-source-nav">' + esc(pick(content.ui.navLabel)) + ': ' + registryText(nav) + '</div>' : '') +
          (meta.length ? '<div class="nh-source-meta">' + meta.map(function (item) { return '<span>' + item + '</span>'; }).join('') + '</div>' : '') +
          (historical ? '</details>' : '')));
      });
      panel.appendChild(wrap);
    });
  }

  function renderAll() {
    // The delegated click handler (incl. the language toggle) is live before the
    // content JSON resolves; without content the renderers below dereference null
    // (content.features/…) and throw. No-op until the payload has loaded — boot()
    // calls renderAll again once it is ready.
    if (!content) return;
    applyStatic();
    renderFeatures();
    renderPathway();
    renderKiip();
    renderAfter();
    renderHub();
    renderSources();
    // A language file may arrive after opening a sheet. Restore the
    // launcher that was rebuilt above, not a detached button.
    if (lastFocus && !lastFocus.isConnected) {
      var source = lastFocus.dataset;
      lastFocus = Array.from(document.querySelectorAll('.nh-hub-item,.nh-card')).find(function (button) {
        return button.dataset.action === source.action && button.dataset.id === source.id &&
          button.dataset.variant === source.variant;
      });
    }
    if (activeOverlay && activeRebuild) {
      var expanded = Array.from(activeOverlay.querySelectorAll('.nh-path-card.open')).map(function (card) {
        return card.dataset.path;
      });
      var focus = document.activeElement;
      activeRebuild();
      activeOverlay.querySelectorAll('.nh-path-card').forEach(function (card) {
        if (expanded.includes(card.dataset.path)) {
          card.classList.add('open');
          card.querySelector('.nh-path-head').setAttribute('aria-expanded', 'true');
        }
      });
      if (focus?.matches('input[type=radio],input[data-read]')) {
        var same = Array.from(activeOverlay.querySelectorAll('input')).find(function (input) {
          return input.name === focus.name && input.value === focus.value &&
            input.dataset.read === focus.dataset.read;
        });
        if (same) same.focus();
      }
    }
  }

  // ── Modal plumbing ───────────────────────────────────────────────────────
  function focusables(container) {
    return Array.prototype.slice.call(container.querySelectorAll(
      'button, [href], input, select, textarea, details > summary, [tabindex]:not([tabindex="-1"])'
    )).filter(function (n) { return !n.disabled && n.offsetParent !== null; });
  }

  function trap(e) {
    if (document.querySelector('dialog[open]')) return;
    if (e.key !== 'Tab' || !activeOverlay) return;
    var f = focusables(activeOverlay);
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  // A neutral history marker lets mobile Back dismiss a sheet. Neither
  // the selected path nor any answers belong in history, URLs or storage.
  var background=[];
  var launcher=null;
  var returningTo=null;
  function openOverlay(id, rebuild) {
    var ov = document.getElementById(id);
    if (!ov) return;
    if (!activeOverlay) {
      lastFocus=launcher || document.activeElement;
      if (!history.state?.nhSheet) history.pushState({nhSheet:true},'');
      background=Array.from(document.querySelectorAll('body > header,body > nav,body > main,body > footer,.skip-link'))
        .filter(function(node){return !node.inert;});
      background.forEach(function(node){node.inert=true;});
    }
    activeOverlay = ov;
    activeRebuild = rebuild || null;
    ov.classList.add('active');
    ov.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', trap);
    var preferred = ov.querySelector('legend[tabindex="-1"], [data-nh-result] h3[tabindex="-1"]');
    var f = focusables(ov);
    if (preferred) preferred.focus();
    else if (f.length) f[0].focus();
  }

  function closeOverlay(keepEntry) {
    if (!activeOverlay) return;
    var sheet=activeOverlay;
    activeOverlay=null;
    activeRebuild=null;
    document.body.style.overflow='';
    document.removeEventListener('keydown',trap);
    background.forEach(function(node){node.inert=false;});
    background=[];
    var trigger = lastFocus;
    if (trigger?.isConnected) trigger.focus({preventScroll:true});
    lastFocus=null;
    sheet.classList.remove('active');
    sheet.setAttribute('aria-hidden','true');
    sheet.querySelector('.nh-modal-body').replaceChildren();
    sheet.querySelector('.nh-modal-foot').replaceChildren();
    readinessAnswers={};
    pfAnswers={};
    if (!keepEntry && history.state?.nhSheet) {
      returningTo = trigger;
      history.back();
    }
  }
  window.addEventListener('popstate',function(){
    var trigger = activeOverlay ? lastFocus : returningTo;
    returningTo = null;
    if (activeOverlay) closeOverlay(true);
    if (trigger && languageVersion) syncLocaleParam();
    // Restoring a #section history entry can clear focus again on either
    // side of popstate. Respect any new interaction while the browser settles.
    if (trigger && location.hash) requestAnimationFrame(function () {
      var anchor = document.getElementById(location.hash.slice(1));
      if (!activeOverlay && trigger.isConnected &&
          (document.activeElement === document.body || document.activeElement === anchor)) {
        trigger.focus({preventScroll:true});
      }
    });
  });

  function editAnswers(foot,rebuild) {
    var back=el('button','nh-btn-sm',esc(pick(content.ui.back)));
    back.type='button';
    back.onclick=rebuild;
    foot.append(back);
  }

  // ── Readiness check (one question per screen) ──────────────────────────────
  var readinessAnswers = {};
  var readinessStep = 0;

  function fillTemplate(str, vars) {
    return String(str == null ? '' : str).replace(/\{(\w+)\}/g, function (m, k) {
      return vars[k] != null ? vars[k] : m;
    });
  }

  function buildReadinessStep() {
    var r = flows.readiness;
    var qs = r.questions;
    if (readinessStep < 0) readinessStep = 0;
    if (readinessStep >= qs.length) { showReadinessResult(); return; }
    var q = qs[readinessStep];
    var isLast = readinessStep === qs.length - 1;
    document.getElementById('readinessTitle').textContent = pick(r.title);
    var body = document.getElementById('readinessBody');
    var foot = document.getElementById('readinessFoot');

    body.innerHTML = '';
    var progressText = fillTemplate(pick(r.progressLabel), { current: readinessStep + 1, total: qs.length });
    var progress = el('p', 'nh-progress', esc(progressText));
    progress.setAttribute('role', 'progressbar');
    progress.setAttribute('aria-valuemin', '1');
    progress.setAttribute('aria-labelledby','readinessTitle');
    progress.setAttribute('aria-valuemax', String(qs.length));
    progress.setAttribute('aria-valuenow', String(readinessStep + 1));
    progress.setAttribute('aria-valuetext', progressText);
    body.appendChild(progress);
    if (readinessStep === 0) body.appendChild(el('p', 'nh-section-intro', esc(pick(r.intro))));

    var fs = el('fieldset', 'nh-q');
    var legend = el('legend', null, esc(pick(q.q)));
    legend.setAttribute('tabindex', '-1');
    fs.appendChild(legend);
    var opts = el('div', 'nh-q-options');
    q.options.forEach(function (o) {
      var checked = readinessAnswers[q.id] === o.value ? ' checked' : '';
      var label = el('label', 'nh-opt',
        '<input type="radio" autocomplete="off" name="' + esc(q.id) + '" value="' + esc(o.value) + '"' + checked + '>' +
        '<span>' + esc(pick(o.label)) + '</span>');
      opts.appendChild(label);
    });
    fs.appendChild(opts);
    body.appendChild(fs);

    foot.innerHTML = '';
    // 확정 시안(116:27, "Btn / 닫기 — 라이브 미구현 · 반영 후보")대로 첫 질문에서는
    // 비어 있던 '이전' 자리에 '닫기'를 둔다. 헤더 ✕ 만으로도 나갈 수는 있었지만,
    // 푸터에서 손이 머무는 자리에 나가는 길이 없던 것이 시안이 지적한 지점이다.
    var back;
    if (readinessStep === 0) {
      back = el('button', 'nh-btn-sm', esc(pick(content.ui.close)));
      back.type = 'button';
      back.addEventListener('click', function () { closeOverlay(); });
    } else {
      back = el('button', 'nh-btn-sm', esc(pick(content.ui.back)));
      back.type = 'button';
      back.addEventListener('click', function () { readinessStep--; buildReadinessStep(); });
    }

    var next = el('button', 'nh-btn-sm primary', esc(pick(isLast ? content.ui.viewResult : content.ui.next)));
    next.type = 'button';
    next.disabled = readinessAnswers[q.id] == null;
    next.addEventListener('click', function () {
      if (readinessAnswers[q.id] == null) return;
      if (isLast) showReadinessResult();
      else { readinessStep++; buildReadinessStep(); }
    });

    opts.addEventListener('change', function (e) {
      if (e.target && e.target.name) {
        readinessAnswers[e.target.name] = e.target.value;
        next.disabled = false;
      }
    });

    foot.appendChild(back);
    foot.appendChild(next);
    body.scrollTop=0;
    legend.focus({preventScroll:true});
  }

  function evaluateReadiness(a) {
    var cats = { review: [], firstcheck: [], materials: [], official: [], risk: [] };
    var addP = function (id) { if (cats.review.indexOf(id) < 0) cats.review.push(id); };
    var addN = function (c, m) { if (cats[c].indexOf(m) < 0) cats[c].push(m); };
    var hasF5 = a.r_status === 'f5';

    if (a.r_spouse === 'intact' || a.r_spouse === 'changed') addP('marriage');
    if (a.r_family === 'parent') {
      // One answer covers current and former parental nationality. It
      // cannot identify which provision, if any, applies.
      addP('determination'); addP('family'); addP('special');
    }
    if (a.r_family === 'selfPast') { addP('restoration'); addP('determination'); }
    if (a.r_family === 'overseas') { addP('family'); addP('restoration'); addP('determination'); addN('firstcheck', 'overseasInfo'); }
    if (hasF5 || a.r_residence === 'ge5') addP('general');

    if (a.r_status === 'unsure' || a.r_inkorea === 'unsure') addN('firstcheck', 'confirmStatus');
    var shortStay = a.r_residence === 'lt1' || a.r_residence === '1to2' || a.r_residence === '2to3' || a.r_residence === '3to5';
    if (a.r_need === 'f5first' || (!hasF5 && cats.review.indexOf('marriage') < 0 && cats.review.indexOf('family') < 0 && shortStay)) addN('firstcheck', 'needF5First');

    addN('official', 'officialAlways');
    if (a.r_kiip && a.r_kiip !== 'done') addN('official', 'kiipNeeded');

    addN('materials', 'materialsGeneral');
    if (cats.review.indexOf('marriage') >= 0) addN('materials', 'materialsMarriage');
    if (a.r_need === 'docs') addN('materials', 'materialsDocs');
    if (a.r_need === 'kiip') addN('materials', 'kiipPrep');
    if (a.r_need === 'progress') addN('materials', 'progressInfo');
    if (a.r_need === 'after') addN('materials', 'afterInfo');

    if (a.r_risk === 'absence' || a.r_residence === 'gap') addN('risk', 'riskAbsence');
    if (a.r_risk === 'tax') addN('risk', 'riskTax');
    if (a.r_risk === 'criminal') addN('risk', 'riskCriminal');
    if (a.r_risk === 'complexFamily') addN('risk', 'riskComplexFamily');

    if (cats.review.length === 0) addN('firstcheck', 'limited');
    return cats;
  }

  // Use only the selected public topic to choose exits. These links don't
  // carry answers, imply admission or claim to have booked an appointment.
  function nextAction(topic, message, naturalization) {
    var target = {
      req: ['hikorea-nationality', 'law-nationality-act'],
      docs: ['minwon-moj'],
      booking: ['hikorea-visit'],
      exam: ['socinet', 'kiiptest'],
      progress: ['moj-status-inquiry'],
      after: ['gwanbo']
    }[topic];
    if (!message || !target) return null;
    var ui = window.VisableJourneyText(selectedLocale);
    var note = el('section','nh-action');
    var title=el('h3',null,esc(pick(flows.pathFinder.nextActionLabel)));
    title.tabIndex=-1;
    note.append(title,el('p',null,esc(pick(message))));
    var actions = el('div','nh-action-links');
    function internal(text, url) {
      var action = el(url ? 'a' : 'button','nh-btn-sm',esc(text));
      if (url) action.href=url;
      else action.type='button';
      actions.append(action);
      return action;
    }
    if (topic==='booking') {
      internal(pick({ko:'방문예약 방법 보기',en:'How to book a visit','zh-CN':'查看访问预约方法'}),
        'index.html?lang='+encodeURIComponent(selectedLocale)+'#prepare-visit');
    } else if (topic==='docs') {
      var docs = internal(ui.docs);
      docs.lang=selectedLocale;
      docs.dataset.library='';
      docs.setAttribute('aria-haspopup','dialog');
      if (naturalization) {
        var plan=internal(copy().prepare,'prepare.html?procedure=naturalization&lang='+encodeURIComponent(selectedLocale));
        plan.lang=selectedLocale;
        window.VisablePreparationTransfer?.bind(plan);
      }
    } else if (topic==='exam') {
      var practice=internal(ui.interview,'nationality-interview-hub.html#interview');
      practice.lang=selectedLocale;
    } else if (topic==='after') {
      var link=internal(pick(content.nav.after),'#after');
      link.addEventListener('click',function(e){
        if(e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
        e.preventDefault();
        closeOverlay(true);
        // Replace the anonymous sheet entry so Back reaches the launcher.
        history.replaceState(null,'','#after');
        var section=document.getElementById('after');
        section.tabIndex=-1;
        section.focus({preventScroll:true});
        scrollTo('after');
      });
    }
    if (actions.children.length) note.append(actions);
    var entry=sourceById(target[0]);
    if (entry && ['req','docs','booking','progress'].includes(topic)) {
      // Several registry URLs are front doors. Show the actual menu to
      // choose there, in its recorded language, beside the official link.
      var nav=lang==='en' ? entry.navHintEn : entry.navHintKo;
      if (nav) note.append(el('div','nh-entry-route',esc(pick(content.ui.navLabel))+' · '+registryText(nav)));
    }
    note.insertAdjacentHTML('beforeend',srcChipsHtml(target));
    return note;
  }

  function showReadinessResult() {
    var r = flows.readiness;
    var body = document.getElementById('readinessBody');
    var foot = document.getElementById('readinessFoot');
    var cats = evaluateReadiness(readinessAnswers);
    body.innerHTML = '';
    var head = el('div', null, '');
    head.setAttribute('data-nh-result', '1');
    var resultHeading = el('h3', null, esc(pick(r.resultTitle)));
    resultHeading.setAttribute('tabindex', '-1');
    head.appendChild(resultHeading);
    head.appendChild(el('p', 'nh-section-intro', esc(pick(r.resultIntro))));
    body.appendChild(head);

    var need = readinessAnswers.r_need;
    var selected = { docs: 'materialsDocs', kiip: 'kiipPrep', progress: 'progressInfo', after: 'afterInfo' }[need];
    var action = nextAction(need==='kiip' ? 'exam' : need, r.messages[selected], true);
    if (action) {
      head.prepend(action);
      resultHeading = action.querySelector('h3');
      cats.materials=cats.materials.filter(function (id) { return id!==selected; });
    }
    var order = ['review', 'firstcheck', 'materials', 'official', 'risk'];
    order.forEach(function (catId) {
      var entries = cats[catId];
      if (!entries || !entries.length) return;
      var cat = catMap[catId] || { ko: catId, en: catId, tone: 'neutral', icon: '·' };
      var block = el('div', 'nh-result-cat');
      block.setAttribute('data-tone', cat.tone || 'neutral');
      block.appendChild(el('p', 'nh-result-cat-head',
        '<span class="nh-chip-glyph" aria-hidden="true">' + esc(cat.icon) + '</span>' + esc(pick(cat))));
      if (catId === 'review') {
        entries.forEach(function (pid) {
          var p = pathById(pid);
          if (p) block.insertAdjacentHTML('beforeend', richPathCardHtml(p));
        });
      } else {
        entries.forEach(function (mid) {
          var msg = r.messages[mid];
          if (!msg) return;
          var note=el('div','nh-result-note',esc(pick(msg)));
          if (mid==='limited') {
            var links=el('div','nh-action-links');
            var contact=el('a','nh-btn-sm','1345');
            contact.href='tel:1345';
            var waymaker=el('a','nh-btn-sm',esc(pick(content.ui.openWaymaker)));
            waymaker.href='ai.html?domain=nationality';
            links.append(contact,waymaker);
            note.append(links);
          }
          block.appendChild(note);
        });
      }
      body.appendChild(block);
    });
    var family = readinessAnswers.r_family==='parent' && lawNote('family');
    if (family) head.append(family);
    wirePathCards(body, family ? 'family' : null);
    body.appendChild(el('p', 'nh-inline-note', esc(pick(r.disclaimer))));

    foot.innerHTML = '';
    var again = el('button', 'nh-btn-sm', esc(pick(content.ui.restart)));
    again.type = 'button';
    again.addEventListener('click', function () { readinessStep = 0; readinessAnswers = {}; buildReadinessStep(); });
    var pf = el('button', 'nh-btn-sm primary', esc(pick(flows.pathFinder.title)));
    pf.type = 'button';
    pf.addEventListener('click', function () { closeOverlay(true); openPathfinder(); });
    editAnswers(foot,buildReadinessStep);
    foot.appendChild(again);
    foot.appendChild(pf);
    body.scrollTop = 0;
    requestAnimationFrame(function () { resultHeading.focus(); });
  }

  function openReadiness() {
    readinessStep = 0;
    readinessAnswers = {};
    buildReadinessStep();
    openOverlay('readinessModal', function () {
      var inResult = document.querySelector('#readinessBody [data-nh-result]');
      if (inResult) showReadinessResult(); else buildReadinessStep();
    });
  }

  // ── Path finder ──────────────────────────────────────────────────────────
  function pathById(id) {
    return (paths.paths || []).filter(function (p) { return p.id === id; })[0];
  }

  var pfAnswers = {};
  var pfStep = 0;

  function pfSteps(a) {
    var pf = flows.pathFinder;
    var variant = (a.pf_start && pf.step2.byChoice[a.pf_start]) ? pf.step2.byChoice[a.pf_start] : pf.step2.fallback;
    return [
      { id: pf.step1.id, q: pf.step1.q, options: pf.step1.options },
      { id: pf.step2.id, q: pf.step2.q, options: variant },
      { id: pf.step3.id, q: pf.step3.q, options: pf.step3.options }
    ];
  }

  function buildPathfinderStep() {
    var pf = flows.pathFinder;
    var steps = pfSteps(pfAnswers);
    if (pfStep < 0) pfStep = 0;
    if (pfStep >= steps.length) { showPathfinderResult(); return; }
    var step = steps[pfStep];
    var isLast = pfStep === steps.length - 1;
    document.getElementById('pathfinderTitle').textContent = pick(pf.title);
    var body = document.getElementById('pathfinderBody');
    var foot = document.getElementById('pathfinderFoot');

    body.innerHTML = '';
    var progressText = fillTemplate(pick(pf.progressLabel), { current: pfStep + 1, total: steps.length });
    var progress = el('p', 'nh-progress', esc(progressText));
    progress.setAttribute('role', 'progressbar');
    progress.setAttribute('aria-valuemin', '1');
    progress.setAttribute('aria-labelledby','pathfinderTitle');
    progress.setAttribute('aria-valuemax', String(steps.length));
    progress.setAttribute('aria-valuenow', String(pfStep + 1));
    progress.setAttribute('aria-valuetext', progressText);
    body.appendChild(progress);
    if (pfStep === 0) body.appendChild(el('p', 'nh-section-intro', esc(pick(pf.intro))));
    var fs = el('fieldset', 'nh-q');
    var legend = el('legend', null, esc(pick(step.q)));
    legend.setAttribute('tabindex', '-1');
    fs.appendChild(legend);
    var opts = el('div', 'nh-q-options');
    step.options.forEach(function (o) {
      var checked = pfAnswers[step.id] === o.value ? ' checked' : '';
      opts.appendChild(el('label', 'nh-opt',
        '<input type="radio" autocomplete="off" name="' + esc(step.id) + '" value="' + esc(o.value) + '"' + checked + '><span>' + esc(pick(o.label)) + '</span>'));
    });
    fs.appendChild(opts);
    body.appendChild(fs);

    foot.innerHTML = '';
    var back = el('button', 'nh-btn-sm', esc(pick(content.ui.back)));
    back.type = 'button';
    if (pfStep===0) back.textContent=pick(content.ui.close);
    back.addEventListener('click', function () { if (pfStep===0) closeOverlay(); else {pfStep--; buildPathfinderStep();} });
    var next = el('button', 'nh-btn-sm primary', esc(pick(isLast ? content.ui.viewResult : content.ui.next)));
    next.type = 'button';
    next.disabled = pfAnswers[step.id] == null;
    next.addEventListener('click', function () {
      if (pfAnswers[step.id] == null) return;
      if (isLast) showPathfinderResult();
      else { pfStep++; buildPathfinderStep(); }
    });
    opts.addEventListener('change', function (e) {
      if (e.target && e.target.name) {
        pfAnswers[e.target.name] = e.target.value;
        // Branching: clear downstream answers so step 2/3 stay consistent.
        var ss = pfSteps(pfAnswers);
        for (var j = pfStep + 1; j < ss.length; j++) { delete pfAnswers[ss[j].id]; }
        next.disabled = false;
      }
    });
    foot.appendChild(back);
    foot.appendChild(next);
    body.scrollTop=0;
    legend.focus({preventScroll:true});
  }

  function pfRoutes(a) {
    var pf = flows.pathFinder;
    var opt = (pf.step1.options || []).filter(function (o) { return o.value === a.pf_start; })[0];
    var routes = opt ? (opt.routesTo || []).slice() : [];
    if (a.pf_start === 'family' && a.pf_situation === 'parentKorean') routes = ['determination','family','special','restoration'];
    if (a.pf_start === 'overseas' && a.pf_situation === 'restoreVsNat') routes = ['restoration', 'determination', 'general'];
    if (a.pf_start === 'restore' && a.pf_situation === 'lostByForeign') routes = ['restoration'];
    // Filing and receiving an approval notice are different events.
    if (a.pf_start === 'applied') return a.pf_situation==='afterApproval' ? ['after'] : [];
    if (a.pf_start === 'dual') routes = ['dual'];
    if (!routes.length) routes = ['general', 'marriage', 'family', 'restoration'];
    return routes;
  }

  // Only show a fact-specific notice for an explicit selection. In
  // particular, dual citizenship at birth does not imply a post-oath duty.
  function contextualReference(body, situation) {
    var key = {
      afterNaturalization: 'pledge', choicePeriod: 'choice', lostByForeign: 'loss',
      renounced: 'renunciation', afterApproval: 'gazette'
    }[situation];
    if (!key) return;
    var item = content.hub.items.find(function (entry) { return entry.id === key; });
    if (!item) return;
    var note = lawNote(key);
    var section = el('section','nh-issue');
    section.dataset.topic=key;
    section.appendChild(el('h4',null,esc(pick(item.label))));
    if (item.firstCheck) section.appendChild(el('p',null,esc(pick(item.firstCheck))));
    if (item.caution) section.appendChild(el('p','nh-path-caution',esc(pick(item.caution))));
    if (note) section.appendChild(note);
    body.appendChild(section);
    if (key==='gazette') return 'after';
    if (key==='choice') return 'dual';
  }

  function showPathfinderResult() {
    var pf = flows.pathFinder;
    var body = document.getElementById('pathfinderBody');
    var foot = document.getElementById('pathfinderFoot');
    body.innerHTML = '';
    var head = el('div', null, '');
    head.setAttribute('data-nh-result', '1');
    var resultHeading = el('h3', null, esc(pick(pf.resultTitle)));
    resultHeading.setAttribute('tabindex', '-1');
    head.appendChild(resultHeading);
    head.appendChild(el('p', 'nh-section-intro', esc(pick(pf.resultIntro))));
    body.appendChild(head);
    var goal=pfAnswers.pf_blocker;
    var action=nextAction(goal,pf.blockerNotes[goal],['become','spouse'].includes(pfAnswers.pf_start));
    if (action) {
      head.prepend(action);
      resultHeading = action.querySelector('h3');
    }
    if (pfAnswers.pf_start==='applied' && pfAnswers.pf_situation!=='afterApproval') {
      var topic=pfAnswers.pf_situation==='waiting' ? 'progress-inquiry' : 'eligibility-review';
      body.insertAdjacentHTML('beforeend',hubRows(content.hub.items.find(function(item){ return item.id===topic; })));
      var situation=pf.step2.byChoice.applied.find(function(entry){return entry.value===pfAnswers.pf_situation;});
      if (situation) head.appendChild(el('h4',null,esc(pick(situation.label))));
      if (pfAnswers.pf_situation==='supplement') {
        body.appendChild(el('p','nh-result-note',esc(pick(flows.readiness.messages.officialAlways))));
      }
    }
    if (pfAnswers.pf_situation==='examNotice' && goal!=='exam') {
      var practice=el('a','nh-btn-sm',esc(window.VisableJourneyText(selectedLocale).interview));
      practice.href='nationality-interview-hub.html#interview';
      body.appendChild(practice);
    }
    var covered = contextualReference(body, pfAnswers.pf_situation);
    if (pfAnswers.pf_situation==='parentKorean') {
      var family=lawNote('family');
      if (family) { head.append(family); covered='family'; }
    }
    pfRoutes(pfAnswers).forEach(function (id) {
      var p = pathById(id);
      if (p) body.insertAdjacentHTML('beforeend', richPathCardHtml(p));
    });
    wirePathCards(body, covered);
    body.appendChild(el('p', 'nh-inline-note', esc(pick(pf.disclaimer))));

    foot.innerHTML = '';
    var again = el('button', 'nh-btn-sm', esc(pick(content.ui.restart)));
    again.type = 'button';
    again.addEventListener('click', function () { pfStep = 0; pfAnswers = {}; buildPathfinderStep(); });
    var wm = el('a', 'nh-btn-sm primary', esc(pick(content.ui.openWaymaker)));
    wm.href = 'ai.html?domain=nationality';
    editAnswers(foot,buildPathfinderStep);
    foot.appendChild(again);
    foot.appendChild(wm);
    body.scrollTop = 0;
    requestAnimationFrame(function () { resultHeading.focus(); });
  }

  function openPathfinder() {
    pfStep = 0;
    pfAnswers = {};
    buildPathfinderStep();
    openOverlay('pathfinderModal', function () {
      var inResult = document.querySelector('#pathfinderBody [data-nh-result]');
      if (inResult) showPathfinderResult(); else buildPathfinderStep();
    });
  }

  // ── Hub detail ───────────────────────────────────────────────────────────
  function hubRows(item) {
    var rows = '<div class="nh-detail-row"><p>' + esc(pick(item.desc)) + '</p></div>';
    if (item.who) rows += '<div class="nh-detail-row"><h4>' + esc(pick(content.ui.whoLabel)) + '</h4><p>' + esc(pick(item.who)) + '</p></div>';
    if (item.firstCheck) rows += '<div class="nh-detail-row"><h4>' + esc(pick(content.ui.firstCheckLabel)) + '</h4><p>' + esc(pick(item.firstCheck)) + '</p></div>';
    if (item.caution) rows += '<div class="nh-path-caution">' + esc(pick(item.caution)) + '</div>';
    if (item.sourceIds && item.sourceIds.length) rows += '<div class="nh-detail-row"><h4>' + esc(pick(content.ui.sourcesLabel)) + '</h4>' + srcChipsHtml(item.sourceIds) + '</div>';
    return rows;
  }
  function openHubDetail(id) {
    var item = content.hub.items.filter(function (x) { return x.id === id; })[0];
    if (!item) return;
    document.getElementById('detailTitle').textContent = pick(item.label);
    var body = document.getElementById('detailBody');
    var foot = document.getElementById('detailFoot');
    var rows=hubRows(item);
    // Use the registry's primary path, including the nationality choice
    // entry. Add the related paths that don't have a primary link there.
    var related = {
      'naturalization-simplified': 'family', loss: 'loss', renunciation: 'renunciation', gazette: 'after'
    };
    new Set([item.pathId, related[id]].filter(Boolean)).forEach(function(key) {
      var path=pathById(key);
      if (path) rows+=richPathCardHtml(path);
    });
    rows += '<p class="nh-inline-note">' + esc(pick(content.hub.expansionNote)) + '</p>';
    body.innerHTML = rows;
    var note = lawNote(item.id);
    if (note) body.querySelector('.nh-detail-row').appendChild(note);
    if (pick(item.desc) !== item.desc.ko) {
      compareGuide(body.querySelector('.nh-detail-row'), function (original) {
        original.appendChild(el('strong', null, esc(item.label.ko)));
        [item.desc, item.who, item.firstCheck, item.caution].forEach(function (text) {
          if (text?.ko) original.appendChild(el('p', null, esc(text.ko)));
        });
      });
    }
    wirePathCards(body);
    foot.innerHTML = '';
    body.appendChild(el('p','nh-inline-note',esc(pick(content.notice))));
    var docs=el('button','nh-btn-sm',esc(window.VisableJourneyText(selectedLocale).docs));
    docs.type='button';
    docs.dataset.library='';
    docs.setAttribute('aria-haspopup','dialog');
    foot.appendChild(docs);
    var wm = el('a', 'nh-btn-sm primary', esc(pick(content.ui.openWaymaker)));
    wm.href = 'ai.html?domain=nationality';
    foot.appendChild(wm);
    openOverlay('detailModal', function () { openHubDetail(id); });
  }

  // ── Theme / brightness / language ────────────────────────────────────────
  function toggleBrightness() {
    var dark = document.body.getAttribute('data-theme') === 'dark';
    if (dark) document.body.removeAttribute('data-theme');
    else document.body.setAttribute('data-theme', 'dark');
    try { localStorage.setItem(BRIGHT_KEY, dark ? 'light' : 'dark'); } catch (e) {}
    syncMeta();
  }
  // Keep the source language and the limits of translations visible.
  function updateLangNote(sel) {
    // A full-width strip under the bar: a floating tooltip here covered the
    // hero on phones.
    var bar = document.querySelector('.nh-topbar');
    if (!bar) return;
    var note = document.getElementById('nhLangNote');
    if (sel !== 'ko') {
      if (!note) {
        note = document.createElement('p');
        note.id = 'nhLangNote';
        note.className = 'nh-lang-note';
        note.setAttribute('role', 'note');
        note.setAttribute('data-s2t', 'off');
        bar.insertAdjacentElement('afterend', note);
      }
      note.lang=sel;
      note.dir='auto';
      note.textContent = translated || sel === 'en' ? pick({
        ko:'번역은 이해를 돕기 위한 안내입니다. 공식 자료는 한국어 원문으로 확인하세요.',
        en:'Translations are for guidance. Check official information in the Korean original.',
        'zh-CN':'译文仅供参考，请核对韩文官方原文。'
      }) : copy().fallback;
      if (!translated && sel !== 'en' && translations) {
        var retry=el('button',null,esc(window.VisableJourneyText(sel).retry));
        retry.type='button';
        retry.onclick=function () {
          retry.disabled=true;
          setLanguage(sel);
        };
        note.appendChild(retry);
      }
    } else if (note) {
      note.remove();
    }
  }
  function renderLangMenu() {
    var menu = document.getElementById('nhLangMenu');
    if (!menu) return;
    menu.innerHTML = LANG_ORDER.map(function (code) {
      var selected = code === selectedLocale;
      return '<button type="button" class="nh-lang-option" role="option" aria-selected="' + (selected ? 'true' : 'false') +
        '" data-action="select-language" data-lang="' + esc(code) + '">' +
        '<span class="nh-lang-option-code">' + esc(LANG_SHORT[code] || code.toUpperCase()) + '</span>' +
        '<span class="nh-lang-option-name" lang="' + esc(code) + '" dir="auto">' + esc(LANG_LABEL[code] || code) + '</span>' +
        '<span class="nh-lang-option-state" aria-hidden="true">' + (selected ? '✓' : '') + '</span></button>';
    }).join('');
  }
  function toggleLangMenu(forceOpen) {
    var menu = document.getElementById('nhLangMenu');
    var btn = document.getElementById('langBtn');
    if (!menu || !btn) return;
    var open = forceOpen === undefined ? !menu.classList.contains('open') : !!forceOpen;
    menu.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      renderLangMenu();
      menu.querySelector('[aria-selected=true]')?.focus();
    }
  }
  async function setLanguage(code) {
    if (LANG_ORDER.indexOf(code) < 0) return;
    var request = ++languageVersion;
    var trigger = document.getElementById('langBtn');
    toggleLangMenu(false);
    trigger.focus({preventScroll:true});
    trigger.setAttribute('aria-busy', 'true');
    var pack = await translations?.prepare(code);
    if (request !== languageVersion) return;
    trigger.removeAttribute('aria-busy');
    translated = pack;
    selectedLocale = code;
    tradTW = code === 'zh-TW';
    lang = contentLocaleFor(code);
    try { localStorage.setItem(LANG_KEY, code); } catch (e) {}
    syncLocaleParam();
    // A completed choice supersedes the original request, even during boot.
    if (releaseInitialLanguage) {
      releaseInitialLanguage();
      releaseInitialLanguage = null;
    }
    if (!content && document.getElementById('nhRetry')) showLoadError();
    else if (!content) renderEntry();
    else renderAll();
  }
  // Only update links that had an explicit locale. Popstate may restore an
  // older locale when a choice finishes loading after the sheet was opened.
  function syncLocaleParam() {
    var url = new URL(location.href);
    if (url.searchParams.has('lang') && url.searchParams.get('lang') !== selectedLocale) {
      url.searchParams.set('lang',selectedLocale);
      history.replaceState(history.state,'',url);
    }
  }
  function syncMeta() {
    var meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) return;
    var bg = getComputedStyle(document.body).getPropertyValue('--bg0').trim();
    if (bg) meta.setAttribute('content', bg);
  }

  // ── Action dispatch ──────────────────────────────────────────────────────
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-action]');
    if (!t) return;
    var action = t.getAttribute('data-action');
    if (!content && !['toggle-brightness','toggle-lang-menu','select-language'].includes(action)) return;
    var handlers = {
      'toggle-lang-menu': function () { toggleLangMenu(); },
      'select-language': function () { setLanguage(t.getAttribute('data-lang')); },
      'toggle-brightness': toggleBrightness,
      'open-readiness': openReadiness,
      'open-pathfinder': openPathfinder,
      'close-modal': closeOverlay,
      'open-hub': function () { openHubDetail(t.getAttribute('data-id')); },
      'open-waymaker': function () { window.location.href = 'ai.html?domain=nationality'; },
      'scroll-kiip': function () { scrollTo('kiip'); },
      'scroll-after': function () { scrollTo('after'); },
      'scroll-hub': function () { scrollTo('hub'); },
      'scroll-interview': function () { scrollTo('interviewBridge'); },
      'scroll-sources': function () { scrollTo('sources'); }
    };
    if (handlers[action]) {
      if (t.tagName !== 'A') e.preventDefault();
      launcher=activeOverlay ? null : t;
      try { handlers[action](); } finally { launcher=null; }
    }
  });

  // Backdrop click closes the active modal; outside click closes the language menu.
  document.addEventListener('click', function (e) {
    if (activeOverlay && e.target === activeOverlay) closeOverlay();
    var wrap = document.getElementById('nhLangWrap');
    var menu = document.getElementById('nhLangMenu');
    if (wrap && menu && menu.classList.contains('open') && !wrap.contains(e.target)) toggleLangMenu(false);
  });

  // ESC closes the language menu first, then the active modal.
  document.addEventListener('keydown', function (e) {
    var menu = document.getElementById('nhLangMenu');
    if (document.querySelector('dialog[open]')) return;
    if (e.target.closest?.('#nhLangMenu') && ['ArrowUp','ArrowDown','Home','End'].includes(e.key)) {
      var choices=Array.from(menu.querySelectorAll('[role=option]'));
      var index=choices.indexOf(e.target);
      e.preventDefault();
      if (e.key==='Home') index=0;
      else if (e.key==='End') index=choices.length-1;
      else index=(index+(e.key==='ArrowDown'?1:-1)+choices.length)%choices.length;
      choices[index].focus();
      return;
    }
    if (e.key === 'Escape' && menu && menu.classList.contains('open')) {
      e.preventDefault();
      toggleLangMenu(false);
      var btn = document.getElementById('langBtn');
      if (btn) btn.focus();
      return;
    }
    if (e.key === 'Escape' && activeOverlay) { e.preventDefault(); closeOverlay(); }
  });

  function scrollTo(id) {
    var n = document.getElementById(id);
    if (n) n.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth', block: 'start' });
  }

  // In-page navigation marks the section being read (aria-current), so the
  // sticky bar also works as a "you are here".
  function watchSections() {
    if (!('IntersectionObserver' in window)) return;
    var links = Array.prototype.slice.call(document.querySelectorAll('.nh-section-nav a[href^="#"]'));
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute('href').slice(1)] = a; });
    var visible = {};
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { visible[e.target.id] = e.isIntersecting; });
      var current = null;
      links.forEach(function (a) { var id = a.getAttribute('href').slice(1); if (!current && visible[id]) current = id; });
      links.forEach(function (a) {
        if (a.getAttribute('href').slice(1) === current) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
      var caption = document.getElementById('nhJump').options[0];
      if (caption) caption.text = current ? byId[current].textContent : copy().sections;
    }, { rootMargin: '-52px 0px 0px 0px' });
    Object.keys(byId).forEach(function (id) { var n = document.getElementById(id); if (n) io.observe(n); });
  }

  // ── Boot ─────────────────────────────────────────────────────────────────
  function showLoadError() {
    var main = document.getElementById('nhMain');
    if (main) {
      var text=window.VisableJourneyText(selectedLocale);
      main.lang=selectedLocale;
      main.innerHTML = '<div class="nh-loaderr" role="alert" dir="auto"><p>'+esc(text.failed)+'</p>' +
        '<button type="button" id="nhRetry">'+esc(text.retry)+'</button><p><a href="index.html">← Visable</a> · <a href="tel:1345">1345</a></p></div>';
      document.getElementById('nhRetry').addEventListener('click', function () { location.reload(); });
    }
  }

  function getJson(path, label) {
    return fetch(path, { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error(label); return r.json(); });
  }

  function boot() {
    renderEntry();
    var main=document.getElementById('nhMain');
    main.setAttribute('aria-busy','true');
    var changed = new Promise(function (resolve) { releaseInitialLanguage = resolve; });
    Promise.all([
      getJson('data/nationality_content.json', 'content'),
      getJson('data/nationality_paths.json', 'paths'),
      getJson('data/nationality_flows.json', 'flows'),
      getJson('data/nationality_sources.json', 'sources'),
      Promise.race([translations?.prepare(selectedLocale), changed])
    ]).then(function (res) {
      var sourceHosts=['www.immigration.go.kr','mojminwon.moj.go.kr','www.hikorea.go.kr','www.socinet.go.kr',
        'www.kiiptest.org','www.moj.go.kr','www.law.go.kr','gwanbo.go.kr','easylaw.go.kr'];
      if (![res[0]?.features,res[0]?.hub?.items,res[0]?.afterApproval?.groups,res[1]?.paths,
            res[2]?.pathFinder?.step1?.options,res[2]?.readiness?.questions,res[3]?.sources].every(function(items){
              return Array.isArray(items) && items.length>0;
            }) || !res[3].sources.every(function(s){
              var url=new URL(s.url);
              return s.sourceId && url.protocol==='https:' && !url.username && !url.password && sourceHosts.includes(url.host);
            })) throw new Error('Missing nationality guide');
      content = res[0];
      paths = res[1];
      flows = res[2];
      sources = res[3];
      (flows.statusChips || []).forEach(function (c) { chipMap[c.id] = c; });
      (flows.resultCategories || []).forEach(function (c) { catMap[c.id] = c; });
      (sources.sources || []).forEach(function (s) { srcMap[s.sourceId] = s; });
      if (releaseInitialLanguage) translated = res[4];
      try {
        var savedBrightness = localStorage.getItem(BRIGHT_KEY);
        var useDark = savedBrightness === 'dark' ||
          (savedBrightness === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
        if (useDark) document.body.setAttribute('data-theme', 'dark');
        else document.body.removeAttribute('data-theme');
      } catch (e) {}
      renderAll();
      syncMeta();
      watchSections();
      var anchor=location.hash.slice(1);
      if (['dashboard','kiip','after','hub','waymaker','interviewBridge','sources'].includes(anchor))
        document.getElementById(anchor).scrollIntoView({block:'start'});
    }).catch(function () { content=null; showLoadError(); }).finally(function () {
      main.removeAttribute('aria-busy');
      releaseInitialLanguage = null;
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
