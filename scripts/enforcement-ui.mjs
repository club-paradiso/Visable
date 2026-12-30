const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

const intake = window.VisableIntake;
let structuredCase = null;
let needsStayCheck = false;
let originalMixed = false;
let needsWorkCheck = false;
let currentStep = 1;
let analysisSequence = 0;
let sessionNarrative = '';
let sessionLocale = 'ko-KR';
const skippedClarifications = new Set();
// Session-only. Deferring an answer must never set a prediction field to false.
const deferredAccuracy = new Set();
const manualAccuracy = new Set();
const analysisCache = new Map();

const violationLabels = {
  STATUS_OUTSIDE_ACTIVITY_ART20: '체류자격에서 허용된 범위를 벗어난 활동을 필요한 허가 없이 한 상황',
  UNAUTHORIZED_STAY_OR_WORK_ART18_1: '취업할 수 있는 체류자격 없이 일을 한 상황',
  UNAUTHORIZED_EMPLOYMENT_ART18_2: '허가된 근무처가 아닌 곳에서 일을 한 상황',
  UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1: '필요한 근무처 변경·추가 허가 없이 다른 근무처에서 일을 한 상황',
  OVERSTAY_ART25: '허가된 체류기간이 지난 뒤에도 계속 체류한 상황',
};

function resolveApiBase() {
  const configured = document.querySelector('meta[name="api-base"]')?.content?.trim();
  if (configured) return configured.replace(/\/+$/, '');

  if (window.VisableBackend && typeof window.VisableBackend.origin === 'function') {
    return window.VisableBackend.origin();
  }

  const override = window.PARADISO_BACKEND_URL?.trim();
  if (override) return override.replace(/\/+$/, '');

  const local = location.hostname === 'localhost'
    || location.hostname === '127.0.0.1'
    || location.protocol === 'file:';
  return local ? '' : null;
}

const apiBase = resolveApiBase();

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  })[character]);
}

function localTodayIso() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function setAssessmentDateToday({ force = false } = {}) {
  const input = $('#assessment-date');
  if (!input) return;
  input.max = localTodayIso();
  if (force || !input.value) input.value = localTodayIso();
}

function resolveAssessmentDate() {
  const input = $('#assessment-date');
  const today = localTodayIso();
  const value = input?.value || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return today;
  if (value > today) return today;
  return value;
}

function showStep(number, { scroll = true } = {}) {
  currentStep = number;
  document.body.dataset.enforcementStep = String(number);
  let activeSection = null;
  $$('[data-step]').forEach((section) => {
    const active = Number(section.dataset.step) === number;
    section.hidden = !active;
    if (active) activeSection = section;
  });
  $$('[data-step-nav]').forEach((button) => {
    const value = Number(button.dataset.stepNav);
    button.disabled = value > number;
    button.classList.toggle('is-active', value === number);
    if (value === number) button.setAttribute('aria-current', 'step');
    else button.removeAttribute('aria-current');
  });
  if (scroll && activeSection) {
    // Set initial focus before the user can start editing. A delayed focus
    // can interrupt selection/replacement of the restored text on iOS.
    activeSection.querySelector('h2')?.focus({ preventScroll: true });
    // Finish before the next tap. 'auto' inherits the smooth page scroll
    // and a later animation frame can move a reset button under a finger.
    activeSection.scrollIntoView({ block: 'start', behavior: 'instant' });
  }
}

function setLoading(active, title = '사례를 정리하고 있어요.', detail = '필요한 사실을 빠르게 구조화하고 있습니다.') {
  const loading = $('#loading');
  loading.hidden = !active;
  $('#loading-title').textContent = title;
  $('#loading-detail').textContent = detail;
  document.body.setAttribute('aria-busy', String(active));
}

function setBusy(form, active) {
  if (!form) return;
  form.setAttribute('aria-busy', String(active));
  const submit = form.querySelector('button[type="submit"]');
  if (submit) submit.disabled = active;
}

function setError(target, message = '') {
  target.setAttribute('role', 'alert');
  target.textContent = message;
  target.hidden = !message;
}

async function request(path, payload, { timeoutMs = 30000 } = {}) {
  if (apiBase == null) {
    throw new Error('Visable 분석 서버 주소를 확인하지 못했습니다. 페이지를 새로고침해 주세요.');
  }

  const url = `${apiBase}${path}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload), cache: 'no-store', signal: controller.signal,
    });
    // Keep the abort active through the body, not just until response headers.
    if (!(response.headers.get('content-type') || '').includes('application/json')) {
      throw new Error(`분석 서버 응답 형식을 확인하지 못했습니다. (${response.status})`);
    }
    const data = await response.json();
    if (!response.ok) {
      const friendly = {
        'case text is required': '사례 설명을 입력해 주세요.',
        'invalid assessmentDate': '분석 기준일 형식을 확인해 주세요.',
        'invalid structured enforcement case': '확인한 사실 중 형식이 맞지 않는 항목이 있습니다. 입력값을 다시 확인해 주세요.',
      }[data.detail];
      throw new Error(friendly || `분석 서버 요청에 실패했습니다. (${response.status})`);
    }
    if (!data || typeof data !== 'object') throw new Error('분석 서버의 응답을 확인하지 못했습니다. 다시 시도해 주세요.');
    return data;
  } catch (error) {
    if (error?.name === 'AbortError') throw new Error('분석 시간이 길어져 요청을 멈췄습니다. 잠시 후 다시 시도해 주세요.');
    if (error instanceof TypeError || error instanceof SyntaxError) throw new Error('Visable 분석 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

function detectLocale(text) {
  const value = String(text || '');
  if (/[가-힣]/.test(value)) return 'ko-KR';
  if (/[ぁ-んァ-ン]/.test(value)) return 'ja-JP';
  if (/[一-鿿]/.test(value)) return 'zh-CN';
  if (/[Ѐ-ӿ]/.test(value)) return 'ru-RU';
  if (/[؀-ۿ]/.test(value)) return 'ar';
  if (/[฀-๿]/.test(value)) return 'th-TH';
  const browserLocale = String(navigator.language || 'en-US');
  return browserLocale.startsWith('ko') ? 'en-US' : browserLocale;
}

function isKoreanLocale() {
  return sessionLocale.toLowerCase().startsWith('ko');
}

function normalizeStatus(value) {
  const clean = String(value || '').trim().toUpperCase();
  const match = clean.match(/^([A-HM])\s*-?\s*(\d{1,2})(?:\s*-?\s*(\d{1,2}))?$/);
  if (!match) return clean.slice(0, 20);
  return `${match[1]}-${Number(match[2])}${match[3] ? `-${Number(match[3])}` : ''}`;
}

function removeUnknownFacts(caseData, labels) {
  const blocked = new Set(labels);
  caseData.unknownFacts = (caseData.unknownFacts || []).filter((item) => !blocked.has(item));
}

function deriveViolationAfterStatus(caseData) {
  if (caseData.violationCode || caseData.violationCandidates?.includes('OVERSTAY_ART25')) return;
  const status = String(caseData.statusOfStay || '').toUpperCase();
  const candidates = new Set(caseData.violationCandidates || []);
  if (/^D-(?:2|4)(?:-|$)/.test(status) && candidates.has('STATUS_OUTSIDE_ACTIVITY_ART20')) {
    caseData.violationCode = 'STATUS_OUTSIDE_ACTIVITY_ART20';
  } else if (/^(?:B-1|B-2|C-1|C-3)(?:-|$)/.test(status) && candidates.has('UNAUTHORIZED_STAY_OR_WORK_ART18_1')) {
    caseData.violationCode = 'UNAUTHORIZED_STAY_OR_WORK_ART18_1';
  }
  if (caseData.violationCode) {
    caseData.violationCandidates = [caseData.violationCode];
    removeUnknownFacts(caseData, ['구체적인 위반 유형', '취업 가능 체류자격인지 및 지정 근무처·근무처 변경 관계']);
  }
}

// Family circumstances are for the reader's confirmation only. Never turn a
// relative's visit into the applicant's disclosure or a prediction factor.
const mobility = /거동(?:이|도)?\s*(?:매우|많이|너무|무척)?\s*(?:불편해|불편하셔|불편하십|불편합|어려워|어려우셔|힘들어)/;
const careHome = /(?:양로원|요양원|요양병원)에\s*(?:계십|계셔|있어|있습니다|입소해)/;
function extractionText(text) {
  return intake.withoutBirthDates(text.normalize('NFKC'))
    .replace(new RegExp(mobility.source, 'g'), ' ')
    .replace(new RegExp(careHome.source, 'g'), ' ');
}

function visitContext(text) {
  const notes = [];
  const family = /(자녀|자식|아들|딸|가족|보호자|대리인)(?:\s*(두\s*명|두\s*분|둘))?(?:이|가|은|는|들이|들)?\s*(?:대신\s*)?(?:바로\s*)?(?:출입국(?:관서|사무소|청)?에\s*)?/;
  const extension = /(?:체류\s*(?:기간\s*)?)?연장(?:\s*신청)?(?:을)?\s*(?:위해|하려고|하러|차)?\s*/;
  const arrived = /(?:출입국(?:관서|사무소)?에?\s*)?(?:방문했|방문하셨|왔|오셨|찾아왔)(?!다는\s*게\s*아니)/;
  const visit = text.match(new RegExp(family.source + extension.source + arrived.source));
  if (visit) {
    const who = ['자녀', '자식'].includes(visit[1]) ? (visit[2] ? '자녀 두 분이' : '자녀가')
      : {아들:'아들이', 딸:'딸이', 가족:'가족이', 보호자:'보호자가', 대리인:'대리인이'}[visit[1]];
    notes.push(who + ' 체류기간 연장을 위해 방문했어요.');
  }
  if (mobility.test(text))
    notes.push(careHome.test(text) ? '거동이 불편하고 현재 시설에 계신다고 적으셨어요.' : '거동이 불편하다는 사정도 적으셨어요.');
  return {visit: Boolean(visit), notes};
}

function deterministicSummary(caseData) {
  const status = caseData.statusOfStay;
  const days = Number.isInteger(caseData.durationDays) && caseData.durationDays > 0 ? caseData.durationDays : null;
  const workplace = caseData.workplaceType;
  const activity = caseData.activity;

  if (!isKoreanLocale()) {
    const parts = [];
    if (status) parts.push(`your current status of stay is ${status}`);
    if (caseData.violationCode === 'OVERSTAY_ART25') {
      parts.push(days != null ? `you stayed ${days} days beyond the permitted period` : 'you stayed beyond the permitted period');
    } else if (activity || workplace || caseData.authorizationObtained === false) {
      let work = workplace ? `you worked at a ${workplace}` : 'you carried out work-related activity';
      if (caseData.authorizationObtained === false) work += ' without the required permission';
      if (days != null) work += ` for ${days} days`;
      parts.push(work);
    } else if (caseData.violationCode) {
      parts.push(violationLabels[caseData.violationCode] || 'a possible immigration-related violation was described');
    }
    if (caseData.priorViolations === 0) parts.push('this is your first violation');
    else if (Number(caseData.priorViolations) > 0) parts.push(`you reported ${Number(caseData.priorViolations)} previous violation(s)`);
    if (caseData.voluntaryDisclosure === false) parts.push('you did not report voluntarily');
    if (caseData.investigationStarted === false) parts.push('you reported no enforcement or investigation yet');
    if (caseData.voluntaryDisclosure === true) parts.push('you reported or visited the immigration office voluntarily');
    if (caseData.investigationStarted === true) parts.push('an investigation or enforcement contact has already started');
    return parts.length ? `${parts.join(', ')}.` : 'I could only identify part of the situation you described.';
  }

  // Short, complete Korean sentences. The previous comma-joined fragments read as
  // "음식점에서 필요한 허가 없이 취업활동 그 기간은 30일" and users could not parse them.
  const sentences = [];
  const subject = status ? `${status} 체류자격으로 ` : '';
  if (caseData.violationCode === 'OVERSTAY_ART25') {
    sentences.push(days != null
      ? `${subject}허가된 체류기간이 지난 뒤 ${days}일 동안 더 머문 상황이에요.`
      : `${subject}허가된 체류기간이 지난 뒤에도 계속 머문 상황이에요.`);
  } else if (activity || workplace || caseData.authorizationObtained === false) {
    const place = workplace ? `${workplace}에서 ` : '';
    const permission = caseData.authorizationObtained === false ? (/^E-[1-7](?:-|$)/i.test(status || '') ? '사전허가를 받지 않고 ' : '필요한 허가 없이 ') : '';
    const period = days != null ? `${days}일 동안 ` : '';
    sentences.push(`${subject}${place}${permission}${period}일한 상황이에요.`);
  } else if (caseData.violationCode) {
    sentences.push(`${subject}${violationLabels[caseData.violationCode] || '출입국 관련 위반 상황'}이에요.`);
  } else if (status) {
    sentences.push(`현재 체류자격은 ${status}예요.`);
  }

  if (caseData.priorViolations === 0) sentences.push('이번이 첫 위반이에요.');
  else if (Number(caseData.priorViolations) > 0) sentences.push(`과거 위반 전력이 ${Number(caseData.priorViolations)}회${caseData.priorViolations === 2 && manualAccuracy.has('priorViolations') ? ' 이상' : ''} 있어요.`);
  if (caseData.violationCode === 'OVERSTAY_ART25') sentences.push(...visitContext(sessionNarrative).notes);
  if (caseData.voluntaryDisclosure === false) sentences.push('자진신고를 하지 않았다고 적으셨어요.');
  if (caseData.investigationStarted === false) sentences.push('단속이나 조사 여부는 ‘아직 아니요’로 이해했어요.');
  if (caseData.voluntaryDisclosure === true) sentences.push('자진신고나 자진 방문을 했다고 적으셨어요.');
  if (caseData.investigationStarted === true) sentences.push('이미 적발되었거나 조사가 시작됐어요.');

  if (!sentences.length) return '입력한 내용 중 일부 사실만 확인할 수 있었어요. 아래 질문에 답해 주세요.';
  return sentences.join(' ');
}

function displayValue(value, fallback = '확인되지 않음') {
  if (value === null || value === undefined || value === '') return fallback;
  if (value === true) return '예';
  if (value === false) return '아니요';
  return String(value);
}

function renderFactList(caseData) {
  const facts = [
    ['체류자격', displayValue(caseData.statusOfStay)],
    ['상황', caseData.violationCode ? (violationLabels[caseData.violationCode] || caseData.violationCode) : '정확한 유형을 더 확인해야 함'],
    ['기간', caseData.durationDays == null ? '확인되지 않음' : `${Number(caseData.durationDays)}일`],
    ['허가 여부', /^E-[1-7](?:-|$)/i.test(caseData.statusOfStay || '') && ['UNAUTHORIZED_EMPLOYMENT_ART18_2', 'UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1'].includes(caseData.violationCode) && caseData.workplaceRegime !== 'PERMIT' ? '사전허가 의무가 적용되는지 추가 확인 필요' : caseData.authorizationObtained == null ? '확인되지 않음' : (caseData.authorizationObtained ? '허가를 받았다고 입력함' : '허가를 받지 않았다고 입력함')],
    ...(caseData.workplaceRegime ? [['근무처 절차', caseData.workplaceRegime === 'PERMIT' ? '사전허가 대상(사용자 확인)' : caseData.workplaceRegime === 'REPORT' ? '사후신고 대상(사용자 확인)' : caseData.workplaceRegime]] : []),
    ...(caseData.workplaceChangeType ? [['근무처 변경 방식', { CHANGE: '이전 회사를 그만두고 옮김', ADDITION: '다니면서 추가', SAME_EMPLOYER_SITE_ONLY: '같은 회사에서 장소만 바뀜' }[caseData.workplaceChangeType] || caseData.workplaceChangeType]] : []),
    ...(caseData.occupationCode ? [['직종코드', caseData.occupationCode]] : []),
    ...(caseData.previousEmploymentEndReason && caseData.previousEmploymentEndReason !== 'NOT_ENDED' ? [['이전 고용 종료', { CONTRACT_EXPIRED: '계약 만료', RESIGNED_MID_CONTRACT: '본인이 중도 퇴사', DISMISSED_OWN_FAULT: '본인 귀책 해고', DISMISSED_NO_OWN_FAULT: '회사 사정', EMPLOYER_CLOSED: '회사 폐업', OTHER: '기타', UNKNOWN: '확인되지 않음' }[caseData.previousEmploymentEndReason] || caseData.previousEmploymentEndReason]] : []),
    ...(caseData.procedureStatus && caseData.violationCode !== 'OVERSTAY_ART25' ? [['출입국 절차', { PERMIT_GRANTED: '허가를 받음', REPORT_FILED: '신고함', APPLIED_PENDING: '신청·신고 후 대기 중', NONE: '아무것도 하지 않음', UNKNOWN: '확인되지 않음' }[caseData.procedureStatus] || caseData.procedureStatus]] : []),
  ].filter(([, value]) => value !== '확인되지 않음');
  $('#confirmed-facts').innerHTML = facts.map(([label, value]) => `<div><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`).join('');
}

function renderConfirmationNotes(caseData) {
  const warnings = caseData.extractionWarnings || [];
  // The summary presents answered facts. Optional questions are not omissions.
  const unknown = (caseData.unknownFacts || []).filter(label =>
    !accuracyQuestions.some(item => item.unknown === label));
  const notes = [];
  if (warnings.length) notes.push(`<strong>확인이 필요한 해석</strong><ul>${warnings.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`);
  if (unknown.length) notes.push(`<strong>아직 확인되지 않은 정보</strong><ul>${unknown.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`);
  const target = $('#confirmation-notes');
  target.innerHTML = notes.join('');
  target.hidden = notes.length === 0;
}

// The five monetary rules do not cover altered registration images. Keep the
// user's clarification local and never send this flow to the amount predictor.
function registrationSummary(data) {
  const parts = [];
  if (data.statusOfStay) parts.push('체류자격은 ' + data.statusOfStay + '입니다.');
  const tool = data.registrationImageSubmission === 'AI_EDITED' ? 'AI로 ' : '';
  parts.push('외국인등록증 관련 사진을 ' + tool + '수정해 제출했다고 적으셨어요.');
  if (data.priorViolations === 0) parts.push('이번이 처음이라고 하셨어요.');
  else if (data.priorViolations > 0) parts.push('이전 위반은 ' + data.priorViolations + '회로 적으셨어요.');
  if (data.investigationStarted === true) parts.push('이미 적발되었거나 조사가 시작된 상황이에요.');
  return parts.join(' ');
}

function showRegistrationGuidance(kind) {
  const guidance = {
    copy: ['등록증 사진·사본', '등록증 원본과 제출한 파일을 비교해 성명, 체류기간, 얼굴 사진 등 어떤 부분을 바꿨는지 확인하세요.'],
    portrait: ['등록증 발급용 증명사진', '배경이나 밝기만 조정했는지, 얼굴이나 신원을 확인하는 데 필요한 부분도 바꿨는지 구분해 주세요.'],
    unknown: ['등록증 관련 사진', '제출한 파일이 등록증을 찍은 사본인지, 등록증에 넣을 증명사진인지 먼저 확인하세요.'],
  };
  const [title, detail] = guidance[kind];
  const root = $('#result-root');
  root.setAttribute('aria-busy', 'false');
  root.innerHTML = `
    <article class="result-card">
      <p class="card-kicker">${title} 제출</p>
      <h3>이 사례는 범칙금을 자동으로 계산할 수 없어요</h3>
      <p>${escapeHtml(registrationSummary(structuredCase))}</p>
      <p>어떤 신청에 어떤 자료를 냈는지에 따라 검토할 내용이 달라져요. 이 계산기의 체류기간 초과·취업 관련 금액 기준은 사진 제출에 적용할 수 없어요.</p>
      <h3>확인할 내용</h3>
      <p>${detail}</p>
      <p>신청 종류와 담당자가 안내한 내용을 확인한 뒤 관할 출입국·외국인관서나 <a href="tel:1345">1345</a>에 문의하세요. 이곳에 등록증 번호나 사진을 올릴 필요는 없어요.</p>
      <p class="subtle">참고로 <a href="https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&amp;lsJoLnkSeq=1031822833" target="_blank" rel="noopener noreferrer">출입국관리법 제26조</a>는 해당 조문에 열거된 허가 신청과 관련된 허위서류 제출 등을 다뤄요. 지금 입력만으로 이 조항의 적용 여부를 판단할 수는 없어요.</p>
    </article>`;
  showStep(3);
}

function clarificationFor(caseData) {
  if (caseData.registrationImageSubmission) return {
    kind: 'registrationImage', type: 'choice', question: '제출한 사진은 어떤 것이었나요?',
    options: [
      {value: 'copy', label: '발급된 외국인등록증을 찍거나 스캔한 사본'},
      {value: 'portrait', label: '등록증을 발급받을 때 내는 얼굴 사진'},
    ],
  };
  if (needsStayCheck) return {
    kind:'stayCheck',type:'choice',question:'등록증이나 입국 기록에 적힌 체류기간이 실제로 지났나요?',
    options:[{value:'yes',label:'네, 연장허가 없이 체류기간을 넘겼어요'},
             {value:'edit',label:'사증 유효기간만 지났거나 연장을 신청했어요'}]
  };
  if (needsWorkCheck) return {
    kind:'workCheck',type:'choice',question:'해당 일을 시작하기 전에 필요한 허가를 받았나요?',
    options:[{value:'no',label:'허가를 받지 않고 일했어요'},
             {value:'edit',label:'허가를 받았거나 아직 일하지 않았어요'}]
  };
  if (caseData.violationCode!=='OVERSTAY_ART25' && !caseData.statusOfStay && !skippedClarifications.has('statusOfStay')) {
    return {
      kind: 'statusOfStay',
      type: 'text',
      question: '그때 어떤 자격으로 체류하고 있었나요?',
      hint: '예: D-2, E-7-4, F-2',
      // Common codes only as shortcuts; the user still picks, nothing is inferred.
      quickPicks: [
        ['D-2', '유학 D-2'], ['D-4', '어학연수 D-4'], ['D-10', '구직 D-10'], ['E-9', '비전문취업 E-9'],
        ['E-7', '특정활동 E-7'], ['H-2', '방문취업 H-2'], ['B-1', '무비자 B-1'], ['B-2', '관광통과 B-2'], ['C-3', '단기방문 C-3'],
      ],
    };
  }

  if (!caseData.violationCode && !skippedClarifications.has('violationCode')) {
    const candidates = new Set(caseData.violationCandidates || []);
    const options = [];
    const add = (value, label) => { if (!candidates.size || candidates.has(value)) options.push({ value, label }); };
    const professionalStatus = /^E-[1-7](?:-|$)/i.test(caseData.statusOfStay || '');
    add('STATUS_OUTSIDE_ACTIVITY_ART20', professionalStatus ? '현재 체류자격에서 허용하는 활동과 다른 종류의 일을 했어요' : '학생 등의 체류자격으로, 필요한 활동 허가 없이 일을 했어요');
    if (!professionalStatus) add('UNAUTHORIZED_STAY_OR_WORK_ART18_1', '애초에 취업할 수 없는 체류자격인데 일을 했어요');
    add('UNAUTHORIZED_EMPLOYMENT_ART18_2', '허가된 회사는 그대로이고, 지정된 근무처가 아닌 곳에서도 일했어요');
    add('UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1', '다른 회사·사업장으로 옮기거나 추가했어요 (허가·신고 구분은 별도로 확인)');
    add('OVERSTAY_ART25', '체류기간이 지난 뒤에도 계속 체류했어요');
    return {
      kind: 'violationCode',
      type: 'choice',
      question: candidates.has('UNAUTHORIZED_EMPLOYMENT_ART18_2') && candidates.has('UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1')
        ? '다른 곳에서 일했다는 게 정확히 어떤 상황이었나요?'
        : '아래 중 실제 상황에 가장 가까운 것은 무엇인가요?',
      options,
    };
  }

  // Workplace change/addition: never ask lay users to classify the legal
  // regime directly. Ask plain-language facts instead; the deterministic
  // engine (backend / JS mirror, MOJ Notice 2020-212) classifies from them.
  // Every question can be skipped with "잘 모르겠어요" and a skipped fact
  // stays unknown — it is never converted to "no".
  const workplaceCodes = ['UNAUTHORIZED_EMPLOYMENT_ART18_2', 'UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1'];
  const isWorkplaceCase = workplaceCodes.includes(caseData.violationCode)
    || (caseData.violationCandidates || []).length > 0
      && (caseData.violationCandidates || []).every((code) => workplaceCodes.includes(code));
  if (isWorkplaceCase) {
    const factQuestions = [
      caseData.workplaceChangeType == null && !skippedClarifications.has('workplaceChangeType') && {
        kind: 'workplaceChangeType', type: 'choice',
        question: '근무처가 어떻게 바뀐 건가요?',
        options: [
          { value: 'CHANGE', label: '이전 회사를 그만두고 다른 회사로 옮겼어요' },
          { value: 'ADDITION', label: '이전 회사를 다니면서 다른 근무처를 추가했어요' },
          { value: 'SAME_EMPLOYER_SITE_ONLY', label: '같은 회사 안에서 근무 장소만 바뀌었어요' },
        ],
      },
      /^E-7(?:-|$)/i.test(caseData.statusOfStay || '') && caseData.occupationCode == null && !skippedClarifications.has('occupationCode') && {
        kind: 'occupationCode', type: 'text',
        question: '새 근무처에서 실제로 어떤 일을 하나요? 직종코드를 알면 적어 주세요.',
        hint: '예: 441 (주방장·조리사), 모르면 잘 모르겠어요',
      },
      String(caseData.occupationCode || '').replace(/[\s.\-]+/g, '').toUpperCase() === '2742'
        && caseData.overseasOnlineSeller == null && !skippedClarifications.has('overseasOnlineSeller') && {
        kind: 'overseasOnlineSeller', type: 'choice',
        question: '새 근무처에서 하는 일이 해외 온라인 상품 판매 업무인가요?',
        hint: '직종코드 2742는 이 업무에 해당하는지에 따라 사전허가/사후신고가 달라져요.',
        options: [
          { value: 'true', label: '네, 해외 온라인 상품 판매 업무예요' },
          { value: 'false', label: '아니요, 다른 업무예요' },
        ],
      },
      caseData.workplaceChangeType !== 'ADDITION' && caseData.previousEmploymentEndReason == null && !skippedClarifications.has('previousEmploymentEndReason') && {
        kind: 'previousEmploymentEndReason', type: 'choice',
        question: '이전 회사는 왜 그만두게 됐나요?',
        options: [
          { value: 'CONTRACT_EXPIRED', label: '계약 기간이 끝나서 그만뒀어요' },
          { value: 'RESIGNED_MID_CONTRACT', label: '계약 중간에 본인이 그만뒀어요' },
          { value: 'DISMISSED_OWN_FAULT', label: '본인 잘못으로 해고됐어요' },
          { value: 'DISMISSED_NO_OWN_FAULT', label: '회사 사정으로 그만두게 됐어요' },
          { value: 'EMPLOYER_CLOSED', label: '회사가 문을 닫았어요' },
          { value: 'OTHER', label: '다른 이유예요' },
        ],
      },
      ['RESIGNED_MID_CONTRACT', 'DISMISSED_OWN_FAULT'].includes(caseData.previousEmploymentEndReason)
        && caseData.employerConsent == null && !skippedClarifications.has('employerConsent') && {
        kind: 'employerConsent', type: 'choice',
        question: '이전 회사에서 다른 회사로 옮기는 것에 동의받았나요?',
        options: [
          { value: 'true', label: '네, 동의받았어요' },
          { value: 'false', label: '아니요, 동의받지 못했어요' },
        ],
      },
      caseData.alienRegistered == null && !skippedClarifications.has('alienRegistered') && {
        kind: 'alienRegistered', type: 'choice',
        question: '당시 외국인등록을 하고 체류 중이었나요?',
        options: [
          { value: 'true', label: '네, 외국인등록을 했어요' },
          { value: 'false', label: '아니요, 아직 등록 전이었어요' },
        ],
      },
      caseData.alienRegistered === false
        && ['DISMISSED_NO_OWN_FAULT', 'EMPLOYER_CLOSED', 'CONTRACT_EXPIRED'].includes(caseData.previousEmploymentEndReason)
        && caseData.registrationExceptionUsed == null && !skippedClarifications.has('registrationExceptionUsed') && {
        kind: 'registrationExceptionUsed', type: 'choice',
        question: '외국인등록 전에 신고할 수 있는 예외(1회만 가능)를 이전에 사용한 적이 있나요?',
        hint: '본인 잘못 없이 계약이 끝난 경우에 한해, 등록 전이라도 1회만 신고가 허용돼요.',
        options: [
          { value: 'true', label: '네, 이전에 사용한 적이 있어요' },
          { value: 'false', label: '아니요, 사용한 적이 없어요' },
        ],
      },
      caseData.meetsNewWorkplaceQualifications == null && !skippedClarifications.has('meetsNewWorkplaceQualifications') && {
        kind: 'meetsNewWorkplaceQualifications', type: 'choice',
        question: '새 근무처에서 일하는 데 필요한 자격요건(학위·자격·경력 등)을 갖추었나요?',
        options: [
          { value: 'true', label: '네, 갖추었어요' },
          { value: 'false', label: '아니요, 갖추지 못했어요' },
        ],
      },
      caseData.actuallyStartedWork == null && !skippedClarifications.has('actuallyStartedWork') && {
        kind: 'actuallyStartedWork', type: 'choice',
        question: '새 근무처에서 실제로 일하기 시작했나요?',
        options: [
          { value: 'true', label: '네, 실제로 일했어요' },
          { value: 'false', label: '아니요, 아직 시작하지 않았어요' },
        ],
      },
      caseData.procedureStatus == null && !skippedClarifications.has('procedureStatus') && {
        kind: 'procedureStatus', type: 'choice',
        question: '출입국관서에 허가 신청이나 신고를 한 적이 있나요?',
        options: [
          { value: 'PERMIT_GRANTED', label: '시작 전에 근무처 변경·추가 허가를 받았어요' },
          { value: 'REPORT_FILED', label: '바꾸거나 추가한 뒤에 신고했어요' },
          { value: 'APPLIED_PENDING', label: '신청·신고는 했고 결과를 기다리고 있어요' },
          { value: 'NONE', label: '아무것도 하지 않았어요' },
        ],
      },
      // Last resort, not the default question: only users who already got an
      // answer from the competent office use this. It records a user
      // confirmation, never an engine determination.
      !caseData.workplaceRegime && !skippedClarifications.has('workplaceRegime') && {
        kind: 'workplaceRegime', type: 'choice',
        question: '이미 관할 출입국관서에서 허가 대상인지 신고 대상인지 확인받은 적이 있나요? (없으면 잘 모르겠어요를 눌러 주세요)',
        options: [
          { value: 'PERMIT', label: '관할 출입국관서에서 사전허가 대상이라고 확인했어요' },
          { value: 'REPORT', label: '관할 출입국관서에서 사후신고 대상이라고 확인했어요' },
        ],
      },
    ];
    const nextFactQuestion = factQuestions.find(Boolean);
    if (nextFactQuestion) return nextFactQuestion;
  }

  if (caseData.durationDays == null && !skippedClarifications.has('durationDays')) {
    return {
      kind: 'durationDays',
      type: 'text',
      question: caseData.violationCode === 'OVERSTAY_ART25'
        ? '체류기간이 끝난 다음 날부터 며칠 더 머물렀나요?'
        : '그 상황은 대략 며칠 동안 이어졌나요?',
      hint: '예: 14일, 이틀, 3주',
    };
  }

  return null;
}

function renderClarification(caseData) {
  const card = $('#clarification-card');
  const answers = $('#clarification-answers');
  const question = clarificationFor(caseData);
  const primary = $('#confirm-primary');
  card.hidden = !question;
  primary.disabled = Boolean(question);
  answers.innerHTML = '';

  if (!question) return;
  $('#clarification-question').textContent = question.question;

  if (question.type === 'choice') {
    answers.innerHTML = `${question.options.map((option) => `<button type="button" class="clarification-option" data-clarify-value="${escapeHtml(option.value)}">${escapeHtml(option.label)}</button>`).join('')}
      <button type="button" class="clarification-option clarification-option--muted" data-clarify-skip="${escapeHtml(question.kind)}">잘 모르겠어요</button>`;
  } else {
    const type = question.type === 'number' ? 'number' : 'text';
    const attrs = type === 'number' ? 'min="0" max="36500" inputmode="numeric"' : 'maxlength="20" autocomplete="off"';
    const picks = (question.quickPicks || []).map(([value, label]) => `<button type="button" class="clarification-chip" data-clarify-value="${escapeHtml(value)}">${escapeHtml(label)}</button>`).join('');
    answers.innerHTML = `${picks ? `<div class="clarification-chips" role="group" aria-label="자주 쓰는 체류자격">${picks}</div><p class="field-hint">목록에 없으면 직접 입력하세요. 관광으로 들어왔다면 여권·사증에 적힌 코드(B-1, B-2, C-3 등)를 확인해 주세요.</p>` : ''}<div class="clarification-input-row"><input id="clarification-input" type="${type}" ${attrs} placeholder="${escapeHtml(question.hint || '')}" aria-label="${escapeHtml(question.question)}"><button type="button" class="primary-button secondary-button--small" id="clarification-apply">확인</button></div>
      <button type="button" class="clarification-option clarification-option--muted" data-clarify-skip="${escapeHtml(question.kind)}">잘 모르겠어요</button>`;
  }

  $$('[data-clarify-value]', answers).forEach((button) => button.addEventListener('click', () => {
    applyClarification(question.kind, button.dataset.clarifyValue || '');
  }));
  $$('[data-clarify-skip]', answers).forEach((button) => button.addEventListener('click', () => {
    if (question.kind === 'registrationImage') return showRegistrationGuidance('unknown');
    if (['stayCheck','workCheck'].includes(question.kind)) {
      $('#review-hint').hidden=false;
      $('#review-hint').textContent=question.kind==='stayCheck'
        ?'체류기간 만료일과 연장 신청 결과를 1345 또는 관할 관서에 확인해 주세요. 확인 전에는 금액을 계산하지 않아요.'
        :'허가서에서 허용된 업무와 근무처를 확인해 주세요. 허가 여부를 모르는 상태에서는 금액을 계산하지 않아요.';
      return;
    }
    skippedClarifications.add(button.dataset.clarifySkip || question.kind);
    setError($('#confirm-error'));
    renderConfirmation(structuredCase);
  }));

  const apply = $('#clarification-apply', answers);
  if (apply) {
    const input = $('#clarification-input', answers);
    const commit = () => applyClarification(question.kind, input.value);
    apply.addEventListener('click', commit);
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        commit();
      }
    });
    input.focus({ preventScroll: true });
  }
}

function applyClarification(kind, rawValue) {
  const value = String(rawValue || '').trim();
  setError($('#confirm-error'));

  if (kind === 'registrationImage') return showRegistrationGuidance(value);
  if(kind==='stayCheck'||kind==='workCheck'){
    if(value==='edit'){
      restoreNarrativeForEditing();
      showStep(1);
      setError($('#input-error'),kind==='stayCheck'?'체류기간과 사증 유효기간은 달라요. 연장 신청 결과나 실제 체류기간을 확인해 주세요.':'허가받은 범위에서 일했다면 무허가로 계산하지 않아요. 다른 근무처나 허가 범위 밖에서 한 일만 적어 주세요.');
      return;
    }
    if(kind==='stayCheck')needsStayCheck=false;
    else {
      needsWorkCheck=false;
      structuredCase.authorizationObtained=false;
      structuredCase.violationCandidates=['STATUS_OUTSIDE_ACTIVITY_ART20','UNAUTHORIZED_STAY_OR_WORK_ART18_1','UNAUTHORIZED_EMPLOYMENT_ART18_2','UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1'];
      deriveViolationAfterStatus(structuredCase);
    }
  } else if (kind === 'statusOfStay') {
    if (!value) return setError($('#confirm-error'), '체류자격을 입력하거나 잘 모르겠어요를 선택해 주세요.');
    const status=normalizeStatus(intake.read(value).text || '');
    if(!/^[A-HM]-[1-9]\d?(?:-\d{1,2})?$/.test(status))return setError($('#confirm-error'),'목록에서 선택하거나 D-2처럼 입력해 주세요. 모르면 잘 모르겠어요를 누르세요.');
    structuredCase.statusOfStay = status;
    removeUnknownFacts(structuredCase, ['체류자격']);
    deriveViolationAfterStatus(structuredCase);
  } else if (kind === 'workplaceRegime') {
    if (!['PERMIT', 'REPORT'].includes(value)) return setError($('#confirm-error'), '해당하는 확인 결과를 선택해 주세요.');
    structuredCase.workplaceRegime = value;
    // Provenance matters: this is the user's office confirmation, not a
    // Visable determination. The engine may still override it with a
    // verified-rules determination and flag the conflict.
    structuredCase.workplaceRegimeSource = 'USER_CONFIRMED';
  } else if (kind === 'workplaceChangeType') {
    if (!['CHANGE', 'ADDITION', 'SAME_EMPLOYER_SITE_ONLY'].includes(value)) return setError($('#confirm-error'), '실제 상황과 가장 가까운 항목을 선택해 주세요.');
    structuredCase.workplaceChangeType = value;
    if (value === 'ADDITION') structuredCase.previousEmploymentEndReason = 'NOT_ENDED';
  } else if (kind === 'occupationCode') {
    if (!value) return setError($('#confirm-error'), '직종코드를 입력하거나 잘 모르겠어요를 선택해 주세요.');
    structuredCase.occupationCode = value.replace(/\s+/g, '').toUpperCase().slice(0, 12);
  } else if (kind === 'previousEmploymentEndReason') {
    const allowed = ['CONTRACT_EXPIRED', 'RESIGNED_MID_CONTRACT', 'DISMISSED_OWN_FAULT', 'DISMISSED_NO_OWN_FAULT', 'EMPLOYER_CLOSED', 'OTHER'];
    if (!allowed.includes(value)) return setError($('#confirm-error'), '실제 상황과 가장 가까운 항목을 선택해 주세요.');
    structuredCase.previousEmploymentEndReason = value;
  } else if (['employerConsent', 'alienRegistered', 'meetsNewWorkplaceQualifications', 'actuallyStartedWork', 'overseasOnlineSeller', 'registrationExceptionUsed'].includes(kind)) {
    if (!['true', 'false'].includes(value)) return setError($('#confirm-error'), '해당하는 항목을 선택해 주세요.');
    structuredCase[kind] = value === 'true';
  } else if (kind === 'procedureStatus') {
    if (!['PERMIT_GRANTED', 'REPORT_FILED', 'APPLIED_PENDING', 'NONE'].includes(value)) return setError($('#confirm-error'), '해당하는 항목을 선택해 주세요.');
    structuredCase.procedureStatus = value;
    // The stated procedure is recorded as itself only. It is NOT translated
    // into workplaceChangeAuthorized here: the determination engine reads
    // procedureStatus directly when assessing breach, and deriving a
    // second authorization fact from the same answer would double-count
    // one statement as two independent facts.
  } else if (kind === 'durationDays') {
    const days = intake.period(value);
    if(!days)return setError($('#confirm-error'),'1일 이상으로 입력해 주세요. 예를 들어 14일, 이틀, 3주라고 적으면 돼요.');
    structuredCase.durationDays = days;
    removeUnknownFacts(structuredCase, ['위반기간', '위반 시작일']);
  } else if (kind === 'violationCode') {
    if (!violationLabels[value]) return setError($('#confirm-error'), '실제 상황과 가장 가까운 항목을 선택해 주세요.');
    if(originalMixed && value==='OVERSTAY_ART25') {
      for(const k of ['activity','workplaceType','authorizationObtained','workplaceChangeAuthorized','occupationCode','workplaceChangeType','procedureStatus'])delete structuredCase[k];
    }
    structuredCase.violationCode = value;
    structuredCase.violationCandidates = [value];
    if (value === 'STATUS_OUTSIDE_ACTIVITY_ART20' || value === 'UNAUTHORIZED_STAY_OR_WORK_ART18_1') {
      // These two option labels themselves state that no permission was
      // obtained, so recording that stated fact is consistent.
      if (structuredCase.authorizationObtained == null) structuredCase.authorizationObtained = false;
    }
    // UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1 deliberately sets NOTHING here:
    // its label only says the user changed/added a workplace. A move alone
    // does not prove the change was unpermitted or unreported — that is
    // what the workplace fact questions and the determination engine are
    // for. (Previously this branch forced workplaceChangeAuthorized=false
    // and authorizationObtained=false from the selection alone.)
    removeUnknownFacts(structuredCase, ['구체적인 위반 유형', '취업 가능 체류자격인지 및 지정 근무처·근무처 변경 관계']);
  }

  skippedClarifications.delete(kind);
  renderConfirmation(structuredCase);
}

// Facts that move the outcome inside the legal range. Optional: the user can always
// leave them unknown, and an unknown fact is never treated as a "no".
const accuracyQuestions = [
  { key: 'priorViolations', unknown: '과거 위반 전력', question: '예전에 출입국 관련 위반으로 처분받은 적이 있나요?', options: [[0, '처음이에요'], [1, '1번 있어요'], [2, '2번 이상']] },
  { key: 'voluntaryDisclosure', unknown: '자진신고 여부', question: '적발되기 전에 스스로 출입국관서에 알리거나 찾아갔나요?', options: [[true, '네, 스스로 했어요'], [false, '아니요']] },
  { key: 'investigationStarted', unknown: '사범조사 시작 여부', question: '이미 단속에 적발됐거나 사범조사가 실제로 시작됐나요?', options: [[true, '네'], [false, '아직 아니에요']] },
];

function startAccuracySession(text, caseData) {
  manualAccuracy.clear();
  deferredAccuracy.clear();
  // Only defer if the user explicitly says they don't know this particular fact.
  const topics = [
    ['priorViolations', /위반\s*(?:이력|전력|횟수|기록|경력)|과거\s*위반|초범|(?:과거|예전|이전|지난번)(?:에|에도|에는)?\s*(?:딱\s*)?(?:[한두세]|\d+)\s*(?:번|회)\s*(?:위반|적발|처분)/],
    ['voluntaryDisclosure', /자진\s*(?:신고|방문|출석)/],
    ['investigationStarted', /조사|단속|적발/],
  ];
  for (const clause of text.split(/[,.!?。！？\n]|지만|는데|없고|했고/)) {
    for (const [key, pattern] of topics) {
      const match = clause.match(pattern);
      if (!match || caseData[key] != null) continue;
      if (key === 'investigationStarted' && /(?:과거|예전|이전|지난번)/.test(clause.slice(0, match.index))) continue;
      const tail = clause.slice(match.index + match[0].length).replace(/\s/g, '');
      if (/^(?:시작|개시|진행|받았|했|됐|되었|된|인지|여부|있는지|없는지|는지|이|가|은|는|도|를|을|잘|아직|정확히){0,10}(?:모르|모릅|몰라|모름|기억이?안)/.test(tail))
        deferredAccuracy.add(key);
    }
  }
}

function openAccuracyQuestions(caseData) {
  const open = accuracyQuestions.filter((item) =>
    !deferredAccuracy.has(item.key) && (caseData?.[item.key] === null || caseData?.[item.key] === undefined));
  if (caseData.violationCode !== 'OVERSTAY_ART25' || !visitContext(sessionNarrative).visit) return open;
  return open.map(item => item.key === 'voluntaryDisclosure' ? {
    ...item, question: '적발 전에 당사자가 체류기간을 넘긴 사실을 직접 알렸나요?',
    options: [[true, '네, 직접 알렸어요'], [false, '아니요']],
  } : item);
}

function accuracyQuestionsHtml(questions, allowSkip = false) {
  return questions.map((item) => `
    <div class="accuracy-question" role="group" aria-label="${escapeHtml(item.question)}">
      <p>${escapeHtml(item.question)}</p>
      <div class="clarification-chips">${item.options.map(([value, label]) => `<button type="button" class="clarification-chip" data-accuracy-key="${item.key}" data-accuracy-value="${escapeHtml(JSON.stringify(value))}">${escapeHtml(label)}</button>`).join('')}
        ${allowSkip ? `<button type="button" class="clarification-chip" data-defer="${item.key}">잘 모르겠어요</button>` : ''}
      </div>
    </div>`).join('');
}

function applyAccuracyAnswer(caseData, key, rawValue) {
  const question = accuracyQuestions.find((item) => item.key === key);
  if (!question) return caseData;
  let value;
  try { value = JSON.parse(rawValue); } catch { return caseData; }
  if (!question.options.some(([allowed]) => allowed === value)) return caseData;
  manualAccuracy.add(key);
  const next = { ...caseData, [key]: value };
  next.unknownFacts = (next.unknownFacts || []).filter((item) => item !== question.unknown);
  return next;
}

function wireAccuracyButtons(root, onAnswer) {
  $$('[data-accuracy-key]', root).forEach((button) => button.addEventListener('click', () => {
    onAnswer(button.dataset.accuracyKey, button.dataset.accuracyValue);
  }));
}

function renderAccuracyCard(caseData) {
  const card = $('#accuracy-card');
  if (!card) return;
  const questions = openAccuracyQuestions(caseData);
  const html = accuracyQuestionsHtml(questions, true);
  $('#accuracy-reset').hidden = !manualAccuracy.size && !deferredAccuracy.size;
  const count = questions.length;
  $('#accuracy-title').textContent = '추가 질문 ' + count + '개 (선택)';
  card.hidden = !html;
  $('#accuracy-questions').innerHTML = html;
  $$('[data-defer]', card).forEach(button => button.addEventListener('click', () => {
    deferredAccuracy.add(button.dataset.defer);
    renderAccuracyCard(structuredCase);
  }));
  wireAccuracyButtons(card, (key, value) => {
    structuredCase = applyAccuracyAnswer(structuredCase, key, value);
    renderConfirmation(structuredCase);
  });
}

$('#accuracy-reset').addEventListener('click', () => {
  // Only reopen manual choices. Never erase facts from the narrative.
  for (const {key, unknown} of accuracyQuestions) {
    if (!manualAccuracy.has(key)) continue;
    delete structuredCase[key];
    structuredCase.unknownFacts = [...new Set([...(structuredCase.unknownFacts || []), unknown])];
  }
  deferredAccuracy.clear();
  manualAccuracy.clear();
  renderConfirmation(structuredCase);
  $('#accuracy-card').open = true;
  $('#accuracy-title').focus({ preventScroll: true });
  $('#accuracy-title').scrollIntoView({ block: 'nearest', behavior: 'instant' });
});

function renderConfirmation(caseData) {
  const hint=$('#review-hint');
  const registration = Boolean(caseData.registrationImageSubmission);
  $('#case-details').hidden = registration;
  $('#confirm-primary').hidden = registration;
  if (registration) {
    $('#confirmation-summary').textContent = registrationSummary(caseData);
    hint.textContent = '사진 종류를 선택하면 금액을 산정하기 어려운 이유와 확인할 내용을 알려드려요.'
      + (caseData.violationCandidates?.length ? ' 체류기간 초과나 취업 관련 내용은 별도 사례로 입력해 주세요.' : '');
    hint.hidden = false;
    $('#accuracy-card').hidden = true;
    $('#accuracy-reset').hidden = true;
    renderClarification(caseData);
    return;
  }
  const notes = [];
  if(originalMixed)notes.push('체류와 취업은 따로 계산해요. 한 가지 상황만 고르고 해당 기간만 입력하세요.');
  if(caseData.violationStartDate && caseData.violationEndDate)notes.push('계산 기간 '+caseData.violationStartDate+' ~ '+caseData.violationEndDate+' (양 끝 날짜 포함)');
  if(caseData.durationDays && !caseData.violationStartDate && intake.hasHalfMonth(sessionNarrative))
    notes.push('한 달을 30일, 반달을 15일로 계산한 예상 기간이에요.');
  if(needsStayCheck)notes.push('사증 유효기간과 허가된 체류기간은 다를 수 있어요.');
  if(needsWorkCheck)notes.push('아직 무허가 활동으로 판단하지 않았어요.');
  hint.textContent=notes.join(' ');
  hint.hidden=!notes.length;
  $('#confirmation-summary').textContent = needsStayCheck
    ? '어떤 기간이 끝났는지 먼저 확인할게요. 아직 초과체류로 판단하지 않았어요.'
    : deterministicSummary(caseData);
  renderFactList(caseData);
  renderConfirmationNotes(caseData);
  renderClarification(caseData);
  renderAccuracyCard(caseData);
}

function analysisFingerprint(caseData) {
  const keys = [
    'violationCandidates', 'statusOfStay', 'violationCode', 'durationDays', 'priorViolations',
    'authorizationObtained', 'workplaceChangeAuthorized', 'workplaceRegime', 'workplaceRegimeSource',
    'occupationCode', 'workplaceChangeType', 'previousEmploymentEndReason', 'employerConsent',
    'alienRegistered', 'registrationExceptionUsed', 'overseasOnlineSeller', 'meetsNewWorkplaceQualifications', 'actuallyStartedWork',
    'workplaceChangeDate', 'applicationOrReportDate', 'procedureStatus',
    'voluntaryDisclosure',
    'investigationStarted', 'falseRepresentation', 'violationStartDate',
    'violationEndDate', 'assessmentDate'
  ];
  return JSON.stringify(keys.map((key) => caseData?.[key] ?? null));
}

const won = (value) => value == null ? '산출 불가' : `<span class="money-value">${Number(value).toLocaleString('ko-KR')}원</span>`;
const range = (value) => !value ? '예상 범위 산출 불가' : `${won(value.minimumKrw)} – ${won(value.maximumKrw)}`;
const confidenceLabels = { VERY_HIGH: '매우 높음', HIGH: '높음', MEDIUM: '중간', LOW: '낮음', VERY_LOW: '매우 낮음', INSUFFICIENT: '근거 부족' };
const likelihoodLabels = { VERY_HIGH: '매우 높음', HIGH: '높음', MODERATE: '중간', LOW: '낮음', VERY_LOW: '매우 낮음', UNKNOWN: '특정 어려움' };
const groundingLabels = { VERIFIED: '법령 원문 대조 완료', AUDIT_ONLY: '법령 원문 대조 중', LIMITED: '법령 원문 일부 대조', UNAVAILABLE: '저장된 법령 기준' };
const dispositionLabels = {
  STAY_PERMISSION_DISADVANTAGE: '체류허가상 불이익',
  DEPARTURE_ORDER: '출국명령',
  DEPORTATION: '강제퇴거',
  CRIMINAL_REFERRAL: '형사절차 회부'
};

const basisLabels = { SUPPORTED: '사용자가 확인한 입력', INFERRED: '입력 내용에서 파악', UNKNOWN: '아직 확인 안 됨' };

function factors(items = []) {
  if (!items.length) return '<p class="subtle">확인된 요인이 없습니다.</p>';
  return `<ul>${items.map((item) => `<li>${escapeHtml(item.label)} <span class="tag" data-basis="${escapeHtml(item.basis)}">${escapeHtml(item.basis === 'SUPPORTED' && item.evidenceIds?.length ? '공개 출처 있음' : basisLabels[item.basis] || item.basis)}</span></li>`).join('')}</ul>`;
}

// Server limitations are written for operators ("OpenRouter prediction unavailable:
// http_404", "Vercel에 ... 환경변수"). Keep every notice, but say it in plain Korean.
// Failure codes stay internal; users only ever see the calm retry wording
// below — never provider names, configuration state, or validation internals.
const providerReasonLabels = {
  provider_rate_limit: '일시적 사용량 제한', timeout: '응답 시간 초과', network_error: '연결 문제',
  no_compatible_endpoint: '일시적 오류', http_404: '일시적 오류',
  empty_response: '일시적 오류', openrouter_not_configured: '일시적 오류', provider_auth_error: '일시적 오류',
};
function plainLimitation(text) {
  const value = String(text || '').trim();
  if (/^실시간 법령 원문 대조가 완료되지 않았습니다/.test(value)) return '실시간 법령 원문 대조가 완료되지 않았습니다. 저장된 기준과 최신 공식 법령을 비교해 주세요.';
  if (/API 조회 실패|upstream_application_error|no_exact_law_match|실시간 법령 API에서 인용 가능한 조문|law_api|LAW_API_OC|historical_version_unavailable|upstream_authorization_or_registration_error/i.test(value)) {
    return '실시간 법령 원문 대조가 완료되지 않았습니다. 저장된 기준과 최신 공식 법령을 비교해 주세요.';
  }
  if (/정확한 위반 시작일·종료일|사건 당시 법령과 현재/.test(value)) {
    return '정확한 위반 날짜가 없어 사건 당시 적용 법령을 확정하지 못했습니다.';
  }
  if (/직접 인용 가능한 공개 판례|유사사례가 충분하지|유사 공개사례가 충분하지/.test(value)) {
    return '직접 비교할 수 있는 공개 사례가 충분하지 않아 개별 처분을 단정할 수 없습니다.';
  }
  if (/본 분석은 현재 제공된 법령 및 사례에 한정/.test(value)) {
    // This caveat already appears as the persistent result disclaimer.
    return '';
  }
  if (/공개 유사사례가 충분하지 않으면/.test(value)) {
    return '비교할 공개 사례가 부족하면 처분 전망의 신뢰도가 낮아집니다.';
  }
  const provider = value.match(/^OpenRouter prediction unavailable:\s*(\S+)/i);
  if (provider) return `AI 예상을 받지 못했습니다 (${providerReasonLabels[provider[1]] || '일시적 오류'}). 법령 기준은 그대로 유효합니다.`;
  if (/^OpenRouter prediction rejected/i.test(value)) return '일시적으로 분석을 불러오지 못했습니다. 법령 기준 결과는 그대로 확인할 수 있습니다.';
  if (/Vercel에 지원되는 법령 API 인증|정적 검증 스냅샷|버전 고정 스냅샷|저장된 법령 스냅샷/.test(value)) return '실시간 법령 조회를 쓸 수 없어, 저장된 법령 기준으로 계산했습니다.';
  if (/LAW_GROUNDING_MODE|grounding이 disabled/.test(value)) return '실시간 법령 원문 대조가 완료되지 않았습니다. 저장된 기준과 최신 공식 법령을 비교해 주세요.';
  if (/법령 API 인증값이 없어/.test(value)) return '실시간 판례 조회를 쓸 수 없어 공식 판례 본문은 검색하지 않았습니다.';
  return value;
}

// A duration such as "63 days" is enough for many tier calculations but not
// to verify the law version that was in force at the time. Offer a nonblocking
// date check instead of repeatedly telling users what is missing.
function optionalLawDateCard(caseData, baseline, grounding) {
  if (baseline.status !== 'AVAILABLE' || grounding.status === 'VERIFIED') return '';
  if (caseData?.violationStartDate && caseData?.violationEndDate) return '';
  const today = localTodayIso();
  return `<details class="next-step-card law-date-check">
    <summary>위반 날짜를 입력하고 당시 적용 법령도 확인하기</summary>
    <p class="subtle">지금 입력한 일수만으로도 기준 계산은 가능할 수 있지만, 발생 날짜가 없어 사건 당시 시행 법령까지 확인할 수는 없어요. 날짜를 모르면 입력하지 않아도 됩니다.</p>
    <form class="date-range-form" id="date-range-form" novalidate>
      <label>시작한 날<input type="date" id="violation-start" max="${today}" value="${escapeHtml(caseData?.violationStartDate || '')}" required></label>
      <label>끝난 날<input type="date" id="violation-end" max="${today}" value="${escapeHtml(caseData?.violationEndDate || '')}" required></label>
      <button type="submit" class="primary-button">해당 날짜의 법령으로 다시 확인</button>
    </form>
    <p class="form-error" id="date-range-error" role="alert" hidden></p>
  </details>`;
}

function needsExactDates(baseline) {
  return (baseline.missingFacts || []).some((item) => /시작일|종료일|위반기간/.test(item));
}

function nextStepCard(baseline) {
  if (baseline.status === 'AVAILABLE') return '';
  if (baseline.status === 'NOT_APPLICABLE') {
    return `<section class="next-step-card" aria-labelledby="next-step-title">
      <p class="card-kicker">계산 대상 아님</p>
      <h3 id="next-step-title">확인된 사실만으로는 근무처 변경·추가 의무를 어겼다고 볼 수 없어요.</h3>
      <p>실제로 근무를 시작하지 않았거나, 필요한 허가를 받았거나, 신고기한 안에 신고한 경우에는 범칙금·과태료를 계산하지 않습니다. 사실이 달라지면 아래 판별 근거에서 어떤 사실이 쓰였는지 확인하고 내용을 수정해 주세요.</p>
      <button type="button" class="primary-button" data-next-step-back>사실 내용 다시 보기</button>
    </section>`;
  }
  if (baseline.status === 'ADMINISTRATIVE_FINE_TRACK') {
    const det = baseline.workplaceDetermination || {};
    const timeliness = {
      LATE: '신고는 했지만 변경일부터 15일이 지난 뒤였습니다.',
      NOT_REPORTED_DEADLINE_PASSED: '변경일부터 15일이 지났는데 신고가 확인되지 않습니다.',
      UNKNOWN: '신고 날짜가 확인되지 않아 기한을 지켰는지는 아직 확정할 수 없습니다.',
    }[det.reportTimeliness] || '신고의무 위반 여부는 아래 판별 근거를 확인해 주세요.';
    return `<section class="next-step-card next-step-card--stop" aria-labelledby="next-step-title">
      <p class="card-kicker">범칙금 계산 대상 아님 · 과태료 검토 대상</p>
      <h3 id="next-step-title">사후신고 대상이라 범칙금이 아니라 과태료 기준을 확인해야 해요.</h3>
      <p>신고 의무 위반은 출입국관리법 제100조제1항제3호에 따라 <strong>200만원 이하</strong>의 과태료 대상입니다. 이 금액은 법정 상한일 뿐이며, 검증된 과태료 양정기준이 없어 구체적인 금액을 추측해 제시하지 않습니다. ${escapeHtml(timeliness)}</p>
      <button type="button" class="primary-button" data-next-step-back>사실 내용 수정하기</button>
    </section>`;
  }
  if ((baseline.missingFacts || []).some((item) => /사전허가 대상인지 사후신고 대상인지/.test(item))) {
    return `<section class="next-step-card" aria-labelledby="next-step-title">
      <p class="card-kicker">추가 확인 필요 · 처분 전망 보류</p>
      <h3 id="next-step-title">실제 상황을 조금만 더 알려 주시면 허가 대상인지 신고 대상인지 판별할 수 있어요.</h3>
      <p>사전허가인지 사후신고인지 몰라도 괜찮습니다. 직종, 이전 회사를 그만둔 이유, 출입국에 한 절차 같은 사실만 답해 주시면 법무부고시 기준으로 확인합니다. 이 구분에 따라 범칙금과 과태료가 달라지므로 금액을 추측하지 않습니다.</p>
      <button type="button" class="primary-button" data-next-step-back>사실 질문에 답하기</button>
    </section>`;
  }
  if (needsExactDates(baseline)) {
    const today = localTodayIso();
    const start = structuredCase?.violationStartDate || '';
    const end = structuredCase?.violationEndDate || '';
    return `<section class="next-step-card" aria-labelledby="next-step-title">
      <p class="card-kicker">다음 단계 · 날짜만 알려 주세요</p>
      <h3 id="next-step-title">정확한 기간이 있어야 범칙금 기준을 계산할 수 있어요.</h3>
      <p>범칙금은 “개월” 단위로 구간이 나뉩니다. 30일처럼 경계에 걸리면 날짜에 따라 금액 구간이 달라져서, 추측하지 않고 계산을 멈췄습니다.</p>
      <form class="date-range-form" id="date-range-form" novalidate>
        <label>시작한 날<input type="date" id="violation-start" max="${today}" value="${escapeHtml(start)}" required></label>
        <label>끝난 날 (계속 중이면 오늘)<input type="date" id="violation-end" max="${today}" value="${escapeHtml(end)}" required></label>
        <button type="submit" class="primary-button">이 날짜로 다시 계산</button>
      </form>
      <p class="form-error" id="date-range-error" role="alert" hidden></p>
    </section>`;
  }
  if (baseline.status === 'HISTORICAL_RULE_UNAVAILABLE' || baseline.status === 'UNSUPPORTED') {
    return `<section class="next-step-card next-step-card--stop" aria-labelledby="next-step-title">
      <p class="card-kicker">계산하지 않음</p>
      <h3 id="next-step-title">이 경우는 검증된 법령 기준이 없어 금액을 계산하지 않았어요.</h3>
      <p>${baseline.status === 'UNSUPPORTED' ? '이 위반 유형은 아직 Visable 계산 규칙에 없습니다.' : '입력한 기간에 적용되는 법령 기준을 Visable이 검증해 두지 않았습니다.'} 추측한 금액 대신, 외국인종합안내센터(☎1345)나 관할 출입국·외국인관서에 확인해 주세요.</p>
    </section>`;
  }
  return `<section class="next-step-card" aria-labelledby="next-step-title">
      <p class="card-kicker">다음 단계</p>
      <h3 id="next-step-title">어떤 상황인지 하나만 더 골라 주세요.</h3>
      <p>위반 유형이 정해져야 법령 기준을 계산할 수 있습니다.${(baseline.missingFacts || []).length ? ` 부족한 정보: ${escapeHtml(baseline.missingFacts.join(', '))}` : ''}</p>
      <button type="button" class="primary-button" data-next-step-back>상황 다시 고르기</button>
    </section>`;
}

function wireNextStep() {
  const form = $('#date-range-form');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const start = $('#violation-start').value;
      const end = $('#violation-end').value;
      const error = $('#date-range-error');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d{4}-\d{2}-\d{2}$/.test(end)) return setError(error, '시작한 날과 끝난 날을 모두 골라 주세요.');
      if (end < start) return setError(error, '끝난 날이 시작한 날보다 빠릅니다.');
      if (end > resolveAssessmentDate()) return setError(error, '분석 기준일 이후 날짜는 쓸 수 없어요.');
      setError(error);
      const next = { ...structuredCase, violationStartDate: start, violationEndDate: end };
      next.durationDays = Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1;
      next.unknownFacts = (next.unknownFacts || []).filter((item) => item !== '위반기간' && item !== '위반 시작일');
      analyzeCase(next);
    });
  }
  $('[data-next-step-back]')?.addEventListener('click', (event) => {
    if (event.currentTarget.hasAttribute('data-reset-workplace-regime') && structuredCase) structuredCase.workplaceRegime = null;
    analysisSequence++;
    skippedClarifications.delete('violationCode');
    // Re-open every workplace fact question so an edited answer immediately
    // re-runs the determination (the analysis fingerprint also changes).
    for (const kind of ['workplaceRegime', 'workplaceChangeType', 'occupationCode', 'overseasOnlineSeller', 'previousEmploymentEndReason', 'employerConsent', 'alienRegistered', 'registrationExceptionUsed', 'meetsNewWorkplaceQualifications', 'actuallyStartedWork', 'procedureStatus']) {
      skippedClarifications.delete(kind);
    }
    renderConfirmation(structuredCase);
    showStep(2);
  });
}

const likelihoodSteps = { VERY_LOW: 1, LOW: 2, MODERATE: 3, HIGH: 4, VERY_HIGH: 5 };
const directionLabels = { MITIGATED: '기준보다 낮은 쪽', BASELINE: '기준 금액 근처', AGGRAVATED: '기준보다 높은 쪽', UNCERTAIN: '방향 불확실' };
const dispositionHelp = {
  STAY_PERMISSION_DISADVANTAGE: '범칙금 납부 후 체류는 이어가지만, 다음 연장·변경 심사에서 불리하게 볼 수 있다는 뜻이에요.',
  DEPARTURE_ORDER: '정해진 기한 안에 스스로 출국하라는 명령이에요.',
  DEPORTATION: '강제로 출국시키는 처분이에요.',
  CRIMINAL_REFERRAL: '범칙금이 아니라 형사절차(고발 등)로 넘어갈 수 있다는 뜻이에요.',
};

function likelihoodMeter(level) {
  const step = likelihoodSteps[level] || 0;
  return `<span class="likelihood-meter" role="img" aria-label="가능성 ${escapeHtml(likelihoodLabels[level] || '특정 어려움')}">${[1, 2, 3, 4, 5].map((index) => `<i class="${index <= step ? 'is-on' : ''}"></i>`).join('')}</span>`;
}

function disposition(item, primary = false) {
  if (!item) return '<p class="subtle">현재 공개된 근거만으로 가장 유력한 처분을 특정하기 어렵습니다.</p>';
  return dispositionHtml(item, primary);
}

// When there is no AI disposition, say why, and show what the law allows for this
// violation (repo rule data, not a ranking) instead of an empty box.
function emptyDispositionHtml(baseline) {
  const allowed = baseline.legallyAvailableDispositions || [];
  return allowed.length ? `<div class="legal-dispositions">
      <strong>법령상 가능한 처분</strong>
      <ul>${allowed.map((type) => `<li><b>${escapeHtml(dispositionLabels[type] || type)}</b> · ${escapeHtml(dispositionHelp[type] || '')}</li>`).join('')}</ul>
      <p class="subtle">목록의 순서는 처분 가능성과 무관해요.</p>
    </div>` : '';
}

function dispositionHtml(item, primary = false) {
  return `<div class="disposition${primary ? ' disposition--primary' : ''}">
    <strong><span>${primary ? '가장 유력 · ' : '다른 가능성 · '}${escapeHtml(dispositionLabels[item.type] || item.type)}</span><span class="disposition-likelihood">${likelihoodMeter(item.likelihood)} ${escapeHtml(likelihoodLabels[item.likelihood] || item.likelihood)}</span></strong>
    ${dispositionHelp[item.type] ? `<p class="subtle">${escapeHtml(dispositionHelp[item.type])}</p>` : ''}
    ${item.likelihoodCappedFrom ? '<p class="likelihood-cap-note">공개된 처분 사례 근거가 부족해, 가능성은 “중간”까지만 표시해요.</p>' : ''}
    ${(item.rationale || []).length ? factors(item.rationale) : ''}
  </div>`;
}

// One plain-language paragraph built only from validated values. Nothing new is inferred here.
function verdictSentence(baseline, prediction, grounding) {
  const parts = [];
  if (baseline.status === 'AVAILABLE') {
    const label = grounding?.status === 'VERIFIED' ? '조회한 법령 기준 범칙금' : '저장된 법령 자료상 기준 범칙금';
    parts.push(`${label}은 <strong>${won(baseline.baselineAmountKrw)}</strong>이에요.`);
  }
  const money = prediction.monetaryPrediction;
  if (money) {
    const direction = directionLabels[money.predictedDirection];
    parts.push(`AI 보조 분석에서는 <strong>${range(money.predictedLikelyRange)}</strong>${direction && money.predictedDirection !== 'UNCERTAIN' ? `(${direction})` : ''} 정도로 예상해요.`);
  }
  const primary = prediction.primaryDisposition;
  if (primary) parts.push(`가장 유력한 처분은 <strong>${escapeHtml(dispositionLabels[primary.type] || primary.type)}</strong>(가능성 ${escapeHtml(likelihoodLabels[primary.likelihood] || '특정 어려움')})이에요.`);
  return parts.join(' ');
}

function accuracyBoostCard(caseData) {
  const html = accuracyQuestionsHtml(openAccuracyQuestions(caseData));
  if (!html) return '';
  return `<details class="accuracy-card accuracy-card--result" id="result-accuracy">
    <summary>정보를 더 입력해 다시 계산하기 (선택)</summary>
    ${html}
  </details>`;
}

function resultNotice(className, title, body) {
  return `<div class="${className}"><strong>${escapeHtml(title)}</strong><span>${escapeHtml(body)}</span></div>`;
}

function renderAnalysisLoading() {
  $('#result-root').setAttribute('aria-busy', 'true');
  $('#result-root').innerHTML = `
    <div class="analysis-loading" role="status">
      <span class="loading-spinner" aria-hidden="true"></span>
      <div>
        <strong>법령 기준과 예상 처분을 분석하고 있어요.</strong>
        <p>공식 근거와 AI 응답을 함께 검증하므로 보통 수 초가 걸립니다. 이 화면에서 결과가 바로 이어집니다.</p>
      </div>
    </div>`;
}

const regimeLabels = {
  PERMIT: '사전허가 대상',
  REPORT: '사후신고 대상',
  NOT_APPLICABLE: '근무처 변경·추가 규율 비대상/위반 아님',
  UNRESOLVED: '아직 확정할 수 없음',
};
const determinationStatusLabels = {
  CONFIRMED: '법무부고시 요건으로 판별됨',
  USER_CONFIRMED: '관할관서 확인(사용자 입력) 전제',
  UNRESOLVED: '판별에 필요한 사실 부족',
  NOT_APPLICABLE: '위반이 성립하지 않음',
};

// Explainable workplace determination: what was decided, from which facts,
// under which verified law, and what is still missing. Rendered only from
// the server/fallback determination object — the UI never classifies itself.
function determinationCard(data) {
  const det = data.workplaceDetermination || data.legalBaseline?.workplaceDetermination;
  if (!det) return '';
  const list = (items) => (items || []).length
    ? `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '';
  const evidence = (det.evidence || []).map((source) => `<a class="evidence-item" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(source.title)}</strong><br><span class="subtle">${escapeHtml(source.authority)} · 시행 ${escapeHtml(source.effectiveDate || '')}</span></a>`).join('');
  return `<article class="result-lead determination-card">
    <p class="card-kicker">근무처 변경·추가 판별 · 참고 분석이며 공식 처분 확정은 아닙니다</p>
    <h3>판별 결과: ${escapeHtml(regimeLabels[det.regime] || det.regime)} <span class="tag">${escapeHtml(determinationStatusLabels[det.determinationStatus] || det.determinationStatus)}</span></h3>
    ${det.regime === 'UNRESOLVED' ? `<p>지금까지 확인된 사실만으로는 사전허가 대상인지 사후신고 대상인지 확정할 수 없습니다. 가능한 경로는 두 가지입니다. <strong>사전허가 대상이면</strong> 근무 기간에 따른 범칙금 기준이 적용될 수 있고, <strong>사후신고 대상이면</strong> 범칙금이 아니라 과태료(법정 상한 200만원) 검토 대상입니다. 어느 쪽인지 확정되기 전에는 금액을 하나로 제시하지 않습니다.</p>` : ''}
    ${det.verifiedFacts?.length ? `<div><strong>판별에 쓰인 사실</strong>${list(det.verifiedFacts)}</div>` : ''}
    ${det.exceptionsChecked?.length ? `<div><strong>확인한 고시 요건·적용제외</strong>${list(det.exceptionsChecked)}</div>` : ''}
    ${det.missingFacts?.length ? `<div><strong>아직 확인할 사항</strong>${list(det.missingFacts)}${det.nextQuestions?.length ? `<p class="subtle">확인 방법: 외국인등록증(체류자격·직종), 고용계약서와 계약종료 확인 자료, 허가서·신고 접수증을 보거나 관할 출입국·외국인관서(☎1345)에 문의해 주세요.</p>` : ''}</div>` : ''}
    ${det.warnings?.length ? `<div><strong>주의</strong>${list(det.warnings)}</div>` : ''}
    ${det.effectiveLawVersion ? `<p class="subtle">적용 법령 버전: ${escapeHtml(det.effectiveLawVersion)}</p>` : ''}
    ${evidence ? `<div class="evidence-list">${evidence}</div>` : ''}
  </article>`;
}

function ruleExplanation(baseline) {
  const lookup={
    OVERSTAY_ART25:['25','고','체류기간 연장허가'],
    STATUS_OUTSIDE_ACTIVITY_ART20:['20','어','체류자격 외 활동'],
    UNAUTHORIZED_STAY_OR_WORK_ART18_1:['18','너','취업 자격 · 제1항'],
    UNAUTHORIZED_EMPLOYMENT_ART18_2:['18','더','지정 근무처 · 제2항'],
    UNAUTHORIZED_WORKPLACE_CHANGE_ART21_1:['21','저','근무처 변경·추가 허가']
  };
  const ref=lookup[baseline.violationCode],tier=baseline.durationTier;
  if(!ref||baseline.status!=='AVAILABLE')return '';
  const [article,row,label]=ref;
  const period=m=>m%12===0?(m/12)+'년':m+'개월';
  const range=tier?[tier.minimumMonths?period(tier.minimumMonths)+' 이상':'',tier.maximumMonths?period(tier.maximumMonths)+' 미만':''].filter(Boolean).join(' '):'';
  return `<details class="rule-reason"><summary>이 금액이 나온 이유</summary>
    <p>${escapeHtml(label)} · ${escapeHtml(baseline.durationDays)}일 ${range?'→ '+escapeHtml(range):''}</p>
    <p><a href="https://www.law.go.kr/법령/출입국관리법/제${article}조" target="_blank" rel="noopener noreferrer">출입국관리법 제${article}조</a> ·
    <a href="https://www.law.go.kr/법령/출입국관리법시행규칙/제86조" target="_blank" rel="noopener noreferrer">시행규칙 제86조</a> ·
    <a href="https://www.law.go.kr/LSW/flDownload.do?flSeq=161129715" target="_blank" rel="noopener noreferrer">별표 7 제2호 ${row}목 (2026. 1. 23. 개정 PDF)</a></p>
    <p>제86조 제2항에 따라 나이·환경, 동기·결과, 부담 능력과 위반 횟수 등에 따라 기준액의 절반 범위에서 조정할 수 있어요. 제3항에 따른 별도 승인 등 예외도 있어요. 형사 판결의 벌금은 범칙금 계산에 넣지 않아요.</p></details>`;
}

// A failed lookup says nothing about the number of matching decisions.
// Keep the calculation usable, with one explanation next to it.
function forecastNote(prediction, pending) {
  if (pending) return '공식 사례를 확인하고 있어요.';
  if (prediction.primaryDisposition) return '비교 가능한 범칙금이 확인되지 않아 처분 전망만 표시해요.';
  switch (prediction.failureCategory) {
    case 'source_unavailable': return '공식 사례 검색에 연결되지 않아 개별 금액과 처분 순위는 표시하지 않아요.';
    case 'insufficient_evidence': return '비교할 처분 사례가 충분하지 않아 개별 금액과 처분 순위는 표시하지 않아요.';
    case 'timeout': return '자료 조회 시간이 초과됐어요. 입력을 유지한 채 다시 확인할 수 있어요.';
    case 'network_error': return '자료를 불러오지 못했어요. 입력을 유지한 채 다시 확인할 수 있어요.';
    default: return '일시적으로 분석을 불러오지 못했습니다. 법령 기준 결과는 그대로 확인할 수 있습니다.';
  }
}

function inputSummary(facts) {
  const labels = [];
  if (facts.priorViolations === 0) labels.push('첫 위반');
  if (facts.priorViolations > 0) labels.push(facts.priorViolations === 1 ? '과거 위반 1회' : '과거 위반 2회 이상');
  if (facts.voluntaryDisclosure === true) labels.push('자진신고·자진출석');
  if (facts.voluntaryDisclosure === false) labels.push('자진신고 없음');
  if (facts.investigationStarted === true) labels.push('적발·조사 시작');
  if (facts.investigationStarted === false) labels.push('적발·조사 전');
  if (facts.falseRepresentation === true) labels.push('허위·위조 관련 사실 있음');
  if (!labels.length) return '';
  return `<div class="input-summary"><strong>확인한 내용</strong>
    <p>${labels.join(' · ')}</p>
    <p class="subtle">이 내용은 개별 심사에서 고려될 수 있어요. 계산한 기준액에 감경이나 가중을 미리 적용하지 않았어요.</p></div>`;
}

function relatedReading(reference) {
  if (!/^https:\/\/www\.law\.go\.kr\/LSW\/deccInfoP\.do\?deccSeq=\d+$/.test(reference?.sourceUrl || '')) return '';
  return `<details class="reference-only">
    <summary>관련 행정심판례 읽기</summary>
    <div class="detail-body">
      <p>${escapeHtml(reference.summary)}</p>
      <p class="subtle">사실관계가 달라 내 예상 금액이나 처분 순위에 반영하지 않았어요.</p>
      <a href="${escapeHtml(reference.sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(reference.sourceTitle)} ↗</a>
    </div>
  </details>`;
}

function renderResult(data) {
  $('#result-root').setAttribute('aria-busy', String(Boolean(data.analysisPending)));
  const baseline = data.legalBaseline || {};
  const rawPrediction = data.prediction || {};
  const legacyOverclaim = (rawPrediction.confidence?.level === 'INSUFFICIENT' || rawPrediction.status === 'UNAVAILABLE')
    && (rawPrediction.monetaryPrediction || rawPrediction.primaryDisposition);
  const prediction = legacyOverclaim ? {
    ...rawPrediction, failureCategory: rawPrediction.failureCategory || 'insufficient_evidence', status: 'UNAVAILABLE',
    monetaryPrediction: null, primaryDisposition: null, alternativeDispositions: [], stayImpact: [],
  } : rawPrediction;
  const grounding = data.lawGrounding || {};
  const monetary = prediction.monetaryPrediction;
  const confidence = prediction.confidence || { level: 'INSUFFICIENT', reasons: [] };
  const sources = prediction.evidence || [];
  const similar = prediction.similarCases || [];
  const hasForecast = Boolean(monetary || prediction.primaryDisposition);
  const reference = data.precedentGrounding?.reference;
  // For a baseline-only result the status is shown inline. Preserve the
  // separate legal caveats without repeating outcome or provider warnings.
  const limitations = hasForecast ? prediction.limitations || [] : grounding.limitations || [];
  const displayLimitations = [...new Set(limitations.map(plainLimitation).filter(Boolean))];
  const groundingLabel = groundingLabels[grounding.status] || '실시간 검증 없음 · 저장된 법령 기준';
  const baselineReady = baseline.status === 'AVAILABLE';
  const statusNote = !monetary && baselineReady ? forecastNote(prediction, data.analysisPending) : '';
  const durationDays = Number(data.case?.durationDays ?? structuredCase?.durationDays);
  // When the next-step card asks for dates, it already carries this explanation.
  const datesRequested = !data.analysisPending && !baselineReady && needsExactDates(baseline);
  const exactDates = Boolean((data.case || structuredCase)?.violationStartDate && (data.case || structuredCase)?.violationEndDate);
  const boundaryNotice = durationDays === 30 && !exactDates && !datesRequested
    ? resultNotice('baseline-boundary-note', '30일은 월 단위 경계에 걸릴 수 있습니다', '별표 7은 “개월” 단위 기준을 사용합니다. 정확한 시작일·종료일을 적으면 경계 판단이 더 정확해집니다.')
    : '';
  const showVerdict = !data.analysisPending && baselineReady;
  // A partial analysis response must not erase the user's confirmed answers.
  const caseForQuestions = structuredCase || data.case;
  const unknownFacts = [...new Set((caseForQuestions?.unknownFacts || []).filter(Boolean))];
  const directCases = sources.filter((item) =>
    item.resultKind === 'BODY_RESULT' && item.citationGrade === 'DIRECT' && item.applicable !== false).length;
  const stayImpact = (prediction.stayImpact || []).filter(Boolean);
  const moneyReasons = monetary?.rationale || [];

  $('#result-root').innerHTML = `
    ${data.analysisPending ? '' : nextStepCard(baseline)}
    ${data.analysisPending ? '' : determinationCard(data)}
    ${showVerdict && hasForecast ? `<section class="verdict-card" aria-labelledby="verdict-title">
      <p class="card-kicker" id="verdict-title">한눈에 보기</p>
      <p class="verdict-text">${verdictSentence(baseline, prediction, grounding)}</p>
      <p class="verdict-confidence">예측 신뢰도 <strong>${escapeHtml(confidenceLabels[confidence.level] || confidence.level)}</strong>${unknownFacts.length ? ` · 미확인 사실 ${unknownFacts.length}개` : ''}</p>
    </section>` : ''}
    ${baselineReady ? `<div class="result-summary${monetary ? '' : ' result-summary--single'}">
      <article class="result-card baseline">
        <p class="card-kicker">${escapeHtml(groundingLabel)} · ${escapeHtml(baseline.durationDays)}일</p>
        <h3>법령상 기준 범칙금</h3>
        <p class="amount">${won(baseline.baselineAmountKrw)}</p>
        <p>일반 조정 범위 <strong>${range(baseline.legallyAdjustableRange)}</strong></p>
        <p class="subtle">실제 부과액은 개별 심사에서 정해져요.</p>
        ${ruleExplanation(baseline)}
        ${baseline.violationLabel ? `<p class="subtle">적용 기준: ${escapeHtml(baseline.violationLabel)}</p>` : ''}
        ${!hasForecast ? inputSummary(caseForQuestions || {}) : ''}
        ${(baseline.missingFacts || []).length && !datesRequested ? `<div class="baseline-boundary-note" role="status"><strong>추가 확인 필요</strong><ul>${baseline.missingFacts.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></div>` : ''}
        ${(baseline.assumptions || []).length ? `<ul class="baseline-assumptions">${baseline.assumptions.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
        ${boundaryNotice}
        ${statusNote ? `<p class="forecast-note" role="status">${escapeHtml(statusNote)}</p>` : ''}
      </article>
      ${monetary ? `<article class="result-card prediction">
        <p class="card-kicker">AI 보조 분석 · 최종 처분 아님</p>
        <h3>처분 전망</h3>
        <p class="subtle">예상 범칙금 범위</p>
        <p class="amount">${range(monetary.predictedLikelyRange)}</p>
        ${monetary.pointEstimateKrw != null ? `<p>대표 추정액 <strong>${won(monetary.pointEstimateKrw)}</strong></p>` : ''}
        ${monetary && directionLabels[monetary.predictedDirection] ? `<p><span class="tag tag--direction" data-direction="${escapeHtml(monetary.predictedDirection)}">${escapeHtml(directionLabels[monetary.predictedDirection])}</span></p>` : ''}
        ${moneyReasons.length ? `<div class="money-reasons"><strong>이 범위인 이유</strong>${factors(moneyReasons)}</div>` : ''}
      </article>` : ''}
    </div>` : ''}
    ${showVerdict ? optionalLawDateCard(caseForQuestions, baseline, grounding) : ''}
    ${showVerdict ? accuracyBoostCard(caseForQuestions) : ''}

    ${showVerdict && prediction.primaryDisposition ? `<article class="result-lead">
      <h3>행정처분 전망</h3>
      ${disposition(prediction.primaryDisposition, true)}
      ${(prediction.alternativeDispositions || []).map((item) => disposition(item)).join('')}
    </article>` : ''}

    ${!data.analysisPending && stayImpact.length ? `<article class="result-lead stay-impact">
      <p class="card-kicker">체류에 미치는 영향 · AI 예상</p>
      <h3>앞으로의 체류에는 이런 영향이 있을 수 있어요</h3>
      <ul>${stayImpact.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
      <p class="subtle">가능성을 설명한 것이며 확정된 결과가 아니에요. 실제 심사는 관할 출입국·외국인관서가 판단해요.</p>
    </article>` : ''}

    <div class="result-details">
      ${showVerdict && !prediction.primaryDisposition && baseline.legallyAvailableDispositions?.length ? `<details>
        <summary>가능한 행정처분</summary>
        <div class="detail-body">${emptyDispositionHtml(baseline)}</div>
      </details>` : ''}
      ${showVerdict ? `<details class="evidence-status">
        <summary>${hasForecast ? '예측 신뢰도 · ' + escapeHtml(confidenceLabels[confidence.level] || confidence.level) : '계산 근거와 확인 범위'}</summary>
        <div class="detail-body">
          <ul>
            <li>법령 근거 · ${escapeHtml(groundingLabel)}</li>
            <li>직접 비교할 공개 사례 본문 · ${directCases ? `${directCases}건` : data.precedentGrounding?.failureCategory || prediction.failureCategory === 'source_unavailable' || prediction.retryable ? '조회 미완료' : '확인된 본문 없음'}</li>
            ${unknownFacts.length ? `<li>미확인 사실 · ${escapeHtml(unknownFacts.join(' · '))}</li>` : ''}
          </ul>
          ${displayLimitations.length ? `<ul class="subtle">${displayLimitations.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}
        </div>
      </details>` : ''}

      ${showVerdict && hasForecast ? `<details open>
        <summary>예상 근거</summary>
        <div class="detail-body">
          <div class="result-grid">
            ${(prediction.aggravatingFactors || []).length ? `<div><strong>가중 방향 요인</strong>${factors(prediction.aggravatingFactors)}</div>` : ''}
            ${(prediction.mitigatingFactors || []).length ? `<div><strong>감경 방향 요인</strong>${factors(prediction.mitigatingFactors)}</div>` : ''}
            ${(prediction.unresolvedFactors || []).length ? `<div><strong>추가 확인이 필요한 정보</strong>${factors(prediction.unresolvedFactors)}</div>` : ''}
          </div>
        </div>
      </details>` : ''}

      ${showVerdict && !similar.some((item) => item.sourceUrl === reference?.sourceUrl) ? relatedReading(reference) : ''}
      ${similar.length ? `<details>
        <summary>공개된 관련 사례 (${similar.length})</summary>
        <div class="detail-body">
          <h3>유사사례</h3>
          <p class="subtle">공개 원문에서 확인한 관련 사실이에요. 다른 사건의 결과와 이번 심사 결과는 다를 수 있어요.</p>
          ${similar.length
            ? `<div class="evidence-list">${similar.map((item) => `<a class="evidence-item" href="${escapeHtml(item.sourceUrl)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(item.sourceTitle || item.id)}</strong><br><span class="subtle">${escapeHtml(item.outcomeSummary)}</span></a>`).join('')}</div>`
            : '<p class="subtle">현재 확인 가능한 유사 공개사례가 충분하지 않습니다.</p>'}
        </div>
      </details>` : ''}

      <details>
        <summary>법적 근거와 공식 출처</summary>
        <div class="detail-body">
          <p class="card-kicker">공식 출처</p>
          <h3>법적 근거</h3>
          <p class="subtle">${escapeHtml(groundingLabel)}</p>
          ${(baseline.appliedRules || []).length ? `<p class="subtle">적용 규칙: ${escapeHtml(baseline.appliedRules.join(' · '))}</p>` : ''}
          <p class="subtle">분석 기준일: <strong>${escapeHtml(data.case?.assessmentDate || resolveAssessmentDate())}</strong></p>
          <div class="evidence-list">${sources.length
            ? sources.map((source) => `<a class="evidence-item" href="${escapeHtml(source.sourceUrl)}" target="_blank" rel="noopener noreferrer"><strong>${escapeHtml(source.title)}</strong><br><span class="subtle">${escapeHtml(source.authority)} · ${escapeHtml(source.excerpt || '')}</span></a>`).join('')
            : '<p class="subtle">검증된 공개 근거를 불러오지 못했습니다.</p>'}</div>
        </div>
      </details>
    </div>
    <p class="subtle">${escapeHtml(data.disclaimer || '')}</p>`;
  if (!data.analysisPending) {
    wireNextStep();
    const boost = $('#result-accuracy');
    if (boost) wireAccuracyButtons(boost, (key, value) => {
      analyzeCase(applyAccuracyAnswer(structuredCase, key, value));
    });
  }
}

async function analyzeCase(caseData, { form, errorTarget } = {}) {
  const generation = ++analysisSequence;
  const normalizedCase = { ...caseData, assessmentDate: resolveAssessmentDate() };
  structuredCase = normalizedCase;
  const fingerprint = analysisFingerprint(normalizedCase);
  if (analysisCache.has(fingerprint)) {
    renderResult(analysisCache.get(fingerprint));
    showStep(3);
    return;
  }

  setBusy(form, true);
  renderAnalysisLoading();
  showStep(3);
  let baselineResponse = null;
  try {
    baselineResponse = await request('/api/enforcement/analyze', { caseData: normalizedCase, baselineOnly: true }, { timeoutMs: 10000 });
    if (generation !== analysisSequence) return;
    if (!baselineResponse.legalBaseline) throw new Error('법령 기준 응답이 비어 있습니다. 다시 시도해 주세요.');
    if (baselineResponse.legalBaseline.status !== 'AVAILABLE') {
      // The server never asks the AI without a verified legal baseline, so waiting up
      // to 28 s for the full request only delays the "what to do next" card.
      renderResult({ ...baselineResponse, analysisPending: false });
      return;
    }
    renderResult({ ...baselineResponse, analysisPending: true });
    const response = await request('/api/enforcement/analyze', { caseData: normalizedCase }, { timeoutMs: 28000 });
    if (generation !== analysisSequence) return;
    if (!response.legalBaseline) throw new Error('분석 응답이 비어 있습니다. 다시 시도해 주세요.');
    // Do not cache transient provider failures, so another attempt really retries.
    const validForecast = response.prediction?.confidence?.level !== 'INSUFFICIENT'
      && (response.prediction?.monetaryPrediction || response.prediction?.primaryDisposition);
    if (validForecast && response.prediction.status !== 'UNAVAILABLE') analysisCache.set(fingerprint, response);
    renderResult(response);
    // Older servers only set UNAVAILABLE on an AI outage. A source refusal
    // or a completed search without matches is not a transient model failure.
    const { failureCategory, retryable, status } = response.prediction || {};
    const legacyOutage = retryable == null && !failureCategory && (!status || status === 'UNAVAILABLE');
    if (!validForecast && response.legalBaseline.status === 'AVAILABLE'
      && (retryable === true || legacyOutage)) addAnalysisRetry(legacyOutage);
  } catch (error) {
    if (generation !== analysisSequence) return;
    if (baselineResponse) {
      renderResult({
        ...baselineResponse,
        analysisPending: false,
        prediction: { ...(baselineResponse.prediction || {}), failureCategory: /시간/.test(error.message) ? 'timeout' : 'network_error', retryable: true, status: 'UNAVAILABLE' },
      });
      addAnalysisRetry();
    } else {
      renderConfirmation(structuredCase);
      setError(errorTarget || $('#confirm-error'), error.message);
      showStep(2);
    }
  } finally {
    setBusy(form, false);
  }
}

function addAnalysisRetry(legacyOutage = false) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'secondary-button analysis-retry';
  button.textContent = legacyOutage ? 'AI 예상 다시 확인' : '자료 다시 확인';
  button.addEventListener('click', () => { button.disabled = true; analyzeCase(structuredCase); }, { once: true });
  ($('#result-root .baseline') || $('#result-root')).append(button);
}

$('#case-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  setError($('#input-error'));
  setBusy(form, true);
  setLoading(true, '사례에서 핵심 사실을 찾고 있어요.', '체류자격, 상황과 기간을 정리합니다.');

  try {
    const text = $('#case-text').value.trim();
    if (!text) throw new Error('사례 설명을 입력해 주세요.');
    const parsed=intake.read(text,resolveAssessmentDate());
    if(parsed.block)throw new Error(parsed.block);
    const assessmentDate = resolveAssessmentDate();
    setError($('#confirm-error'));
    const unchanged = structuredCase && sessionNarrative === text && structuredCase.assessmentDate === assessmentDate;
    if (unchanged) {
      $('#case-text').value = '';
      updateCount();
      renderConfirmation(structuredCase);
      showStep(2);
      return;
    }
    const response = await request('/api/enforcement/extract', {
      text: extractionText(text),
      assessmentDate,
    }, { timeoutMs: 15000 });
    if (!response.case) throw new Error('입력한 내용을 다시 확인해 주세요.');
    $('#accuracy-card').open = false;
    $('#case-details').open = false;
    sessionNarrative = text;
    sessionLocale = detectLocale(text);
    skippedClarifications.clear();
    analysisCache.clear();
    structuredCase = response.case;
    // Keep the same route while the API and static assets roll out separately.
    const submission = parsed.registrationImageSubmission;
    if (submission) structuredCase.registrationImageSubmission = submission;
    startAccuracySession(text, structuredCase);
    const codes=structuredCase.violationCandidates||[];
    originalMixed=codes.length>1 && codes.includes('OVERSTAY_ART25');
    needsStayCheck=parsed.visaOnly && codes.includes('OVERSTAY_ART25');
    needsWorkCheck=!codes.length && structuredCase.activity && structuredCase.authorizationObtained==null &&
      /알바|일했|근무했|일함|아르바이트/.test(parsed.text) && !/사업장|근무처|옮|이직/.test(parsed.text);
    if(originalMixed){
      delete structuredCase.durationDays;
      delete structuredCase.violationStartDate;
      delete structuredCase.violationEndDate;
    }
    $('#case-text').value = '';
    updateCount();
    renderConfirmation(structuredCase);
    setLoading(false);
    showStep(2);
  } catch (error) {
    setError($('#input-error'), error.message);
  } finally {
    setBusy(form, false);
    setLoading(false);
  }
});

$('#confirm-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  setError($('#confirm-error'));
  const pending = clarificationFor(structuredCase);
  if (pending) {
    setError($('#confirm-error'), '위 질문에 답하거나 잘 모르겠어요를 선택해 주세요.');
    $('#clarification-card').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  try {
    await analyzeCase(structuredCase, { form, errorTarget: $('#confirm-error') });
  } catch {
    // analyzeCase already surfaces the user-facing error in this step.
  }
});

function restoreNarrativeForEditing() {
  const textarea = $('#case-text');
  if (textarea && !textarea.value && sessionNarrative) {
    textarea.value = sessionNarrative;
    updateCount();
  }
}

$$('[data-back]').forEach((button) => button.addEventListener('click', () => {
  analysisSequence++;
  const target = Number(button.dataset.back);
  if (target === 1) restoreNarrativeForEditing();
  if (target === 2 && structuredCase) renderConfirmation(structuredCase);
  showStep(target);
}));

$$('[data-step-nav]').forEach((button) => button.addEventListener('click', () => {
  const target = Number(button.dataset.stepNav);
  if (target >= currentStep) return;
  analysisSequence++;
  if (target === 1) restoreNarrativeForEditing();
  if (target === 2 && structuredCase) renderConfirmation(structuredCase);
  showStep(target);
}));

$$('[data-example]').forEach((button) => button.addEventListener('click', () => {
  const textarea = $('#case-text');
  textarea.value = button.dataset.example || '';
  $$('[data-example]').forEach((item) => item.setAttribute('aria-pressed', String(item === button)));
  textarea.focus();
  updateCount();
}));

function updateCount() {
  const textarea = $('#case-text');
  const count = $('#case-count');
  if (!textarea || !count) return;
  count.textContent = `${textarea.value.length} / 3000`;
  const hint=$('#intake-hint');
  const input=intake.read(textarea.value,$('#assessment-date').value);
  $('#employer-guide').hidden=!input.employer;
  const cues=[];
  if(input.text){
    const status=input.text.match(/(?:^|[^a-z0-9])([A-HM]-?\d{1,2}(?:-\d{1,2})?)(?!\d)/i);
    if(status)cues.push(normalizeStatus(status[1]));
    if(input.registrationImageSubmission) cues.push('등록증 관련 사진 수정·제출');
    if(/체류기간|만료|초과체류/.test(input.text))cues.push('체류기간 확인');
    if(/알바|근무|일했|취업/.test(input.text))cues.push('취업 관련');
    if(!input.expiry && !/\d{4}\s*(?:년|[./-])|개월|달|년/.test(input.text)){
      const days=intake.duration(input.text);
      if(days && cues.length && !(/체류기간|만료|초과체류/.test(input.text) && /알바|근무|일했|취업/.test(input.text)))cues.push('입력한 기간 '+days+'일');
    }
    if(input.expiry)cues.push('만료 다음 날부터 '+input.expiry.start+' ~ '+input.expiry.end);
  }
  hint.textContent=input.block || (cues.length?'확인할 내용 · '+cues.join(' · '):'');
  hint.hidden=!hint.textContent;
  setError($('#input-error'));
}

$('#case-text').addEventListener('input', () => {
  $$('[data-example]').forEach((button) => button.setAttribute('aria-pressed', 'false'));
  updateCount();
});
$('#assessment-date').addEventListener('change',updateCount);
$('#assessment-date-today').addEventListener('click', () => { setAssessmentDateToday({ force: true }); updateCount(); });

$('#restart').addEventListener('click', () => {
  analysisSequence++;
  analysisCache.clear();
  structuredCase = null;
  sessionNarrative = '';
  sessionLocale = 'ko-KR';
  skippedClarifications.clear();
  deferredAccuracy.clear();
  manualAccuracy.clear();
  $('#accuracy-questions').replaceChildren();
  $('#confirmation-notes').replaceChildren();
  $('#review-hint').textContent = '';
  $('#clarification-answers').replaceChildren();
  $('#case-form').reset();
  $('#confirm-form').reset();
  $('#result-root').innerHTML = '';
  $('#confirmation-summary').textContent = '';
  $('#confirmed-facts').innerHTML = '';
  $$('[data-example]').forEach((button) => button.setAttribute('aria-pressed', 'false'));
  setError($('#input-error'));
  setError($('#confirm-error'));
  setAssessmentDateToday({ force: true });
  updateCount();
  showStep(1);
  $('#case-text').focus();
});

setAssessmentDateToday();
updateCount();
showStep(1, { scroll: false });
