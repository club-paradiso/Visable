(function () {
  'use strict';

  // `key` is the stable goal id; the label comes from COPY in the chrome language.
  var GOALS = [
    { terms: ['주소 변경', '체류지 변경', '주소변경', '체류지변경', 'change of address', 'address change', '地址变更', '地址變更', 'đổi địa chỉ', 'تغيير العنوان'], key: 'address' },
    { terms: ['근무처 변경', '근무처를 변경', '이직', '고용주 변경', 'workplace change', 'change employer'], key: 'workplace' },
    { terms: ['체류기간 연장', '연장', 'extension', '延期', 'gia hạn', 'تمديد'], key: 'extension' },
    { terms: ['체류자격 변경', '비자 변경', 'status change'], key: 'statusChange' },
    { terms: ['외국인등록', 'alien registration', 'foreigner registration', '外国人登录', '外國人登錄', 'đăng ký người nước ngoài'], key: 'registration' },
    { terms: ['귀화', '국적', 'naturalization'], key: 'nationality' },
    { terms: ['서류', 'documents'], key: 'documents' }
  ];

  // Context-strip copy in the same three chrome languages ai.html's shell uses
  // (ko / en / zh; zh-TW is converted by zh-traditional.js like the rest).
  var COPY = {
    ko: {
      address: '체류지 변경', detect: '질문에서 자동 감지', auto: '절차 자동 분류', empty: '구체적인 상황을 알려주시면 좁혀 드립니다',
      workplace: '근무처 변경', extension: '체류기간 연장', statusChange: '체류자격 변경', registration: '외국인등록', nationality: '국적·귀화', documents: '제출서류 확인',
      needWorkplace: '세부 직종 · 새 사업장 업종 · 변경 예정일', needExtension: '현재 만료일 · 체류 중 변경사항',
      needStatusChange: '현재 자격 · 목표 자격 · 변경 사유', needDefault: '현재 체류자격 · 원하는 결과 · 처리 예정일'
    },
    en: {
      address: 'Address change', detect: 'Detected from your question', auto: 'Sorted automatically', empty: 'Tell us more and Waymaker will narrow it down',
      workplace: 'Workplace change', extension: 'Extension of stay', statusChange: 'Change of status', registration: 'Alien registration', nationality: 'Nationality / naturalization', documents: 'Required documents',
      needWorkplace: 'Exact job type · new workplace industry · planned change date', needExtension: 'Current expiry date · changes during your stay',
      needStatusChange: 'Current status · target status · reason for the change', needDefault: 'Current status · the outcome you want · planned date'
    },
    zh: {
      address: '地址变更', detect: '从提问中自动识别', auto: '自动分类手续', empty: '请告诉我们具体情况，我们会帮您缩小范围',
      workplace: '工作单位变更', extension: '居留期限延长', statusChange: '居留资格变更', registration: '外国人登录', nationality: '国籍·归化', documents: '确认提交材料',
      needWorkplace: '具体职种 · 新单位行业 · 预计变更日期', needExtension: '当前到期日 · 居留期间的变化',
      needStatusChange: '当前资格 · 目标资格 · 变更理由', needDefault: '当前居留资格 · 希望的结果 · 预计办理日期'
    }
  };

  function chromeLang() {
    var raw = '';
    try { raw = (new URLSearchParams(location.search).get('lang') || '').trim(); } catch (e) {}
    if (!raw) { try { raw = (localStorage.getItem('paradiso:language') || '').trim(); } catch (e) {} }
    if (raw && raw !== 'ko' && !raw.startsWith('zh')) return 'en';
    if (raw.indexOf('zh') === 0) return 'zh';
    return 'ko';
  }
  function prepLabel(key) {
    return window.PrepCopy?.[getChosenLang() || 'ko']?.[key];
  }
  function copy(key) {
    const pack = COPY[chromeLang()] || COPY.ko;
    return prepLabel(key) || pack[key] || COPY.ko[key] || '';
  }

  function detectGoal(text) {
    var low = String(text || '').toLowerCase();
    for (var i = 0; i < GOALS.length; i += 1) {
      if (GOALS[i].terms.some(function (term) { return low.indexOf(term.toLowerCase()) !== -1; })) {
        return GOALS[i].key;
      }
    }
    return '';
  }

  function missingHint(text, goal) {
    var value = String(text || '').trim();
    if (!value) return copy('empty');
    if (goal === 'workplace') return copy('needWorkplace');
    if (goal === 'extension') return copy('needExtension');
    if (goal === 'statusChange') return copy('needStatusChange');
    return copy('needDefault');
  }

  // Derive roles only when both codes exist in this edition and the question
  // specifies direction. Never infer roles by taking the first two tokens.
  const known = new Set(window.VisablePrep?.codes || []);
  function interpret(text) {
    const roles = window.VisableSearchRouter?.statusRoles?.(text, known);
    const codes = extractVisaCodesFromQuestion(text);
    return {
      codes,
      current: roles?.currentStatus,
      target: roles?.targetStatus,
      goal: roles?.targetStatus ? 'statusChange' : detectGoal(text)
    };
  }

  function updateContext(text) {
    const status = document.getElementById('wmContextStatus');
    const goal = document.getElementById('wmContextGoal');
    const missing = document.getElementById('wmContextMissing');
    if (!status || !goal || !missing) return;
    const view = interpret(text);
    const task = sharedTask();
    const hasPair = view.current && view.target;
    status.dir = 'ltr';
    status.textContent = hasPair ? view.current + ' → ' + view.target :
      view.codes.join(' · ') || (task && taskCodes(task)) || copy('detect');
    const kind = view.goal || task?.procedure;
    goal.textContent = kind ? copy(kind) : copy('auto');
    missing.textContent = hasPair ? label('변경 사유', 'Reason for change', '变更理由')
      : view.codes.length > 1 ? label('어느 쪽이 현재 자격인가요?', 'Which code is current?', '目前持有哪种资格？')
      : task ? label('추가로 확인할 조건', 'Other applicable conditions', '其他适用条件')
      : missingHint(text, kind);
  }

  function label(ko, en, zh, vi, ar) {
    return tt(getChosenLang() || 'ko', {ko, en, zh, vi, ar});
  }

  // Only the three supported tasks are linkable. This registry is independent
  // of answer text, source URLs and any "actions" returned by a provider.
  const TASKS = new Map([
    ['extension', 'procedure=extension'],
    ['registration', 'procedure=registration'],
    ['address', '']
  ]);
  function cleanCode(value) {
    return known.has(value) ? value : '';
  }
  function readTask() {
    if (new URLSearchParams(location.search).get('from') !== 'prepare' || AI_SCENARIO || AI_DOMAIN) return null;
    const entry = window.VisablePrep?.summary()?.[0];
    if (entry?.stage !== 'active' || !TASKS.has(entry?.procedure)) return null;
    return {procedure:entry.procedure, current:cleanCode(entry.current), target:cleanCode(entry.target)};
  }
  var activeTask;
  function taskCodes(task) {
    if (task.target && !task.current) return '→ ' + task.target;
    return [task.current, task.target].filter(Boolean).join(' → ');
  }
  function sharedTask() {
    return document.getElementById('wmShareTask')?.checked ? activeTask : null;
  }
  function contextForAsk(text, task) {
    const view = interpret(text);
    const lines = [];
    if (task) {
      lines.push('User-selected preparation categories: ' + JSON.stringify(task) +
        '. Do not ask again for confirmed facts. Clarify any conflict with the question.');
    }
    if (view.current && view.target) {
      lines.push('Direction stated in question: current=' + view.current + ', target=' + view.target +
        '. Do not infer eligibility or transfer requirements between the two codes.');
    } else if (view.codes.length > 1) {
      lines.push('Several codes mentioned. Do not assume a direction. Ask for clarification if needed.');
    }
    return lines.join('\n');
  }
  function addTaskLinks(card, text) {
    if (!card) return;
    const view = interpret(text);
    const task = sharedTask();
    const procedure = view.goal && view.goal !== 'documents' ? view.goal : task?.procedure;
    const supported = TASKS.has(procedure) && view.codes.length <= 1;
    const same = supported && task && task.procedure === procedure &&
      (!view.codes.length || view.codes[0] === task.current);
    const nav = document.createElement('nav');
    nav.className = 'wm-task-links';
    nav.setAttribute('aria-label', label('관련 도구', 'Related tools', '相关工具'));
    function link(labelText, path) {
      const a = document.createElement('a');
      const url = new URL(path, location.href);
      if (getChosenLang()) url.searchParams.set('lang', getChosenLang());
      a.href = url.href;
      a.textContent = labelText;
      nav.appendChild(a);
    }
    if (supported) {
      const params = new URLSearchParams({procedure});
      if (known.has(view.codes[0])) params.set('current', view.codes[0]);
      link(prepLabel('checklist') || label('준비 항목 보기', 'Open checklist', '查看清单'), same ? 'prepare.html#checklist' : 'prepare.html?' + params);
      const code = same ? task.current : cleanCode(view.codes[0]);
      const f4 = /^F-4(?:-|$)/.test(code);
      const form = f4 ? {address:'form=F04&type=move_report', registration:'form=F04', extension:'form=F04&type=extension'}[procedure] : TASKS.get(procedure);
      // An address report depends on the destination (office or community
      // centre). Use the task's choice of forms instead of assuming Form 34-4.
      if (form && code) {
        link(label('서식 확인', 'Review form', '查看表格'), 'form-helper.html?' + form + (same ? '&from=prepare' : '&from=waymaker'));
      } else {
        link(prepLabel('documents') || label('서식 선택', 'Choose form', '选择表格'), (same ? 'prepare.html' : 'prepare.html?' + params) + '#documents');
      }
      if (same) link(prepLabel('schedule') || label('일정 입력', 'Set a date', '添加日期'), 'prepare.html#schedule');
    } else {
      link(prepLabel('my') || label('내 준비', 'My preparation', '我的准备'), 'prepare.html');
    }
    link(label('예약 안내', 'Appointments', '预约指南'), 'index.html#prepare-visit');
    link(label('관할 찾기', 'Find office', '查找管辖机关'), 'index.html#prepare-office');
    link(label('매뉴얼 원문', 'Read manual', '手册原文'), 'manual.html');
    card.appendChild(nav);
  }

  function initTaskBar(input) {
    const language = document.getElementById('wmAnswerLanguage');
    const chosen = getChosenLang();
    const catalog = window.WaymakerNavigator?.STRINGS || {};
    if (!chosen) language.add(new Option('자동 / Auto', ''));
    for (const key of Object.keys(catalog)) {
      const option = new Option(catalog[key].langName || key, key);
      option.lang = key;
      language.add(option);
      if (key === 'zh-CN') language.add(new Option('繁體中文', 'zh-TW'));
    }
    language.value = chosen;
    function updateNote() {
      const note = document.getElementById('wmLanguageNote');
      note.hidden = !language.value || ['ko','en','zh-CN','zh-TW'].includes(language.value);
      note.textContent = label('선택 언어로 요청합니다. 일부 답변과 화면은 한국어나 영어로 표시될 수 있어요.',
        'This is a language request. Some answers and controls may appear in Korean or English.',
        '将请求使用所选语言。部分答复和界面可能以韩语或英语显示。',
        'Một số câu trả lời và mục điều khiển có thể hiển thị bằng tiếng Hàn hoặc tiếng Anh.',
        'قد تظهر بعض الإجابات وعناصر التحكم باللغة الكورية أو الإنجليزية.');
      note.dir = 'auto';
    }
    language.onchange = updateNote;
    updateNote();
    if (chosen) {
      for (const link of document.querySelectorAll('a[href^="ai.html"], #wmPrepare')) {
        const url = new URL(link.href);
        url.searchParams.set('lang', chosen);
        link.href = url.href;
      }
    }
    if (prepLabel('my')) document.getElementById('wmPrepare').textContent = prepLabel('my');
    activeTask = readTask();
    if (activeTask) {
      const share = document.getElementById('wmShare');
      share.hidden = false;
      document.getElementById('wmShareText').textContent = [
        label('질문에 포함', 'Include with question', '提问时附加', 'Gửi kèm câu hỏi', 'ضمّن في السؤال'),
        copy(activeTask.procedure), taskCodes(activeTask)
      ].filter(Boolean).join(' · ');
      document.getElementById('wmShareTask').onchange = () => updateContext(input.value);
    }
    document.getElementById('wmTaskBar').hidden = false;
  }

  function setActiveRoute(route) {
    document.querySelectorAll('[data-workspace-route]').forEach(function (link) {
      link.classList.toggle('is-active', link.getAttribute('data-workspace-route') === route);
      if (link.getAttribute('data-workspace-route') === route) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function openResearch(options) {
    options = options || {};
    if (document.body.classList.contains('wm-active')) return;
    document.body.classList.add('wm-research-open');
    setActiveRoute('research');
    var root = document.getElementById('legalSourceSearchRoot');
    if (root) root.style.display = 'block';
    try {
      if (window.ParadisoLegalSearch && typeof window.ParadisoLegalSearch.openPanel === 'function') {
        window.ParadisoLegalSearch.openPanel();
      }
    } catch (e) { /* panel remains visible; its own toggle still works */ }
    if (options.updateHash !== false && location.hash !== '#legalSourceSearchRoot') {
      history.replaceState(null, '', location.pathname + location.search + '#legalSourceSearchRoot');
    }
  }

  function openChat() {
    document.body.classList.remove('wm-research-open');
    var root = document.getElementById('legalSourceSearchRoot');
    if (root) root.style.display = '';
    setActiveRoute('chat');
  }

  function initialize() {
    var params = new URLSearchParams(location.search);
    var navigatorMode = params.get('nav') === '1' && document.body.classList.contains('wm-active');
    if (navigatorMode) setActiveRoute('navigator');
    else if (location.hash === '#legalSourceSearchRoot') openResearch({ updateHash: false });
    else setActiveRoute('chat');

    var input = document.getElementById('aiQ');
    if (input) {
      initTaskBar(input);
      updateContext(input.value);
      input.addEventListener('input', function () { updateContext(input.value); });
    }

    var visaHint = params.get('visa_code') || '';
    var procedureHint = params.get('selected_procedure_key') || '';
    if (visaHint || procedureHint) updateContext([visaHint, procedureHint].join(' '));

    document.addEventListener('click', function (event) {
      var researchLink = event.target.closest && event.target.closest('[data-workspace-route="research"]');
      if (researchLink && !document.body.classList.contains('wm-active')) {
        event.preventDefault();
        openResearch();
        return;
      }
      var chatLink = event.target.closest && event.target.closest('[data-workspace-route="chat"]');
      if (chatLink && !document.body.classList.contains('wm-active') && location.pathname.endsWith('/ai.html')) {
        event.preventDefault();
        history.replaceState(null, '', location.pathname + location.search.replace(/([?&])nav=1(&|$)/, '$1').replace(/[?&]$/, ''));
        openChat();
      }
      var handoff = event.target.closest && event.target.closest('[data-wm-handoff]');
      if (handoff) openResearch();
    });

    window.addEventListener('hashchange', function () {
      if (location.hash === '#legalSourceSearchRoot') openResearch({ updateHash: false });
      else if (!document.body.classList.contains('wm-active')) openChat();
    });

    // A cached page can outlive the active task. Refresh categories and
    // require a fresh opt-in after back/forward or a cross-tab deletion.
    function refreshTask() {
      if (params.get('from') !== 'prepare') return;
      window.VisablePrep?.reload();
      document.getElementById('wmShareTask').checked = false;
      document.getElementById('wmShare').hidden = true;
      const language = document.getElementById('wmAnswerLanguage');
      const selected = language.value;
      language.replaceChildren();
      initTaskBar(input);
      language.value = selected;
      language.onchange();
      updateContext(input.value);
    }
    window.addEventListener('pageshow', event => { if (event.persisted) refreshTask(); });
    window.addEventListener('storage', event => {
      if (!event.key || event.key === 'visable.preparation.v1') refreshTask();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize);
  else initialize();

  window.WaymakerWorkspace = { openResearch: openResearch, openChat: openChat, updateContext, addTaskLinks, sharedTask, contextForAsk };
})();
