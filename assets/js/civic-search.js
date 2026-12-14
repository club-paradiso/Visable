(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------------ copy ---
   * Bootstrap copy for the civic landing. Korean and English live here so the
   * static shell in index.html (generated from this builder) and the very first
   * render never wait for a network fetch. The same strings — and the twelve
   * other locales — live in data/i18n/<locale>.json under the `civic` object;
   * t() prefers the loaded pack and falls back to this table.
   * scripts/check_landing_shell.mjs asserts ko/en here == ko/en packs. */
  var copy = {
    ko: {
      pausedSearch: "개인정보 확인 기능을 불러오지 못해 자동 검색을 멈췄어요. 페이지를 다시 불러오거나 체류자격 코드를 입력하세요.",
      checklists: "내게 필요한 서류", checklistsSub: '상황별 질문에 답하고 필요한 체류 서류를 확인해요.',
      directoryIntro: "필요한 일을 고르면, 바로 시작할 수 있어요.", toolSearch: "도구 이름이나 필요한 일을 검색하세요", groupPrepare: "신청·서류", groupStay: "체류·생활", groupHelp: "상담·기관", toolEmpty: "맞는 도구가 없어요. 다른 단어로 검색하거나 전체를 선택해 보세요.", toolClear: "검색 지우기", toolAskWaymaker: "Waymaker에게 물어보기", browseSub: "체류자격과 업무를 골라 필요한 안내를 찾아요.", shortSub: "단기 방문의 목적에 맞는 입국 경로를 살펴봐요.", agenciesSub: "가까운 등록 민원대행기관을 찾아요.", hospitalsSub: "법무부 지정 의료기관과 위치를 확인해요.", jobsSub: "실제 하는 일을 입력하고 직업·산업분류 코드 후보를 확인해요.", pathwaysSub: "한국 생활에서 필요한 절차를 상황별로 살펴봐요.", remindersSub: "체류 관련 날짜를 계산하고 알림을 준비해요.", enforcementSub: "사실을 확인한 뒤 법령 기준과 AI 예상을 구분해 살펴봐요.",
      search: '비자·체류 검색', forms: '서류 작성', about: '이용 안내', submit: '검색', preparing: '검색을 준비하고 있습니다.', unavailable: '안내 데이터를 불러오지 못했습니다. 페이지를 새로고침해 주세요.',
      title: "비자와 체류 <em>안내</em>", prepTitle: "내 체류", prepSub: "서류와 일정을 한곳에서 확인하세요.", prepExtension: "체류기간 연장", prepResume: "이어서 준비하기", prepAction: "준비 목록 열기", dictate: "이 기기에서 음성 입력", dictationError: "음성을 인식하지 못했어요. 직접 입력해 주세요.", speak: "이 기기에서 읽기", stopSpeech: "중지", changeStatus: "체류자격 변경", lostCard: "외국인등록증 분실 재발급", changePassport: "여권 변경 신고", partTime: "시간제취업",
      sub: '비자 코드, 절차 이름, 지금 상황을 그대로 입력하세요.',
      placeholder: '비자, 도구, 내 상황 검색', pre: '입국 전 · 사증 발급', post: '입국 후 · 체류 관리',
      browse: '목적별로 둘러보기', journeyClose: '닫기',
      waymakerPrompt: "어떤 절차부터 해야 할지 모르겠나요? 상황을 설명해 주세요.",
      officialResources: "공식 자료 확인",
      coreTools: '바로 쓰는 도구',
      paperwork: "신청서 작성", paperworkSub: '통합신청서 등 공식 서식을 단계별로 채우고 PDF로 내려받아요.',
      address: "주소 도우미", addressSub: '서류 사진을 읽고 공식 도로명주소와 대조해 한글·영문 주소를 옮겨 적어요.', e7guide: "E-7 취업비자 길잡이", e7guideSub: '직종을 고르고 E-7·E-7-4 요건, 고용허용 인원, 서류 체크리스트를 확인해요.',
      waymaker: 'Waymaker', waymakerSub: '복잡한 상황을 설명하면 필요한 절차와 근거를 단계별로 정리하는 AI 안내예요.',
      newHome: 'New Home', newHomeSub: '국적·귀화와 한국 정착 준비를 한곳에서 안내해요.',
      reservation: '방문예약 안내', reservationSub: '하이코리아 방문예약 방법과 준비사항을 확인하세요.',
      manuals: '공식 원문 찾기', manualsSub: '사증발급·외국인체류 공식 안내 원문에서 필요한 구절을 찾아보세요.',
      reader: '매뉴얼 원문 읽기', readerSub: '사증발급·외국인체류 매뉴얼 원문을 체류자격·업무별로 나눠 읽어요.', readerOpen: '이 자격·업무의 원문 읽기',
      officeSub: '내 주소지를 담당하는 출입국·외국인관서를 확인하세요.',
      visa: '사증 안내', stay: '체류 안내', original: '원문 보기', sourceLabel: '체류자격별 매뉴얼',
      language: '언어', languageTitle: '언어 선택', languageSearch: '언어 검색', languageNone: '일치하는 언어가 없어요.',
      disclaimer: 'Visable은 공식 정부 서비스가 아닙니다. 제공 정보는 참고용이며 법적 효력이 없습니다. 최종 판단은 HiKorea·1345·관할 출입국·외국인관서에서 확인하세요.',
      allTools: '전체 도구 보기', theme: '밝기', easyModeEasy: '쉬운 안내', guide: '체류자격 안내', all: '전체', sourceTab: '원문',
      manualTitle: '관련 공식 원문', sourceNote: '검색한 PDF와 위 안내의 판본이 다를 수 있어요. 날짜와 쪽수를 확인하세요.',
      review: '공식 원문 발췌', caveat: '표·이미지의 내용과 적용 조건은 원문 페이지에서 확인하세요. 발췌문은 개별 요건을 확정하는 안내가 아닙니다.',
      page: '쪽', pages: '건', excerpt: '본문 펼치기', close: '닫기', loading: '공식 원문을 불러오는 중입니다.',
      error: '원문을 불러오지 못했습니다. 다시 시도하거나 원문 PDF를 열어 확인하세요.', retry: '다시 시도',
      empty: '일치하는 원문이 없습니다.', emptyHelp: '체류자격 코드와 짧은 키워드를 함께 입력해 보세요. 예: F-6 연장, E-7-4 소득',
      more: '관련 원문 더 보기', rawTitle: '관련 원문', filter: '원문 범위', both: '사증·체류 전체', ai: 'AI 보조 안내 보기',
      info: '공식 안내 원문과 체류자격별 안내를 함께 검색할 수 있습니다. 각 결과의 기준일과 적용 범위를 확인하고, 신청 전 공식 기관에 문의하세요.',
      currentSource: '기준일 사증 2026.10.19 · 체류 2026.11.02', examples: '이렇게 검색해 보세요',
      exF6Extension: 'F-6 체류기간 연장', exRegistration: '외국인등록', exAddress: '주소 변경 신고', exE7Workplace: 'E-7 근무처 변경', exForms: '통합신청서 작성',
      clear: '검색어 지우기', suggestLabel: '검색 제안', suggestCount: '제안 {n}개가 있어요. 위아래 화살표로 고르고 Enter로 여세요.',
      suggestEmpty: '맞는 제안이 없어요. Enter를 누르면 전체 검색 결과를 보여 드려요.', suggestFoot: 'Enter 전체 검색 · Esc 닫기',
      suggestLimited: '제안 이름은 한국어·영어 공식 용어로 표시돼요.',
      kindStatus: '체류자격', kindSubstatus: '세부 자격', kindProcedure: '절차', kindTool: '도구',
      subOf: '{parent}의 세부 자격', statusSubs: '세부 자격 {n}개', statusKind: '체류자격 개요',
      domainVisa: '입국 전 · 사증', domainStay: '입국 후 · 체류',
      procAnyStatus: '체류자격과 관계없이 같은 절차', procNeedsStatus: '체류자격 코드를 함께 입력하면 더 정확해요',
      stateNotApplicable: '이 자격에는 해당 없음', stateRestricted: '원칙적으로 제한 · 예외 확인 필요',
      lifecycleLegacy: '기존 체류자만', lifecycleAbolished: '폐지된 자격', lifecycleUnverified: '확인 필요',
      unknownCode: '{code} · 수록된 공식 자료에서 확인되지 않는 코드예요. 오타를 확인하거나 상위 코드를 살펴보세요.',
      notACode: '{code} · 수록된 공식 자료에서 확인되지 않는 코드예요. 코드 대신 지금 상황을 입력해 보세요.',
      waymakerAsk: '상황을 설명하면 절차와 근거를 단계별로 정리해요',
      short: '단기입국 경로', jobs: "직업신고 코드 찾기", office: "관할 출입국 찾기", agencies: '등록 민원대행기관', hospitals: '법무부지정 병원',
      pathways: '생활 경로 8종', reminders: '체류 기한 계산·알림', naturalization: '국적·귀화 안내', enforcement: '출입국 사범처리 예상',
      pendingInfo: '검색은 쪽수가 있는 공식 PDF를 사용해요. 사증은 2026-10-19, 국내 체류는 2026-11-02 판본이에요. 일부 내용은 검토 중이니 신청 전에 해당 원문을 확인하세요.',
      bootFailed: '화면을 준비하지 못했어요. 새로고침하면 대부분 해결돼요.', reload: '새로고침',
      bootLinks: '그래도 안 되면 공식 원문(PDF)과 다른 도구를 바로 열 수 있어요.',
      noscript: 'JavaScript가 꺼져 있으면 검색과 안내를 사용할 수 없어요. 공식 원문 PDF는 아래 링크에서 바로 열 수 있어요.'
    },
    en: {
      pausedSearch: "The privacy check could not load. Your search was paused. Reload the page or enter a visa code.",
      checklists: "Documents for my situation", checklistsSub: 'Answer a few questions to find the residence documents for your situation.',
      directoryIntro: "Choose what you need to do. Start here.", toolSearch: "Search services or tasks", groupPrepare: "Applications & forms", groupStay: "Stay & daily life", groupHelp: "Advice & offices", toolEmpty: "No services match. Try another name or choose All results.", toolClear: "Clear search", toolAskWaymaker: "Ask Waymaker", browseSub: "Choose a status and procedure to find the relevant guide.", shortSub: "Explore entry routes for a short visit.", agenciesSub: "Find a registered immigration agency near you.", hospitalsSub: "Find Ministry of Justice designated medical institutions.", jobsSub: "Describe your work to find occupation and industry code candidates.", pathwaysSub: "Explore procedures for common situations in Korea.", remindersSub: "Calculate dates and prepare reminders for your stay.", enforcementSub: "Confirm the facts, then review legal criteria and AI estimates separately.",
      search: 'Visa & stay search', forms: 'Forms', about: 'About', submit: 'Search', preparing: 'Preparing your search…', unavailable: 'Could not load the guides. Please reload the page.',
      title: "Visa and stay <em>guidance</em>", prepTitle: "My Stay", prepSub: "Keep documents and dates together.", prepExtension: "Extend your stay", prepResume: "Continue", prepAction: "Open checklist", dictate: "Dictate on this device", dictationError: "Speech recognition failed. Type your search instead.", speak: "Read on this device", stopSpeech: "Stop", changeStatus: "Change of status", lostCard: "Replace a lost residence card", changePassport: "Report a new passport", partTime: "Part-time work",
      sub: 'Type a visa code, a procedure, or just describe your situation.',
      placeholder: 'Visa, tool or situation', pre: 'Before entry · Visa issuance', post: 'After entry · Managing your stay',
      browse: 'Browse by purpose', journeyClose: 'Close',
      waymakerPrompt: "Not sure where to start? Describe your situation.",
      officialResources: "Check official sources",
      coreTools: 'Tools you can use now',
      paperwork: "Fill in application forms", paperworkSub: 'Fill official forms such as the integrated application step by step and download a PDF.',
      address: "Address helper", addressSub: 'Read a document photo and check it against the official road-name address to copy your Korean and English address.', e7guide: "E-7 work visa guide", e7guideSub: 'Pick an occupation to check E-7 and E-7-4 requirements, hiring caps and a document checklist.',
      waymaker: 'Waymaker', waymakerSub: 'Describe a complex situation and get the steps and sources laid out in order, with AI assistance.',
      newHome: 'New Home', newHomeSub: 'Nationality, naturalization and settling in Korea, guided in one place.',
      reservation: 'Visit reservations', reservationSub: 'Find the steps and preparation for a HiKorea appointment.',
      manuals: 'Find official source text', manualsSub: 'Search the official visa and residence guidance for the passage you need.',
      reader: 'Read the manuals', readerSub: 'Read the visa and residence manuals by status and procedure (Korean original).', readerOpen: 'Read this section of the manual',
      officeSub: 'Find the immigration office responsible for your address.',
      visa: 'Visa guidance', stay: 'Stay guidance', original: 'Open original', sourceLabel: 'Official basis updated',
      language: 'Language', languageTitle: 'Choose language', languageSearch: 'Search languages', languageNone: 'No matching language.',
      disclaimer: 'Visable is not a government service. Information is for reference and has no legal effect. Confirm with HiKorea, 1345 or the relevant immigration office.',
      allTools: 'All services', theme: 'Brightness', easyModeEasy: 'Easy Mode', guide: 'Status guides', all: 'All results', sourceTab: 'Sources',
      manualTitle: 'Related official sources', sourceNote: 'The PDF and the guide above may use different editions. Check the date and page number.',
      review: 'Official source excerpt', caveat: 'Check tables, images and applicable conditions on the original page. Excerpts do not establish individual requirements.',
      page: 'page', pages: 'passages', excerpt: 'Read page text', close: 'Close', loading: 'Loading official source text…',
      error: 'The source text could not be loaded. Try again or open the original PDFs.', retry: 'Try again',
      empty: 'No matching passages.', emptyHelp: 'The originals are in Korean. Try a code with a short Korean keyword, such as F-6 연장 or E-7-4 소득.',
      more: 'More source passages', rawTitle: 'Related source passages', filter: 'Source scope', both: 'Visa and stay', ai: 'Show AI assistance',
      info: 'Search the official source text alongside the status guides. Check the basis date and scope of each result, and confirm with an official authority before applying.',
      currentSource: 'Basis: visa 2026.10.19 · stay 2026.11.02', examples: 'Try searching for',
      exF6Extension: 'F-6 extension of stay', exRegistration: 'Foreign resident registration', exAddress: 'Report an address change', exE7Workplace: 'E-7 workplace change', exForms: 'Fill in the integrated application',
      clear: 'Clear search', suggestLabel: 'Search suggestions', suggestCount: '{n} suggestions. Use the up and down arrows to choose, and Enter to open.',
      suggestEmpty: 'No matching suggestions. Press Enter to see all search results.', suggestFoot: 'Enter to search · Esc to close',
      suggestLimited: 'Suggestions use the official Korean and English terms.',
      kindStatus: 'Status', kindSubstatus: 'Subcode', kindProcedure: 'Procedure', kindTool: 'Tool',
      subOf: 'Subcode of {parent}', statusSubs: '{n} subcodes', statusKind: 'Status overview',
      domainVisa: 'Before entry · Visa', domainStay: 'After entry · Stay',
      procAnyStatus: 'Same procedure for every status', procNeedsStatus: 'Add your status code for a more precise answer',
      stateNotApplicable: 'Does not apply to this status', stateRestricted: 'Generally restricted · check the exceptions',
      lifecycleLegacy: 'Existing holders only', lifecycleAbolished: 'Abolished status', lifecycleUnverified: 'Needs checking',
      unknownCode: 'We could not find {code} in the official sources here. Check the spelling or look at the parent code.',
      notACode: 'We could not find {code} in the official sources here. Try describing your situation instead.',
      waymakerAsk: 'Describe your situation and get the steps and sources in order',
      short: 'Short-stay entry routes', jobs: "Find employment reporting codes", office: "Find my immigration office", agencies: 'Registered agencies', hospitals: 'Designated hospitals',
      pathways: 'Eight life pathways', reminders: 'Dates & reminders', naturalization: 'Nationality & naturalization', enforcement: 'Immigration enforcement',
      pendingInfo: 'Search uses the official visa PDF dated 2026-10-19 and the stay PDF dated 2026-11-02. Some content is under review. Check the original before applying.',
      bootFailed: 'The page could not finish loading. Reloading usually fixes it.', reload: 'Reload',
      bootLinks: 'If it still fails, the official source PDFs and the other tools open directly.',
      noscript: 'Search and guidance need JavaScript. The official source PDFs open from the links below.'
    }
  };

  /* -------------------------------------------------------------- locale ----
   * uiLang(): the selected product locale (content code — zh-TW renders zh-CN).
   * lang(): the bilingual data language (en or ko) used for source titles etc. */
  function contentLocale(code) { return code === 'zh-TW' ? 'zh-CN' : code; }
  function uiLang() {
    if (typeof selectedLocale !== 'undefined' && selectedLocale) return contentLocale(selectedLocale);
    return contentLocale(document.documentElement.lang || 'ko');
  }
  function lang() { return uiLang() === 'ko' ? 'ko' : 'en'; }
  function packFor(loc) {
    if (typeof UI_TRANSLATIONS === 'undefined' || !UI_TRANSLATIONS) return null;
    var pack = UI_TRANSLATIONS[loc];
    return pack && pack.civic && typeof pack.civic === 'object' ? pack.civic : null;
  }
  function t(key) {
    var loc = uiLang();
    var pack = packFor(loc);
    if (pack && typeof pack[key] === 'string') return pack[key];
    if (loc !== 'ko' && loc !== 'en') { var ko = packFor('ko'); if (ko && typeof ko[key] === 'string') return ko[key]; }
    return (copy[lang()] || copy.ko)[key];
  }
  // The civic shell hides the old header controls, so the global Easy Mode toggle
  // is offered here (same data-action and storage key as index.html).
  function easyModeOn() { try { return localStorage.getItem('paradiso:easyMode') === '1'; } catch (e) { return false; } }
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function icon(name) {
    // Only the search button and the disclosure arrows paint on the closed
    // landing page. Leave icons inside hidden tools to native lazy loading.
    var lazy = /^(search|chevron-down|chevron-right)$/.test(name) ? '' : ' loading="lazy"';
    return '<img vite-ignore class="cs-icon"' + lazy + ' src="assets/icons/civic/' + name + '.svg" alt="" aria-hidden="true">';
  }
  var VISA_PDF = 'docs/source-manuals/2026-10-19/visa_manual_261019.pdf', STAY_PDF = 'docs/source-manuals/2026-11-02/stay_manual_261102.pdf';
  var root = null;
  var catalog, corpus, loadPromise, query = '', domain = '', shown = 3, hits = [], sequence = 0, intent = null, rawFirst = false;
  var panel, raw, dialog, dialogReturn, queuedQuery = '', homeLanguage = '';

  /* ------------------------------------------------------------ language ---- */
  // One global language control for the civic surfaces (home nav + searched header). It renders the same
  // 15 languages index.html owns (LANGUAGE_OPTIONS), prefers native names, and applies a choice through the
  // existing `data-action="apply-language"` delegation so paradiso:language, ?lang=, zh-TW conversion and
  // Arabic RTL keep working exactly as before. Desktop: anchored popover; mobile: bottom sheet (same dialog).
  var LANG_FALLBACK = [['ko', '한국어', 'Korean', 'KO'], ['en', 'English', 'English', 'EN'], ['zh-CN', '简体中文', 'Chinese (Simplified)', '简'], ['zh-TW', '繁體中文', 'Chinese (Traditional)', '繁'], ['ja', '日本語', 'Japanese', '日'], ['vi', 'Tiếng Việt', 'Vietnamese', 'VI'], ['tl', 'Tagalog', 'Tagalog', 'TL'], ['id', 'Bahasa Indonesia', 'Indonesian', 'ID'], ['ru', 'Русский', 'Russian', 'RU'], ['fr', 'Français', 'French', 'FR'], ['es', 'Español', 'Spanish', 'ES'], ['ar', 'العربية', 'Arabic', 'ع'], ['de', 'Deutsch', 'German', 'DE'], ['tr', 'Türkçe', 'Turkish', 'TR'], ['uk', 'Українська', 'Ukrainian', 'UK']];
  function langOptions() {
    if (typeof LANGUAGE_OPTIONS !== 'undefined' && Array.isArray(LANGUAGE_OPTIONS)) return LANGUAGE_OPTIONS.map(function (o) { return { code: o.code, name: o.name, local: o.local, short: o.short, dir: o.dir || 'ltr', html: o.html || o.code }; });
    return LANG_FALLBACK.map(function (o) { return { code: o[0], name: o[1], local: o[2], short: o[3], dir: o[0] === 'ar' ? 'rtl' : 'ltr', html: o[0] }; });
  }
  function currentLangCode() {
    if (typeof selectedLocale !== 'undefined' && selectedLocale) return selectedLocale;
    return document.documentElement.lang || 'ko';
  }
  function langSelectable(code) { return typeof isLanguageSelectable === 'function' ? isLanguageSelectable(code) : true; }
  function langButton(cls, code, T) {
    T = T || t;
    var want = code || currentLangCode();
    var cur = langOptions().filter(function (o) { return o.code === want; })[0] || langOptions()[0];
    return '<button type="button" class="cs-lang ' + (cls || '') + '" data-cs-lang-open aria-haspopup="dialog" aria-expanded="false" aria-controls="csLangDialog" aria-label="' + esc(T('language')) + ' · ' + esc(cur.short) + ' ' + esc(cur.name) + '"><span class="cs-lang-code" aria-hidden="true">' + esc(cur.short) + '</span><span class="cs-lang-name" lang="' + esc(cur.html) + '">' + esc(cur.name) + '</span></button>';
  }
  function brightnessButton(cls, T) {
    var label = esc((T || t)('theme'));
    return '<button type="button" class="cs-theme-toggle ' + cls + '" data-vt-open aria-haspopup="dialog" aria-expanded="false" aria-controls="vtCivicPop" aria-label="' + label + '" title="' + label + '">' +
      '<svg class="cs-theme-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path fill="currentColor" stroke="none" d="M12 3a9 9 0 0 0 0 18Z"/></svg>' +
      '<span class="cs-theme-label">' + label + '</span></button>';
  }
  var langDialog = null, langOpener = null, langTrack = null, langChoicePending = false;
  function langPopover() { return window.matchMedia ? window.matchMedia('(min-width: 681px)').matches : window.innerWidth > 680; }
  function langOpenerFallback() {
    var kind = langOpener && langOpener.classList.contains('cs-lang-searched') ? '.cs-lang-searched' : '.cs-lang-home';
    var visible = function (sel) { return Array.prototype.filter.call(document.querySelectorAll(sel), function (b) { return b.getClientRects().length; })[0]; };
    return visible('[data-cs-lang-open]' + kind) || visible('[data-cs-lang-open]') || null;
  }
  function renderLangDialog(filter) {
    var cur = currentLangCode(); var f = String(filter || '').trim().toLowerCase();
    var list = langOptions().filter(function (o) { return !f || o.name.toLowerCase().indexOf(f) >= 0 || o.local.toLowerCase().indexOf(f) >= 0 || o.code.toLowerCase().indexOf(f) >= 0; });
    var body = list.length ? list.map(function (o) {
      var selectable = langSelectable(o.code);
      return '<li><button type="button" class="cs-lang-option" role="option" lang="' + esc(o.html) + '" dir="' + esc(o.dir) + '" aria-selected="' + (o.code === cur) + '"' + (selectable ? ' data-action="apply-language" data-lang="' + esc(o.code) + '"' : ' aria-disabled="true" disabled') + '><span class="cs-lang-native">' + esc(o.name) + '</span><span class="cs-lang-local" lang="en">' + esc(o.local) + '</span><span class="cs-lang-check" aria-hidden="true">' + (o.code === cur ? '✓' : '') + '</span></button></li>';
    }).join('') : '<li class="cs-lang-none">' + esc(t('languageNone')) + '</li>';
    langDialog.querySelector('.cs-lang-list').innerHTML = body;
  }
  function openLangDialog(opener) {
    if (!langDialog) {
      langDialog = document.createElement('dialog'); langDialog.id = 'csLangDialog'; langDialog.className = 'cs-lang-dialog'; langDialog.setAttribute('aria-labelledby', 'csLangTitle'); document.body.append(langDialog);
      langDialog.addEventListener('close', function () {
        if (langDialog.open) return;
        document.documentElement.classList.remove('cs-language-open');
        if (langTrack) { langTrack(); langTrack = null; }
        document.querySelectorAll('[data-cs-lang-open]').forEach(function (b) { b.setAttribute('aria-expanded', 'false'); });
        // Picking a language re-renders the header buttons before this event fires: return focus to the button that replaced the opener.
        var back = langOpener && langOpener.isConnected ? langOpener : langOpenerFallback();
        if (back) back.focus();
      });
      langDialog.addEventListener('click', function (e) {
        if (e.target.closest('[data-action="apply-language"]')) langChoicePending = true;
        if (e.target === langDialog) langDialog.close();
      });
      // Escape closes the sheet even when a page-level key handler would otherwise swallow the dialog's cancel.
      langDialog.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' || e.key === 'Esc') { e.preventDefault(); e.stopPropagation(); langDialog.close(); return; }
        // Listbox keys: ↑/↓ move between languages (↓ from the filter enters the list), Home/End jump to the ends.
        var opts = Array.prototype.slice.call(langDialog.querySelectorAll('.cs-lang-option:not([disabled])'));
        if (!opts.length || ['ArrowDown', 'ArrowUp', 'Home', 'End'].indexOf(e.key) < 0) return;
        var i = opts.indexOf(document.activeElement);
        if (i < 0 && (e.key === 'Home' || e.key === 'End')) return; // keep caret keys in the filter field
        var next = e.key === 'Home' ? 0 : e.key === 'End' ? opts.length - 1 : i < 0 ? (e.key === 'ArrowDown' ? 0 : -1) : Math.min(opts.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)));
        if (next < 0) return;
        e.preventDefault(); opts[next].focus();
      });
    }
    langOpener = opener;
    langDialog.innerHTML = '<div class="cs-lang-head"><h2 id="csLangTitle">' + esc(t('languageTitle')) + '</h2><button type="button" class="cs-lang-close" data-cs-lang-close aria-label="' + esc(t('close')) + '">' + icon('x') + '</button></div>' +
      '<label class="cs-lang-search"><span class="cs-sr">' + esc(t('languageSearch')) + '</span><input type="search" autocomplete="off" placeholder="' + esc(t('languageSearch')) + '" data-cs-lang-filter></label>' +
      '<ul class="cs-lang-list" role="listbox" aria-labelledby="csLangTitle"></ul>';
    renderLangDialog('');
    langDialog.querySelector('[data-cs-lang-filter]').addEventListener('input', function (e) { renderLangDialog(e.target.value); });
    langDialog.querySelector('[data-cs-lang-close]').addEventListener('click', function () { langDialog.close(); });
    opener && opener.setAttribute('aria-expanded', 'true');
    if (typeof langDialog.showModal === 'function') langDialog.showModal(); else langDialog.setAttribute('open', '');
    // Preserve the trigger's position when the user wheels on the backdrop.
    document.documentElement.classList.add('cs-language-open');
    // Desktop: a popover under the opener, placed by the shared anchoring (assets/js/anchored-overlay.js) once the
    // dialog is displayed and measurable; it follows the opener on scroll/resize. ≤680px: the stylesheet makes it a bottom sheet.
    if (langTrack) langTrack();
    langTrack = window.VisableOverlay ? window.VisableOverlay.track(langDialog, opener, { when: langPopover }) : null;
    var sel = langDialog.querySelector('.cs-lang-option[aria-selected="true"]') || langDialog.querySelector('.cs-lang-option'); if (sel) sel.focus();
  }
  function refreshLangButtons() { document.querySelectorAll('.cs-lang').forEach(function (b) { var tmp = document.createElement('div'); tmp.innerHTML = langButton(b.classList.contains('cs-lang-searched') ? 'cs-lang-searched' : 'cs-lang-home'); b.replaceWith(tmp.firstChild); }); }
  function mountSearchedLangButton() {
    var header = document.querySelector('#hero .header-inner'); if (!header || header.querySelector('.cs-header-settings')) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = '<div class="cs-header-settings">' + langButton('cs-lang-searched') + brightnessButton('cs-theme-searched') + '</div>';
    header.append(tmp.firstChild);
  }

  /* ------------------------------------------------------------ home ----
   * homeHtml(T, ctx) is a pure builder: it is what the browser renders and
   * what scripts/build_landing_shell.mjs writes into index.html as the static
   * first-paint shell. Keep it free of DOM access.
   *
   * Search is the one primary action. The page does not ask "before or after
   * entering Korea?" first: the suggestions under the field say which side a
   * procedure belongs to, and the purpose pickers that used to sit behind two
   * large journey cards stay reachable from the directory ("목적별로 둘러보기"). */
  function toolLink(T, href, iconName, title, sub, extra) {
    return '<a class="cs-tool" href="' + href + '"' + (extra || '') + '><span class="cs-icon-circle">' + icon(iconName) + '</span><span class="cs-tool-body"><strong>' + esc(T(title)) + icon('chevron-right') + '</strong><small>' + esc(T(sub)) + '</small></span></a>';
  }
  function toolButton(T, attrs, iconName, title, sub) {
    return '<button type="button" class="cs-tool" ' + attrs + '><span class="cs-icon-circle">' + icon(iconName) + '</span><span class="cs-tool-body"><strong>' + esc(T(title)) + icon('chevron-right') + '</strong><small>' + esc(T(sub)) + '</small></span></button>';
  }
  // Editorial examples, not usage data: each query is one the search resolves to
  // a status × procedure or a procedure (scripts/check_search_suggest.mjs).
  var EXAMPLES = [['F-6 체류기간 연장', 'exF6Extension'], ['외국인등록', 'exRegistration'], ['주소 변경 신고', 'exAddress'], ['E-7 근무처 변경', 'exE7Workplace']];
  // Curated common tasks, not an analytics popularity ranking. Only the selected
  // candidate IDs are stored; personal search text is never stored here.
  var EXAMPLE_POOL = [
    ['F-6 체류기간 연장', 'F-6 extension of stay'], ['외국인등록', 'Foreign resident registration'],
    ['주소 변경 신고', 'Report an address change'], ['E-7 근무처 변경', 'E-7 workplace change'],
    ['D-2 체류기간 연장', 'D-2 extension of stay'], ['D-4 체류기간 연장', 'D-4 extension of stay'],
    ['D-10 체류기간 연장', 'D-10 extension of stay'], ['F-2 체류기간 연장', 'F-2 extension of stay'],
    ['F-4 체류기간 연장', 'F-4 extension of stay'], ['외국인등록증 분실 재발급', 'Replace a lost residence card'],
    ['여권 변경 신고', 'Report a new passport'], ['D-2 시간제취업', 'D-2 part-time work'],
    ['D-2 체류자격 변경', 'D-2 change of status'], ['D-10 체류자격 변경', 'D-10 change of status'],
    ['F-6 외국인등록', 'F-6 resident registration'], ['E-7 체류기간 연장', 'E-7 extension of stay']
  ];
  var selectedExamples = null;
  function selectExamples(random, previous) {
    var ids = EXAMPLE_POOL.map(function (_, i) { return i; });
    for (var i = ids.length - 1; i > 0; i--) { var j = Math.floor(random() * (i + 1)); var n = ids[i]; ids[i] = ids[j]; ids[j] = n; }
    var picked = ids.slice(0, 4);
    // A refresh must change the visible set even if the shuffle repeats it.
    if (previous && picked.slice().sort().join(',') === previous.slice().sort().join(',')) picked[3] = ids[4];
    return picked;
  }
  function rotateExamples() {
    if (!selectedExamples) {
      var previous = null;
      try { previous = JSON.parse(sessionStorage.getItem('visable.example-ids')); } catch (e) {}
      selectedExamples = selectExamples(Math.random, Array.isArray(previous) ? previous : null);
      try { sessionStorage.setItem('visable.example-ids', JSON.stringify(selectedExamples)); } catch (e) {}
    }
    var group = root.querySelector('.cs-examples');
    if (!group) return;
    group.querySelectorAll('button[data-cs-query]').forEach(function (button, i) {
      var example = EXAMPLE_POOL[selectedExamples[i]];
      button.setAttribute('data-cs-query', example[0]);
      var id = selectedExamples[i], code = example[0].split(' ')[0];
      var fixed = { 0: 'exF6Extension', 1: 'exRegistration', 2: 'exAddress', 3: 'exE7Workplace', 9: 'lostCard', 10: 'changePassport' };
      var action = id === 11 ? 'partTime' : id === 12 || id === 13 ? 'changeStatus' : id === 14 ? 'exRegistration' : 'prepExtension';
      button.querySelector('span').textContent = uiLang() === 'ko' ? example[0] : uiLang() === 'en' ? example[1] :
        fixed[id] ? t(fixed[id]) : code + ' · ' + t(action);
      button.querySelector('span').setAttribute('lang', lang());
    });
  }
  function directoryHtml(T) {
    // Synonyms are discovery metadata that sit next to the tile they describe
    // (not a positional list), so reordering tiles can never mislabel one.
    function tile(key, sub, ico, attrs, group, kw) {
      var link = attrs.indexOf('href=') === 0, tag = link ? 'a' : 'button';
      return '<' + tag + (link ? ' ' : ' type="button" ') + attrs + ' class="cs-service" data-service-group="' + group + '" data-search-keywords="' + esc(kw) + '"><span class="cs-service-icon">' + icon(ico) + '</span><span><strong>' + esc(T(key)) + '</strong><small>' + esc(T(sub)) + '</small></span>' + icon('chevron-right') + '</' + tag + '>';
    }
    return '<details id="csTools" class="cs-directory"><summary>' + esc(T('allTools')) + '<span>' + esc(T('directoryIntro')) + '</span>' + icon('chevron-down') + '</summary><div class="cs-directory-content">' +
      '<div class="cs-directory-controls"><label class="cs-tool-search">' + icon('search') + '<span class="cs-sr">' + esc(T('toolSearch')) + '</span><input type="search" data-cs-tool-filter placeholder="' + esc(T('toolSearch')) + '" autocomplete="off"></label><div class="cs-tool-tabs" role="group" aria-label="' + esc(T('allTools')) + '">' +
      [['all','all'],['prepare','groupPrepare'],['stay','groupStay'],['help','groupHelp']].map(function (x) { return '<button type="button" data-cs-tool-group="' + x[0] + '" aria-pressed="' + (x[0] === 'all') + '">' + esc(T(x[1])) + '</button>'; }).join('') + '</div></div>' +
      '<div class="cs-service-grid">' +
      tile('paperwork','paperworkSub','file-text','href="form-helper.html"','prepare', '서류 양식 pdf 신청서 통합신청서 외국인등록증 등록 연장 변경 신고 paperwork form document application') +
      tile('address','addressSub','house','href="address-helper.html"','prepare', '주소 도로명 우편번호 영문주소 사진 인식 체류지 변경 신고 address road name zip postal ocr photo jusoyuno') +
      tile('e7guide','e7guideSub','briefcase','href="e7-guide.html"','prepare', '취업비자 특정활동 e-7 e7 e-7-4 숙련기능 점수제 고용허용 인원 직종 요건 서류 work visa employment skilled worker hiring cap checklist') +
      tile('checklists','checklistsSub','clipboard-list','href="immigration-checklists.html"','prepare', '비자 준비서류 필요서류 체류기간 연장 자격변경 등록 외국인등록증 재발급 visa checklist documents extension residence card arc') +
      tile('browse','browseSub','layout-grid','data-action="reveal-home-section" data-target="visaManualSection" aria-controls="civicBrowsePanel" aria-expanded="false"','prepare', '목적별 비자 유학 취업 결혼 이민 체류자격 browse visa status') +
      tile('short','shortSub','plane','data-action="open-short-stay"','prepare', '단기체류 무사증 입국 자격 여행 비자 short stay visa waiver tourist entry') +
      tile('reservation','reservationSub','calendar-check','data-action="open-hikorea-guide"','prepare', '방문 예약 하이코리아 출입국 사무소 hikorea booking appointment reservation') +
      tile('reader','readerSub','book-open','href="manual.html"','prepare', '매뉴얼 원문 법무부 규정 사증 체류 안내 manual official source pdf') +
      tile('office','officeSub','landmark','data-action="open-jurisdiction-modal"','help', '관할 출입국 사무소 청 위치 주소 찾기 immigration office jurisdiction') +
      tile('agencies','agenciesSub','users','data-action="open-agent-finder"','help', '행정사 대행 민원 대행기관 agency agent representative') +
      tile('hospitals','hospitalsSub','hospital','data-action="open-med-finder"','help', '병원 의료기관 진료 결핵 건강검진 법무부지정 hospital medical') +
      tile('jobs','jobsSub','briefcase','data-action="open-jobcode-modal"','stay', '직업신고 직종코드 직업분류 산업분류 고용 비자 e7 근무처 work job occupation code') +
      tile('pathways','pathwaysSub','route','data-action="reveal-home-section" data-target="pathwaySection"','stay', '체류자격 전환 진로 경로 생활 유학 취업 결혼 visa pathway life') +
      tile('reminders','remindersSub','calendar-days','data-action="reveal-home-section" data-target="reminderSection" aria-haspopup="dialog" aria-controls="reminderDialog"','stay', '체류기간 만료 기한 계산 일정 알림 연장 비자 reminder expiration deadline calculator') +
      tile('naturalization','newHomeSub','flag','href="new-home.html"','stay', '귀화 국적 국적회복 시험 면접 정착 naturalization citizenship') +
      tile('enforcement','enforcementSub','scale','href="enforcement.html"','help', '사범 처분 위반 불법체류 과태료 벌금 출국명령 enforcement violation overstay fine') +
      tile('waymaker','waymakerSub','compass','href="ai.html"','help', '상담 ai 복잡한 질문 상담사 상황 설명 절차 waymaker assistant chat') +
      '</div><div class="cs-tool-empty" hidden><p>' + esc(T('toolEmpty')) + '</p><div class="cs-tool-empty-actions"><button type="button" data-cs-tool-reset>' + esc(T('toolClear')) + '</button><a href="ai.html">' + esc(T('toolAskWaymaker')) + '</a></div></div><p class="cs-sr" data-cs-tool-status role="status" aria-live="polite"></p>' +
      '<div class="cs-tool-settings"><button type="button" data-action="toggle-easy-mode" aria-pressed="' + easyModeOn() + '">' + esc(T('easyModeEasy')) + '</button></div></div></details>';
  }
  function bindDirectory() {
    var directory = root.querySelector('.cs-directory');
    if (!directory) return;
    var input = directory.querySelector('[data-cs-tool-filter]'), group = 'all';
    var extraFilter = window.VisableDiscovery?.bind(directory), extraLinks = [];
    var counter = document.createElement('p');
    counter.className = 'cs-result-count';
    directory.querySelector('.cs-directory-controls').appendChild(counter);
    var status = directory.querySelector('[data-cs-tool-status]');
    // Synonyms are metadata for discovery, never a substitute for the actual tools.
    var keywords = {
      'form-helper': '서류 양식 pdf 신청서 paperwork form document 통합신청서 서식 다운로드 application 表格',
      'address-helper': '주소 도로명 우편번호 영문주소 사진 인식 address road name zip postal ocr photo jusoyuno 우편 번호 翻译 地址',
      'e7-guide': '취업비자 특정활동 e-7 e7 e-7-4 숙련기능 점수제 고용허용 인원 직종 요건 work visa employment skilled worker hiring cap checklist 이칠 E74 特定活动',
      'immigration-checklists': '준비서류 체류기간 연장 자격변경 등록 checklist documents 구비서류 체크리스트 清单',
      'visaManualSection': '목적별 비자 유학 취업 결혼 이민 browse visa 자격별 目的',
      'open-short-stay': '단기체류 무사증 입국 자격 여행 short stay visa waiver 무비자 제주 visa free 免签',
      'open-hikorea-guide': '방문 예약 하이코리아 hikorea booking appointment 하이코리아 예약하기 预约',
      'manual': '매뉴얼 원문 법무부 규정 manual official source pdf 지침 안내서 手册',
      'open-jurisdiction-modal': '관할 출입국 사무소 청 위치 찾기 immigration office 관할청 출입국관리사무소 办事处',
      'open-agent-finder': '행정사 대행 agency agent representative 대행사 사무소 代理',
      'open-med-finder': '병원 의료기관 진료 hospital medical 건강검진 결핵 医院',
      'open-jobcode-modal': '직종코드 고용 비자 e7 work job occupation 직업신고 산업분류 职业',
      'pathwaySection': '체류자격 전환 진로 경로 visa pathway 생활 정착 生活',
      'reminderSection': '체류기간 만료 일정 알림 reminder expiration 만료일 달력 캘린더 체류기한 到期',
      'new-home': '귀화 국적 국적회복 naturalization citizenship 시민권 归化',
      'enforcement': '사범 처분 위반 enforcement violation 범칙금 벌금 违规',
      'ai': '상담 ai 복잡한 질문 상담사 waymaker assistant 웨이메이커 챗봇 咨询'
    };
    var tiles = Array.prototype.slice.call(directory.querySelectorAll('[data-service-group]'));
    function normalized(value) {
      return String(value || '').normalize('NFKC').toLocaleLowerCase()
        .replace(/[\s_·.,()\/‐‑–—-]/g, '');
    }
    // Index once per render. Identity survives reordering and translated labels.
    var index = tiles.map(function (tile) {
      var id = tile.dataset.target || (tile.getAttribute('href') || '').replace(/\.html$/, '') || tile.dataset.action;
      return normalized(tile.textContent + ' ' + (tile.dataset.searchKeywords || '') + ' ' + (keywords[id] || ''));
    });
    var empty = directory.querySelector('.cs-tool-empty');
    var resetAllButton = document.createElement('button');
    resetAllButton.type = 'button';
    resetAllButton.className = 'cs-reset-tools';
    resetAllButton.textContent = '↺ ' + t('allTools');
    empty.after(resetAllButton);
    var STORE = 'visable.tools-directory';
    function save() {
      // Store only short catalogue words needed to restore a filter on Back.
      // A pasted identifier, an address or an unmatched query stays in the input.
      var value = input.value.trim(), terms = value.split(/\s+/).map(normalized).filter(Boolean);
      var safe = value.length <= 40 && !/[^\p{L}\p{M}\s-]/u.test(value) && terms.length <= 4 &&
        index.some(function (entry) { return terms.every(function (word) { return entry.includes(word); }); });
      try { sessionStorage.setItem(STORE, JSON.stringify({ open: directory.open, q: safe ? value : '', g: group })); } catch (e) {}
    }
    function filter() {
      var words = input.value.trim().split(/\s+/).map(normalized).filter(Boolean);
      var compact = words.join(''), count = 0;
      tiles.forEach(function (tile, i) {
        var match = (group === 'all' || tile.dataset.serviceGroup === group) &&
          (!compact || index[i].includes(compact) || words.every(function (word) { return index[i].includes(word); }));
        tile.hidden = !match;
        if (match) count++;
      });
      extraLinks = extraFilter ? extraFilter(input.value, group) : [];
      count += extraLinks.length;
      empty.hidden = count > 0;
      resetAllButton.hidden = !compact && group === 'all';
      var countText = lang() === 'ko' ? count + '개 도구' : (lang()==='en' ? count+' services' : t('allTools')+' · '+count);
      counter.textContent = countText;
      status.textContent = countText;
      save();
    }
    function visibleTiles() { return Array.from(directory.querySelectorAll('.cs-service-grid :is(.cs-service,.vs-destination):not([hidden])')); }
    function resetTools() {
      input.value = '';
      group = 'all';
      directory.querySelectorAll('[data-cs-tool-group]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.csToolGroup === 'all')); });
      filter();
      input.focus();
    }
    resetAllButton.addEventListener('click', resetTools);
    var resetButton = directory.querySelector('[data-cs-tool-reset]');
    if (resetButton) resetButton.addEventListener('click', resetTools);
    input.addEventListener('input', filter);
    input.addEventListener('keydown', function (event) {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === 'Enter') {
        var found = visibleTiles();
        if (!found.length) return;
        event.preventDefault();
        // One match: Enter opens it. Several: the first one takes focus.
        if (found.length === 1) found[0].click(); else found[0].focus();
      } else if (event.key === 'ArrowDown') {
        var first = visibleTiles()[0];
        event.preventDefault();
        (first || (!resetAllButton.hidden ? resetAllButton : resetButton) || input).focus();
      } else if (event.key === 'Escape' && input.value) {
        event.preventDefault();
        input.value = '';
        filter();
        event.stopPropagation();
      }
    });
    directory.querySelectorAll('[data-cs-tool-group]').forEach(function (button) {
      button.addEventListener('click', function () {
        group = button.dataset.csToolGroup;
        directory.querySelectorAll('[data-cs-tool-group]').forEach(function (b) {
          b.setAttribute('aria-pressed', String(b === button));
        });
        filter();
      });
    });
    // The directory is a native <details> that starts closed. Its own
    // summary, a catalogue search or a direct #csTools link opens it.
    // The active header reserves its space for language and brightness controls.
    // A language re-render preserves the visitor's intentional expansion.
    directory.addEventListener('toggle', function () {
      if (!directory.open && location.hash === '#tools') {
        root.classList.remove('cs-catalogue');
        history.replaceState(history.state,'',location.pathname + location.search);
        document.dispatchEvent(new CustomEvent('visable:home-mounted'));
      }
      syncDirectoryLink(); save();
    });
    // Coming back from a tool with the Back button restores the open state, the
    // typed words and the selected group within this tab.
    // Only on Back/Forward: a fresh visit or reload still starts collapsed.
    function cameBackToHere() {
      try { var nav = performance.getEntriesByType('navigation')[0]; return !!nav && nav.type === 'back_forward'; } catch (e) { return false; }
    }
    try {
      var saved = cameBackToHere() ? JSON.parse(sessionStorage.getItem(STORE) || 'null') : null;
      if (saved && typeof saved === 'object') {
        if (typeof saved.q === 'string') input.value = saved.q.slice(0, 80);
        if (['all', 'prepare', 'stay', 'help'].indexOf(saved.g) >= 0) {
          group = saved.g;
          directory.querySelectorAll('[data-cs-tool-group]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.csToolGroup === group)); });
        }
        if (saved.open) directory.open = true;
      }
    } catch (e) {}
    openDirectoryForHash();
    syncDirectoryLink();
    filter();
  }
  function directoryEl() { return root ? root.querySelector('.cs-directory') : null; }
  function syncDirectoryLink() {
    var directory = directoryEl(), link = root && root.querySelector('[data-cs-open-tools]');
    if (link && directory) link.setAttribute('aria-expanded', directory.open ? 'true' : 'false');
  }
  function openDirectoryForHash() {
    var directory = directoryEl();
    if (!directory) return;
    var focused = location.hash === '#tools';
    root.classList.toggle('cs-catalogue', focused);
    if (focused || location.hash === '#csTools') {
      directory.open = true;
      syncDirectoryLink();
      if (focused) directory.querySelector('summary').focus({preventScroll:true});
    }
  }
  function toggleDirectory(open) {
    var directory = directoryEl();
    if (!directory) return false;
    directory.open = typeof open === 'boolean' ? open : !directory.open;
    syncDirectoryLink();
    return directory.open;
  }

  // Verified procedure names are reused across the entry, in-progress work and results.
  var prepLabels = { address: 'exAddress', extension: 'prepExtension', registration: 'exRegistration' };
  var taskLabels = Object.assign({}, prepLabels, {
    card_reissue: 'prepTitle', status_change: 'changeStatus', naturalization: 'naturalization'
  });
  function preparationHtml(T, locale) {
    var bilingual = locale !== 'ko' ? '<button type="button" data-cs-bilingual aria-pressed="false" lang="ko">+ 한국어</button>' : '';
    return '<section class="cs-prepare" aria-labelledby="csPrepTitle">' +
      '<div class="cs-prep-heading"><h2 id="csPrepTitle"><a href="prepare.html">' + esc(T('prepTitle')) + icon('chevron-right') + '</a></h2>' + bilingual + '</div>' +
      '<p class="cs-prep-intro">' + esc(T('prepSub')) + '</p>' +
      '<a class="cs-resume" href="prepare.html" hidden></a>' +
      '<ul>' + Object.keys(prepLabels).map(function (id) {
        var key = prepLabels[id];
        return '<li><a href="prepare.html?procedure=' + id + '"><span>' + esc(T(key)) +
          (bilingual ? '<small lang="ko" dir="ltr" hidden>' + esc(copy.ko[key]) + '</small>' : '') +
          '</span>' + icon('chevron-right') + '</a></li>';
      }).join('') + '</ul></section>';
  }

  function refreshPreparation() {
    var link = el('.cs-resume'), intro = el('.cs-prep-intro');
    if (!link || !intro) return;
    link.hidden = true;
    link.onclick = null;
    link.textContent = '';
    intro.hidden = false;
    try {
      var tasks = window.VisablePrep && window.VisablePrep.summary();
      var task = Array.isArray(tasks) && tasks.find(function (x) {
        return x && x.stage === 'active' && Object.hasOwn(taskLabels, x.procedure);
      });
      if (!task) return;
      var codes = [task.current, task.target].filter(validCode);
      link.innerHTML = '<strong>' + esc(t('prepResume')) + '</strong><span>' + esc(t(taskLabels[task.procedure])) +
        (codes.length ? ' <bdi dir="ltr">' + esc(codes.join(' → ')) + '</bdi>' : '') + '</span>';
      if (tasks[0] !== task) link.onclick = function () { window.VisablePrep.select(task.id); };
      intro.hidden = true;
      link.hidden = false;
    } catch (e) { /* denied storage leaves every direct action available */ }
  }
  function validCode(code) { return Boolean(code && window.VisablePrep && window.VisablePrep.code(code)); }
  function bindPreparation() {
    refreshPreparation();
    var button = el('[data-cs-bilingual]');
    if (!button) return;
    function display(enabled) {
      button.setAttribute('aria-pressed', String(enabled));
      root.querySelectorAll('.cs-prepare small[lang="ko"]').forEach(function (label) { label.hidden = !enabled; });
    }
    try { display(sessionStorage.getItem('visable.civic.bilingual') === '1'); } catch (e) {}
    button.addEventListener('click', function () {
      var enabled = button.getAttribute('aria-pressed') !== 'true';
      display(enabled);
      try { sessionStorage.setItem('visable.civic.bilingual', enabled ? '1' : '0'); } catch (e) {}
    });
  }
  // A marker on this history entry is enough. No question, document, or
  // task identifier is needed to return focus to the selected action.
  var pendingFocus = '';
  function restorePreparedResult() {
    if (history.state && history.state.prepReturn) {
      pendingFocus = history.state.prepReturn;
      var next = Object.assign({}, history.state);
      delete next.prepReturn;
      history.replaceState(next, '');
    }
    if (!pendingFocus) return;
    // The desktop layout moves sections to columns on its next frame. Loading
    // language and data can replace them again. Stop as soon as the user acts.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        if (!pendingFocus) return;
        var selector = pendingFocus === 'form' ? '.sg-next a[href^="form-helper.html"]' : '.cs-start-prep';
        var link = document.querySelector('#statusGuidance ' + selector);
        if (!link || document.activeElement === link) return;
        link.focus({ preventScroll: true });
        link.scrollIntoView({ block: 'center', behavior: 'instant' });
      });
    });
  }
  function prepareFromResult(d) {
    var procedure = d.modelProcedure || d.procedure || (d.evidenceIntent && d.evidenceIntent.procedure);
    if (procedure === 'residence_report') procedure = 'address';
    var host = document.querySelector('#statusGuidance .sg-answer');
    if (!host || d.referenceOnly || !Object.hasOwn(taskLabels, procedure) || !['procedure', 'resolved'].includes(d.kind) ||
        ['NOT_APPLICABLE', 'GENERALLY_NOT_PERMITTED', 'EXCEPTION_ONLY'].includes(d.state) ||
        (d.route && d.route.needsRoleConfirmation)) return;
    var url = new URLSearchParams({ procedure: procedure, from: 'search' });
    var current = d.status || (d.evidenceIntent && d.evidenceIntent.status);
    if (d.route && d.route.currentStatus && (!current || d.route.currentStatus.split('-').slice(0, 2).join('-') === current)) {
      current = d.route.currentStatus;
    }
    if (procedure==='status_change') {
      // A searched destination alone does not identify the current status.
      if (validCode(d.route?.currentStatus)) url.set('current',d.route.currentStatus);
      if (validCode(d.route?.targetStatus)) url.set('target',d.route.targetStatus);
    } else if (Object.hasOwn(prepLabels,procedure)) {
      if (d.statusUnknown) url.set('status', 'unknown');
      else if (!d.statusInferred && validCode(current)) url.set('current', current);
      if (d.route && validCode(d.route.targetStatus)) url.set('target', d.route.targetStatus);
    }
    var link = document.createElement('a');
    link.className = 'cs-start-prep';
    link.lang = currentLangCode();
    link.dir = link.lang === 'ar' ? 'rtl' : 'ltr';
    const contextual = url.has('current')||url.has('target')||url.has('status')||!Object.hasOwn(prepLabels,procedure);
    if (contextual) {
      url.set('lang',currentLangCode());
      link.href = 'prepare.html?' + url.toString();
      if(window.VisablePreparationTransfer) window.VisablePreparationTransfer.bind(link);
      else link.href='prepare.html?lang='+encodeURIComponent(currentLangCode());
    } else link.href = 'prepare.html?' + url.toString();
    link.innerHTML = '<span>' + esc(t('prepTitle')) + '</span><strong>' + esc(t('prepAction')) + '</strong>' + icon('chevron-right');
    var summary = host.querySelector('.sg-summary');
    if (summary) summary.after(link); else host.appendChild(link);
    bindReading(host, link);
  }
  function changePath(current, target) {
    if (!validCode(target) || (current && !validCode(current))) return false;
    var value = current === target ? target : (current ? current+' → ' : '')+target+' 체류자격 변경';
    window.ParadisoUnifiedSearch?.keepLocal?.(value);
    searchFromHome(value, true);
    // The path picker already requested this procedure. Return directly
    // to its questions/guide without making the visitor choose it twice.
    // The marker carries no current or intended status.
    if (history.state?.searchKey && window.ParadisoUnifiedSearch?.currentQuery() === value) {
      try { history.replaceState({...history.state,sgDirect:true},''); } catch (_) { /* ordinary result list */ }
    }
    return true;
  }
  function openPreparationTool() {
    if (location.hash === '#stay-path' && document.body.classList.contains('landing')) {
      try {
        var path = JSON.parse(sessionStorage.getItem('visable.path.once') || 'null');
        sessionStorage.removeItem('visable.path.once');
        history.replaceState(history.state,'',location.pathname+location.search);
        if (path && Number.isFinite(path.at) && Date.now() >= path.at && Date.now()-path.at < 60000 &&
          window.VisablePrep?.code(path.current) && path.target && window.VisablePrep.code(path.target)) {
          changePath(path.current, path.target);
          return;
        }
      } catch (e) { /* Expired or unavailable. Let the user choose afresh. */ }
      showDirectory();
      return;
    }
    // These are full-page disclosures. The nine tool dialogs and the
    // legacy reminder link are owned by src/features/tool-navigation.js.
    const id = location.hash === '#eligibility-path' ? 'pathways' : location.hash === '#purpose' ? 'browse' : '';
    if (id && document.body.classList.contains('landing')) el('#csTools [data-tool-id="'+id+'"]')?.click();
  }

  // Never install a language pack or fall back to a network recognizer.
  var recognition, utterance, readButton;
  function stopAudio() {
    if (recognition) { var active = recognition; recognition = null; active.abort(); }
    if (utterance) { utterance = null; window.speechSynthesis.cancel(); }
    if (readButton) { readButton.textContent = t('speak'); readButton = null; }
    var mic = el('[data-cs-dictate]');
    if (mic) { mic.textContent = t('dictate'); mic.setAttribute('aria-pressed', 'false'); }
  }
  function bindDictation() {
    // Some headless shells expose the API without a speech service and kill
    // the renderer on available(). No microphone or voice tests in those shells.
    var api = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (/HeadlessChrome/.test(navigator.userAgent) || !api || !api.available || !('processLocally' in api.prototype) || !window.isSecureContext) return;
    var input = el('#civicQuery'), locale = currentLangCode();
    Promise.resolve().then(function () {
      return api.available({ langs: [locale], processLocally: true });
    }).then(function (availability) {
      if (availability !== 'available' || !input.isConnected || locale!==currentLangCode() || el('[data-cs-dictate]')) return;
      var mic = document.createElement('button');
      mic.type = 'button';
      mic.dataset.csDictate = '';
      mic.textContent = t('dictate');
      mic.setAttribute('aria-pressed', 'false');
      mic.addEventListener('click', function () {
        if (recognition) { stopAudio(); return; }
        try {
          var rec = new api();
          rec.lang = locale;
          rec.processLocally = true;
          if (rec.processLocally !== true) return;
          recognition = rec;
          var oldValue = input.value;
          rec.onresult = function (e) {
            if (recognition !== rec || input.value !== oldValue) return;
            var result = e.results[0] && e.results[0][0];
            if (!result || !result.transcript) return;
            input.value = (oldValue + ' ' + result.transcript).trim().slice(0, input.maxLength);
            stopAudio();
            input.focus();
            input.dispatchEvent(new Event('input', { bubbles: true }));
          };
          rec.onerror = function () { if (recognition === rec) { stopAudio(); homeStatus('dictationError'); } };
          rec.onend = function () { if (recognition === rec) stopAudio(); };
          rec.start();
          mic.textContent = t('stopSpeech');
          mic.setAttribute('aria-pressed', 'true');
        } catch (e) { stopAudio(); homeStatus('dictationError'); }
      });

      el('#civicSearchForm').after(mic);
    }).catch(function () { /* unsupported or blocked: ordinary text input */ });
  }
  function bindReading(host, link) {
    var synth = window.speechSynthesis;
    var text = host.querySelector('.sg-summary');
    if (/HeadlessChrome/.test(navigator.userAgent) || !synth || !window.SpeechSynthesisUtterance || !text || !['ko', 'en'].includes(uiLang())) return;
    var voice = synth.getVoices().find(function (v) { return v.localService && v.lang.split(/[-_]/)[0] === uiLang(); });
    if (!voice) return;
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'cs-read-summary';
    button.textContent = t('speak');
    button.addEventListener('click', function () {
      if (utterance) { stopAudio(); return; }
      var speech = new SpeechSynthesisUtterance(text.innerText || text.textContent);
      speech.voice = voice;
      speech.lang = voice.lang;
      utterance = speech;
      readButton = button;
      button.textContent = t('stopSpeech');
      speech.onend = speech.onerror = function () { if (utterance === speech) stopAudio(); };
      synth.speak(speech);
    });
    link.after(button);
  }

  function guideLabel(locale, key) {
    return window.VisableEasyText ? window.VisableEasyText(locale, key) : '';
  }
  function guideEntry(locale) {
    if (!window.VisableEasyText) return '';
    return '<button type="button" class="cs-guide-entry" data-guide-start>' + icon('route') +
      '<span><strong>' + esc(guideLabel(locale, 'start')) + '</strong><small>' + esc(guideLabel(locale, 'hint')) + '</small></span>' +
      icon('chevron-right') + '</button>';
  }
  function homeHtml(T, ctx) {
    ctx = ctx || {};
    var langHtml = ctx.langButton || langButton('cs-lang-home', ctx.langCode, T);
    var sourceLinksHtml = '<a href="' + VISA_PDF + '" target="_blank" rel="noopener">' + esc(T('visa')) + ' PDF</a> · <a href="' + STAY_PDF + '" target="_blank" rel="noopener">' + esc(T('stay')) + ' PDF</a>';
    return '<header class="cs-nav"><a class="cs-brand" href="./" aria-label="Visable"><img vite-ignore fetchpriority="high" src="assets/brand/logos/visable-wordmark-blue.svg" width="4097" height="1233" alt="Visable"></a>' +
      '<nav aria-label="' + esc(T('about')) + '"><button type="button" data-cs-focus>' + esc(T('search')) + '</button><a href="form-helper.html">' + esc(T('forms')) + '</a><a href="#civic-about">' + esc(T('about')) + '</a>' +
      '<span class="cs-languages">' + langHtml + brightnessButton('cs-theme-home', T) + '</span></nav></header>' +
      '<main class="cs-home"><section class="cs-hero"><h1>' + esc(T('title')).replace(/&lt;(\/?em)&gt;/g, '<$1>') + '</h1><p id="civicSearchSub">' + esc(T('sub')) + '</p>' +
      '<form id="civicSearchForm" role="search" novalidate><label class="cs-sr" for="civicQuery">' + esc(T('search')) + '</label><div class="cs-searchbar">' + icon('search') +
      '<input id="civicQuery" type="search" maxlength="300" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="civicSuggest" aria-describedby="civicSearchSub" placeholder="' + esc(T('placeholder')) + '">' +
      '<button type="button" class="cs-clear" data-cs-clear aria-label="' + esc(T('clear')) + '" hidden>' + icon('x') + '</button><button type="submit" class="cs-submit"><span class="cs-submit-label">' + esc(T('submit')) + '</span>' + icon('search') + '</button></div>' +
      '<button type="button" class="cs-sheet-close" data-cs-sheet-close>' + esc(T('close')) + '</button>' +
      '<div class="cs-suggest" hidden><p id="civicSuggestNote" class="cs-suggest-note" hidden></p><ul id="civicSuggest" class="cs-suggest-list" role="listbox" aria-label="' + esc(T('suggestLabel')) + '"></ul><p class="cs-suggest-foot"></p></div>' +
      '<p class="cs-sr" role="status" aria-live="polite" data-cs-suggest-status></p></form>' +
      '<div class="cs-boot-failed" role="alert"><span>' + esc(T('bootFailed')) + '</span> <button type="button" class="cs-boot-reload" onclick="location.reload()">' + esc(T('reload')) + '</button><span class="cs-boot-links">' + esc(T('bootLinks')) + ' ' + sourceLinksHtml + ' · <a href="form-helper.html">' + esc(T('paperwork')) + '</a> · <a href="ai.html">Waymaker</a> · <a href="new-home.html">New Home</a></span></div>' +
      '<noscript><p class="cs-noscript">' + esc(T('noscript')) + ' ' + sourceLinksHtml + '</p></noscript>' +
      guideEntry(ctx.langCode || 'ko') +
      '<div class="cs-discover"><details class="cs-samples"><summary>' + esc(guideLabel(ctx.langCode || 'ko', 'examples') || T('examples')) + icon('chevron-down') + '</summary>' +
      '<div class="cs-examples" role="group" aria-labelledby="csExamplesLabel"><span class="cs-examples-label" id="csExamplesLabel">' + esc(T('examples')) + '</span>' +
      EXAMPLES.map(function (ex) { return '<button type="button" data-cs-query="' + esc(ex[0]) + '">' + icon('search') + '<span>' + esc(T(ex[1])) + '</span></button>'; }).join('') +
      '<a class="cs-example-link" href="form-helper.html">' + icon('file-text') + '<span>' + esc(T('exForms')) + '</span></a></div>' +
      '</details>' + directoryHtml(T) + '</div></section>' +
      '<nav class="vs-service-nav" data-vs-service-nav aria-label="Visable"><a href="index.html">검색</a><a href="ai.html">Waymaker</a><a class="cs-mobile-prep" href="prepare.html">내 체류</a><a href="index.html#tools">도구</a></nav>' + preparationHtml(T, ctx.langCode) +
      '<section class="cs-tools cs-tools-core" aria-labelledby="csCoreTitle"><h2 id="csCoreTitle">' + esc(T('coreTools')) + '</h2><div class="cs-tool-grid">' +
      toolLink(T, 'form-helper.html', 'file-text', 'paperwork', 'paperworkSub', ' data-cs-tool="forms"') +
      toolButton(T, 'data-action="reveal-home-section" data-target="reminderSection" aria-haspopup="dialog" aria-controls="reminderDialog" data-cs-tool="reminders"', 'calendar-days', 'reminders', 'remindersSub') +
      toolButton(T, 'data-action="open-hikorea-guide" data-cs-tool="reservation"', 'calendar-days', 'reservation', 'reservationSub') +
      toolButton(T, 'data-action="open-jurisdiction-modal" data-cs-tool="office"', 'landmark', 'office', 'officeSub') +
      toolButton(T, 'data-action="open-jobcode-modal" data-cs-tool="jobs"', 'search', 'jobs', 'jobsSub') + '</div></section>' +
      '<a class="cs-waymaker-entry" href="ai.html" data-cs-tool="waymaker"><span class="cs-icon-circle">' + icon('compass') + '</span><span class="cs-tool-body"><strong>' + esc(T('waymakerPrompt')) + '</strong><small>Waymaker · ' + esc(T('waymakerSub')) + '</small></span>' + icon('chevron-right') + '</a>' +
      '<section class="cs-references" aria-labelledby="csReferenceTitle"><h2 id="csReferenceTitle">' + esc(T('officialResources')) + '</h2><div class="cs-reference-links">' +
      '<button type="button" data-cs-focus data-cs-manual data-cs-tool="manuals">' + icon('search') + '<span>' + esc(T('manuals')) + '</span>' + icon('chevron-right') + '</button>' +
      '<a href="manual.html" data-cs-tool="reader">' + icon('book-open') + '<span>' + esc(T('reader')) + '</span>' + icon('chevron-right') + '</a></div></section>' +
      '<div class="cs-source-strip"><span class="cs-source-strip-label">' + esc(T('sourceLabel')) + '</span><a href="' + VISA_PDF + '" target="_blank" rel="noopener">' + icon('file-text') + '<span>' + esc(T('visa')) + ' · 2026.10.19</span>' + icon('external-link') + '</a>' +
      '<a href="' + STAY_PDF + '" target="_blank" rel="noopener">' + icon('file-text') + '<span>' + esc(T('stay')) + ' · 2026.11.02</span>' + icon('external-link') + '</a></div>' +
      '<footer class="cs-footer"><img vite-ignore loading="lazy" src="assets/brand/visable-wordmark.svg" alt="Visable"><p>' + esc(T('disclaimer')) + '</p></footer>' +
      '<section id="civicBrowsePanel" class="cs-browse" aria-labelledby="csBrowseTitle" hidden><div class="cs-browse-head"><h2 id="csBrowseTitle">' + esc(T('browse')) + '</h2>' +
      '<div class="cs-browse-tabs" role="group" aria-labelledby="csBrowseTitle"><button type="button" data-cs-journey="pre" aria-pressed="false">' + esc(T('pre')) + '</button><button type="button" data-cs-journey="post" aria-pressed="false">' + esc(T('post')) + '</button></div>' +
      '<button type="button" class="cs-journey-close" data-cs-journey="close" aria-label="' + esc(T('journeyClose')) + '">' + icon('x') + '</button></div><div class="cs-journey-slot"></div></section>' +
      '<details id="civic-about" class="cs-about"><summary>' + esc(T('about')) + '</summary><p>' + esc(T('info')) + '</p><p>' + esc(T('pendingInfo')) + '</p><a href="https://www.hikorea.go.kr/board/BoardNtcDetailR.pt?BBS_SEQ=1&amp;BBS_GB_CD=BS10&amp;NTCCTT_SEQ=1062&amp;page=1" target="_blank" rel="noopener">HiKorea · ' + esc(T('original')) + '</a></details></main>';
  }

  /* ------------------------------------------------------------ browse ----
   * The purpose pickers (index.html startPreEntryTrack() / startInKoreaTrack()
   * into #visaManualDynamic) are a secondary, on-demand browse path:
   *   CLOSED | PRE_ENTRY_OPEN | POST_ENTRY_OPEN
   * The directory entry and index.html's `reveal-home-section` handler open it
   * through window.VisableCivicSearch.journey; the two tabs inside the panel
   * switch tracks. This layer owns only the panel, its ARIA state and where the
   * legacy #visaManualSection node lives. */
  var TRACK_STATE = { pre: 'PRE_ENTRY_OPEN', post: 'POST_ENTRY_OPEN' };
  var journey = { state: 'CLOSED', opener: null };
  // A browser history entry gets only an opaque key. Purpose, selected link
  // and scroll position stay in this page's memory and never enter the URL.
  var journeyReturns = new Map();
  function rememberJourney(trigger) {
    var panel = journeyPanel();
    if (!panel || panel.hidden || !panel.contains(trigger)) return;
    var selected = panel.querySelector('[data-selected-purpose]');
    var key = Math.random().toString(36).slice(2);
    var controls = panel.querySelectorAll('[data-purpose-lookup],[data-track-choice]');
    var snapshot = { state: journey.state, focus: Array.from(controls).indexOf(trigger), y: window.scrollY,
      selected: selected && selected.dataset.selectedPurpose, limit: selected && Number(selected.dataset.limit) };
    if (snapshot.focus < 0) return;
    try {
      history.replaceState(Object.assign({}, history.state, { vsPurpose: key }), '', location.href);
      journeyReturns.set(key, snapshot);
      if (journeyReturns.size > 16) journeyReturns.delete(journeyReturns.keys().next().value);
    } catch (e) { /* Back still goes to the landing page. */ }
  }
  function restoreJourney(key) {
    var snapshot = journeyReturns.get(key);
    if (!snapshot || !document.body.classList.contains('landing')) return;
    setJourney(snapshot.state, { scroll:false, focus:false, rerender:true });
    if (snapshot.selected) window.Visable.boot.showVisaRecommendations(snapshot.selected,false,snapshot.limit);
    try { history.replaceState(Object.assign({}, history.state, { vsPurpose:key }), '', location.href); } catch (e) {}
    requestAnimationFrame(function () {
      if (journey.state !== snapshot.state || !document.body.classList.contains('landing')) return;
      var item = journeyPanel().querySelectorAll('[data-purpose-lookup],[data-track-choice]')[snapshot.focus];
      if (item) item.focus({ preventScroll:true });
      window.scrollTo({ top:snapshot.y, behavior:'instant' });
    });
  }
  // A home() re-render (language change, landing reset) replaces the panel, so the
  // legacy node is held here and re-attached rather than looked up in a DOM it left.
  var journeySection = null;
  function journeyTrack(state) { return state === 'PRE_ENTRY_OPEN' ? 'pre' : state === 'POST_ENTRY_OPEN' ? 'post' : null; }
  function journeyPanel() { return root ? root.querySelector('#civicBrowsePanel') : null; }
  function journeyTab(track) { return root ? root.querySelector('.cs-browse-tabs [data-cs-journey="' + track + '"]') : null; }
  function browseEntry() { return root ? root.querySelector('.cs-directory [data-target="visaManualSection"]') : null; }
  function mountJourneySection() {
    var slot = root && root.querySelector('.cs-journey-slot');
    if (!journeySection || !journeySection.isConnected) journeySection = document.getElementById('visaManualSection') || journeySection;
    if (slot && journeySection && journeySection.parentNode !== slot) slot.appendChild(journeySection);
  }
  function renderTrackContent(track) {
    var dynamicEl = document.getElementById('visaManualDynamic');
    if (track === 'pre' && typeof startPreEntryTrack === 'function') startPreEntryTrack();
    else if (track === 'post' && typeof startInKoreaTrack === 'function') startInKoreaTrack();
    else if (dynamicEl) dynamicEl.innerHTML = '<p class="cs-home-status" role="status">' + esc(t('preparing')) + '</p>';
  }
  function prefersReducedMotion() { try { return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function setJourney(next, opts) {
    opts = opts || {};
    if (next !== 'CLOSED' && next !== 'PRE_ENTRY_OPEN' && next !== 'POST_ENTRY_OPEN') next = 'CLOSED';
    var previous = journey.state;
    journey.state = next;
    var track = journeyTrack(next);
    var panel = journeyPanel();
    ['pre', 'post'].forEach(function (k) { var b = journeyTab(k); if (b) b.setAttribute('aria-pressed', k === track ? 'true' : 'false'); });
    var entry = browseEntry(); if (entry) entry.setAttribute('aria-expanded', track ? 'true' : 'false');
    if (root) root.setAttribute('data-cs-journey-state', next);
    if (!panel) return;
    if (!track) {
      panel.hidden = true; panel.removeAttribute('data-track');
      if (opts.focus !== false && previous !== 'CLOSED') {
        const back = [journey.opener, entry, el('#civicSearchForm .cs-submit'), el('#csTools summary')]
          .find(node => node?.isConnected && !node.closest('details:not([open])') && node.getClientRects().length);
        back?.focus();
      }
      return;
    }
    mountJourneySection();
    panel.hidden = false; panel.setAttribute('data-track', track);
    // Content renders only when the track changes: re-opening the same track keeps the picker the user was in.
    if (previous !== next || opts.rerender) renderTrackContent(track);
    if (previous === 'CLOSED' && opts.focus !== false && opts.scroll !== false) {
      var activeTab = journeyTab(track);
      if (activeTab) activeTab.focus({ preventScroll: true });
    }
    if (opts.scroll !== false && previous === 'CLOSED') {
      window.scrollTo({top: Math.max(0, window.scrollY + panel.getBoundingClientRect().top),
        behavior: prefersReducedMotion() || location.hash === '#purpose' ? 'instant' : 'smooth'});
    }
  }
  function openJourney(track) {
    if (!TRACK_STATE[track]) return;
    if (journey.state === 'CLOSED') journey.opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : browseEntry();
    setJourney(TRACK_STATE[track]);
  }
  function toggleJourney(track) {
    var target = TRACK_STATE[track];
    if (!target) return;
    if (journey.state === target) setJourney('CLOSED'); else openJourney(track);
  }
  function closeJourney() {
    setJourney('CLOSED');
    if (location.hash === '#purpose' || history.state?.vsPurpose) {
      var remaining = Object.assign({},history.state);
      journeyReturns.delete(remaining.vsPurpose);
      delete remaining.vsPurpose;
      history.replaceState(remaining, '', location.pathname + location.search);
    }
  }

  /* --------------------------------------------------------- suggestions ----
   * WAI-ARIA combobox (list autocomplete) on #civicQuery. Suggestions are local
   * and deterministic (assets/js/search-suggest.js over the derived index): no
   * request leaves the browser while typing, and nothing typed is stored. */
  var SUGGEST_INDEX_URL = 'data/search-suggest-index.json';
  var suggestIndex = null, suggestLoading = null, suggestFailed = false;
  var sugg = { items: [], indexed: false, active: -1, frame: 0, announce: 0, lastRender: 0, renderMs: 0, renderedKey: '' };
  function loadSuggestIndex() {
    if (suggestIndex) return Promise.resolve(suggestIndex);
    if (suggestLoading) return suggestLoading;
    suggestLoading = fetch(SUGGEST_INDEX_URL).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(function (data) {
      var engine = window.VisableSearchSuggest;
      if (!engine || !engine.isIndex(data)) throw new Error('Invalid search index');
      engine.hydrate(data);
      suggestIndex = data; suggestFailed = false;
      return suggestIndex;
    }).catch(function (error) { suggestLoading = null; suggestFailed = true; throw error; });
    return suggestLoading;
  }
  function el(sel) { return root ? root.querySelector(sel) : null; }
  function fmt(text, vars) { return String(text || '').replace(/\{(\w+)\}/g, function (_, k) { return vars && vars[k] != null ? vars[k] : ''; }); }
  function narrow() { try { return window.matchMedia('(max-width: 680px)').matches; } catch (e) { return false; } }
  function highlight(label, query) {
    var q = String(query || '').trim(), i = q ? label.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i < 0) return esc(label);
    return esc(label.slice(0, i)) + '<mark>' + esc(label.slice(i, i + q.length)) + '</mark>' + esc(label.slice(i + q.length));
  }
  var KIND_KEY = { status: 'kindStatus', substatus: 'kindSubstatus', status_procedure: 'kindProcedure', procedure: 'kindProcedure', tool: 'kindTool' };
  var SAFE_TOOL_HREF = /^(address-helper|e7-guide|prepare|form-helper|ai|new-home|manual|enforcement|immigration-checklists)\.html$/;
  var SAFE_TOOL_ACTION = { 'open-hikorea-guide': true, 'open-jurisdiction-modal': true, 'open-short-stay': true, 'open-jobcode-modal': true, 'open-agent-finder': true, 'open-med-finder': true, 'reveal-home-section': true };
  var SAFE_TOOL_TARGET = { reminderSection: true, pathwaySection: true, visaManualSection: true };
  function toolHref(href) {
    var code = currentLangCode();
    return code && code !== 'ko' ? href + '?lang=' + encodeURIComponent(code) : href;
  }
  // data-action attributes for a tool row: index.html's delegated click handler opens the dialog.
  function toolActionAttrs(item) {
    if (!item.action || !SAFE_TOOL_ACTION[item.action]) return '';
    if (item.action === 'reveal-home-section') return item.target && SAFE_TOOL_TARGET[item.target] ? ' data-action="reveal-home-section" data-target="' + esc(item.target) + '"' : '';
    return ' data-action="' + esc(item.action) + '"';
  }
  function askBeforeWorkplace(item, query) {
    return item.procedure === 'workplace_change' && guide && guide.intent(query, window.VisableSearchRouter) === 'job';
  }
  function optionHtml(item, i, query) {
    var label = item.kind === 'tool' ? t(item.labelKey) : item.label;
    var labelLang = ['tool','destination'].includes(item.kind) || ['passport','clarify','guide'].includes(item.match) ? '' :
      ' lang="' + (item.kind==='document' ? esc(item.labelLang) : item.labelLang === 'ko' ? 'ko' : 'en') + '"';
    if (item.kind==='document' && item.labelLang==='zh-TW') labelLang+=' data-s2t="off"';
    var locale = currentLangCode();
    var localName = '';
    if (['status','substatus'].includes(item.kind) && locale !== 'en' && locale !== 'ko') {
      var local = window.localizedVisaNameFromPack?.(item.code, locale);
      if (local && ['exact','code','prefix'].includes(item.match)) {
        // A code has no language. Keep the catalogue label and expose its
        // translation separately so both are read in the correct language.
        if (label !== item.code + ' ' + local) {
          localName = '<bdi lang="' + esc(locale) + '">' + esc(local) + '</bdi>';
        }
      } else if (local) {
        label = item.code + ' ' + local;
        labelLang = ' lang="' + esc(locale) + '"';
      }
    }
    var sub = (item.sub || []).map(function (s) { return esc(fmt(t(s.key), s.vars)); }).filter(Boolean).join(' · ');
    if (localName) sub = localName + (sub ? ' · ' + sub : '');
    if (askBeforeWorkplace(item, query) && window.VisableEasyText) {
      label += '?';
      sub = esc(window.VisableEasyText(currentLangCode(), 'jobQ'));
    }
    // Phones fold the type badge into the sub line, so a row is one label and one quiet line.
    var guided = item.match === 'guide' || item.match === 'clarify';
    var kindText = esc(guided && window.VisableEasyText ? window.VisableEasyText(currentLangCode(),'start') :
      item.kind === 'document' ? window.VisableJourneyText().docs : t(KIND_KEY[item.kind] || 'kindTool'));
    var subHtml = '<span class="cs-sug-sub"><span class="cs-sug-kind-inline">' + kindText + '</span>' + (sub ? '<span class="cs-sug-sep" aria-hidden="true"> · </span>' + sub : '') + '</span>';
    var attrs = item.kind === 'tool' ? toolActionAttrs(item) : '';
    return '<li id="civicSuggest-' + i + '" class="cs-sug" role="option" aria-selected="false" data-cs-sug="' + i + '" data-kind="' + esc(item.kind) + '" data-match="' + esc(item.match) + '"' + attrs + '>' +
      '<span class="cs-sug-kind">' + kindText + '</span>' +
      '<span class="cs-sug-main"><span class="cs-sug-label" dir="auto"' + labelLang + '>' + highlight(label, query) + '</span>' + subHtml + '</span>' +
      icon(item.kind === 'tool' ? 'chevron-right' : 'search') + '</li>';
  }
  function setActive(i) {
    var input = el('#civicQuery'), list = el('#civicSuggest');
    if (!input || !list) return;
    sugg.active = i;
    var opts = list.querySelectorAll('[role="option"]');
    opts.forEach(function (o, k) { o.setAttribute('aria-selected', k === i ? 'true' : 'false'); });
    if (i >= 0 && opts[i]) { input.setAttribute('aria-activedescendant', opts[i].id); if (typeof opts[i].scrollIntoView === 'function') opts[i].scrollIntoView({ block: 'nearest' }); }
    else input.removeAttribute('aria-activedescendant');
  }
  function announce(text) {
    var live = el('[data-cs-suggest-status]'); if (!live) return;
    clearTimeout(sugg.announce);
    // Debounced so a screen reader hears the settled count, not one message per keystroke.
    sugg.announce = setTimeout(function () { live.textContent = text; }, 450);
  }
  function closeSuggest() {
    var box = el('.cs-suggest'), input = el('#civicQuery'), list = el('#civicSuggest');
    cancelAnimationFrame(sugg.frame);
    clearTimeout(sugg.announce);
    var live = el('[data-cs-suggest-status]'); if (live) live.textContent = '';
    sugg.items = []; sugg.active = -1; sugg.renderedKey = '';
    if (list) list.innerHTML = '';
    if (box) box.hidden = true;
    if (input) { input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); }
  }
  function syncTyping() {
    var input = el('#civicQuery'), hero = el('.cs-hero'), clear = el('[data-cs-clear]');
    var has = !!(input && input.value.trim());
    if (!has && input) input.dispatchEvent(new Event('visable:clear-private-notice'));
    if (hero) hero.classList.toggle('cs-typing', has);
    if (clear) clear.hidden = !(input && input.value);
  }
  // A catalogue request is local navigation, including without the search index.
  function asksForDirectory(input) {
    var key = function (s) { return s.toLowerCase().replace(/\s+/g, ''); };
    var queryKey = key(input);
    return [t('allTools'), '전체 도구', '도구', '도구 모음', '모든 도구', 'tools', 'all tools', 'services', '工具', 'ツール', 'công cụ', 'أدوات', 'herramientas', 'outils', 'werkzeuge', 'alat', 'mga tool', 'araçlar', 'инструменты', 'інструменти'].some(function (name) {
      return key(name) === queryKey;
    });
  }
  function showDirectory() {
    closeSuggest();
    closeSheet();
    var dir = el('#csTools');
    dir.open = true;
    var reset = dir.querySelector('.cs-reset-tools');
    if (reset && !reset.hidden) reset.click();
    dir.querySelector('summary').focus({ preventScroll: true });
    dir.scrollIntoView({ block: 'start' });
  }
  function renderSuggest() {
    var input = el('#civicQuery'), box = el('.cs-suggest'), list = el('#civicSuggest');
    if (!input || !box || !list) return;
    syncTyping();
    var value = input.value;
    if (sugg.dismissed || !value.trim() || document.activeElement !== input || window.VisableHasIdentifier?.(value)) { closeSuggest(); return; }
    var engine = window.VisableSearchSuggest;
    // The engine script itself failed to load: suggestions are off for this page view (no retry loop).
    if (!engine) { suggestFailed = true; closeSuggest(); return; }
    // Keep the original node between pressing an option and its click.
    if (!box.hidden && list.matches(':active')) return;
    if (!suggestIndex && !suggestFailed) loadSuggestIndex().then(scheduleSuggest, scheduleSuggest);
    // The dictionary can finish before the index. Refresh early matches once
    // when the full ranking arrives, except while the user has selected a row.
    // Repeated IME events for unchanged text must not clear the selected option.
    var renderKey = currentLangCode() + '|' + value;
    if (!box.hidden && sugg.items.length && sugg.renderedKey === renderKey &&
        (sugg.indexed === !!suggestIndex || sugg.active >= 0 || composingNow())) return;
    var started = (window.performance && performance.now) ? performance.now() : Date.now();
    var result = engine.suggest(value, suggestIndex, { lang: lang(), limit: narrow() ? 6 : 7, translate: t, familyMatch: window.VisableDiscovery?.familyMatch, subtypeMatches: window.VisableDiscovery?.subtypeMatches });
    window.VisableDiscovery?.suggest(value,result.items,result.interp);
    var goal=guide && guide.intent(value,window.VisableSearchRouter);
    if (window.VisableEasyText && ['work','unsure'].includes(goal)) {
      var nextQuestion=window.VisableEasyText(currentLangCode(),goal==='work'?'workQ':'goal');
      result.items.unshift({kind:'procedure',match:'guide',query:value,label:nextQuestion});
    }
    var passportTopic=window.VisableSearchRouter?.passportTopic?.(value);
    if (passportTopic) {
      var key=passportTopic==='passport_photo'?'passportPhotoTitle':'passportStage';
      var prompt=typeof window.tx==='function' && window.tx(key);
      if (prompt && prompt!==key) result.items.unshift({kind:'procedure',match:'passport',query:value,label:prompt});
    }
    result.items = result.items.slice(0,narrow() ? 6 : 7);
    if (asksForDirectory(value)) {
      result.items = [{ kind: 'tool', tool: 'directory', labelKey: 'allTools', match: 'tool', sub: [{ key: 'directoryIntro' }] }];
      result.notes = [];
    }
    if (!suggestIndex && !result.items.length) { closeSuggest(); return; }
    sugg.items = result.items; sugg.active = -1; sugg.renderedKey = renderKey;
    sugg.indexed = !!suggestIndex;
    var note = el('.cs-suggest-note'), foot = el('.cs-suggest-foot');
    var noteText = result.notes.map(function (n) { return fmt(t(n.key), n.vars); }).join(' ');
    note.hidden = !noteText; note.textContent = noteText;
    list.innerHTML = result.items.map(function (item, i) { return optionHtml(item, i, result.query); }).join('');
    if (noteText) list.querySelector('[data-match="parent"]')?.setAttribute('aria-describedby', note.id);
    list.hidden = !result.items.length;
    // Locales without their own procedure names see the official Korean/English terms, and are told so.
    var limited = uiLang() !== 'ko' && uiLang() !== 'en' ? '<span>' + esc(t('suggestLimited')) + '</span> ' : '';
    // Keyboard hints only where there is a keyboard to press them (not on touch-only screens).
    var keys = ''; try { keys = window.matchMedia('(hover: none)').matches ? '' : '<span class="cs-suggest-keys">' + esc(t('suggestFoot')) + '</span>'; } catch (e) { keys = ''; }
    var footHtml = result.items.length ? (limited || keys ? limited + keys : '') : esc(t('suggestEmpty'));
    foot.hidden = !footHtml; foot.innerHTML = footHtml;
    box.hidden = false;
    input.setAttribute('aria-expanded', result.items.length ? 'true' : 'false');
    input.removeAttribute('aria-activedescendant');
    // A parent suggestion for an unknown subcode is only a navigation
    // option. Announce the same warning that appears above the list.
    var count = result.items.length ? fmt(t('suggestCount'), { n: result.items.length }) : '';
    announce([noteText, count].filter(Boolean).join(' ') || t('suggestEmpty'));
    sugg.renderMs = ((window.performance && performance.now) ? performance.now() : Date.now()) - started;
    sugg.lastRender = Date.now();
  }
  function scheduleSuggest() {
    cancelAnimationFrame(sugg.frame);
    sugg.frame = requestAnimationFrame(renderSuggest);
  }
  function chooseSuggestion(i) {
    var item = sugg.items[i], input = el('#civicQuery');
    if (!item || !input) return;
    if (item.kind === 'document' || item.kind === 'destination') {
      closeSuggest();
      closeSheet();
      window.VisableDiscovery.choose(item,el('.cs-submit'));
      return;
    }
    if (item.kind === 'tool') {
      if (item.tool === 'directory') { showDirectory(); return; }
      closeSuggest();
      // The phone search sheet would otherwise stay pinned over the dialog that opens.
      if (item.action) { document.body.classList.remove('cs-sheet'); input.blur(); }
      if (item.ask) {
        if (handoffQuestion(input.value, 'ask')) return;
        // Storage is blocked. Leave the question selectable in the input
        // and offer a clean new tab rather than taking the draft away.
        closeSheet();
        var note = document.createElement('p');
        note.className = 'cs-home-status'; note.setAttribute('role', 'status');
        var retry = document.createElement('a');
        retry.href = toolHref('ai.html'); retry.target = '_blank'; retry.rel = 'noopener';
        retry.textContent = t('waymaker');
        note.append((window.VisableEasyText ? window.VisableEasyText(currentLangCode(), 'failed') : t('unavailable')) + ' ', retry);
        el('#civicSearchForm').after(note);
        retry.focus();
        input.addEventListener('focus', function () { note.remove(); }, { once: true });
        return;
      }
      if (item.href && SAFE_TOOL_HREF.test(item.href)) location.href = toolHref(item.href);
      // data-action tools are handled by index.html's delegated click handler on the option itself.
      return;
    }
    if (askBeforeWorkplace(item, input.value)) { startGuide('job', input.value); return; }
    input.value = item.query;
    closeSuggest(); syncTyping();
    searchFromHome(item.query);
  }
  // A bare compositionstart can be orphaned when a browser cancels input.
  // Once there is actual composing text, a long pause between candidates is
  // legitimate. Do not expire it during a language or dictionary load.
  var composition = null;
  function composingNow() {
    if (!composition) return false;
    if (composition.field.isConnected &&
        (composition.phase !== 'start' || Date.now() - composition.start < 1500)) return true;
    composition = null;
    return false;
  }
  function beginComposition(field, phase) {
    composition = { field: field, phase: phase, start: Date.now() };
  }
  function commitComposition(field) {
    // WebKit may deliver compositionend before the Enter that confirmed it.
    // Keep the native submit guarded for this event turn, but never clear a
    // subsequent syllable or move the user's suggestion selection.
    beginComposition(field, 'commit');
    var current = composition;
    setTimeout(function () {
      if (composition !== current) return;
      composition = null;
      if (field.isConnected && field === document.activeElement) scheduleSuggest();
    }, 0);
  }
  function onQueryKeydown(event) {
    if (event.isComposing || event.keyCode === 229) {
      if (!composingNow() && event.key === 'Enter') commitComposition(event.target);
      return;
    }
    if (composingNow()) {
      // A plain Enter may be the only indication that the OS completed a
      // candidate. Let it commit natively and consume only this submission.
      if (event.key === 'Enter' && composition.phase === 'editing') commitComposition(event.target);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'Down' || event.key === 'ArrowUp' || event.key === 'Up' || event.key === 'Enter' || event.key === 'Escape' || event.key === 'Esc' || event.key === 'Tab') {
      cancelAnimationFrame(sugg.frame);
    }
    var input = event.target, box = el('.cs-suggest'), open = box && !box.hidden, n = sugg.items.length;
    if (event.key === 'ArrowDown' || event.key === 'Down') {
      event.preventDefault();
      if (!open || !n) { sugg.dismissed=false; renderSuggest(); n = sugg.items.length; if (n) setActive(0); return; }
      setActive(sugg.active + 1 >= n ? 0 : sugg.active + 1);
    } else if (event.key === 'ArrowUp' || event.key === 'Up') {
      if (!open || !n) return;
      event.preventDefault();
      setActive(sugg.active <= 0 ? n - 1 : sugg.active - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (open && sugg.active >= 0) { var opt = el('#civicSuggest-' + sugg.active); if (opt) opt.click(); }
      else { closeSuggest(); searchFromHome(input.value); }
    } else if (event.key === 'Escape' || event.key === 'Esc') {
      if (open) { event.preventDefault(); sugg.dismissed=true; closeSuggest(); }
      else if (input.value) { event.preventDefault(); input.value = ''; syncTyping(); }
      else if (document.body.classList.contains('cs-sheet')) { event.preventDefault(); closeSheet(); }
    } else if (event.key === 'Tab') {
      closeSuggest();
    }
  }
  /* Phone search sheet: focusing the field folds the brand and headline away and pins the field
   * to the top, so suggestions get the space above the on-screen keyboard. It closes only on an
   * explicit act (닫기, Escape on an empty field, a search) — never on blur — so a tap that moves
   * focus can never reflow the page under the finger. The CSS applies only at phone widths. */
  function openSheet() {
    if (document.body.classList.contains('cs-sheet') || !narrow()) return;
    document.body.classList.add('cs-sheet');
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
  }
  function closeSheet() {
    if (!document.body.classList.contains('cs-sheet')) return;
    document.body.classList.remove('cs-sheet');
    closeSuggest();
    var input = el('#civicQuery'); if (input) input.blur();
  }
  function bindSuggest() {
    var form = el('#civicSearchForm'), input = el('#civicQuery'), list = el('#civicSuggest');
    if (!form || !input || !list) return;
    input.addEventListener('input', function (event) {
      sugg.dismissed=false;
      if (recognition) stopAudio();
      if (event.isComposing) beginComposition(input,'editing');
      else if (composition && composition.phase !== 'commit') {
        if (event.inputType === 'insertFromComposition') commitComposition(input);
        else if (/^(?:insert|delete)CompositionText$/.test(event.inputType)) beginComposition(input,'editing');
        else composition = null; // regular edit after a missing compositionend
      }
      // An input event for the text the list was already built from (WebKit sends one after an
      // arrow key commits the last Korean syllable) must not drop the option picked with the
      // arrow keys; only a changed text starts a new selection.
      var box = el('.cs-suggest');
      var unchanged = !!box && !box.hidden && sugg.items.length > 0 && sugg.renderedKey === lang() + '|' + input.value;
      if (!unchanged) setActive(-1);
      scheduleSuggest();
    });
    // A composition cancelled by blur may never send compositionend; focus starts clean.
    function warmDictionary() {
      window.VisableDocuments?.load().then(function () {
        // Late results must not reopen a dismissed menu or displace an
        // option that the user is about to select with the keyboard.
        if (document.activeElement!==input || !input.value.trim() || sugg.active>=0 ||
            document.body.classList.contains('searched') || composingNow()) return;
        sugg.renderedKey='';
        scheduleSuggest();
      }).catch(function () {});
    }
    input.addEventListener('focus', function () {
      sugg.dismissed=false;
      composition=null;
      openSheet();
      loadSuggestIndex().catch(function () {});
      warmDictionary();
      if (input.value.trim()) scheduleSuggest();
    });
    dictionaries.set(form,warmDictionary);
    if (document.activeElement===input) warmDictionary();
    var sheetClose = el('[data-cs-sheet-close]');
    if (sheetClose) sheetClose.addEventListener('click', closeSheet);
    input.addEventListener('blur', function () { composition = null; });
    input.addEventListener('keydown', onQueryKeydown);
    input.addEventListener('compositionstart', function () { beginComposition(input, 'start'); });
    input.addEventListener('compositionupdate', function () { beginComposition(input, 'editing'); });
    input.addEventListener('compositionend', function () { commitComposition(input); });
    // Leaving the field and the panel closes the panel; clicks inside it keep focus (mousedown below).
    form.addEventListener('focusout', function (event) { if (!form.contains(event.relatedTarget)) closeSuggest(); });
    list.addEventListener('mousedown', function (event) { event.preventDefault(); });
    list.addEventListener('click', function (event) {
      var option = event.target.closest('[data-cs-sug]'); if (!option) return;
      chooseSuggestion(Number(option.getAttribute('data-cs-sug')));
    });
    var clear = el('[data-cs-clear]');
    if (clear) clear.addEventListener('click', function () { composition = null; input.value = ''; closeSuggest(); syncTyping(); input.focus(); });
    syncTyping();
  }

  // One controller per mounted form. Retaining the input when a delayed
  // translation arrives also retains its selection, composition and listeners.
  var dictionaries = new WeakMap();
  function bindHome() {
    var form = root.querySelector('#civicSearchForm');
    if (!dictionaries.has(form)) {
      form.addEventListener('submit', function (event) {
        event.preventDefault();
        if (composingNow()) return;
        closeSuggest();
        searchFromHome(root.querySelector('#civicQuery').value);
      });
      bindSuggest();
    } else {
      syncTyping();
      dictionaries.get(form)();
      if (!composingNow()) scheduleSuggest();
    }
    root.querySelector('a[href="#civic-about"]').addEventListener('click', function () { root.querySelector('#civic-about').open = true; });
    var panel = journeyPanel();
    if (panel) panel.addEventListener('keydown', function (e) { if ((e.key === 'Escape' || e.key === 'Esc') && journey.state !== 'CLOSED') { e.preventDefault(); e.stopPropagation(); closeJourney(); } });
    bindPreparation();
    bindDictation();
    rotateExamples();
    bindDirectory();
    mountJourneySection();
  }
  // One main landmark per state: the civic shell is the main on the landing, the legacy
  // results container (#mainContent) is the main once a search has run. On the landing
  // the legacy container only hosts sections revealed on demand, so it steps down to a
  // plain region there instead of a second <main>.
  function syncMainRole() {
    var legacy = document.getElementById('mainContent'); if (!legacy) return;
    if (document.body.classList.contains('searched')) legacy.removeAttribute('role'); else legacy.setAttribute('role', 'region');
  }
  function translateWhileTyping(html) {
    var field=root.querySelector('#civicQuery');
    if (!field || document.body.classList.contains('searched')) return false;
    // A pointer submission can move focus to the search button before a
    // translation arrives. Keep the same field for unsubmitted edits too.
    if (document.activeElement !== field && !field.value) return false;
    var template=document.createElement('template');
    template.innerHTML=html;
    var form=field.closest('#civicSearchForm'), fresh=template.content.querySelector('#civicSearchForm');
    if (!form || !fresh) return false;
    // The static and localized shells share this spine. Replacing an ancestor
    // would destroy a pending keyboard edit between focus and beforeinput.
    var path=[], current=form, next=fresh;
    while (current!==root && next!==template.content) {
      if (!current || !next || current.localName!==next.localName) return false;
      path.push([current,next]);
      current=current.parentNode;
      next=next.parentNode;
    }
    if (current!==root || next!==template.content) return false;
    path.forEach(function (pair) {
      var live=pair[0], replacement=pair[1];
      while (live.previousSibling) live.previousSibling.remove();
      while (live.nextSibling) live.nextSibling.remove();
      while (replacement.previousSibling) live.before(replacement.parentNode.firstChild);
      while (replacement.nextSibling) live.after(replacement.parentNode.lastChild);
    });
    ['label[for="civicQuery"]','.cs-submit-label','[data-cs-sheet-close]'].forEach(function (selector) {
      form.querySelector(selector).textContent=fresh.querySelector(selector).textContent;
    });
    ['[data-cs-clear]','#civicSuggest'].forEach(function (selector) {
      form.querySelector(selector).setAttribute('aria-label',fresh.querySelector(selector).getAttribute('aria-label'));
    });
    field.placeholder=fresh.querySelector('#civicQuery').placeholder;
    return true;
  }
  function home(opts) {
    var chosenPurpose = opts && opts.keepJourney && journey.state === 'PRE_ENTRY_OPEN' &&
      document.querySelector('#visaManualDynamic [data-selected-purpose]');
    opts = opts || {};
    stopAudio();
    homeLanguage = uiLang();
    syncMainRole();
    if (!journeySection) journeySection = document.getElementById('visaManualSection');
    var reuse = Boolean(opts.reuse) && root.getAttribute('data-cs-shell') === homeLanguage && root.querySelector('#civicBrowsePanel') && root.querySelector('.cs-tools-core');
    closeSuggest();
    if (!reuse) {
      var markup=homeHtml(t,{langCode:currentLangCode()});
      if (!translateWhileTyping(markup)) root.innerHTML=markup;
    }
    root.setAttribute('data-cs-shell', homeLanguage);
    root.setAttribute('data-cs-hydrated', reuse ? 'reused' : 'rendered');
    bindHome();
    // Keep safety feedback and the editable text in the same form when
    // translations arrive. Only message keys survive a language change.
    var feedback = root.querySelector('#csHomeFeedback');
    if (feedback) homeStatus(feedback.dataset.notice);
    var warning = root.querySelector('#civicSearchForm .identifier-warning');
    if (warning && window.VisableIdentifierHint) warning.textContent = window.VisableIdentifierHint();
    if (window.ParadisoUnifiedSearch?.blockedBookmark) {
      homeStatus('blockedBookmark');
    }
    document.dispatchEvent(new CustomEvent('visable:home-mounted'));
    var state = opts.keepJourney ? journey.state : 'CLOSED';
    setJourney(state, { scroll: false, focus: false, rerender: true });
    if (chosenPurpose) {
      var chosen = chosenPurpose.dataset;
      window.Visable?.boot?.showVisaRecommendations(chosen.selectedPurpose, false, Number(chosen.limit) || 5);
    }
  }
  function homeStatus(key) {
    sugg.dismissed = true;
    closeSuggest();
    var status = root.querySelector('#csHomeFeedback');
    if (!status) {
      status = document.createElement('p'); status.id = 'csHomeFeedback';
      status.className = 'cs-home-status'; status.setAttribute('role', 'status');
      root.querySelector('#civicSearchForm').append(status);
      root.querySelector('#civicQuery').addEventListener('input', function () {
        if (window.ParadisoUnifiedSearch) window.ParadisoUnifiedSearch.blockedBookmark = false;
        status.remove();
      }, { once:true });
    }
    status.dataset.notice = key;
    status.textContent = key === 'blockedBookmark' ? window.VisableIdentifierHint?.() || t('unavailable') : t(key);
  }
  var guide;
  function handoffQuestion(value, reason, answers) {
    if (!window.VisableHasIdentifier || window.VisableHasIdentifier(value)) return false;
    try {
      sessionStorage.setItem('visable.search-handoff', JSON.stringify({
        version: 1, at: Date.now(), query: value.slice(0, 300), lang: currentLangCode(), reason: reason, guide: answers
      }));
      location.href = 'ai.html?handoff=search&lang=' + encodeURIComponent(currentLangCode());
      return true;
    } catch (e) { return false; }
  }
  function startGuide(goal, value) {
    if (value && window.VisableBlockPrivateEntry?.(document.querySelector('#civicQuery:focus, #q:focus') || root.querySelector('#civicQuery'), value)) return;
    if (!guide) { homeStatus('unavailable'); return; }
    closeSheet();
    closeSuggest();
    stopAudio();
    guide.start(goal, value);
  }
  function guideRequest(value) {
    var goal = guide && guide.intent(value, window.VisableSearchRouter);
    if (!goal) return false;
    startGuide(goal, value);
    return true;
  }
  // The results header can be visible before its legacy data source.
  // Keep the active tool clickable and show recovery in the visible results,
  // not in the hidden landing page. No query text is repeated in the notice.
  var catalogueFailed = false;
  function showCatalogueState() {
    var note = document.getElementById('csCatalogueState');
    var focused = note && note.contains(document.activeElement);
    var results = document.getElementById('mainContent');
    var searched = document.body.classList.contains('searched');
    if (!searched || (typeof dataReady !== 'undefined' && dataReady)) {
      if (note) note.remove();
      if (focused && searched && results) {
        results.tabIndex = -1;
        results.focus({ preventScroll:true });
      }
      document.body.removeAttribute('data-cs-catalogue');
      return;
    }
    if (!results) return;
    if (!note) {
      note = document.createElement('div');
      note.id = 'csCatalogueState';
      var tool = document.getElementById('csToolMatch');
      if (tool && tool.parentNode === results) tool.after(note);
      else results.prepend(note);
    }
    document.body.setAttribute('data-cs-catalogue', catalogueFailed ? 'failed' : 'loading');
    note.lang = document.documentElement.lang;
    note.dir = document.documentElement.dir || 'ltr';
    var message = document.createElement('p');
    message.setAttribute('role', catalogueFailed ? 'alert' : 'status');
    message.textContent = t('preparing');
    note.className = catalogueFailed ? 'sg-failed' : 'sg-load';
    note.replaceChildren(message);
    if (catalogueFailed) {
      var error = typeof tx === 'function' && tx('visaDataLoadError');
      message.textContent = error && error !== 'visaDataLoadError' ? error : t('unavailable');
      var retry = document.createElement('button');
      retry.className = 'sg-btn'; retry.type = 'button';
      retry.textContent = t('retry');
      retry.onclick = function () {
        if (window.Visable?.boot?.loadVisaData) window.Visable.boot.loadVisaData();
        else location.reload();
      };
      note.append(retry);
    }
    // Keep keyboard users inside the results, without taking focus away
    // from anyone who has already moved on to another tool or field.
    if (focused) {
      message.tabIndex = -1;
      (note.querySelector('button') || message).focus({ preventScroll:true });
    }
  }
  function searchFromHome(value, preset) {
    value = String(value || '').trim();
    if (!value) { root.querySelector('#civicQuery').focus(); return; }
    if (window.ParadisoUnifiedSearch?.blockedBookmark) {
      window.ParadisoUnifiedSearch.blockedBookmark = false;
      root.querySelector('#csHomeFeedback')?.remove();
    }
    closeSuggest();
    stopAudio();
    if (window.VisableBlockPrivateEntry?.(root.querySelector('#civicQuery'), value)) return;
    var router = window.VisableSearchRouter;
    if (!preset && asksForDirectory(value)) { showDirectory(); return; }
    if (!preset && guideRequest(value)) return;
    var assessment = !preset && router && router.assessComplexity(value);
    // Keep the ordinary search usable if same-tab handoff storage is blocked.
    if (assessment && assessment.complex && handoffQuestion(value, assessment.reason)) return;
    document.body.classList.remove('cs-sheet');
    document.getElementById('q').value = value;
    document.body.classList.remove('landing', 'launching', 'searching');
    document.body.classList.add('searched');
    document.body.setAttribute('data-scene', 'searched');
    syncMainRole();
    find(value);
    if (typeof dataReady !== 'undefined' && !dataReady) {
      queuedQuery = value;
      showCatalogueState();
      if (!catalogueFailed) window.VisableStatusGuidance?.prepare?.(value);
      window.ParadisoUnifiedSearch?.rememberSearch?.(value);
      return;
    }
    queuedQuery = '';
    if (typeof executeSearch === 'function') executeSearch();
  }
  var catalogRequest, pageRequests = new Map();
  function fetchJson(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  function loadCatalog() {
    if (!catalogRequest) catalogRequest = fetchJson('data/manual-corpus/catalog.json').then(function (data) {
      if (!data || data.schema_version !== 1 || !Array.isArray(data.sources) || !data.sources.length ||
          !data.sources.every(function (source) {
            return source && source.approval_state === 'approved' && /^[a-z0-9_]+$/.test(source.id) &&
              source.sections === 'data/manual-corpus/' + source.id + '.json' &&
              /^docs\/source-manuals\/[\d-]+\/[\w-]+\.pdf$/.test(source.file) && Number.isInteger(source.pages);
          })) throw new Error('Unknown manual catalog');
      catalog = data;
      return data.sources;
    }).catch(function (error) { catalogRequest = null; throw error; });
    return catalogRequest;
  }
  function pagesFor(source) {
    if (!pageRequests.has(source.id)) {
      var task = fetchJson(source.sections).then(function (pages) {
        if (!Array.isArray(pages) || pages.length !== source.pages || !pages.every(function (page, i) {
          return page && page.source_id === source.id && page.page === i + 1 &&
            typeof page.text === 'string' && typeof page.heading === 'string';
        })) throw new Error('Invalid manual page');
        return pages;
      }).catch(function (error) { pageRequests.delete(source.id); throw error; });
      pageRequests.set(source.id, task);
    }
    return pageRequests.get(source.id);
  }
  function load() {
    if (corpus) return Promise.resolve(corpus);
    if (loadPromise) return loadPromise;
    loadPromise = loadCatalog().then(function (sources) {
      return Promise.all(sources.map(pagesFor));
    }).then(function (pages) {
      corpus = window.VisableManualSearch.prepare(catalog.sources, [].concat.apply([], pages)); return corpus;
    }).catch(function (error) { loadPromise = null; throw error; });
    return loadPromise;
  }
  /* Raw source search is evidence, not a result system: one collapsed disclosure
   * ("관련 원문") that lives inside the guidance's 공식 근거 section, or right
   * after the guidance when that section is absent. */
  function rawSummary(count) {
    raw.querySelector('summary').innerHTML = '<span>' + esc(t('rawTitle')) + '</span>' + (count != null ? ' <span class="cs-raw-count">' + esc(count + ' ' + t('pages')) + '</span>' : '');
  }
  function placeRaw() {
    if (!raw) return;
    var slot = document.getElementById('sgRawSlot');
    var sg = document.getElementById('statusGuidance');
    if (slot) { if (raw.parentNode !== slot) slot.appendChild(raw); }
    else if (sg && sg.parentNode) { if (raw.previousElementSibling !== sg) sg.after(raw); }
    else { var results = document.getElementById('mainContent'); if (results && raw.parentNode !== results) results.prepend(raw); }
  }
  function openRaw() {
    placeRaw();
    var ev = document.getElementById('sgEvidence'); if (ev && ev.contains(raw)) ev.open = true;
    raw.open = true;
  }
  function sourceLinks() {
    return '<a href="' + VISA_PDF + '" target="_blank" rel="noopener">' + esc(t('visa')) + '</a> · <a href="' + STAY_PDF + '" target="_blank" rel="noopener">' + esc(t('stay')) + '</a>';
  }
  function evidenceQuery() {
    // excerpt highlighting follows the interpreted intent (status + procedure vocabulary)
    if (!intent) return query;
    var terms = intent.procedure && window.VisableManualSearch.PROCEDURE_TERMS ? (window.VisableManualSearch.PROCEDURE_TERMS[intent.procedure] || []) : [];
    return [intent.status || '', terms[terms.length - 1] || ''].join(' ').trim() || query;
  }
  /* Deep link into manual.html (readable original, sectioned by status and procedure).
   * Uses the guidance intent when present, else a status code typed in the query. */
  function readerLink() {
    var route = window.VisableManualReaderRoute;
    var code = intent && intent.status ? intent.status : ((String(query).toUpperCase().match(/\b[A-H]-\d{1,2}(?:-[0-9A-Z]+)?\b/) || [])[0] || '');
    var href = route ? route.href(code, intent ? intent.procedure : null, { domain: domain || (intent && intent.domain) }) : null;
    return '<p class="cs-reader-link"><a href="' + esc(href || 'manual.html') + '">' + esc(t('readerOpen')) + ' →</a></p>';
  }
  function renderResults() {
    hits = window.VisableManualSearch.search(corpus, query, { domain: domain, intent: intent });
    rawSummary(hits.length);
    var eq = evidenceQuery();
    panel.innerHTML = '<div class="cs-results-head"><div><h4>' + esc(t('manualTitle')) + '</h4><p>' + esc(t('currentSource')) + '</p></div><label><span class="cs-sr">' + esc(t('filter')) + '</span><select id="civicDomain"><option value="">' + esc(t('both')) + '</option><option value="visa_issuance">' + esc(t('visa')) + '</option><option value="stay">' + esc(t('stay')) + '</option></select></label></div>' +
      '<p class="cs-source-note">' + esc(t('sourceNote')) + '</p>' + readerLink() +
      (hits.length ? '<ol class="cs-manual-list">' + hits.slice(0, shown).map(function (hit, i) {
        var source = hit.source, page = hit.page;
        return '<li><div class="cs-result-meta">' + esc(lang() === 'en' ? source.title_en : source.title) + ' · ' + esc(source.date) + ' · ' + page.page + ' ' + esc(t('page')) + '</div>' +
          '<button type="button" class="cs-result-title" lang="ko" data-cs-page="' + i + '">' + esc(page.heading) + '</button><p lang="ko">' + esc(window.VisableManualSearch.excerpt(page.text, eq, corpus)) + '</p>' +
          '<div class="cs-result-actions"><span>' + esc(t('review')) + '</span><button type="button" data-cs-page="' + i + '">' + esc(t('excerpt')) + '</button><a href="' + esc(source.file) + '#page=' + page.page + '" target="_blank" rel="noopener">' + esc(t('original')) + icon('external-link') + '</a></div></li>';
      }).join('') + '</ol>' : '<div class="cs-empty"><h3>' + esc(t('empty')) + '</h3><p>' + esc(t('emptyHelp')) + '</p></div>') +
      (hits.length > shown ? '<button type="button" class="cs-more" data-cs-more>' + esc(t('more')) + '</button>' : '') + '<p class="cs-caveat">' + esc(t('caveat')) + '</p>';
    var select = panel.querySelector('select'); select.value = domain;
    select.addEventListener('change', function () { domain = select.value; shown = 3; renderResults(); panel.querySelector('select').focus({ preventScroll: true }); });
  }
  /* Tool match on the result page: Enter on "벌금 계산" or "제주 무사증 국가" must not end on an empty
   * answer when an existing tool does the job. The same deterministic matcher as the suggestions
   * (VisableSearchSuggest.matchTools) offers at most two tools. An exact title like
   * "E-7 work visa guide" can include a code. A plain code stays with status guidance.
   * Navigation only: the tool owns its sources and cautions. */
  var TOOL_ICON = { address: 'house', e7guide: 'briefcase', prepare: 'clipboard-list', pathways: 'route', browse: 'layout-grid', forms: 'file-text', reservation: 'calendar-check', enforcement: 'scale', short: 'plane', jobs: 'briefcase', reminders: 'calendar-days', office: 'landmark', agencies: 'users', hospitals: 'hospital', checklists: 'clipboard-list', reader: 'book-open', newhome: 'flag', waymaker: 'compass' };
  function toolMatchItems(q, exactOnly) {
    var engine = window.VisableSearchSuggest;
    if (!q || !engine || typeof engine.matchTools !== 'function') return [];
    var matches = engine.matchTools(q, suggestIndex, t);
    if (!matches.length || (exactOnly && !matches[0].exactTitle)) return [];
    if (!matches[0].exactTitle) {
      var SG = window.VisableStatusGuidance;
      if (suggestIndex && SG && typeof SG.interpret === 'function') {
        try {
          var I = SG.interpret(q, suggestIndex);
          if ((I.codes && I.codes.length) || (I.unknownCodes && I.unknownCodes.length)) return [];
        } catch (e) { return []; }
      } else if (/\b[A-Ha-h]\s?-?\s?\d{1,2}\b/.test(q)) return [];
    }
    return matches.map(function (hit) { return hit.tool; }).filter(function (tool) {
      if (!TOOL_ICON[tool.id] || window.VisableDiscovery?.specialized(q,tool.id)) return false;
      if (tool.href) return SAFE_TOOL_HREF.test(tool.href);
      return SAFE_TOOL_ACTION[tool.action] && (tool.action !== 'reveal-home-section' || SAFE_TOOL_TARGET[tool.target]);
    }).slice(0, 2);
  }
  function placeToolMatch(box) {
    var results = document.getElementById('mainContent'); if (!results) return;
    var sg = document.getElementById('statusGuidance');
    if (sg && sg.parentNode === results) {
      if (sg.previousElementSibling === box) return;
      // The late guidance host is prepended. Moving the live tool instead
      // would blur its button or interrupt a tap already in progress.
      if (box.parentNode === results && !sg.contains(document.activeElement)) { box.after(sg); placeRaw(); }
      else results.insertBefore(box, sg);
    } else if (box.parentNode !== results) results.prepend(box);
  }
  function openHomeTool(event) {
    var button = event.target.closest('[data-cs-home-target]');
    if (!button) return;
    var target = button.dataset.csHomeTarget;
    if (target !== 'visaManualSection' && target !== 'pathwaySection') return;
    // These two tools are part of the landing itself. Return there first,
    // preserving the previous opaque search entry for browser Back.
    try { history.pushState(null, '', location.href); } catch (e) { /* still open in place */ }
    resetToLanding();
    if (target === 'visaManualSection') {
      openJourney('pre');
    } else {
      var section = document.getElementById(target);
      var opener = el('.cs-directory [data-target="pathwaySection"]');
      if (!section || !opener) return;
      if (!section.classList.contains('is-home-revealed')) opener.click();
      else section.scrollIntoView({ block: 'start' });
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
    }
  }
  function renderToolMatch(q) {
    var box = document.getElementById('csToolMatch');
    var tools = toolMatchItems(q);
    if (!tools.length) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('section'); box.id = 'csToolMatch'; box.addEventListener('click', openHomeTool); box.className = 'cs-tool-match'; box.setAttribute('aria-labelledby', 'csToolMatchTitle'); }
    // Guidance, language and index readiness may re-emit the same result
    // between pointerdown and click. Keep the actual focused button alive.
    var key = JSON.stringify([currentLangCode(), tools.map(function (tool) { return [tool.id, t(tool.label), t(tool.sub)]; })]);
    if (box.dataset.toolSet === key) { placeToolMatch(box); return; }
    box.dataset.toolSet = key;
    box.innerHTML = '<h2 id="csToolMatchTitle">' + esc(t('coreTools')) + '</h2><div class="cs-tool-match-list">' + tools.map(function (tool) {
      var inner = '<span class="cs-service-icon">' + icon(TOOL_ICON[tool.id]) + '</span><span><strong>' + esc(t(tool.label)) + '</strong><small>' + esc(t(tool.sub)) + '</small></span>' + icon('chevron-right');
      if (tool.href) return '<a class="cs-service" href="' + esc(toolHref(tool.href)) + '" data-cs-tool-match="' + esc(tool.id) + '">' + inner + '</a>';
      var attrs = tool.target === 'visaManualSection' || tool.target === 'pathwaySection'
        ? ' data-cs-home-target="' + esc(tool.target) + '"' : toolActionAttrs(tool);
      return '<button type="button" class="cs-service"' + attrs + ' data-cs-tool-match="' + esc(tool.id) + '">' + inner + '</button>';
    }).join('') + '</div>';
    placeToolMatch(box);
  }
  function find(queryValue, nextIntent) {
    var q = String(queryValue || '').trim();
    renderToolMatch(q);
    if (!suggestIndex && q && !suggestFailed) loadSuggestIndex().then(function () { if (q === query) renderToolMatch(q); }).catch(function () {});
    if (q !== query) { intent = null; domain = ''; }
    if (nextIntent !== undefined) intent = nextIntent;
    query = q; shown = 3;
    var request = ++sequence;
    placeRaw();
    if (!query) { panel.innerHTML = ''; rawSummary(null); raw.open = false; return; }
    rawSummary(null);
    panel.innerHTML = '<p class="cs-load" role="status">' + esc(t('loading')) + '</p>';
    if (raw.open || raw.closest('#sgEvidence[open]')) searchEvidence(request);
  }
  // Loading two manual corpora for a closed disclosure delays the actual answer.
  // Only source actions and visible evidence may request or re-rank those pages.
  var evidenceRequest = 0;
  function searchEvidence(request) {
    if (!query || request === evidenceRequest) return;
    evidenceRequest = request;
    load().then(function () { if (request === sequence) renderResults(); }).catch(function () {
      if (request !== sequence) return;
      panel.innerHTML = '<div class="cs-empty" role="status"><p>' + esc(t('error')) + '</p><button type="button" data-cs-retry>' + esc(t('retry')) + '</button><p>' + sourceLinks() + '</p></div>';
    });
  }
  // Read adjacent pages from the exact edition opened by the citation. Only
  // explicit, literal passage anchors may fold earlier text on the cited page.
  var reading = null;
  function readerLabel(key, ko, en) {
    var label = typeof window.tx === 'function' && window.tx(key);
    return esc(label && label !== key ? label : (lang() === 'ko' ? ko : en));
  }
  function pageWords(number) {
    return esc(lang() === 'ko' ? number + t('page') : t('page') + ' ' + number);
  }
  function readerArrow(shift, label, disabled) {
    return '<button type="button" data-cs-shift="' + shift + '" title="' + label + '" aria-label="' + label + '"' +
      (disabled ? ' disabled' : '') + '>' + icon('chevron-right') + '<span>' + label + '</span></button>';
  }
  function pagePdf(source, number) {
    return '<a class="cs-pdf-link" href="' + esc(source.file) + '#page=' + number + '" target="_blank" rel="noopener noreferrer" aria-label="PDF · ' +
      esc(t('original')) + ' · ' + pageWords(number) + '">PDF' + icon('external-link') + '</a>';
  }
  function displayPage(number, shift) {
    var page = reading.pages[number - 1], source = reading.source;
    if (!page) return;
    reading.current = number;
    var position = reading.position;
    if (position.page !== number) {
      position.page = number;
      position.expanded = false;
      position.offset = 0;
    }
    var anchor = number === reading.start && reading.passage;
    var offset = anchor ? page.text.indexOf(anchor) : -1;
    var prev = readerLabel('readerPrevious', '이전 쪽', 'Previous page');
    var next = readerLabel('readerNext', '다음 쪽', 'Next page');
    dialog.querySelector('.cs-page-nav').innerHTML = readerArrow(-1, prev, number <= 1) +
      '<bdi dir="ltr">' + number + ' / ' + source.pages + '</bdi>' +
      readerArrow(1, next, number >= source.pages) + pagePdf(source, number);
    var prefix = offset > 0 ? '<button type="button" aria-expanded="false" aria-controls="csPagePrefix">' +
      readerLabel('readerPrefix', '이 쪽의 앞부분', 'Earlier text on this page') + '</button>' : '';
    // For almost every page the extracted heading is the opening line. Give
    // that exact line a heading role instead of repeating it above the text.
    var heading = offset >= 0 ? anchor : page.heading;
    var pos = offset >= 0 ? offset : (page.text.startsWith(heading) ? 0 : -1);
    var headingTag = offset >= 0 ? 'mark' : 'strong';
    var text = pos < 0 ? esc(page.text) :
      (prefix ? '<span id="csPagePrefix" hidden>' + esc(page.text.slice(0, pos)) + '</span>' : '') +
      '<' + headingTag + ' role="heading" aria-level="2" id="civicPageTitle">' + esc(heading) + '</' + headingTag + '>' +
      esc(page.text.slice(pos + heading.length));
    var view = dialog.querySelector('.cs-page-body');
    view.removeAttribute('aria-busy');
    view.innerHTML = '<div class="cs-dialog-head"><p id="csPageSource"><bdi lang="ko" dir="ltr">' + esc(source.title) +
      '</bdi><bdi dir="ltr">' + esc(source.date) + '</bdi><span class="cs-sr">' + pageWords(number) + '</span></p>' +
      (pos < 0 ? '<h2 lang="ko" dir="ltr" id="civicPageTitle">' + esc(heading) + '</h2>' : '') +
      '</div><p class="cs-caveat">' + esc(t('review')) + '. ' + esc(t('caveat')) + '</p>' +
      prefix + '<pre lang="ko" dir="ltr">' + text + '</pre>';
    dialog.setAttribute('aria-labelledby', 'csPageSource civicPageTitle');
    if (prefix && position.expanded) {
      view.querySelector('#csPagePrefix').hidden = false;
      view.querySelector('[aria-controls="csPagePrefix"]').setAttribute('aria-expanded', 'true');
    }
    view.scrollTop = position.offset;
    view.onscroll = function () {
      if (dialog.open && reading?.position === position) position.offset = view.scrollTop;
    };
    // Preserve the keyboard position on a page turn, including the two ends.
    if (shift) {
      var button = dialog.querySelector('[data-cs-shift="' + shift + '"]:enabled') ||
        dialog.querySelector('[data-cs-shift]:enabled');
      (button || dialog.querySelector('[data-cs-close]')).focus({ preventScroll: true });
    }
    dialog.querySelector('[role="status"]').textContent = pageWords(number) + ' · ' + heading;
  }
  function showPage(index, origin) {
    var hit = hits[index];
    if (hit) openPage(hit.source.id, hit.page.page, origin);
  }
  function readerAction(event) {
    var button = event.target.closest('button');
    if (!reading || !button) return;
    if (button.hasAttribute('data-cs-shift') && reading.pages) {
      var shift = Number(button.dataset.csShift);
      if (shift === -1 || shift === 1) displayPage(reading.current + shift, shift);
    } else if (button.getAttribute('aria-controls') === 'csPagePrefix') {
      var prefix = dialog.querySelector('#csPagePrefix');
      prefix.hidden = !prefix.hidden;
      reading.position.expanded = !prefix.hidden;
      button.setAttribute('aria-expanded', String(!prefix.hidden));
    } else if (button.hasAttribute('data-cs-read-again')) {
      readCitation(reading.id, reading.start, dialogReturn, reading.position);
    }
  }
  // Page-level evidence bridge for other modules (status guidance).
  function sourcePage(sourceId, pageNo, reader) {
    var n = Number(pageNo);
    return loadCatalog().then(function (sources) {
      var source = sources.find(function (s) { return s.id === sourceId; });
      if (!source || !Number.isInteger(n) || n < 1 || n > source.pages) return null;
      if (reader) reader.source = source;
      return pagesFor(source).then(function (pages) {
        if (reader) reader.pages = pages;
        return { source: source, page: pages[n - 1] };
      });
    });
  }
  function openPage(sourceId, pageNo, origin) {
    return readCitation(sourceId, pageNo, origin);
  }
  function readCitation(sourceId, pageNo, origin, position) {
    var n = Number(pageNo);
    if (!dialog || !Number.isInteger(n) || n < 1 || !/^[a-z0-9_]+$/.test(sourceId) ||
        (origin && !origin.isConnected)) return Promise.resolve();
    position = position || { page: n, offset: 0, expanded: false };
    var request = { id: sourceId, start: n, position: position };
    if (origin?.dataset?.sgSource === sourceId && Number(origin.dataset.sgPage) === n) {
      request.passage = origin.dataset.sgPassage;
    }
    reading = request;
    dialogReturn = origin;
    dialog.setAttribute('aria-labelledby', 'civicPageTitle');
    dialog.innerHTML = '<div class="cs-page-bar"><div class="cs-page-nav"></div><button type="button" autofocus data-cs-close aria-label="' +
      esc(t('close')) + '">' + icon('x') + '</button></div><span role="status" class="cs-sr"></span>' +
      '<div class="cs-page-body" role="region" aria-labelledby="civicPageTitle" tabindex="0" aria-busy="true"><h2 id="civicPageTitle">' +
      esc(t('loading')) + '</h2></div>';
    if (!dialog.open) {
      dialog.showModal();
      if (origin) dialog.dispatchEvent(new CustomEvent('visable:open', { detail: {
        opener: origin,
        resume: function () { readCitation(sourceId, n, origin, position); }
      }}));
    } else dialog.querySelector('[data-cs-close]').focus({ preventScroll: true });
    function failed() {
      if (reading !== request || !dialog.open) return;
      var view = dialog.querySelector('.cs-page-body');
      view.removeAttribute('aria-busy');
      view.innerHTML = '<h2 id="civicPageTitle" role="alert">' + esc(t('error')) + '</h2><div class="cs-page-retry">' +
        '<button type="button" data-cs-read-again>' + esc(t('retry')) + '</button>' +
        (request.source ? pagePdf(request.source, n) : sourceLinks()) + '</div>';
    }
    return sourcePage(sourceId, n, request).then(function (hit) {
      if (reading !== request || !dialog.open) return;
      if (hit) displayPage(position.page);
      else failed();
    }, failed);
  }
  // Inline previews fetch only the cited edition, without normalizing a search index.
  function pageRow(sourceId, pageNo) {
    return sourcePage(sourceId, pageNo).then(function (hit) {
      if (!hit) return null;
      var source = hit.source, page = hit.page;
      return { title: source.title, date: source.date, file: source.file, page: page.page, heading: page.heading, text: page.text };
    });
  }
  window.VisableCivicSearch = {
    guideRequest: guideRequest, changePath: changePath, label: t,
    // Preset controls already express the user's choice. Keep the same
    // private-input guard, loading state and deferred search as the home box.
    searchPreset: function (value) { searchFromHome(value, true); },
    hasToolTitle: function (q) { return toolMatchItems(q, true).length > 0; },
    load: load, openPage: openPage, pageRow: pageRow, homeHtml: homeHtml, copy: copy, langButton: langButton, selectExamples: selectExamples, examplePool: EXAMPLE_POOL,
    journey: { open: openJourney, close: closeJourney, toggle: toggleJourney, state: function () { return journey.state; } },
    directory: { toggle: toggleDirectory, isOpen: function () { var d = directoryEl(); return !!(d && d.open); } },
    // Read-only view of the suggestion panel for tests and QA (no query text is kept anywhere else).
    spelling: function (value) {
      if (!suggestIndex || !window.VisableSearchSuggest) return;
      return window.VisableSearchSuggest.suggest(value,suggestIndex,{lang:lang(),limit:4,translate:t})
        .items.find(item=>item.match==='spelling');
    },
    suggestions: { sourceHash: function () { return suggestIndex?.source_sha256; }, state: function () { return { ready: !!suggestIndex, failed: suggestFailed, count: sugg.items.length, active: sugg.active, renderMs: sugg.renderMs, items: sugg.items.map(function (i) { return { kind: i.kind, match: i.match, label: i.label || i.labelKey, query: i.query || null, href: i.href || null, action: i.action || null }; }) }; } }
  };
  // Pages (and the Node parity check) that have no landing DOM stop here: the API above is still published.
  if (!document.getElementById('mainContent')) return;

  function init() {
    var existing = document.getElementById('civicLanding');
    root = existing || document.createElement('div');
    root.id = 'civicLanding';
    // The static document already carries this class; keeping the add() makes the JS
    // path self-sufficient on any page that still lacks the static shell.
    document.body.classList.add('civic-refresh');
    if (!existing) document.body.insertBefore(root, document.getElementById('hero'));
    home({ reuse: Boolean(existing) });
    var firstInput = el('#civicQuery');
    var early = firstInput?.form?.takeEarlySearch?.();
    if (early?.phase === 'commit') commitComposition(firstInput);
    else if (early?.phase) composition = { field: firstInput, phase: early.phase, start: early.started };
    if (window.VisableEasyStart && window.VisableEasyText) {
      guide = window.VisableEasyStart({ root: root, lang: currentLangCode, t: t, esc: esc, icon: icon, handoff: handoffQuestion });
      guide.restore();
    } else {
      var entry = root.querySelector('[data-guide-start]');
      if (entry) entry.replaceWith(t('unavailable'));
    }
    window.addEventListener('pageshow', function (e) {
      if (e.persisted && window.VisablePrep && window.VisablePrep.reload) window.VisablePrep.reload();
      refreshPreparation();
      if (e.persisted) restorePreparedResult();
    });
    window.addEventListener('pagehide', stopAudio);
    ['pointerdown', 'keydown', 'wheel', 'pagehide'].forEach(function (type) {
      window.addEventListener(type, function () { pendingFocus = ''; }, { capture: true, passive: true });
    });
    document.addEventListener('visable:landing-actions-ready', openPreparationTool, { once: true });
    document.addEventListener('toggle', function (e) {
      if (e.target.open && (e.target === raw || (e.target.id === 'sgEvidence' && e.target.contains(raw)))) searchEvidence(sequence);
    }, true);
    raw = document.createElement('details'); raw.id = 'civicRawSources'; raw.className = 'cs-raw';
    raw.innerHTML = '<summary></summary>';
    panel = document.createElement('section'); panel.id = 'civicManualResults'; panel.className = 'cs-manual-results'; panel.setAttribute('aria-label', t('manuals'));
    raw.append(panel); rawSummary(null);
    placeRaw();
    dialog = document.createElement('dialog'); dialog.id = 'civicPageDialog'; dialog.setAttribute('aria-labelledby', 'civicPageTitle'); document.body.append(dialog);
    dialog.addEventListener('click', readerAction);
    dialog.addEventListener('close', function () {
      if (dialog.open) return;
      reading = null;
      if (dialogReturn && dialogReturn.isConnected) dialogReturn.focus({ preventScroll: true });
      dialogReturn = null;
      dialog.dispatchEvent(new Event('visable:close'));
    });
    mountSearchedLangButton();
    document.addEventListener('click', function (event) {
      if (event.target.closest('[data-guide-start]')) {
        var field = document.getElementById(document.body.classList.contains('searched') ? 'q' : 'civicQuery');
        startGuide('', field.value);
        return;
      }
      var action = event.target.closest('#statusGuidance .cs-start-prep, #statusGuidance .sg-next a[href^="form-helper.html"]');
      if (action && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
        var marker = action.classList.contains('cs-start-prep') ? 'task' : 'form';
        history.replaceState(Object.assign({}, history.state, { prepReturn: marker }), '');
      }
      var target = event.target.closest('button'); if (!target) return;
      if (target.hasAttribute('data-cs-lang-open')) { openLangDialog(target); return; }
      // Tabs inside the browse panel switch tracks; pressing the open tab again keeps it open.
      if (target.hasAttribute('data-cs-journey')) { var track = target.getAttribute('data-cs-journey'); if (track === 'close') closeJourney(); else openJourney(track); return; }
      if (target.hasAttribute('data-cs-focus')) { if (target.hasAttribute('data-cs-manual')) rawFirst = true; var field = root.querySelector('#civicQuery'); field.focus(); field.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); }
      if (target.dataset.csQuery) searchFromHome(target.dataset.csQuery);
      if (target.hasAttribute('data-cs-page')) showPage(Number(target.dataset.csPage), target);
      if (target.hasAttribute('data-cs-close')) dialog.close();
      if (target.hasAttribute('data-cs-more')) {
        var next = shown;
        shown += 12; renderResults();
        var title = panel.querySelectorAll('.cs-result-title')[next];
        if (title) title.focus();
      }
      if (target.hasAttribute('data-cs-retry')) find(query);
    });
    document.addEventListener('paradiso:results-rendered', function (event) { find(event.detail.query); });
    // The guidance resolved the query: re-rank the raw sources by its intent and keep them under 공식 근거.
    document.addEventListener('visable:guidance-rendered', function (event) {
      var d = event.detail || {};
      stopAudio();
      prepareFromResult(d);
      if (guide) guide.offer(d);
      restorePreparedResult();
      placeRaw();
      if (String(d.query || '').trim() === query && JSON.stringify(d.evidenceIntent || null) !== JSON.stringify(intent)) find(query, d.evidenceIntent || null);
      if (rawFirst) { rawFirst = false; openRaw(); raw.scrollIntoView({ block: 'start' }); }
    });
    // Read the same opaque history entries and old bookmarks as the shared router.
    document.addEventListener('click',function (e) {
      var trigger = e.target.closest('[data-purpose-lookup],#civicBrowsePanel[data-track="post"] [data-track-choice]');
      if (trigger) rememberJourney(trigger);
    },true);
    window.addEventListener('popstate', function (event) {
      if (event.visablePanelOnly) return;
      if (guide && guide.restore()) return;
      var q = '', router = window.ParadisoUnifiedSearch;
      try { q = (router && router.currentQuery ? router.currentQuery() : new URL(location.href).searchParams.get('q')) || ''; }
      catch (e) { return; }
      var searched = document.body.classList.contains('searched');
      if (!q.trim() && searched && typeof resetToLanding === 'function') resetToLanding();
      else if (q.trim() && !searched) searchFromHome(q);
      if (!q.trim() && event.state?.vsPurpose) restoreJourney(event.state.vsPurpose);
    });
    window.addEventListener('hashchange', openDirectoryForHash);
    document.addEventListener('paradiso:data-loading', function () {
      catalogueFailed = false;
      showCatalogueState();
    });
    document.addEventListener('paradiso:data-ready', function () {
      catalogueFailed = false;
      showCatalogueState();
      if (!queuedQuery) return;
      var value = queuedQuery;
      queuedQuery = '';
      // This is the rest of an existing search, not a second submit. Do not
      // close a tool or overwrite a new search while the catalogue loads.
      if (!document.body.classList.contains('searched') || document.getElementById('q')?.value.trim() !== value) return;
      window.Visable?.search?.renderResults(value);
    });
    document.addEventListener('paradiso:data-failed', function () {
      catalogueFailed = true;
      showCatalogueState();
    });
    document.addEventListener('visable:guidance-unavailable', function () {
      if (guide) guide.offer({kind:'failed'});
    });
    document.addEventListener('visable:guidance-rendered', function () { var box = document.getElementById('csToolMatch'); if (box) placeToolMatch(box); });
    document.addEventListener('paradiso:landing-reset', function () {
      showCatalogueState();
      var match = document.getElementById('csToolMatch'); if (match) match.remove();
      ++sequence; query = ''; queuedQuery = ''; intent = null; rawFirst = false; domain = ''; panel.innerHTML = ''; rawSummary(null); raw.open = false;
      document.body.classList.remove('cs-sheet');
      try { sessionStorage.removeItem('visable.tools-directory'); } catch (e) {}
      var url = new URL(location.href); url.searchParams.delete('q'); history.replaceState(null, '', url);
      home();
    });
    window.addEventListener('paradiso-language-applied', function () {
      // Deferred startup can apply the current language again while the user is
      // reading the picker. Only a choice or a changed locale should dismiss it.
      if (langDialog && langDialog.open && uiLang() === homeLanguage && !langChoicePending) return;
      langChoicePending = false;
      if (langDialog && langDialog.open) langDialog.close();
      refreshLangButtons();
      document.querySelectorAll('[data-vt-open]').forEach(function (b) {
        b.title = t('theme');
        b.setAttribute('aria-label', b.title);
        b.querySelector('.cs-theme-label').textContent = b.title;
      });
      if (uiLang() === homeLanguage) { if (guide) guide.refresh(); return; }
      var draft = root.querySelector('#civicQuery') ? root.querySelector('#civicQuery').value : '';
      var oldFilter = root.querySelector('[data-cs-tool-filter]');
      var oldGroup = root.querySelector('[data-cs-tool-group][aria-pressed="true"]');
      var directoryOpen = root.querySelector('.cs-directory') && root.querySelector('.cs-directory').open;
      var aboutOpen = root.querySelector('.cs-about') && root.querySelector('.cs-about').open;
      home({ keepJourney: true });
      if (guide) guide.refresh();
      var searchField=root.querySelector('#civicQuery');
      if (draft && searchField && searchField.value!==draft) { searchField.value=draft; syncTyping(); }
      if (directoryOpen) {
        toggleDirectory(true);
        var nextFilter = root.querySelector('[data-cs-tool-filter]');
        if (nextFilter && oldFilter) nextFilter.value = oldFilter.value;
        var nextGroup = oldGroup && root.querySelector('[data-cs-tool-group="' + oldGroup.dataset.csToolGroup + '"]');
        if (nextGroup) nextGroup.click();
        else if (nextFilter && oldFilter && oldFilter.value) nextFilter.dispatchEvent(new Event('input'));
      }
      if (aboutOpen) root.querySelector('.cs-about').open = true;
      if (query) find(query);
      showCatalogueState();
    });
    if (document.body.classList.contains('searched')) find(document.getElementById('q').value);
    // Phones, result page: the sticky search header slides away while reading down and returns on
    // any upward scroll or when focus enters it, so the answer gets the screen.
    var lastY = window.scrollY || 0, ticking = false, header = document.getElementById('hero');
    // Explicit section navigation is not a reading gesture. Keep the
    // header stable until the next user scroll, including on iOS where a
    // focus-induced scroll could slide it over the return link mid-tap.
    window.VisableCivicSearch.alignReading = function (section) {
      document.body.classList.remove('cs-hdr-away');
      var pinned = header && ['sticky','fixed'].includes(getComputedStyle(header).position);
      var offset = pinned ? header.offsetHeight : 0;
      var top = Math.max(0, section.getBoundingClientRect().top + window.scrollY - offset - 16);
      window.scrollTo({top:top,behavior:'instant'});
      lastY = window.scrollY;
    };
    function syncHeader() {
      ticking = false;
      var y = window.scrollY || 0, dy = y - lastY;
      var hide = document.body.classList.contains('searched') && narrow() && header && !header.contains(document.activeElement) && y > 160;
      if (!hide) document.body.classList.remove('cs-hdr-away');
      else if (dy > 8) document.body.classList.add('cs-hdr-away');
      else if (dy < -8) document.body.classList.remove('cs-hdr-away');
      if (Math.abs(dy) > 8 || !hide) lastY = y;
    }
    window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(syncHeader); } }, { passive: true });
    if (header) header.addEventListener('focusin', function () { document.body.classList.remove('cs-hdr-away'); });
    // A pre-boot submission follows the same private-entry checks and
    // catalogue queue as an ordinary search, exactly once. Route restores
    // and explicit tool visits always take priority.
    if (early?.submit && firstInput.isConnected && !location.hash &&
        !document.body.classList.contains('searched') && !composingNow()) {
      if (window.VisableBlockPrivateEntry || validCode(firstInput.value.trim().toUpperCase())) {
        searchFromHome(firstInput.value);
      } else homeStatus('pausedSearch');
    }
    // The suggestion index is small (derived, ~12 KB gzipped): fetch it when the page is idle so the
    // first keystroke never waits. A failure only disables suggestions; the search itself still works.
    var warm = function () { loadSuggestIndex().catch(function () {}); };
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(warm, { timeout: 2500 }); else setTimeout(warm, 1200);
  }
  function boot() {
    // The page owns a static reload path for a missing ES module. Avoid
    // binding just half the form and calling unavailable DOM helpers.
    if (!window.Visable?.boot?.onDomReady) return;
    try { init(); }
    catch (error) {
      // A failed boot must never leave a silent, dead page: the static shell shows a reload row.
      document.body.classList.add('civic-boot-failed');
      throw error;
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
