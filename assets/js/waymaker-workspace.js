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
    const lang=getChosenLang()||'ko';
    const words=window.WaymakerUI?.ui(lang);
    if (words && (key==='detect' || key==='auto')) return words.unknownStatus;
    const guide=window.PrepGuideCopy?.[lang]?.[key];
    if (guide) return guide;
    if (key==='review' || key==='card') return window.VisableEasyText(lang,'check');
    const pack = COPY[chromeLang()] || COPY.ko;
    return prepLabel(key) || pack[key] || COPY.ko[key] || '';
  }

  function detectGoal(text) {
    const selected=window.WaymakerStart?.selection(text);
    if (selected) {
      if (selected.goal==='stay') return selected.branch==='same'?'extension':selected.branch==='change'?'statusChange':'review';
      return ({lost:'card_reissue',move:'address',job:'workplace',papers:'documents'})[selected.goal]||'review';
    }
    const safeTopic=window.WaymakerOptions?.topic(String(text||''));
    if(safeTopic)return safeTopic;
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
    if (goal === 'card') return window.VisableJourneyText(getChosenLang()||'ko').cardQuestion;
    if (goal === 'workplace') return copy('needWorkplace');
    if (goal === 'extension') return copy('needExtension');
    if (goal === 'statusChange' || goal === 'status_change') return copy('needStatusChange');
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

  // Three tasks have direct form choices. This registry is independent
  // of answer text, source URLs and any "actions" returned by a provider.
  const TASKS = new Map([
    ['extension', 'procedure=extension'],
    ['registration', 'procedure=registration'],
    ['address', '']
  ]);
  function cleanCode(value) {
    return known.has(value) ? value : '';
  }
  // A guide is a set of reviewed answers, never a visa record. Keep this
  // allowlist in sync with backend/services/guide_selection.py. Neither the
  // search string nor a model response may supply a link or a category.
  const branches = new Map([
    ['stay', ['same','change','unsure']], ['work', ['here','abroad','unsure']],
    ['job', ['switch','add','unsure']], ['papers', ['form','list','unsure']],
    ['move', []], ['unsure', []]
  ]);
  const includeOnce = {
    ko:'이번 질문에 위 답변 포함', en:'Include these answers with this question',
    'zh-CN':'在本次提问中附上以上回答', 'zh-TW':'在本次提問中附上以上回答',
    ja:'今回の質問に上の回答を添える', vi:'Gửi kèm các câu trả lời trên cho câu hỏi này',
    tl:'Isama ang mga sagot sa tanong na ito', id:'Sertakan jawaban di atas dalam pertanyaan ini',
    ru:'Добавить эти ответы к этому вопросу', fr:'Joindre ces réponses à cette question',
    es:'Incluir estas respuestas en esta pregunta', ar:'أرفق هذه الإجابات بهذا السؤال فقط',
    de:'Diese Antworten bei dieser Frage mitsenden', tr:'Bu yanıtlara bu soruda yer ver',
    uk:'Додати ці відповіді до цього запитання'
  };
  const privacy = {
    ko:'질문에서 이름과 여권번호 등 개인정보를 빼 주세요.',
    en:'Leave out names, passport numbers and other personal details.',
    'zh-CN':'请勿填写姓名、护照号码等个人信息。','zh-TW':'請勿填寫姓名、護照號碼等個人資訊。',
    ja:'氏名や旅券番号などの個人情報は入力しないでください。',
    vi:'Không nhập tên, số hộ chiếu hoặc thông tin cá nhân khác.',
    tl:'Huwag ilagay ang pangalan, numero ng pasaporte o iba pang personal na detalye.',
    id:'Jangan masukkan nama, nomor paspor, atau data pribadi lainnya.',
    ru:'Не указывайте имя, номер паспорта и другие личные данные.',
    fr:'N’indiquez ni nom, ni numéro de passeport, ni autre donnée personnelle.',
    es:'Omite nombres, números de pasaporte y otros datos personales.',
    ar:'لا تُدخل أسماء أو أرقام جوازات سفر أو بيانات شخصية أخرى.',
    de:'Keine Namen, Passnummern oder anderen persönlichen Daten eingeben.',
    tr:'Ad, pasaport numarası veya başka kişisel bilgiler girmeyin.',
    uk:'Не вказуйте ім’я, номер паспорта чи інші особисті дані.'
  };
  let activeGuide;
  function validGuide(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return;
    const {goal, status, current, target, branch, forOther} = value;
    if (!branches.has(goal) || (branch !== '' && !branches.get(goal).includes(branch))) return;
    if (typeof forOther !== 'boolean' || (target !== '' && !known.has(target))) return;
    const codeStatus = known.has(current) ? (current.split('-').length > 2 ? 'exact' : 'parent') : '';
    if (current === '' ? !['unknown','unset'].includes(status) : !codeStatus || status !== codeStatus) return;
    return {goal, status, current, target, branch, forOther};
  }
  function sharedGuide() {
    return document.getElementById('wmShareTask')?.checked ? activeGuide : undefined;
  }
  let quickContext = '';
  function receiveQuickGuide(packet) {
    const params = new URLSearchParams(location.search);
    if (!packet || AI_SCENARIO || AI_DOMAIN || params.has('nav') || params.has('from') || activeGuide) return false;
    const context = window.VisableQuickAnswer?.handoffContextLine(packet, packet.lang);
    if (!context || !window.VisableHasIdentifier || window.VisableHasIdentifier(context)) return false;
    const lang = getChosenLang() || 'ko';
    const details = document.getElementById('wmQuickGuide');
    const preview = document.getElementById('wmQuickFacts');
    const checkbox = document.getElementById('wmShareTask');
    details.querySelector('summary').textContent = [
      window.VisableEasyText?.(lang,'given') || 'Waymaker',
      cleanCode(packet.status), packet.procedureLabel
    ].filter(Boolean).join(' · ');
    // The exact attachment is visible before consent. The question comes only
    // from the editable field, never this attachment or the navigation URL.
    quickContext = context;
    preview.lang = packet.lang;
    preview.textContent = context;
    checkbox.checked = false;
    checkbox.setAttribute('aria-describedby', 'wmQuickTitle');
    document.getElementById('wmShareText').textContent = includeOnce[lang] || includeOnce.en;
    document.getElementById('wmShare').hidden = false;
    details.hidden = false;
    document.body.classList.add('wm-guide-active');
    return true;
  }
  function sharedQuickContext() {
    return document.getElementById('wmShareTask')?.checked ? quickContext : '';
  }
  function endGuideTurn() {
    if (!sharedGuide() && !sharedTask() && !sharedQuickContext()) return false;
    document.getElementById('wmShareTask').checked = false;
    return true;
  }
  function receiveGuide(value, box) {
    const guide = validGuide(value);
    const params = new URLSearchParams(location.search);
    if (!guide || !window.VisableEasyText || AI_SCENARIO || AI_DOMAIN || params.has('nav') || params.has('from')) return false;
    const lang = getChosenLang() || 'ko';
    const tr = key => window.VisableEasyText(lang, key);
    const panel = document.getElementById('wmGuide');
    const edit = document.getElementById('wmGuideEdit');
    const checkbox = document.getElementById('wmShareTask');
    const summary = [
      guide.forOther && tr('other'), tr(guide.goal), guide.branch && tr(guide.branch),
      guide.current && tr('current') + ' \u2066' + guide.current + '\u2069',
      ['parent','unknown'].includes(guide.status) && tr(guide.status),
      guide.target && tr('target') + ' \u2066' + guide.target + '\u2069'
    ].filter(Boolean);
    activeGuide = guide;
    document.getElementById('aiBrandTagline').textContent = tr('confirm');
    const welcome = document.querySelector('#welcomeMessage .msg-bubble p');
    if (welcome) welcome.textContent = privacy[lang] || privacy.en;
    const taskBar = document.getElementById('wmTaskBar');
    taskBar.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.getElementById('wmGuideTitle').textContent = tr('given');
    document.getElementById('wmGuideSummary').textContent = summary.join('\n');
    edit.textContent = tr('edit');
    edit.href = 'index.html?lang=' + encodeURIComponent(lang) + '#easy-start';
    if (document.referrer && history.length > 1) {
      const referrer = new URL(document.referrer);
      if (referrer.origin === location.origin && ['/', '/index.html'].includes(referrer.pathname)) {
        edit.onclick = event => {
          if (event.metaKey || event.shiftKey || event.ctrlKey || event.altKey) return;
          event.preventDefault();
          history.back();
        };
      }
    }
    checkbox.checked = false;
    checkbox.setAttribute('aria-describedby','wmGuideSummary');
    document.getElementById('wmShareText').textContent = includeOnce[lang] || includeOnce.en;
    document.getElementById('wmShare').hidden = false;
    panel.hidden = false;
    document.body.classList.add('wm-guide-active');
    if (!box.value) box.value = tr(({move:'askMove', stay:'askStay', job:'askJob'})[guide.goal] || 'ask');
    return true;
  }
  function guideClarification(result, lang) {
    const guide = sharedGuide();
    if (!guide) return '';
    const tr = key => window.VisableEasyText(lang, key);
    // These server states carry navigation-only text, never a legal checklist.
    const subject = guide.current && tr('current') + ' ' + guide.current;
    const target = guide.target && tr('target') + ' ' + guide.target;
    let lines;
    switch (result.source_panel_status) {
      case 'guide_needs_status':
        lines = [subject, tr('limits'), tr('office'), tr('askCode')];
        break;
      case 'guide_change':
        lines = [subject || tr('unknown'), target, tr('scope'), tr('changeInfo'), tr('office'), tr('ask')];
        break;
      case 'guide_conflict':
        lines = [subject, target, tr('codeReview'), tr('edit')];
        break;
      default: return '';
    }
    return lines.filter(Boolean).join('\n\n');
  }

  function readTask() {
    if (new URLSearchParams(location.search).get('from') !== 'prepare' || AI_SCENARIO || AI_DOMAIN) return null;
    const entry = window.VisablePrep?.summary()?.[0];
    if (entry?.stage !== 'active' || !TASKS.has(entry?.procedure)) return null;
    const current = cleanCode(entry.current);
    return {procedure:entry.procedure, current, target:cleanCode(entry.target),
      status: window.VisablePrep.statusKind?.(current, entry.id)};
  }
  var activeTask;
  let stayCodes;
  function initStayCodes() {
    const params = new URLSearchParams(location.search);
    if (params.get('from') !== 'stay' || AI_SCENARIO || AI_DOMAIN || params.has('nav')) return;
    let packet;
    try {
      const raw=sessionStorage.getItem('visable.stay.once');
      sessionStorage.removeItem('visable.stay.once');
      packet=JSON.parse(raw || 'null');
    } catch { return; }
    if (!packet || !Number.isFinite(packet.at) || packet.at>Date.now() || Date.now()-packet.at>=60000) return;
    const current=cleanCode(packet.current),target=cleanCode(packet.target);
    if (!current && !target) return;
    const lang=getChosenLang()||'ko';
    const checkbox=document.getElementById('wmShareTask');
    const panel=document.getElementById('wmStayCodes');
    const sharing=document.getElementById('wmShare');
    const name=key=>window.VisableEasyText(lang,key);
    const update=()=>{
      const cur=cleanCode(document.getElementById('wmStayCurrent').value);
      const goal=cleanCode(document.getElementById('wmStayTarget').value);
      stayCodes=cur||goal ? {current:cur,target:goal} : null;
      checkbox.checked=false;
      checkbox.disabled=!stayCodes;
      updateContext(document.getElementById('aiQ').value);
      document.getElementById('wmShareText').textContent=includeOnce[lang]||includeOnce.en;
    };
    for (const [nameKey,value,id] of [['current',current,'wmStayCurrent'],['target',target,'wmStayTarget']]) {
      const label=document.createElement('label');
      label.textContent=name(nameKey);
      const field=document.createElement('select');
      field.id=id;
      field.autocomplete='off';
      field.add(new Option('—',''));
      for (const code of known) field.add(new Option(code,code));
      field.value=value;
      field.onchange=update;
      label.append(field);
      panel.append(label);
    }
    update();
    panel.hidden=false;
    sharing.hidden=false;
    checkbox.onchange=()=>updateContext(document.getElementById('aiQ').value);
    function clear() {
      stayCodes=null;
      checkbox.checked=false;
      sharing.hidden=true;panel.hidden=true;panel.replaceChildren();
    }
    window.addEventListener('pagehide',clear,{once:true});
    window.addEventListener('storage',event=>{if (!event.key || event.key==='visable.my-stay.v1') clear();});
  }
  function taskCodes(task) {
    if (task.target && !task.current) return '→ ' + task.target;
    return [task.current, task.target].filter(Boolean).join(' → ');
  }
  function sharedTask() {
    return document.getElementById('wmShareTask')?.checked ? (stayCodes || activeTask) : null;
  }
  function contextForAsk(text, task) {
    const view = interpret(text);
    const lines = [];
    // The server reads the typed guide, not arbitrary prompt instructions.
    // In particular, do not reinterpret a target as current using text matching.
    if (sharedGuide()) return '';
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
    const guide = sharedGuide();
    const procedure = guide ? (guide.goal === 'move' ? 'address' :
      guide.goal === 'stay' && guide.branch === 'same' ? 'extension' : null) :
      view.goal && view.goal !== 'documents' ? view.goal : task?.procedure;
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
      if(path.startsWith('prepare.html?')){
        if(window.VisablePreparationTransfer)window.VisablePreparationTransfer.bind(a);
        else a.href='prepare.html';
      }
      a.textContent = labelText;
      nav.appendChild(a);
    }
    if (procedure==='card_reissue') {
      link(copy(procedure), 'prepare.html?procedure=card_reissue');
    } else if (supported) {
      const params = new URLSearchParams({procedure});
      const candidate = !same && !guide && window.WaymakerOptions?.statusChoice(text, getChosenLang() || 'ko');
      // Never treat a lone code in free text as a confirmed current status.
      // Both paths use the same private, same-tab transfer as an unavailable answer.
      const mention = candidate && candidate.code === cleanCode(view.codes[0]) ? candidate : null;
      const selected = guide ? guide.current : mention?.code;
      const title = (name) => mention ? name + ' · ' + mention.use : name;
      if (selected) params.set('current', selected);
      if (guide?.status === 'unknown') params.set('status', 'unknown');
      link(title(prepLabel('checklist') || label('준비 항목 보기', 'Open checklist', '查看清单')), same ? 'prepare.html#checklist' : 'prepare.html?' + params);
      if (mention) link(mention.skip, 'prepare.html?procedure=' + procedure);
      const code = same ? task.current : selected;
      const f4 = /^F-4(?:-|$)/.test(code);
      const form = f4 ? {address:'form=F04&type=move_report', registration:'form=F04&type=overseas_reg', extension:'form=F04&type=extension'}[procedure] : TASKS.get(procedure);
      // An address report depends on the destination (office or community
      // centre). Use the task's choice of forms instead of assuming Form 34-4.
      if (form && code && (!guide || guide.status === 'exact')) {
        link((mention ? mention.code + ' · ' : '') + label('서식 확인', 'Review form', '查看表格'), 'form-helper.html?' + form + (same ? '&from=prepare' : '&from=waymaker'));
      } else {
        link(title(prepLabel('documents') || label('서식 선택', 'Choose form', '选择表格')), (same ? 'prepare.html' : 'prepare.html?' + params) + '#documents');
      }
      if (same) link(prepLabel('schedule') || label('일정 입력', 'Set a date', '添加日期'), 'prepare.html#schedule');
    } else {
      if (guide?.goal === 'papers' && guide.branch === 'form') {
        link(tt(getChosenLang(), SHELL_CHROME.navForms), 'form-helper.html');
      } else {
        link(prepLabel('my') || label('내 준비', 'My preparation', '我的准备'), 'prepare.html');
      }
    }
    link(label('예약 안내', 'Appointments', '预约指南'), 'index.html#prepare-visit');
    link(label('관할 찾기', 'Find office', '查找管辖机关'), 'index.html#prepare-office');
    link(label('매뉴얼 원문', 'Read manual', '手册原文'), 'manual.html');
    if (window.VisableDocuments && window.VisableJourneyText) {
      const docs=document.createElement('button');
      docs.textContent=window.VisableJourneyText().docs;
      docs.type='button';docs.dataset.library='';docs.className='vs-doc-open';
      nav.appendChild(docs);
    }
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
      note.textContent = window.WaymakerUI?.ui(chosen||'ko').languageNote || label('선택 언어로 요청합니다. 일부 답변과 화면은 한국어나 영어로 표시될 수 있어요.',
        'This is a language request. Some answers and controls may appear in Korean or English.',
        '将请求使用所选语言。部分答复和界面可能以韩语或英语显示。',
        'Một số câu trả lời và mục điều khiển có thể hiển thị bằng tiếng Hàn hoặc tiếng Anh.',
        'قد تظهر بعض الإجابات وعناصر التحكم باللغة الكورية أو الإنجليزية.');
      note.dir = 'auto';
    }
    language.setAttribute('aria-describedby','wmLanguageNote');
    language.onchange = updateNote;
    updateNote();
    if (chosen) {
      for (const link of document.querySelectorAll('a[href^="ai.html"], #wmPrepare')) {
        const url = new URL(link.href);
        url.searchParams.set('lang', chosen);
        link.href = url.href;
      }
    }
    const stayName=document.querySelector('[data-vs-service-nav] [data-destination="prepare.html"]')?.textContent;
    const target=document.getElementById('wmPrepare');
    target.textContent=stayName || prepLabel('my') || target.textContent;
    activeTask = activeGuide ? null : readTask();
    if (activeTask) {
      const share = document.getElementById('wmShare');
      share.hidden = false;
      document.getElementById('wmShareText').textContent = [
        includeOnce[chosen] || includeOnce.en,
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
    if (document.body.classList.contains('wm-research-open')) window.ParadisoLegalSearch?.leavePanel?.();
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
      initStayCodes();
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

    // Returning to a prior question never re-enables sharing on its own.
    window.addEventListener('pageshow', () => { endGuideTurn(); });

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

  window.WaymakerWorkspace = { privacyNotice:lang=>privacy[lang]||privacy.en, openResearch: openResearch, openChat: openChat, detectGoal, updateContext, addTaskLinks, sharedTask, contextForAsk, receiveGuide, sharedGuide, receiveQuickGuide, sharedQuickContext, endGuideTurn, guideClarification };
})();
