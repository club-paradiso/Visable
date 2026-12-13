/* ============================================================================
 * Waymaker — Waymaker 리걸 리서치 / Waymaker Legal Research
 * ----------------------------------------------------------------------------
 * A source-CHECKING layer inside Waymaker. Lets users look up immigration-
 * related statutes (법령) and court precedents (판례) from the official Open Law
 * API (law.go.kr) via the backend proxy, so they can verify the official text
 * themselves. It is NOT legal advice and never claims eligibility.
 *
 * Safety contract:
 *  - All upstream/user text is HTML-escaped before it touches the DOM. Upstream
 *    precedent/law fields are NEVER injected as raw HTML (no innerHTML of remote
 *    content; only of strings this module built from escaped parts).
 *  - Official-source links are validated to be http(s) law.go.kr URLs only,
 *    opened with rel="noopener noreferrer".
 *  - The backend never returns the LAW_API_OC credential; this module never
 *    sees or stores it. A missing credential renders a friendly config state.
 *  - Precedent list cards intentionally render metadata only; each card points
 *    to the official text with "원문 확인 필요 / Check official text". Bounded
 *    body fields are available only through the separate backend detail path.
 *
 * The pure builders (escapeHtml, safeSourceUrl, buildLawCardHtml,
 * buildPrecedentCardHtml, buildResultsHtml, classifyResponse) are exposed on
 * globalThis.ParadisoLegalSearch BEFORE the DOM wiring guard, so they unit-test
 * in plain Node (no jsdom) exactly like the other Visable standalone modules.
 * ========================================================================== */
(function () {
  'use strict';

  // Resolved by assets/js/backend-origin.js — see unified-search.js.
  var DEFAULT_API_BASE = (typeof window !== 'undefined' && window.VisableBackend && window.VisableBackend.productionOrigin)
    || 'https://web-production-14f9a.up.railway.app';
  var MAX_QUERY = 150;

  /* ----------------------------------------------------------- language --- */
  let displayLocale = '';
  function lssLocale() {
    if (displayLocale) return displayLocale;
    if (typeof document !== 'undefined' && document.documentElement.lang) return document.documentElement.lang;
    return (typeof currentLanguage !== 'undefined' && currentLanguage) || 'ko';
  }
  // The service returns Korean evidence, with English explanations where available.
  // Keep the display language of navigation independent from the source language.
  function lssLang() { return lssLocale() === 'ko' ? 'ko' : 'en'; }

  function ui(key, ko, en) {
    const local = typeof window !== 'undefined' && window.VisableLegalCopy;
    return (local && local(lssLocale(), key)) || (lssLang() === 'ko' ? ko : en);
  }

  /* ------------------------------------------------ strings (KO + EN) ------ */
  var STR_KO = {
    title: 'Waymaker 리걸 리서치',
    subtitle: '공식 법령·판례·출입국 자료를 바탕으로 쟁점을 정리합니다.',
    refChip: '참고용',
    toggleOpen: 'Waymaker 리걸 리서치 열기',
    toggleClose: '접기',
    disclaimer: 'Waymaker 리걸 리서치는 검색된 공식 법령·판례·출입국 자료를 바탕으로 쟁점을 정리하는 참고용 도구입니다. 변호사·행정사의 법률 자문을 대체하지 않으며, 실제 허가 여부와 최종 판단은 관계 기관의 심사에 따릅니다.',
    tabLaws: '법령',
    tabPrec: '판례',
    inputPlaceholder: '검색어 입력',
    inputAria: '법령·판례 검색어',
    searchBtn: '검색',
    chipsLabel: '빠른 검색',
    viewSource: '공식 원문 보기',
    checkOfficial: '원문 확인 필요',
    promulgated: '공포',
    effective: '시행',
    untitled: '(제목 없음)',
    idleTitle: '확인하고 싶은 법령이나 판례를 검색해 보세요',
    idleBody: '예: 출입국관리법, 체류자격 변경, 강제퇴거. 아래 빠른 검색을 눌러도 됩니다.',
    loadingLaws: '법령 검색 중입니다',
    loadingPrec: '판례 검색 중입니다',
    errorTitle: '검색에 실패했습니다',
    errorBody: '잠시 후 다시 시도하거나, 하이코리아·1345 또는 공식 자료에서 확인하세요.',
    /* UX-07 `Legal / Failure States` (node 438:37). Seven distinct failure
       states, each with at least one next action the reader can actually take.
       The states are kept apart because the recovery differs: a timeout is
       retryable, an unconfigured credential is not, and "no result" is not a
       failure at all. */
    stNotConfiguredTitle: '법령 API 미설정',
    stNotConfiguredBody: '법령 원문 연결이 아직 준비 중이에요. 매뉴얼 근거로 먼저 정리해 드릴게요.',
    stNotConfiguredCta: '매뉴얼 근거만 보기',
    stTimeoutTitle: '법령 API 응답 지연',
    stTimeoutBody: '법령 검색이 오래 걸리고 있어요. 기본 리서치로 바꾸면 더 빨리 볼 수 있어요.',
    stTimeoutCta: '기본 리서치로 전환',
    stNoResultTitle: '법령 검색 결과 없음',
    stNoResultBody: '이 질문에 딱 맞는 조문을 찾지 못했어요. 표현을 바꾸면 찾을 수 있어요.',
    stNoResultCta: '질문 다시 쓰기',
    stNoPrecedentTitle: '판례 없음',
    stNoPrecedentBody: '비슷한 판례를 찾지 못했어요. 법령과 매뉴얼 근거로 정리했어요.',
    stNoPrecedentCta: '법령 근거 보기',
    stAiFailedTitle: 'AI 요약 실패',
    stAiFailedBody: '요약을 만들지 못했어요. 찾은 근거는 그대로 확인할 수 있어요.',
    stAiFailedCta: '근거 목록 보기',
    stCitationFailedTitle: '인용 검증 실패',
    stCitationFailedBody: '인용한 문장을 원문에서 확인하지 못했어요. 원문을 직접 확인해 주세요.',
    stCitationFailedCta: '원문 열기',
    stNoDirectManualTitle: '매뉴얼 직접 근거 없음',
    stNoDirectManualBody: '매뉴얼에서 직접 근거를 찾지 못했어요. 관할 관서 확인이 필요해요.',
    stNoDirectManualCta: '1345 안내 보기',
    official1345Title: '관할 관서에서 확인해 주세요',
    official1345Body: '외국인종합안내센터 1345 (평일 09:00–18:00, 다국어 상담) 또는 하이코리아(hikorea.go.kr)에서 확인할 수 있어요. 개별 사정에 따라 판단이 달라질 수 있어 여기서는 결론을 드리지 않아요.',
    precNote: '판례는 개별 사건 판단이며 결과를 보장하지 않습니다. 자세한 내용은 공식 원문을 확인하세요.',
    tabResearch: '리걸 리서치',
    researchDepthLabel: '리서치 깊이',
    depthFast: '빠른 확인',
    depthBasic: '기본 리서치',
    depthPro: '심층 리서치',
    depthFastDesc: '빠른 확인: 핵심 경로와 근거 후보를 짧게 확인합니다.',
    depthBasicDesc: '기본 리서치: 공식자료 기반으로 쟁점과 다음 확인사항을 정리합니다.',
    depthProDesc: '심층 리서치: 법령·판례·실무자료를 함께 검토해 리서치 메모 형태로 정리합니다.',
    researchPlaceholder: '상황이나 질문을 적어주세요 (예: 강제퇴거명령과 출국명령의 차이와 다툴 쟁점)',
    researchInputAria: '리서치 질문',
    researchRun: '분석 시작하기',
    researchIdleTitle: '상황을 적으면 쟁점과 확인할 근거를 정리해 드립니다',
    researchIdleBody: '깊이를 고르고 질문을 입력하세요. 질문에 따라 깊이를 자동으로 제안합니다.',
    researchLoading: '리서치 준비 중입니다',
    autoSuggested: '질문에 맞춰 자동 선택됨',
    secIssues: '쟁점',
    secLawTerms: '법령 검색어',
    secPrecTerms: '판례 검색어',
    secLaws: '관련 법령·자료',
    secPrecedents: '관련 판례',
    secApply: '적용 가능성',
    secRisks: '위험 신호',
    secMissing: '부족한 사실관계',
    secNext: '다음 확인사항',
    secSources: '출처',
    secLimits: '한계',
    applyNote: '아래 근거를 본인 사실관계에 직접 대입해 확인하세요. 이 정리는 결론이 아닙니다.',
    proSteps: ['쟁점 추출 중', '법령 검색 중', '판례 검색 중', '공식자료 대조 중', '리서치 메모 작성 중'],
    progTitle: '리서치 중이에요',
    progSub: '아래 순서로 확인해요.',
    progStep1: '쟁점 파악',
    progStep2: '매뉴얼 확인',
    progStep3: '법령 검색',
    progStep4: '판례 검색',
    progStep5: '인용 검증',
    progStep6: '리서치 메모 생성',
    progPlanned: '예정',
    progSkipped: '건너뜀',
    progSkippedWhy: '‘판례 포함’이 꺼져 있어 이 단계는 건너뛰어요. 켜면 다시 확인해요.',
    progElapsed: '경과 %s초',
    progCitationNote: '인용은 마지막 단계에서 한 번에 검증해요.',
    progNoLiveDetail: '단계별 결과는 완료 후에 함께 보여드려요.',
    progRunning: '확인 중',
    progWaiting: '대기 중',
    progUnavailable: '조회 불가',
    progFailed: '실패',
    progFound: '%s건 찾음',
    progFoundNone: '해당 없음',
    synthToggle: 'AI 리서치 요약 사용',
    badgeStandard: '기본 리서치 결과',
    badgeAI: 'AI 리서치 요약',
    badgeFailed: 'AI 요약 검증 실패: 기본 결과 표시',
    synthMemoTitle: '리서치 메모',
    synthSummary: '요약',
    synthRules: '확인된 법령·자료',
    synthAnalysis: '사실관계에 비추어 볼 때의 검토 포인트',
    synthNextQ: '다음 질문',
    synthNextDocs: '다음 서류',
    synthBasis: '근거',
    // positioning + professional UX
    positioning: '공식 법령·판례·출입국 자료를 바탕으로 쟁점을 정리하는 리서치 도구입니다. 법률 자문이나 합격·승소 예측이 아닙니다.',
    examplesLabel: '예시 질문',
    optPrecedents: '판례도 함께 검색',
    optShowOriginal: '공식 원문 함께 보기',
    // source-language delivery
    srcKoBadge: '한국어 원문',
    srcShowOriginal: '원문 보기',
    srcHideOriginal: '원문 접기',
    officialKoNotice: '',
    translatedSummaryNotice: '',
    // richer answer sections
    secIssueMap: '주요 쟁점',
    secApplyPoints: '적용 포인트',
    secDocsToCheck: '확인할 서류',
    whyItMattersLabel: '왜 중요한가',
    basicSteps: ['쟁점 정리 중', '법령·자료 검색 중', '확인사항 정리 중'],
    handoffToResearch: '법령·판례 기준으로 더 분석하기',
    // UX-07 Legal / Entry (434:5) — depth time estimates + status context chip
    etaLabel: '예상 소요',
    depthFastEta: '약 30초',
    depthBasicEta: '약 2분',
    depthProEta: '약 5분',
    etaNote: '예상 시간이며 질문과 서버 상태에 따라 달라져요.',
    visaContextLabel: '현재 체류자격',
    visaContextClear: '체류자격 맥락 지우기',
    // UX-07 Legal / Result (436:8)
    resultQuestionLabel: '질문',
    secFactsGroup: '확인된 사실과 부족한 사실',
    secEstablished: '확인된 사실',
    secNeedsCheck: '더 확인이 필요한 사실',
    precedentAnalogyNote: '이 판례는 사안이 완전히 같지 않아요. 직접 근거가 아니라 비교·유추 자료로만 참고해 주세요.',
    basisTallyTitle: '근거 및 한계',
    basisTallyManual: '매뉴얼·공식자료 직접 근거 %s건',
    basisTallyLaw: '법령 보충 근거 %s건',
    basisTallyPrecedent: '판례 비교·유추 %s건',
    basisTallyNone: '이번 정리에는 붙은 출처가 없어요. 아래 검색어로 공식 원문을 직접 확인해 주세요.',
    copyQuestions: '질문 복사하기',
    copyQuestionsDone: '복사했어요',
    copyQuestionsFail: '복사하지 못했어요'
  };
  var STR_EN = {
    title: 'Waymaker Legal Research',
    subtitle: 'A research tool that organizes immigration issues based on official statutes, precedents, and immigration materials.',
    refChip: 'Reference',
    toggleOpen: 'Open Waymaker Legal Research',
    toggleClose: 'Collapse',
    disclaimer: 'Waymaker Legal Research is a reference tool that organizes issues based on retrieved official statutes, precedents, and immigration materials. It does not replace advice from a qualified professional, and final decisions are made by the competent authorities.',
    tabLaws: 'Laws',
    tabPrec: 'Precedents',
    inputPlaceholder: 'Enter a search term',
    inputAria: 'Legal source search term',
    searchBtn: 'Search',
    chipsLabel: 'Quick search',
    viewSource: 'View official source',
    checkOfficial: 'Check official text',
    promulgated: 'Promulgated',
    effective: 'Effective',
    untitled: '(untitled)',
    idleTitle: 'Search for a statute or precedent you want to check',
    idleBody: 'e.g. Immigration Act, status change, deportation. You can also tap a quick search below.',
    loadingLaws: 'Searching legal sources',
    loadingPrec: 'Searching precedents',
    errorTitle: 'Search failed',
    errorBody: 'Please try again shortly, or check with HiKorea / 1345 or the official source.',
    stNotConfiguredTitle: 'Legal API not configured',
    stNotConfiguredBody: 'The statute-text connection is not ready yet. We will start from manual-based sources.',
    stNotConfiguredCta: 'Show manual sources only',
    stTimeoutTitle: 'Legal API is slow to respond',
    stTimeoutBody: 'The legal search is taking a while. Switching to standard research will be faster.',
    stTimeoutCta: 'Switch to standard research',
    stNoResultTitle: 'No matching statute found',
    stNoResultBody: 'We could not find a provision that matches this question. Rewording may help.',
    stNoResultCta: 'Reword the question',
    stNoPrecedentTitle: 'No precedent found',
    stNoPrecedentBody: 'We could not find a similar precedent. The summary uses statute and manual sources.',
    stNoPrecedentCta: 'See statute sources',
    stAiFailedTitle: 'AI summary failed',
    stAiFailedBody: 'The summary could not be generated. The sources we found are still available.',
    stAiFailedCta: 'See the source list',
    stCitationFailedTitle: 'Citation not verified',
    stCitationFailedBody: 'We could not confirm the quoted sentence against the original text. Please check it directly.',
    stCitationFailedCta: 'Open the original text',
    stNoDirectManualTitle: 'No direct manual source',
    stNoDirectManualBody: 'We could not find direct manual authority. Confirmation with the competent office is needed.',
    stNoDirectManualCta: 'See 1345 guidance',
    official1345Title: 'Please confirm with the competent office',
    official1345Body: 'Call the Immigration Contact Center at 1345 (weekdays 09:00-18:00, multilingual) or check HiKorea (hikorea.go.kr). The outcome can differ case by case, so no conclusion is given here.',
    precNote: 'Precedents are individual case decisions and do not guarantee any outcome. See the official text for details.',
    tabResearch: 'Legal Research',
    researchDepthLabel: 'Research depth',
    depthFast: 'Quick check',
    depthBasic: 'Standard research',
    depthPro: 'Deep research',
    depthFastDesc: 'Quick check: Quickly identifies key routes and source candidates.',
    depthBasicDesc: 'Standard research: Organizes issues and next checks based on official materials.',
    depthProDesc: 'Deep research: Reviews laws, precedents, and practice materials in a research memo format.',
    researchPlaceholder: 'Describe your situation or question (e.g. difference between a deportation order and a departure order and how to challenge each)',
    researchInputAria: 'Research question',
    researchRun: 'Start analysis',
    researchIdleTitle: 'Describe your situation and we will organize the issues and sources to check',
    researchIdleBody: 'Choose a depth and enter your question. Depth is auto-suggested based on the question.',
    researchLoading: 'Preparing research',
    autoSuggested: 'Auto-selected for this question',
    secIssues: 'Issues',
    secLawTerms: 'Law search terms',
    secPrecTerms: 'Precedent search terms',
    secLaws: 'Relevant laws & materials',
    secPrecedents: 'Relevant precedents',
    secApply: 'Possible application',
    secRisks: 'Risk flags',
    secMissing: 'Missing facts',
    secNext: 'Next checks',
    secSources: 'Sources',
    secLimits: 'Limitations',
    applyNote: 'Apply the sources below to your own facts and verify. This is not a conclusion.',
    proSteps: ['Spotting issues', 'Searching laws', 'Searching precedents', 'Cross-checking official materials', 'Drafting research memo'],
    progTitle: 'Researching',
    progSub: 'We check these in order.',
    progStep1: 'Identify the issues',
    progStep2: 'Check the manuals',
    progStep3: 'Search statutes',
    progStep4: 'Search precedents',
    progStep5: 'Verify citations',
    progStep6: 'Draft the research memo',
    progPlanned: 'Planned',
    progSkipped: 'Skipped',
    progSkippedWhy: '"Include precedents" is off, so this step is skipped. Turn it on to include it.',
    progElapsed: '%ss elapsed',
    progCitationNote: 'Citations are verified once, at the final step.',
    progNoLiveDetail: 'Per-step results are shown together once the run finishes.',
    progRunning: 'Checking',
    progWaiting: 'Waiting',
    progUnavailable: 'Unavailable',
    progFailed: 'Failed',
    progFound: '%s found',
    progFoundNone: 'none',
    synthToggle: 'Use AI research synthesis',
    badgeStandard: 'Standard research result',
    badgeAI: 'AI research synthesis',
    badgeFailed: 'AI synthesis validation failed: showing standard result',
    synthMemoTitle: 'Research memo',
    synthSummary: 'Summary',
    synthRules: 'Confirmed statutes and materials',
    synthAnalysis: 'Application points based on the facts provided',
    synthNextQ: 'Next questions',
    synthNextDocs: 'Next documents',
    synthBasis: 'basis',
    // positioning + professional UX
    positioning: 'A research tool that organizes immigration issues based on official statutes, precedents, and immigration materials. It is not legal advice or a prediction of approval or lawsuit outcomes.',
    examplesLabel: 'Example questions',
    optPrecedents: 'Search precedents too',
    optShowOriginal: 'Show official source text',
    // source-language delivery
    srcKoBadge: 'Korean source',
    srcShowOriginal: 'Show original Korean',
    srcHideOriginal: 'Hide original',
    officialKoNotice: 'Official source text may be in Korean.',
    translatedSummaryNotice: 'This summary is generated by Waymaker and is unofficial. Official source text may be in Korean — see the sources below.',
    // richer answer sections
    secIssueMap: 'Key issues',
    secApplyPoints: 'Application points',
    secDocsToCheck: 'Documents to check',
    whyItMattersLabel: 'Why it matters',
    basicSteps: ['Organizing issues', 'Searching laws & materials', 'Compiling checks'],
    handoffToResearch: 'Analyze with legal sources',
    // UX-07 Legal / Entry (434:5) — depth time estimates + status context chip
    etaLabel: 'Est. time',
    depthFastEta: 'about 30 sec',
    depthBasicEta: 'about 2 min',
    depthProEta: 'about 5 min',
    etaNote: 'An estimate — the actual wait varies with the question and server load.',
    visaContextLabel: 'Current status',
    visaContextClear: 'Clear status context',
    // UX-07 Legal / Result (436:8)
    resultQuestionLabel: 'Question',
    secFactsGroup: 'What is established and what is missing',
    secEstablished: 'Established facts',
    secNeedsCheck: 'Facts that still need checking',
    precedentAnalogyNote: 'This precedent is not an identical case. Treat it as comparison or analogy material, not as direct authority.',
    basisTallyTitle: 'Basis and limits',
    basisTallyManual: '%s direct manual / official source(s)',
    basisTallyLaw: '%s supporting statute source(s)',
    basisTallyPrecedent: '%s precedent(s) by comparison / analogy',
    basisTallyNone: 'No sources were attached to this result. Use the search terms below to check the official text directly.',
    copyQuestions: 'Copy questions',
    copyQuestionsDone: 'Copied',
    copyQuestionsFail: 'Could not copy'
  };
  var STR_PACKS = { ko: STR_KO, en: STR_EN };
  function S(k, lang) {
    if (typeof window !== 'undefined' && window.VisableLegalCopy && (!lang || lssLang() === lang)) {
      const label = window.VisableLegalCopy(lssLocale(), k);
      if (label) return label;
    }
    var p = STR_PACKS[lang || lssLang()] || STR_KO;
    return (p[k] != null) ? p[k] : STR_KO[k];
  }

  /* ------------------------------------------------------- quick chips ---- */
  // label = Korean legal term shown in KO mode (and the search query sent to the
  // Korean law DB); labelEn = English gloss shown in EN mode; query = the term
  // actually searched (Korean — the law DB is Korean-only).
  var CHIPS = [
    { label: '출입국관리법', labelEn: 'Immigration Act', query: '출입국관리법' },
    { label: '체류자격 변경', labelEn: 'Status change', query: '체류자격 변경' },
    { label: '체류기간 연장', labelEn: 'Stay extension', query: '체류기간 연장' },
    { label: '재외동포 F-4', labelEn: 'Overseas Korean (F-4)', query: '재외동포' },
    { label: '결혼이민 F-6', labelEn: 'Marriage migrant (F-6)', query: '결혼이민' },
    { label: '유학생 D-2', labelEn: 'Student (D-2)', query: '유학' },
    { label: '난민 G-1', labelEn: 'Refugee (G-1)', query: '난민법' },
    { label: '강제퇴거', labelEn: 'Deportation', query: '강제퇴거' },
    { label: '사증발급', labelEn: 'Visa issuance', query: '사증' },
    { label: '귀화', labelEn: 'Naturalization', query: '귀화' }
  ];
  function chipLabel(c, lang) { return (lang || lssLang()) === 'en' ? c.labelEn : c.label; }

  /* ------------------------------------------------ research examples ------ */
  // Realistic, non-expert starting questions (foreign residents, students,
  // marriage migrants, refugee applicants). `depth` is only a UI suggestion; the
  // backend still auto-selects authoritatively.
  var RESEARCH_EXAMPLES = [
    { ko: 'F-6 결혼이민 체류자격 변경에서 소득요건과 혼인의 진정성은 어떻게 보나요?',
      en: 'For an F-6 marriage-migrant status change, how are the income requirement and genuineness of marriage assessed?', depth: 'basic' },
    { ko: '유학생인데 졸업 후 D-2에서 E-7으로 바꾸려면 무엇을 확인해야 하나요?',
      en: 'I am a student — what should I check to change from D-2 to E-7 after graduation?', depth: 'basic' },
    { ko: '강제퇴거명령과 출국명령의 차이와 다툴 수 있는 쟁점은 무엇인가요?',
      en: 'What is the difference between a deportation order and a departure order, and what issues can be challenged?', depth: 'pro' },
    { ko: '난민 불인정 결정에 대한 이의신청과 행정소송 절차는 어떻게 되나요?',
      en: 'What are the objection and administrative-litigation procedures against a refugee non-recognition decision?', depth: 'pro' },
    { ko: '귀화 신청에서 품행 단정 요건은 어떻게 판단되나요?',
      en: 'How is the "good conduct" requirement assessed in a naturalization application?', depth: 'pro' }
  ];
  function exampleText(e, lang) { return (lang || lssLang()) === 'en' ? e.en : e.ko; }

  /* --------------------------------------------------- pure helpers ------- */
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  // Only allow official law.go.kr http(s) links to become anchors. Anything else
  // (javascript:, data:, other hosts, empty) returns '' → rendered as a plain
  // "check official text" hint instead of a link.
  function safeSourceUrl(url) {
    var u = String(url == null ? '' : url).trim();
    if (!u || /[\u0000-\u001F\u007F]/.test(u) || /^\/\//.test(u)) return '';
    // A source carries a public identifier, never a law-service credential.
    try {
      const dest = new URL(u, 'https://www.law.go.kr');
      if (dest.port || [...dest.searchParams.keys()].some(key => /^(oc|key|api_?key|servicekey|token)$/i.test(key))) return '';
    } catch (_) { return ''; }
    var decodedPath;
    if (u.charAt(0) === '/') {
      var relPath = u.split('?')[0].split('#')[0];
      try { decodedPath = decodeURIComponent(relPath); } catch (_) { return ''; }
      if (decodedPath !== '/DRF/lawService.do' || decodedPath.split('/').indexOf('..') !== -1) return '';
      return 'https://www.law.go.kr' + u;
    }
    if (!/^https?:\/\//i.test(u)) return '';
    var parsed;
    try { parsed = new URL(u); } catch (_) { return ''; }
    var host = String(parsed.hostname || '').toLowerCase().replace(/\.$/, '');
    if (!(host === 'law.go.kr' || /\.law\.go\.kr$/.test(host))) return '';
    if (parsed.username || parsed.password) return '';
    var rawPath = u.replace(/^https?:\/\/[^/]+/i, '').split('?')[0].split('#')[0];
    try { decodedPath = decodeURIComponent(rawPath || parsed.pathname || ''); } catch (_) { return ''; }
    if (decodedPath.split('/').indexOf('..') !== -1) return '';
    return u;
  }
  function sourceDate(value) {
    // Retain the recorded day, including late or historical dates. No UTC conversion.
    return String(value || '').replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
  }
  function metaLine(parts) {
    return parts.filter(function (p) { return p != null && String(p).trim() !== ''; })
      .map(escapeHtml).join(' · ');
  }
  function sourceLinkHtml(url, lang) {
    var safe = safeSourceUrl(url).replace(/^http:\/\//i, 'https://');
    if (!safe) return '<span class="lss-needsrc">' + escapeHtml(S('checkOfficial', lang)) + '</span>';
    return '<a class="lss-src" href="' + escapeHtml(safe) + '" target="_blank" rel="noopener noreferrer">'
      + escapeHtml(S('viewSource', lang)) + ' ↗</a>';
  }

  // When true, the original Korean source snippet is shown expanded in a non-KO
  // UI (set by the "공식 원문 함께 보기 / Show official source text" option). Default
  // collapsed so non-KO users are never shown raw Korean legal text unasked, but
  // it is always one click away — never hidden, never machine-translated.
  var optShowOriginalOpen = false;
  function setShowOriginal(on) { optShowOriginalOpen = !!on; }

  // Render a source snippet honestly by UI language. In KO the Korean text is the
  // source language, shown as-is. In a non-KO UI the Korean source text is kept
  // accessible behind a clearly-labelled "Show original Korean" toggle (never
  // presented as an official English/translated version).
  function _snippetHtml(text, lang) {
    if (!text) return '';
    var esc = '<p class="lss-snip" dir="auto" lang="ko">' + escapeHtml(text) + '</p>';
    if ((lang || lssLang()) === 'en') {
      var sum = escapeHtml(S('srcShowOriginal', lang)) + ' · ' + escapeHtml(S('srcKoBadge', lang));
      return '<details class="lss-orig"' + (optShowOriginalOpen ? ' open' : '')
        + '><summary class="lss-orig-sum">' + sum + '</summary>' + esc + '</details>';
    }
    return esc;
  }
  // Korean-source language badge (shown only in a non-KO UI).
  function _langBadgeHtml(lang) {
    return (lang || lssLang()) === 'en'
      ? '<span class="lss-langbadge">' + escapeHtml(S('srcKoBadge', lang)) + '</span>' : '';
  }
  // Per-card honest notice that the official text is Korean (backend-provided in a
  // non-KO UI, with a static fallback). Never shown in KO.
  function _noticeHtml(r, lang) {
    var notice = (r && r.translationNotice) ? r.translationNotice
      : ((lang || lssLang()) === 'en' ? S('officialKoNotice', lang) : '');
    return notice ? '<p class="lss-srcnotice">' + escapeHtml(notice) + '</p>' : '';
  }

  function buildLawCardHtml(r, lang) {
    r = r || {};
    var title = r.title ? escapeHtml(r.title) : escapeHtml(S('untitled', lang));
    var dates = [];
    if (r.promulgationDate) dates.push(S('promulgated', lang) + ' ' + sourceDate(r.promulgationDate));
    if (r.effectiveDate) dates.push(S('effective', lang) + ' ' + sourceDate(r.effectiveDate));
    var sub = metaLine([r.type || r.hierarchyLevel, r.articleNo, r.articleTitle].concat(dates));
    const status = {
      scheduled: ui('scheduled', '시행 예정 · 적용일 확인', 'Not yet in force · check date'),
      repealed: ui('repealed', '폐지 · 과거 자료', 'Repealed · historical text'),
      ambiguous: ui('ambiguous', '적용 법령 확인 필요', 'Confirm which law applies')
    };
    const caution = Object.hasOwn(status,r.lifecycleStatus) ? status[r.lifecycleStatus] : '';
    const related = r.nameMatch === false ? ui('related','연관 법령 · 명칭 확인','Related law · check title') : '';
    var snippet = _snippetHtml(r.snippet, lang);
    var strength = r.strengthLabel ? '<span class="lss-strength">' + escapeHtml(r.strengthLabel) + '</span>' : '';
    return '<article class="lss-card">'
      + '<h4 class="lss-card-title" dir="auto">' + title + '</h4>'
      + (caution ? '<strong class="lss-caution">' + escapeHtml(caution) + '</strong>' : '')
      + (related ? '<p class="lss-card-sub">' + escapeHtml(related) + '</p>' : '')
      + (sub ? '<p class="lss-card-sub">' + sub + '</p>' : '')
      + _noticeHtml(r, lang)
      + snippet
      + '<div class="lss-card-foot">' + strength + _langBadgeHtml(lang) + sourceLinkHtml(r.sourceUrl, lang) + '</div>'
      + '</article>';
  }
  function buildPrecedentCardHtml(r, lang) {
    r = r || {};
    var title = r.title ? escapeHtml(r.title) : escapeHtml(S('untitled', lang));
    var sub = metaLine([r.court, r.caseNumber, sourceDate(r.decisionDate)]);
    var snippet = _snippetHtml(r.summary, lang);
    // Do not follow URLs from response fields. Use only a public serial number
    // and retrieve the separate bounded body on deliberate expansion.
    const id = String(r.id || '');
    if (!r.summary && r.detailAvailable === true && /^[0-9]{1,16}$/.test(id)) {
      snippet = '<details class="lss-case-body" data-lss-detail="' + id + '"><summary>' +
        escapeHtml(ui('holding','판결 요지 확인','Read the holding in Korean')) +
        '</summary><div role="status" data-lss-excerpt></div></details>';
    }
    var strength = r.strengthLabel ? '<span class="lss-strength">' + escapeHtml(r.strengthLabel) + '</span>' : '';
    return '<article class="lss-card lss-card-prec">'
      + '<h4 class="lss-card-title" dir="auto">' + title + '</h4>'
      + (sub ? '<p class="lss-card-sub">' + sub + '</p>' : '')
      + _noticeHtml(r, lang)
      + snippet
      + '<div class="lss-card-foot">'
      + strength
      + _langBadgeHtml(lang)
      + sourceLinkHtml(r.sourceUrl, lang)
      + '<span class="lss-prec-flag">' + escapeHtml(S('checkOfficial', lang)) + '</span>'
      + '</div>'
      + '</article>';
  }

  function stateBlock(icon, title, body, action, stateName) {
    return '<div class="lss-state"'
      + (stateName ? ' data-lss-state="' + escapeHtml(stateName) + '"' : '') + '>'
      + '<div class="lss-state-ic" aria-hidden="true">' + icon + '</div>'
      + '<p class="lss-state-title">' + escapeHtml(title) + '</p>'
      + (body ? '<p class="lss-state-body">' + escapeHtml(body) + '</p>' : '')
      + (action
        ? '<button type="button" class="lss-state-cta" data-lss-recover="'
          + escapeHtml(action.act) + '">' + escapeHtml(action.label) + ' →</button>'
        : '')
      + '</div>';
  }

  /* ------------- UX-07 Legal / Failure States (node 438:37) ---------------- */

  /**
   * The seven failure states, each paired with the one recovery action the
   * design specifies. They are deliberately NOT collapsed into a single
   * "error": the right next step differs per cause. A timeout is worth
   * retrying at a lower depth; an unconfigured credential never is; and
   * "no result" is not a failure at all, only an empty answer.
   */
  var FAILURE_STATES = {
    'not-configured':  { ic: '🔧', k: 'stNotConfigured',  act: 'manual-only' },
    'timeout':         { ic: '⏳', k: 'stTimeout',         act: 'lower-depth' },
    'no-result':       { ic: '📭', k: 'stNoResult',        act: 'reword' },
    'no-precedent':    { ic: '⚖️', k: 'stNoPrecedent',     act: 'show-laws' },
    'ai-failed':       { ic: '📝', k: 'stAiFailed',        act: 'show-sources' },
    'citation-failed': { ic: '🔍', k: 'stCitationFailed',  act: 'open-original' },
    'no-direct-manual':{ ic: '📌', k: 'stNoDirectManual',  act: 'show-1345' }
  };

  function failureStateHtml(state, lang) {
    var spec = FAILURE_STATES[state];
    if (!spec) return '';
    const hint = state === 'not-configured' && typeof window !== 'undefined' && window.VisableLegalCopy;
    const title = S(spec.k + 'Title', lang);
    return stateBlock(spec.ic, hint ? ui('offline', title, title) : title, S(spec.k + 'Body', lang),
      { act: spec.act, label: S(spec.k + 'Cta', lang) }, state) +
      (hint ? '<details class="lss-reason"><summary>' + escapeHtml(S('refChip',lang)) +
        '</summary>' + escapeHtml(title) + '</details>' : '');
  }

  /**
   * Map a backend `reason` / `error_type` onto a failure state.
   *
   * Only reasons the backend actually emits are mapped. Anything else falls
   * through to the generic error state rather than being guessed into a
   * specific one — telling a user their query "found nothing" when the real
   * cause was a 403 would be a lie about our own coverage.
   */
  function failureStateForReason(reason, kind) {
    var r = String(reason || '').toLowerCase();
    if (r === 'not_configured' || r === 'law_api_not_configured') return 'not-configured';
    if (r === 'law_api_timeout' || r === 'timeout') return 'timeout';
    if (r === 'law_api_no_results' || r === 'no_results') {
      return kind === 'precedents' ? 'no-precedent' : 'no-result';
    }
    return '';
  }
  // state: 'idle' | 'loading' | 'empty' | 'error' | 'missing-key' | 'results'
  function buildResultsHtml(state, kind, data, lang) {
    if (state === 'loading') {
      return '<div class="lss-state lss-loading"><div class="lss-spinner" aria-hidden="true"></div>'
        + '<p class="lss-state-title">' + escapeHtml(kind === 'precedents' ? S('loadingPrec', lang) : S('loadingLaws', lang)) + '</p></div>';
    }
    // A named failure state wins: it carries the specific cause and the one
    // recovery action for it.
    if (FAILURE_STATES[state]) return failureStateHtml(state, lang);
    // `missing-key` is the legacy name for `not-configured`; keep it working.
    if (state === 'missing-key') return failureStateHtml('not-configured', lang);
    if (state === 'error') return stateBlock('⚠️', S('errorTitle', lang), S('errorBody', lang), null, 'error');
    if (state === 'idle') return stateBlock('🔎', S('idleTitle', lang), S('idleBody', lang), null, 'idle');
    var list = data || [];
    if (state === 'empty' || !list.length) {
      // Empty is not an error, but it still owes the reader a next step.
      return failureStateHtml(kind === 'precedents' ? 'no-precedent' : 'no-result', lang);
    }
    var cards = list.map(function (r) {
      return kind === 'precedents' ? buildPrecedentCardHtml(r, lang) : buildLawCardHtml(r, lang);
    }).join('');
    var note = kind === 'precedents'
      ? '<p class="lss-results-note">' + escapeHtml(S('precNote', lang)) + '</p>'
      : '';
    return '<div class="lss-results">' + cards + '</div>' + note;
  }

  // Map a backend JSON envelope to a UI state. Pure → unit-testable.
  // `kind` decides whether an empty statute search reads as `no-result` or an
  // empty precedent search reads as `no-precedent` — different states because
  // "no precedent exists" is a normal, informative answer while "no statute
  // matched" usually means the query needs rewording.
  function classifyResponse(json, kind) {
    if (!json || typeof json !== 'object') return { state: 'error', results: [] };
    if (json.ok === true) {
      if (!Array.isArray(json.results)) {
        return { state: 'error', results: [] };
      }
      var results = json.results;
      if (results.length) return { state: 'results', results: results };
      return { state: kind === 'precedents' ? 'no-precedent' : 'no-result', results: [] };
    }
    if (json.error === 'LAW_API_OC is not configured' || json.reason === 'not_configured') {
      return { state: 'not-configured', results: [] };
    }
    var mapped = failureStateForReason(json.reason, kind);
    if (mapped) return { state: mapped, results: [] };
    return { state: 'error', results: [] };
  }

  /* --------------------------------------------------- research (depth) --- */
  var DEPTHS = ['fast', 'basic', 'pro'];
  var DEPTH_KEY = { fast: 'depthFast', basic: 'depthBasic', pro: 'depthPro' };
  var DEPTH_DESC_KEY = { fast: 'depthFastDesc', basic: 'depthBasicDesc', pro: 'depthProDesc' };
  // UX-07 434:19–26 puts a time estimate under each depth. They are estimates,
  // not measurements — the wait depends on the question and on how the upstream
  // law/precedent services respond — so the label says so and `etaNote` repeats
  // it once for the group rather than implying a guarantee per button.
  var DEPTH_ETA_KEY = { fast: 'depthFastEta', basic: 'depthBasicEta', pro: 'depthProEta' };
  // Client-side mirror of the backend auto-selector (UI suggestion only; the
  // backend decides authoritatively). Keep the heuristics in sync.
  var PRO_TRIGGERS = ['판례', '불허', '취소소송', '강제퇴거', '출국명령', '난민', '귀화 불허', '행정심판', '소송', 'appeal', 'precedent', 'refusal', 'denial', 'deportation'];
  function clientAutoDepth(question) {
    var t = String(question == null ? '' : question).trim();
    var low = t.toLowerCase();
    for (var i = 0; i < PRO_TRIGGERS.length; i++) {
      var kw = PRO_TRIGGERS[i];
      if (/^[\x00-\x7F]*$/.test(kw)) { if (low.indexOf(kw) !== -1) return 'pro'; }
      else if (t.indexOf(kw) !== -1) return 'pro';
    }
    var clauses = (t.split('?').length - 1) + (t.split('，').length - 1) + (t.split(',').length - 1);
    if (t.length >= 90 || clauses >= 3) return 'pro';
    if (t.length <= 22) return 'fast';
    return 'basic';
  }
  function buildDepthSelectorHtml(depth, lang) {
    var cur = DEPTHS.indexOf(depth) === -1 ? 'basic' : depth;
    var btns = DEPTHS.map(function (d) {
      var on = d === cur;
      var name = S(DEPTH_KEY[d], lang);
      var eta = S(DEPTH_ETA_KEY[d], lang);
      // The accessible name carries the estimate too, so the two-line visual
      // does not become a one-line announcement that drops the wait.
      var aria = name + ' · ' + S('etaLabel', lang) + ' ' + eta;
      return '<button type="button" class="lss-depth-btn' + (on ? ' lss-depth-on' : '') + '" role="radio"'
        + ' aria-checked="' + (on ? 'true' : 'false') + '" aria-label="' + escapeHtml(aria) + '"'
        + ' data-lss-depth="' + d + '">'
        + '<span class="lss-depth-name">' + escapeHtml(name) + '</span>'
        + '<span class="lss-depth-eta">' + escapeHtml(eta) + '</span>'
        + '</button>';
    }).join('');
    return '<div class="lss-depth">'
      + '<span class="lss-depth-label">' + escapeHtml(S('researchDepthLabel', lang)) + '</span>'
      + '<div class="lss-depth-row" role="radiogroup" aria-label="' + escapeHtml(S('researchDepthLabel', lang)) + '">' + btns + '</div>'
      + '<p class="lss-depth-desc">' + escapeHtml(S(DEPTH_DESC_KEY[cur], lang)) + '</p>'
      + '<p class="lss-depth-eta-note">' + escapeHtml(S('etaNote', lang)) + '</p>'
      + '</div>';
  }

  /* ------------- UX-07 Legal / Entry — status context chip (434:33) --------
   * The design shows "현재 체류자격 D-2" next to the option toggles. The value
   * is never a default: it renders only when a caller actually handed one over
   * (`openResearch({visaCode})` / the `paradiso:legal-research` event / a
   * `visa_code` URL param). An invented status would silently re-aim the whole
   * research question, so no context is shown rather than a guessed one.
   *
   * It is also removable. The code is prepended to the question sent upstream,
   * so a stale chip from an earlier handoff would keep steering later questions
   * with no way to tell — the × is what makes the steering consented to.
   */
  var VISA_CODE_RE = /^[A-Z]{1,2}-\d{1,2}(-\d{1,2})?(-[A-Z])?$/;
  function normalizeVisaContext(code) {
    var c = String(code == null ? '' : code).trim().toUpperCase().replace(/\s+/g, '');
    return VISA_CODE_RE.test(c) ? c : '';
  }
  function buildVisaContextChipHtml(code, lang) {
    var c = normalizeVisaContext(code);
    if (!c) return '';
    return '<span class="lss-ctx-chip" data-lss-ctx-chip>'
      + '<span class="lss-ctx-label">' + escapeHtml(S('visaContextLabel', lang)) + '</span>'
      + '<span class="lss-ctx-code">' + escapeHtml(c) + '</span>'
      + '<button type="button" class="lss-ctx-clear" data-lss-ctx-clear aria-label="'
      + escapeHtml(S('visaContextClear', lang)) + '">×</button>'
      + '</span>';
  }

  function _ul(items) {
    if (!items || !items.length) return '';
    return '<ul class="lss-rlist">' + items.map(function (i) { return '<li>' + escapeHtml(i) + '</li>'; }).join('') + '</ul>';
  }
  function _termChips(terms, kind) {
    if (!terms || !terms.length) return '';
    return '<div class="lss-rterms">' + terms.map(function (t) {
      return '<button type="button" class="lss-rterm" data-lss-rterm-kind="' + escapeHtml(kind) + '" data-lss-rterm="' + escapeHtml(t) + '">' + escapeHtml(t) + ' ↗</button>';
    }).join('') + '</div>';
  }
  function _cards(list, kind, lang) {
    if (!list || !list.length) return '';
    return '<div class="lss-results">' + list.map(function (r) {
      return kind === 'precedents' ? buildPrecedentCardHtml(r, lang) : buildLawCardHtml(r, lang);
    }).join('') + '</div>';
  }
  function _sec(title, inner) {
    if (!inner) return '';
    return '<section class="lss-rsec"><h4 class="lss-rsec-title">' + escapeHtml(title) + '</h4>' + inner + '</section>';
  }

  /* ------------- UX-07 Legal / Result (436:8) building blocks -------------- */

  // Question echo (436:11). Shows what was actually asked, so a result read
  // later — or after the input was edited — cannot be attached to the wrong
  // question.
  function _questionEchoHtml(question, lang) {
    var q = String(question == null ? '' : question).trim();
    if (!q) return '';
    return '<p class="lss-rquestion"><span class="lss-rquestion-label">'
      + escapeHtml(S('resultQuestionLabel', lang)) + '</span> ' + escapeHtml(q) + '</p>';
  }

  // 확인된 사실 / 더 확인이 필요한 사실 side by side (436:16). The pairing is the
  // point: "established" read alone overstates, and the design puts the gap
  // next to it at equal weight. A column with nothing in it still renders its
  // heading and an em dash — an empty "missing" column would otherwise read as
  // "nothing is missing", which is a much stronger claim than "we found none".
  function _factsGridHtml(established, needsCheck, lang) {
    if ((!established || !established.length) && (!needsCheck || !needsCheck.length)) return '';
    function col(titleKey, inner) {
      return '<div class="lss-facts-col"><h5 class="lss-facts-title">' + escapeHtml(S(titleKey, lang)) + '</h5>'
        + (inner || '<p class="lss-facts-empty">—</p>') + '</div>';
    }
    return '<section class="lss-rsec lss-facts">'
      + '<h4 class="lss-rsec-title">' + escapeHtml(S('secFactsGroup', lang)) + '</h4>'
      + '<div class="lss-facts-grid">'
      + col('secEstablished', established) + col('secNeedsCheck', needsCheck)
      + '</div></section>';
  }

  // Numbered issue list (436:28–40). <ol> rather than styled <ul>: the design's
  // numerals are content — they are how the memo refers back to an issue.
  function _numberedList(items, render) {
    if (!items || !items.length) return '';
    return '<ol class="lss-rnum">' + items.map(function (it) {
      return '<li>' + render(it) + '</li>';
    }).join('') + '</ol>';
  }

  // Basis tally (437:71–72): how many sources of each kind actually backed this
  // result. Counted from the payload, never asserted — and the three kinds stay
  // separate because they carry different weight (§3.6): a manual is direct
  // authority, a statute is supporting text, a precedent is analogy only.
  function evidenceTally(result) {
    var r = result || {};
    var manual = 0, law = 0, prec = 0;
    var groups = r.sourceGroups;
    if (Array.isArray(groups) && groups.length) {
      groups.forEach(function (g) {
        var n = ((g && g.cards) || []).length;
        if (!n) return;
        if (g.group === 'manual' || g.group === 'paradiso') manual += n;
        else if (g.group === 'precedent') prec += n;
        else law += n; // law + subordinate
      });
    } else {
      law = (r.laws || []).length;
      prec = (r.precedents || []).length;
      if (Number.isFinite(Number(r.directEvidenceCount))) manual = Number(r.directEvidenceCount) || 0;
    }
    return { manual: manual, law: law, precedent: prec };
  }
  function _basisTallyHtml(result, lang) {
    var t = evidenceTally(result);
    var parts = [];
    if (t.manual > 0) parts.push(S('basisTallyManual', lang).replace('%s', String(t.manual)));
    if (t.law > 0) parts.push(S('basisTallyLaw', lang).replace('%s', String(t.law)));
    if (t.precedent > 0) parts.push(S('basisTallyPrecedent', lang).replace('%s', String(t.precedent)));
    var line = parts.length ? parts.join(' · ') : S('basisTallyNone', lang);
    return '<section class="lss-rsec lss-basis-tally">'
      + '<h4 class="lss-rsec-title">' + escapeHtml(S('basisTallyTitle', lang)) + '</h4>'
      + '<p class="lss-tally-line">' + escapeHtml(line) + '</p></section>';
  }

  // 관련 판례 relevance notice (437:37–41). Precedents in this product are never
  // direct authority for an individual case, so the notice is unconditional
  // whenever precedents are shown — it is not a per-result judgement.
  function _precedentNoticeHtml(list, lang) {
    if (!list || !list.length) return '';
    return '<p class="lss-prec-note"><span class="lss-prec-tag" data-lss-relevance="analogy">'
      + escapeHtml(lang === 'en' ? 'By analogy' : '비교·유추') + '</span> '
      + escapeHtml(S('precedentAnalogyNote', lang)) + '</p>';
  }

  // Copy-the-questions action (437:68–69) for the questions to put to the
  // authority. The payload is stashed as an attribute so the handler does not
  // have to re-derive the list from rendered DOM text.
  function _copyQuestionsHtml(items, lang) {
    if (!items || !items.length) return '';
    return '<button type="button" class="lss-copy-q" data-lss-copy-q="'
      + escapeHtml(items.join('\n')) + '">' + escapeHtml(S('copyQuestions', lang)) + '</button>';
  }
  // Collapsible section (source drawer). Native <details> gives built-in
  // aria-expanded semantics and keyboard support (§7/§8). Open by default.
  function _secDrawer(title, inner, open = true) {
    if (!inner) return '';
    return '<details class="lss-rsec lss-rdrawer"' + (open ? ' open' : '') + '><summary class="lss-rsec-title lss-rsummary">'
      + escapeHtml(title) + '</summary>' + inner + '</details>';
  }

  // Normalize a synthesis object into the canonical rich shape (mirrors the
  // backend _normalize_synthesis). Accepts BOTH the richer BetterLegalResearch
  // shape (issueMap / applicationPoints / object riskFlags / documentsToCheck /
  // rule) AND the original flatter shape (issues / analysis / string riskFlags /
  // nextDocuments / text). Pure → unit-testable.
  function _normSidList(v) {
    if (Array.isArray(v)) return v.map(function (x) { return String(x == null ? '' : x).trim(); }).filter(Boolean);
    if (typeof v === 'string' && v.trim()) return [v.trim()];
    return [];
  }
  function normalizeSynthesis(raw) {
    var syn = raw || {};
    var out = { summary: String(syn.summary || '').trim(), caution: String(syn.caution || '').trim() };
    var issueMap = [];
    if (Array.isArray(syn.issueMap) && syn.issueMap.length) {
      syn.issueMap.forEach(function (it) {
        if (it && typeof it === 'object') {
          var issue = String(it.issue || it.text || '').trim();
          if (issue) issueMap.push({ issue: issue, whyItMatters: String(it.whyItMatters || '').trim(), sourceIds: _normSidList(it.sourceIds) });
        } else if (String(it || '').trim()) { issueMap.push({ issue: String(it).trim(), whyItMatters: '', sourceIds: [] }); }
      });
    } else {
      _normSidList(syn.issues).forEach(function (s) { issueMap.push({ issue: s, whyItMatters: '', sourceIds: [] }); });
    }
    out.issueMap = issueMap;
    out.sourceBackedRules = (syn.sourceBackedRules || []).map(function (it) {
      if (it && typeof it === 'object') { var rule = String(it.rule || it.text || '').trim(); return rule ? { rule: rule, sourceIds: _normSidList(it.sourceIds) } : null; }
      return String(it || '').trim() ? { rule: String(it).trim(), sourceIds: [] } : null;
    }).filter(Boolean);
    var rawPts = (Array.isArray(syn.applicationPoints) && syn.applicationPoints.length) ? syn.applicationPoints : syn.analysis;
    out.applicationPoints = (rawPts || []).map(function (it) {
      if (it && typeof it === 'object') {
        var p = String(it.point || it.text || '').trim();
        if (!p) return null;
        var c = String(it.confidence || '').toLowerCase();
        return { point: p, confidence: (c === 'high' || c === 'medium' || c === 'low') ? c : 'low', sourceIds: _normSidList(it.sourceIds) };
      }
      return String(it || '').trim() ? { point: String(it).trim(), confidence: 'low', sourceIds: [] } : null;
    }).filter(Boolean);
    out.riskFlags = (syn.riskFlags || []).map(function (it) {
      if (it && typeof it === 'object') { var r = String(it.risk || it.text || '').trim(); return r ? { risk: r, why: String(it.why || '').trim(), sourceIds: _normSidList(it.sourceIds) } : null; }
      return String(it || '').trim() ? { risk: String(it).trim(), why: '', sourceIds: [] } : null;
    }).filter(Boolean);
    out.missingFacts = _normSidList(syn.missingFacts);
    out.nextQuestions = _normSidList(syn.nextQuestions);
    out.documentsToCheck = (Array.isArray(syn.documentsToCheck) && syn.documentsToCheck.length) ? _normSidList(syn.documentsToCheck) : _normSidList(syn.nextDocuments);
    out.limitations = _normSidList(syn.limitations);
    return out;
  }

  // Status badge (기본 리서치 결과 / AI 리서치 요약 / 검증 실패).
  function _badgeHtml(status, lang, warning) {
    var cls = 'lss-badge', label;
    if (status === 'llm') { cls += ' lss-badge-ai'; label = S('badgeAI', lang); }
    else if (status === 'validation_failed') { cls += ' lss-badge-fail'; label = S('badgeFailed', lang); }
    else { label = S('badgeStandard', lang); }
    var warn = (status === 'validation_failed' && warning)
      ? '<p class="lss-badge-warn">' + escapeHtml(warning) + '</p>' : '';
    return '<div class="lss-badge-row"><span class="' + cls + '">' + escapeHtml(label) + '</span></div>' + warn;
  }

  // Source cards (always shown): grouped by type for pro, flat otherwise.
  function _sourceCardsHtml(result, lang) {
    if (result.depth === 'pro' && result.sourceGroups && result.sourceGroups.length) {
      return result.sourceGroups.map(function (g) {
        var cards = (g.cards || []).map(function (c) {
          if (g.group === 'precedent') return buildPrecedentCardHtml(c, lang);
          if (g.group === 'paradiso') return '<article class="lss-card"><h4 class="lss-card-title">' + escapeHtml(c.title || '') + '</h4>'
            + (c.note ? '<p class="lss-card-sub">' + escapeHtml(c.note) + '</p>' : '') + '</article>';
          return buildLawCardHtml(c, lang);
        }).join('');
        return '<div class="lss-rgroup"><h5 class="lss-rgroup-title">' + escapeHtml(g.label) + '</h5><div class="lss-results">' + cards + '</div></div>';
      }).join('');
    }
    return _cards(result.laws, 'laws', lang) + _cards(result.precedents, 'precedents', lang);
  }

  // Render the validated source-grounded LLM synthesis. Pure → unit-testable.
  // Every dynamic string is escaped; sourceId references resolve to source titles.
  function buildSynthesisHtml(result, lang) {
    lang = lang || lssLang();
    var syn = normalizeSynthesis(result.synthesis);
    var depth = result.depth || 'basic';
    var cautionLabel = lang === 'en' ? 'Caution' : '주의';
    var srcMap = {};
    (result.synthesisSources || []).forEach(function (s) { srcMap[s.sourceId] = s.title || s.sourceId; });
    function basis(ids) {
      if (!ids || !ids.length) return '';
      return ' <span class="lss-basis">' + ids.map(function (id) {
        return '[' + escapeHtml(S('synthBasis', lang)) + ': ' + escapeHtml(srcMap[id] || id) + ']';
      }).join(' ') + '</span>';
    }
    function issueList(items) {
      return _numberedList(items, function (it) {
        var why = it.whyItMatters
          ? ' <span class="lss-why">— ' + escapeHtml(S('whyItMattersLabel', lang)) + ': ' + escapeHtml(it.whyItMatters) + '</span>' : '';
        return escapeHtml(it.issue || '') + why + basis(it.sourceIds);
      });
    }
    function ruleList(items) {
      if (!items || !items.length) return '';
      return '<ul class="lss-rlist">' + items.map(function (it) {
        return '<li>' + escapeHtml(it.rule || '') + basis(it.sourceIds) + '</li>';
      }).join('') + '</ul>';
    }
    function pointList(items) {
      if (!items || !items.length) return '';
      return '<ul class="lss-rlist">' + items.map(function (it) {
        var conf = it.confidence || 'low';
        return '<li>' + escapeHtml(it.point || '') + ' <span class="lss-conf lss-conf-' + escapeHtml(conf) + '">' + escapeHtml(conf) + '</span>' + basis(it.sourceIds) + '</li>';
      }).join('') + '</ul>';
    }
    function riskList(items) {
      if (!items || !items.length) return '';
      return '<ul class="lss-rlist">' + items.map(function (it) {
        var why = it.why ? ' — ' + escapeHtml(it.why) : '';
        return '<li>' + escapeHtml(it.risk || '') + why + basis(it.sourceIds) + '</li>';
      }).join('') + '</ul>';
    }
    var html = '<div class="lss-research lss-synth">';
    html += '<div class="lss-rhead"><span class="lss-rdepth">' + escapeHtml(result.depthLabel || S(DEPTH_KEY[depth], lang)) + '</span></div>';
    if (depth === 'pro') html += '<p class="lss-rmemo">' + escapeHtml(S('synthMemoTitle', lang)) + '</p>';
    // Honest "unofficial / source may be Korean" notice (non-KO UI only).
    var tNotice = S('translatedSummaryNotice', lang);
    if (tNotice) html += '<p class="lss-synth-notice">' + escapeHtml(tNotice) + '</p>';
    html += _questionEchoHtml(result.question, lang);
    if (syn.summary) html += _sec(S('synthSummary', lang), '<p class="lss-rnote">' + escapeHtml(syn.summary) + '</p>');
    // 436:16 — what the sources establish, paired with what is still unknown.
    html += _factsGridHtml(ruleList(syn.sourceBackedRules), _ul(syn.missingFacts), lang);
    html += _sec(S('secIssueMap', lang), issueList(syn.issueMap));
    html += _sec(S('secApplyPoints', lang), pointList(syn.applicationPoints));
    html += _sec(S('secRisks', lang), riskList(syn.riskFlags));
    html += _sec(S('synthNextQ', lang), _ul(syn.nextQuestions) + _copyQuestionsHtml(syn.nextQuestions, lang));
    html += _sec(S('secDocsToCheck', lang), _ul(syn.documentsToCheck));
    html += _sec(S('secLimits', lang), _ul(syn.limitations));
    html += _precedentNoticeHtml(result.precedents, lang);
    html += _secDrawer(S('secSources', lang), _sourceCardsHtml(result, lang)); // always show source cards (collapsible drawer)
    html += _basisTallyHtml(result, lang);
    var caution = syn.caution || result.disclaimer || S('disclaimer', lang);
    html += '<div class="lss-rcaution"><strong>' + escapeHtml(cautionLabel) + '</strong> ' + escapeHtml(caution) + '</div>';
    html += '</div>';
    return html;
  }

  // Render the deterministic backend research result into depth-structured,
  // escaped HTML. Pure → unit-testable.
  function buildDeterministicResearchHtml(result, lang) {
    var depth = result.depth || 'basic';
    var cautionLabel = lang === 'en' ? 'Caution' : '주의';
    var html = '<div class="lss-research">';
    html += '<div class="lss-rhead"><span class="lss-rdepth">' + escapeHtml(result.depthLabel || S(DEPTH_KEY[depth], lang)) + '</span>'
      + (result.depthAutoSelected ? '<span class="lss-rauto">' + escapeHtml(S('autoSuggested', lang)) + '</span>' : '') + '</div>';

    html += _questionEchoHtml(result.question, lang);

    if (depth === 'fast') {
      html += _sec(S('secIssues', lang), _numberedList(result.issues, function (t) { return escapeHtml(String(t == null ? '' : t)); }));
      html += _sec(S('secLawTerms', lang), _termChips(result.lawSearchTerms, 'laws'));
      html += _sec(S('secLaws', lang), _cards(result.laws, 'laws', lang));
    } else {
      if (depth === 'pro') html += '<p class="lss-rmemo">' + escapeHtml((result.headings && result.headings[0]) || '') + '</p>';
      html += _sec(S('secIssues', lang), _numberedList(result.issues, function (t) { return escapeHtml(String(t == null ? '' : t)); }));
      html += _sec(S('secMissing', lang), _ul(result.missingFacts));
      html += _sec(S('secLawTerms', lang), _termChips(result.lawSearchTerms, 'laws'));
      html += _sec(S('secLaws', lang), _cards(result.laws, 'laws', lang));
      var precInner = _termChips(result.precedentSearchTerms, 'precedents')
        + _precedentNoticeHtml(result.precedents, lang)
        + _cards(result.precedents, 'precedents', lang);
      html += _sec(S('secPrecedents', lang), precInner);
      if (depth === 'pro') html += _sec(S('secApply', lang), '<p class="lss-rnote">' + escapeHtml(S('applyNote', lang)) + '</p>');
      html += _sec(S('secRisks', lang), _ul(result.riskFlags));
      html += _sec(S('secNext', lang), _ul(result.nextChecks) + _copyQuestionsHtml(result.nextChecks, lang));
      if (depth === 'pro' && result.sourceGroups && result.sourceGroups.length) {
        // These additional groups repeat the individual cards already above.
        html += _secDrawer(S('secSources', lang), _sourceCardsHtml(result, lang), false);
      }
    }
    html += _sec(S('secLimits', lang), _ul(result.limitations));
    html += _basisTallyHtml(result, lang);
    html += '<div class="lss-rcaution"><strong>' + escapeHtml(cautionLabel) + '</strong> ' + escapeHtml(result.disclaimer || S('disclaimer', lang)) + '</div>';
    html += '</div>';
    return html;
  }

  // Top-level research render: status badge + (synthesis | deterministic) view.
  /**
   * Research-side failure states (UX-07 438:37).
   *
   * These sit *above* a successful research payload rather than replacing it:
   * a failed summary or an unverified citation does not invalidate the sources
   * that were retrieved, and hiding them would throw away the useful part of
   * the answer. Only a wholesale request failure replaces the output.
   */
  function coverageNotice(result, lang) {
    const stages = result.retrievalStatuses || {};
    const labels = {unavailable:'progUnavailable',failed:'progFailed',skipped:'progSkipped',no_results:'progFoundNone'};
    const list = [];
    for (const key of ['laws','precedents']) {
      const value = stages[key] || (result.retrievalAvailable === false ? 'unavailable' : '');
      if (!Object.hasOwn(labels,value)) continue;
      const title = S(key === 'laws' ? 'tabLaws' : 'tabPrec',lang);
      list.push(escapeHtml(title+' · '+S(labels[value],lang)));
    }
    if (result.noSummary) list.push(escapeHtml(ui('noAI','AI 요약을 생성하지 못했습니다. 검색한 자료를 확인하세요.','No AI summary was produced. Check the search results.')));
    return list.length ? '<p class="lss-caution" data-lss-coverage>'+list.join('<br>')+'</p>' : '';
  }

  function researchNoticeHtml(result, lang) {
    if (!result || result.ok === false) return '';
    var notices = [];
    // The summary was requested but could not be produced.
    if (result.synthesisStatus === 'failed'
      || (result.synthesisRequested && result.synthesisStatus === 'llm' && !result.synthesis)) {
      notices.push('ai-failed');
    }
    // A statute reference in the summary could not be matched to the evidence.
    var cv = result.citationVerification || {};
    if (Number(cv.failureCount || 0) > 0 || Number(cv.unverifiableCount || 0) > 0) {
      notices.push('citation-failed');
    }
    // Nothing in the approved manual set directly answers the question.
    if (result.missingDirectAuthority === true
      || Number(result.directEvidenceCount) === 0) {
      notices.push('no-direct-manual');
    }
    return notices.map(function (n) { return failureStateHtml(n, lang); }).join('');
  }

  function buildResearchHtml(result, lang) {
    if (!result || result.ok === false) {
      var reason = result && (result.reason || result.error);
      var mapped = failureStateForReason(reason, 'laws');
      var st = (result && result.error === 'LAW_API_OC is not configured') ? 'not-configured'
        : (result && result.error === 'empty_question') ? 'idle'
        : (mapped || 'error');
      return buildResultsHtml(st, 'laws', [], lang);
    }
    var status = result.synthesisStatus || 'deterministic';
    var badge = _badgeHtml(status, lang, result.synthesisWarning);
    var notices = coverageNotice(result, lang) + researchNoticeHtml(result, lang);
    if (status === 'llm' && result.synthesis) {
      return badge + notices + buildSynthesisHtml(result, lang);
    }
    return badge + notices + buildDeterministicResearchHtml(result, lang);
  }

  /* ------------------------------------------------------ panel markup ---- */
  function panelHtml(lang) {
    var chips = CHIPS.map(function (c, i) {
      return '<button type="button" class="lss-chip" data-lss-chip="' + i + '">' + escapeHtml(chipLabel(c, lang)) + '</button>';
    }).join('');
    var examples = RESEARCH_EXAMPLES.map(function (e, i) {
      return '<button type="button" class="lss-example" data-lss-example="' + i + '">' + escapeHtml(exampleText(e, lang)) + '</button>';
    }).join('');
    return '<div class="lss-panel">'
      + '<button type="button" class="lss-head" data-lss-toggle aria-expanded="false" aria-controls="lssBody">'
      + '<span class="lss-head-main"><span class="lss-head-title">' + escapeHtml(S('title', lang)) + '</span>'
      + '<span class="lss-ref-chip">' + escapeHtml(S('refChip', lang)) + '</span></span>'
      + '<span class="lss-head-sub">' + escapeHtml(S('subtitle', lang)) + '</span>'
      + '<span class="lss-chevron" aria-hidden="true">▾</span>'
      + '</button>'
      + '<div class="lss-body" id="lssBody" hidden>'
      + '<p class="lss-privacy" id="lssPrivacy">' + escapeHtml(ui('privacy',
        '이름이나 신분증 번호는 빼 주세요. 공식 자료를 찾는 참고 도구입니다.',
        'Leave out names and ID numbers. This tool finds official sources for reference.')) + '</p>'
      + '<div class="lss-tabs" role="tablist" aria-label="' + escapeHtml(S('title', lang)) + '">'
      + '<button type="button" class="lss-tab lss-tab-on" role="tab" aria-selected="true" data-lss-tab="laws" id="lssTab-laws" aria-controls="lssAreaSearch" tabindex="0">' + escapeHtml(S('tabLaws', lang)) + '</button>'
      + '<button type="button" class="lss-tab" role="tab" aria-selected="false" data-lss-tab="precedents" id="lssTab-precedents" aria-controls="lssAreaSearch" tabindex="-1">' + escapeHtml(S('tabPrec', lang)) + '</button>'
      + '<button type="button" class="lss-tab" role="tab" aria-selected="false" data-lss-tab="research" id="lssTab-research" aria-controls="lssAreaResearch" tabindex="-1">' + escapeHtml(S('tabResearch', lang)) + '</button>'
      + '</div>'
      // Term-search area (Laws / Precedents tabs)
      + '<div class="lss-search-area" id="lssAreaSearch" role="tabpanel" aria-labelledby="lssTab-laws" data-lss-area="search">'
      + '<div class="lss-searchbar">'
      + '<input type="search" class="lss-input" data-lss-input autocomplete="off" dir="auto" spellcheck="false" aria-describedby="lssPrivacy" placeholder="' + escapeHtml(S('inputPlaceholder', lang)) + '" aria-label="' + escapeHtml(S('inputAria', lang)) + '" maxlength="' + MAX_QUERY + '">'
      + '<button type="button" class="lss-search-btn" data-lss-search>' + escapeHtml(S('searchBtn', lang)) + '</button>'
      + '</div>'
      + '<details class="lss-terms"><summary>' + escapeHtml(ui('terms', '추천 검색어', 'Suggested terms')) + '</summary>'
      + '<div class="lss-chips"  aria-label="' + escapeHtml(S('chipsLabel', lang)) + '">' + chips + '</div></details>'
      + '</div>'
      // Research area (Research tab) — positioning + examples + depth + options + question + run
      + '<div class="lss-research-area" id="lssAreaResearch" role="tabpanel" aria-labelledby="lssTab-research" data-lss-area="research" hidden>'
      + '<details class="lss-extras"><summary>' + escapeHtml(ui('options', '질문 예시와 검색 범위', 'Examples and search options')) + '</summary>'
      + '<p class="lss-positioning">' + escapeHtml(S('positioning', lang)) + '</p>'
      + '<div class="lss-examples"><span class="lss-examples-label">' + escapeHtml(S('examplesLabel', lang)) + '</span>'
      + '<div class="lss-examples-row">' + examples + '</div></div>'
      + buildDepthSelectorHtml('basic', lang)
      + '<div class="lss-options" role="group" aria-label="' + escapeHtml(S('examplesLabel', lang)) + '">'
      + '<label class="lss-opt"><input type="checkbox" data-lss-opt-prec checked><span>' + escapeHtml(S('optPrecedents', lang)) + '</span></label>'
      + '<label class="lss-opt"><input type="checkbox" data-lss-opt-orig><span>' + escapeHtml(S('optShowOriginal', lang)) + '</span></label>'
      + '</div></details>'
      + '<div class="lss-share">'
      + '<label class="lss-synth-toggle lss-opt" data-lss-synth-wrap><input type="checkbox" data-lss-synth-toggle><span>'
      + escapeHtml(ui('share','이번 질문과 검색 근거를 외부 AI에 보내 요약하기 (선택)', 'Send this question and sources to external AI for a summary this time (optional)')) + '</span></label>'
      // Filled by syncVisaContextUI() — empty until a caller supplies a status.
      + '<span class="lss-ctx-slot" data-lss-ctx-slot></span>'
      + '</div>'
      + '<div class="lss-searchbar">'
      + '<textarea class="lss-rinput" data-lss-rinput autocomplete="off" dir="auto" spellcheck="false" aria-describedby="lssPrivacy" placeholder="' + escapeHtml(S('researchPlaceholder', lang)) + '" aria-label="' + escapeHtml(S('researchInputAria', lang)) + '" maxlength="800" rows="2"></textarea>'
      + '<button type="button" class="lss-search-btn" data-lss-run>' + escapeHtml(S('researchRun', lang)) + '</button>'
      + '</div>'
      + '</div>'
      + '<div class="lss-work"><span data-lss-notice role="status"></span>'
      + '<button type="button" data-lss-cancel hidden>' + escapeHtml(ui('cancel','중단','Cancel')) + '</button>'
      + '<button type="button" data-lss-clear hidden>' + escapeHtml(ui('clear','내용 지우기','Clear')) + '</button></div>'
      + '<div class="lss-out" data-lss-out>' + buildResultsHtml('idle', 'laws', [], lang) + '</div>'
      + '<details class="lss-fine"><summary>' + escapeHtml(S('refChip', lang)) + '</summary>'
      + '<p class="lss-disclaimer">' + escapeHtml(S('disclaimer', lang)) + '</p></details>'
      + '</div>'
      + '</div>';
  }

  /* ------------- UX-07 Legal / Progress (node 435:8) ---------------------
   * A six-step indicator for a wait that can run tens of seconds.
   *
   * The design shows per-step findings ("근거 2건을 찾았어요 · 11초").
   * `/api/legal/research` is a single request with no progress stream, so the
   * client cannot know what any step found while it is in flight. Rendering
   * those lines would be inventing findings, which is the one thing this
   * codebase must not do — so the steps are shown as the *planned sequence*
   * and labelled `예정`, never as completed with results.
   *
   * What IS real here and therefore shown:
   *   - the step list and its order (fixed by the pipeline);
   *   - which step is skipped, from the client's own includePrecedents flag;
   *   - elapsed time, measured.
   *
   * Per-step findings need the endpoint to emit progress events, the way
   * /ai-overview/stream does. Until then the honest surface is a plan.
   */
  var RESEARCH_STEPS = ['progStep1', 'progStep2', 'progStep3', 'progStep4', 'progStep5', 'progStep6'];
  // Must match backend LEGAL_RESEARCH_STEPS order exactly — the stream keys its
  // step records by these names.
  var RESEARCH_STEP_NAMES = ['issues', 'manuals', 'laws', 'precedents', 'citations', 'memo'];
  var PRECEDENT_STEP_INDEX = 3;

  /**
   * Per-step note. Only says what the stream actually reported.
   *
   * A step with no record yet is `대기 중` — not "0 found", which would claim a
   * completed empty search. `unavailable` and `skipped` stay distinct from a
   * genuine zero, because "we could not look" and "we looked and found none"
   * are different facts.
   */
  function progressStepNote(rec, lang) {
    if (!rec) return S('progWaiting', lang);
    if (rec.status === 'skipped') return S('progSkipped', lang);
    if (rec.status === 'unavailable') return S('progUnavailable', lang);
    if (rec.status === 'failed') return S('progFailed', lang);
    if (rec.status === 'running') return S('progRunning', lang);
    var n = Number(rec.foundCount);
    if (!isFinite(n)) return S('progPlanned', lang);
    return n > 0 ? S('progFound', lang).replace('%s', String(n))
                 : S('progFoundNone', lang);
  }

  function buildResearchProgressHtml(opts) {
    var o = opts || {};
    var lang = o.lang || 'ko';
    var skipPrecedents = o.includePrecedents === false;
    var seconds = Math.max(0, Math.round((o.elapsedMs || 0) / 1000));
    // `steps` is the map of step-name -> record the stream has delivered so far.
    // Empty means the stream has not started (or is unavailable), in which case
    // every row reads as planned rather than as a finished empty search.
    var got = o.steps || {};
    var streaming = !!o.streaming;
    var firstOpen = false; // set once the current step has been marked

    var items = RESEARCH_STEPS.map(function (key, i) {
      var name = RESEARCH_STEP_NAMES[i];
      var rec = got[name];
      var skipped = (rec && rec.status === 'skipped') ||
        (!rec && skipPrecedents && i === PRECEDENT_STEP_INDEX);
      var note = streaming
        ? progressStepNote(rec || (skipped ? { status: 'skipped' } : null), lang)
        : (skipped ? S('progSkipped', lang) : S('progPlanned', lang));
      var done = !!rec && rec.status !== 'skipped';
      // UX-10 Behavior & A11y: 진행 단계 → aria-current="step". Only while the
      // stream is live: on the pre-flight plan nothing is running yet, and
      // marking step 1 "current" before the request leaves would announce
      // progress that has not started.
      var current = streaming && !done && !skipped && !firstOpen;
      if (current) firstOpen = true;
      return '<li class="lss-prog-step' + (skipped ? ' is-skipped' : '') +
        (done ? ' is-done' : '') + '"' +
        (current ? ' aria-current="step"' : '') +
        ' data-lss-step="' + (i + 1) + '"' +
        ' data-lss-step-name="' + escapeHtml(name) + '"' +
        (rec ? ' data-lss-step-status="' + escapeHtml(String(rec.status || '')) + '"' : '') +
        (skipped ? ' data-lss-step-skipped="1"' : '') + '>' +
        '<span class="lss-prog-n" aria-hidden="true">' +
        (skipped ? '—' : (done ? '✓' : (i + 1))) + '</span>' +
        '<span class="lss-prog-label">' + escapeHtml(S(key, lang)) + '</span>' +
        '<span class="lss-prog-note">' + escapeHtml(note) + '</span>' +
        '</li>';
    }).join('');

    return '<div class="lss-state lss-loading lss-prog" aria-busy="true" data-lss-progress="1">' +
      '<div class="lss-spinner" aria-hidden="true"></div>' +
      '<p class="lss-state-title">' + escapeHtml(S('progTitle', lang)) + '</p>' +
      '<p class="lss-state-body">' + escapeHtml(S('progSub', lang)) + '</p>' +
      '<ol class="lss-prog-list">' + items + '</ol>' +
      (skipPrecedents
        ? '<p class="lss-prog-skip-why">' + escapeHtml(S('progSkippedWhy', lang)) + '</p>'
        : '') +
      '<p class="lss-prog-meta">' +
      '<span class="lss-prog-elapsed" data-lss-elapsed>' +
      escapeHtml(S('progElapsed', lang).replace('%s', String(seconds))) + '</span>' +
      '</p>' +
      '<p class="lss-prog-note-cite">' + escapeHtml(S('progCitationNote', lang)) + '</p>' +
      (streaming
        ? ''
        : '<p class="lss-prog-note-cite">' + escapeHtml(S('progNoLiveDetail', lang)) + '</p>') +
      '</div>';
  }

  /* --------------------------------------------------------- public API --- */
  var api = {
    escapeHtml: escapeHtml,
    safeSourceUrl: safeSourceUrl,
    buildLawCardHtml: buildLawCardHtml,
    buildPrecedentCardHtml: buildPrecedentCardHtml,
    buildResultsHtml: buildResultsHtml,
    classifyResponse: classifyResponse,
    failureStateHtml: failureStateHtml,
    buildResearchProgressHtml: buildResearchProgressHtml,
    RESEARCH_STEPS: RESEARCH_STEPS,
    RESEARCH_STEP_NAMES: RESEARCH_STEP_NAMES,
    runResearchStream: runResearchStream,
    progressStepNote: progressStepNote,
    failureStateForReason: failureStateForReason,
    researchNoticeHtml: researchNoticeHtml,
    FAILURE_STATES: FAILURE_STATES,
    panelHtml: panelHtml,
    buildDepthSelectorHtml: buildDepthSelectorHtml,
    buildVisaContextChipHtml: buildVisaContextChipHtml,
    normalizeVisaContext: normalizeVisaContext,
    evidenceTally: evidenceTally,
    buildResearchHtml: buildResearchHtml,
    buildSynthesisHtml: buildSynthesisHtml,
    normalizeSynthesis: normalizeSynthesis,
    clientAutoDepth: clientAutoDepth,
    DEPTHS: DEPTHS,
    CHIPS: CHIPS,
    RESEARCH_EXAMPLES: RESEARCH_EXAMPLES,
    STR_KO: STR_KO,
    STR_EN: STR_EN,
    S: S
  };
  if (typeof globalThis !== 'undefined') globalThis.ParadisoLegalSearch = api;

  // Everything below needs a real DOM. Skip in Node/pure-test contexts.
  if (typeof document === 'undefined') return;

  /* --------------------------------------------------------- API base ----- */
  function apiBase() {
    try {
      if (typeof window !== 'undefined' && window.PARADISO_BACKEND_URL && String(window.PARADISO_BACKEND_URL).trim()) {
        return String(window.PARADISO_BACKEND_URL).trim();
      }
    } catch (e) { /* ignore */ }
    try {
      var h = (location && location.hostname) || '';
      if (h === 'localhost' || h === '127.0.0.1' || (location && location.protocol === 'file:')) return '';
    } catch (e) { /* ignore */ }
    return DEFAULT_API_BASE;
  }

  /* ----------------------------------------------------------- runtime ---- */
  var state = { kind: 'laws', lastQuery: '', researchDepth: 'basic', depthManual: false, lastResearch: '', useSynthesis: false, providerConfigured: null, includePrecedents: true, showOriginal: false, lastResearchJson: null, visaContext: '' };
  var root = null;

  function out() { return root && root.querySelector('[data-lss-out]'); }
  function setOut(html) { var o = out(); if (o) { o.innerHTML = html; wireOut(); } }

  // (Re)wire dynamic controls inside the output area (research term chips).
  function wireOut() {
    var o = out();
    if (!o) return;
    refreshDetails();
    const failure = o.querySelector('[data-lss-state]:not([data-lss-state="idle"])');
    if (failure || o.querySelector('.lss-research, .lss-results, .lss-badge-row')) {
      const nav = document.createElement('div');
      nav.className = 'lss-links';
      const manual = document.createElement('a');
      manual.href = 'manual.html?lang='+encodeURIComponent(lssLocale());
      manual.textContent = ui('manual','공식 매뉴얼','Official manuals');
      const chat = document.createElement('a');
      chat.href = 'ai.html?lang='+encodeURIComponent(lssLocale());
      chat.dataset.workspaceRoute = 'chat';
      chat.textContent = 'Waymaker';
      nav.append(manual,chat);
      if (failure && ['error','timeout'].includes(failure.dataset.lssState)) {
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = ui('retry','다시 시도','Try again');
        retry.addEventListener('click', () => {
          // An automatic recovery or retry never reuses an earlier AI choice.
          if (state.kind === 'research') doResearch(root.querySelector('[data-lss-rinput]').value);
          else doSearch(root.querySelector('[data-lss-input]').value);
        });
        nav.prepend(retry);
      }
      o.append(nav);
    }
    o.querySelectorAll('[data-lss-rterm]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var term = btn.getAttribute('data-lss-rterm');
        var kind = btn.getAttribute('data-lss-rterm-kind') === 'precedents' ? 'precedents' : 'laws';
        setTab(kind);
        var input = root.querySelector('[data-lss-input]');
        if (input) input.value = term;
        doSearch(term);
      });
    });
    // UX-07: every failure state offers a next action, so each one has to
    // actually do something. Wired here (not at mount) because the state block
    // is re-rendered into the output area on every request.
    o.querySelectorAll('[data-lss-recover]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        runRecovery(btn.getAttribute('data-lss-recover'));
      });
    });
    // UX-07 437:68 — copy the questions to put to the authority. Confirmation
    // is per-outcome: a clipboard the browser refused must not read "복사했어요".
    o.querySelectorAll('[data-lss-copy-q]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var lang = lssLang();
        var text = btn.getAttribute('data-lss-copy-q') || '';
        var label = S('copyQuestions', lang);
        function settle(key) {
          btn.textContent = S(key, lang);
          setTimeout(function () { btn.textContent = label; }, 1800);
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text)
            .then(function () { settle('copyQuestionsDone'); })
            .catch(function () { settle('copyQuestionsFail'); });
        } else { settle('copyQuestionsFail'); }
      });
    });
  }

  /** Perform the recovery action a failure state offered. */
  function runRecovery(act) {
    var lang = lssLang();
    if (act === 'manual-only') {
      // Statute lookup is unavailable, so move to the research tab, which is
      // grounded on manuals and does not depend on the law API.
      setTab('research');
      const draft = root.querySelector('[data-lss-rinput]');
      if (!draft.value && state.lastQuery) draft.value = state.lastQuery;
      focusInput('[data-lss-rinput]');
      return;
    }
    if (act === 'lower-depth') {
      if (state.kind !== 'research') {
        setTab('research');
        const draft = root.querySelector('[data-lss-rinput]');
        if (!draft.value) draft.value = state.lastQuery;
        state.depthManual = true;
        state.researchDepth = 'basic';
        syncDepthUI();
        focusInput('[data-lss-rinput]');
        return;
      }
      // Deep research is what timed out; standard depth runs fewer lookups.
      state.researchDepth = 'basic';
      state.depthManual = true;
      syncDepthUI();
      if (state.lastResearch) doResearch(state.lastResearch);
      return;
    }
    if (act === 'reword') {
      focusInput(state.kind === 'research' ? '[data-lss-rinput]' : '[data-lss-input]', true);
      return;
    }
    if (act === 'show-laws' || act === 'open-original') {
      // Both land on the statute tab: its cards carry the official law.go.kr
      // links, which is where "open the original" actually goes.
      setTab('laws');
      var q = state.lastQuery || state.lastResearch;
      if (q) doSearch(q);
      return;
    }
    if (act === 'show-sources') {
      // The summary failed but the retrieved sources are intact — re-render
      // the research result with synthesis off instead of discarding it.
      state.useSynthesis = false;
      syncSynthToggle();
      if (state.lastResearchJson) setOut(buildResearchHtml(state.lastResearchJson, lang));
      else if (state.lastResearch) doResearch(state.lastResearch);
      return;
    }
    if (act === 'show-1345') {
      setOut(stateBlock('☎️', S('official1345Title', lang), S('official1345Body', lang),
        null, 'official-1345'));
    }
  }

  function focusInput(selector, select) {
    var el = root && root.querySelector(selector);
    if (!el) return;
    el.focus();
    if (select && typeof el.select === 'function') el.select();
  }

  // Request identity, not just the string, matters when a tab changes under a
  // slow response, or a cancelled question is sent again with new options.
  let activeRun = null;
  const storedLists = new Map();
  const caseBodies = new Map();
  const bodyRequests = new Set();

  function status(text) {
    const note = root.querySelector('[data-lss-notice]');
    if (note) note.textContent = text || '';
  }

  function controls() {
    const cancel = root.querySelector('[data-lss-cancel]');
    if (cancel) cancel.hidden = !activeRun;
    const erase = root.querySelector('[data-lss-clear]');
    if (erase) erase.hidden = !(activeRun || state.lastQuery || state.lastResearch ||
      root.querySelector('[data-lss-input]')?.value || root.querySelector('[data-lss-rinput]')?.value);
    for (const button of root.querySelectorAll('[data-lss-search],[data-lss-run]')) button.disabled = !!activeRun;
    out()?.setAttribute('aria-busy', String(!!activeRun));
  }

  function stopRun() {
    if (activeRun) {
      clearTimeout(activeRun.timer);
      activeRun.controller.abort();
      activeRun = null;
    }
    for (const controller of bodyRequests) controller.abort();
    bodyRequests.clear();
    stopProgressTimer();
    controls();
  }

  function createRun(key, timeout) {
    stopRun();
    const run = {key, controller:new AbortController()};
    activeRun = run;
    status('');
    controls();
    run.timer = setTimeout(() => {
      if (activeRun !== run) return;
      stopRun();
      setOut(buildResultsHtml('timeout', state.kind, [], lssLang()));
      status(ui('timeout', '시간이 초과되었습니다.', 'Request timed out.'));
    }, timeout);
    return run;
  }

  function complete(run) {
    if (activeRun !== run) return false;
    clearTimeout(run.timer);
    activeRun = null;
    stopProgressTimer();
    controls();
    return true;
  }

  function privateInput(value) {
    // The full guard is bundled on ai.html. No external request when the
    // guard is unavailable on that page, e.g. a partially cached script.
    if (window.VisableHasIdentifier) return window.VisableHasIdentifier(value);
    if (document.querySelector('script[src*="identifier-guard"]')) return true;
    return /[\w.+-]+@[\w.-]+\.[a-z]{2,}|\d{6}[- ]?\d{7}|\d{9,}/i.test(value.normalize('NFKC'));
  }

  function checkTerm(value, input, max) {
    const bad = !value || value.length > max || privateInput(value);
    if (input) input.setAttribute('aria-invalid', String(bad));
    if (!bad) return true;
    stopRun();
    const text = !value ? ui('empty', '검색할 내용을 입력해 주세요.', 'Enter a search term or question.')
      : value.length > max ? ui('limit', '입력 길이를 줄여 주세요.', 'Shorten the text.')
      : ui('private', '이름, 연락처와 신분증 번호를 빼고 다시 시도하세요.', 'Remove names, phone numbers and IDs first.');
    status(text);
    setOut('');
    input?.focus();
    return false;
  }

  function safeFetch(url, payload, run, accept = 'application/json') {
    return fetch(url, {method:'POST',headers:{'Content-Type':'application/json',Accept:accept},
      signal:run.controller.signal,cache:'no-store',referrerPolicy:'no-referrer',redirect:'error',credentials:'omit',
      body:JSON.stringify(payload)});
  }

  function refreshDetails() {
    for (const section of out().querySelectorAll('[data-lss-detail]')) {
      section.addEventListener('toggle', async () => {
        if (!section.open || section.getAttribute('aria-busy') === 'true') return;
        const id = section.dataset.lssDetail;
        const slot = section.querySelector('[data-lss-excerpt]');
        if (!slot || !/^\d{1,16}$/.test(id)) return;
        if (caseBodies.has(id)) { slot.lang = 'ko'; slot.textContent = caseBodies.get(id); return; }
        const controller = new AbortController();
        bodyRequests.add(controller);
        const timer = setTimeout(() => controller.abort(), 12000);
        section.setAttribute('aria-busy', 'true');
        slot.textContent = S('loadingPrec');
        try {
          const res = await fetch(apiBase()+'/api/legal/precedents/detail?id='+encodeURIComponent(id), {
            headers:{Accept:'application/json'},referrerPolicy:'no-referrer',redirect:'error',
            signal:controller.signal,credentials:'omit',cache:'no-store'
          });
          if (!res.ok) throw new Error('detail unavailable');
          const data = await res.json();
          if (!section.isConnected || controller.signal.aborted) return;
          const summary = data.ok === true && data.kind === 'precedent_detail' && String(data.id) === id &&
            data.results?.find(item => String(item.id) === id)?.summary;
          if (typeof summary !== 'string' || !summary.trim()) throw new Error('no excerpt');
          if (caseBodies.size >= 24) caseBodies.delete(caseBodies.keys().next().value);
          const excerpt = summary.slice(0, 500);
          caseBodies.set(id, excerpt);
          slot.lang = 'ko';
          slot.textContent = excerpt;
        } catch {
          slot.textContent = ui('noExcerpt', '제공되는 요지가 없습니다. 공식 원문을 확인해 주세요.', 'No excerpt available. Check the official text.');
        } finally {
          bodyRequests.delete(controller);
          clearTimeout(timer);
          section.removeAttribute('aria-busy');
        }
      });
    }
  }

  function displayList(entry, focus = false) {
    const {kind, classification, limit} = entry;
    const {state: outcome, results} = classification;
    const visible = results.slice(0,limit);
    setOut(buildResultsHtml(outcome,kind,visible,lssLang()));
    const area = out();
    if (outcome === 'results') {
      status(visible.length+' / '+results.length);
      if (visible.length < results.length) {
        const more = document.createElement('button');
        more.className = 'lss-more';
        more.type = 'button';
        more.textContent = ui('more', '결과 더 보기', 'More results');
        more.onclick = () => {
          const previous = entry.limit;
          entry.limit += 5;
          displayList(entry);
          const next = out().querySelectorAll('.lss-card-title')[previous];
          if (next) { next.tabIndex=-1; next.focus(); }
        };
        area.querySelector('.lss-links').before(more);
      }
      if (focus) area.querySelector('.lss-card-title')?.focus();
    } else {
      status(outcome === 'error' ? S('errorTitle') : '');
      const link = document.createElement('a');
      link.className='lss-src lss-official';
      link.href=kind === 'laws' ? 'https://www.law.go.kr/LSW/lsAstSc.do?menuId=1' :
        'https://www.law.go.kr/LSW/precSc.do?menuId=7';
      link.target='_blank';
      link.rel='noopener noreferrer';
      link.textContent=S('viewSource')+' ↗';
      area.querySelector('.lss-links').prepend(link);
    }
  }

  function uniqueResults(rows, kind) {
    const keys = new Set();
    return rows.filter(item => {
      // Do not merge different statute editions, articles or courts.
      const id = kind === 'laws'
        ? [item.id || item.title,item.type,item.articleNo,item.effectiveDate,item.promulgationDate,item.lifecycleStatus]
        : [item.id || item.caseNumber || item.title,item.court,item.decisionDate];
      const fingerprint = JSON.stringify(id);
      if (keys.has(fingerprint)) return false;
      keys.add(fingerprint);
      return true;
    });
  }

  async function doSearch(query) {
    const input = root.querySelector('[data-lss-input]');
    const q = String(query ?? '').normalize('NFKC').trim();
    if (!checkTerm(q,input,MAX_QUERY)) return;
    const kind = state.kind === 'precedents' ? 'precedents' : 'laws';
    if (state.kind !== kind) setTab(kind);
    const key = kind+':'+q;
    if (activeRun?.key === key) return;
    storedLists.delete(kind);
    state.lastQuery = q;
    if (input && input.value !== q) input.value = q;
    root.querySelector('.lss-terms')?.removeAttribute('open');
    const run = createRun(key,18000);
    setOut(buildResultsHtml('loading', kind, [], lssLang()));
    const path = kind === 'precedents' ? '/api/legal/precedents/search' : '/api/legal/laws/search';
    let json = null;
    try {
      const response = await safeFetch(apiBase()+path,{q},run);
      // Older deployments have the GET routes only. A previously published
      // topic may fall back. A free-form entry must never enter the URL.
      if ([404,405].includes(response.status) && !run.controller.signal.aborted &&
          CHIPS.some(chip => chip.query === q)) {
        const legacy = await fetch(apiBase()+path+'?q='+encodeURIComponent(q), {
          headers:{Accept:'application/json'},signal:run.controller.signal,credentials:'omit',
          referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',
        });
        if (legacy.ok) json = await legacy.json();
      } else if (response.ok !== false) json = await response.json();
    } catch { /* malformed or unreachable: report an error, not zero hits */ }
    if (!complete(run)) return;
    if (json?.ok && (json.kind && json.kind !== kind || !Array.isArray(json.results) ||
        json.results.some(row => !row || typeof row !== 'object' || Array.isArray(row) ||
          ![row.title,kind === 'precedents' ? row.caseNumber : ''].some(item => typeof item === 'string' && item.trim()))))
      json=null;
    const classification = classifyResponse(json, kind);
    classification.results = uniqueResults(classification.results,kind);
    const entry = {kind, q, classification, limit:5};
    storedLists.set(kind, entry);
    displayList(entry);
  }

  function syncDepthUI() {
    var row = root.querySelector('.lss-depth');
    if (!row) return;
    row.querySelectorAll('[data-lss-depth]').forEach(function (btn) {
      var on = btn.getAttribute('data-lss-depth') === state.researchDepth;
      btn.classList.toggle('lss-depth-on', on);
      btn.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    var desc = row.querySelector('.lss-depth-desc');
    if (desc) desc.textContent = S(DEPTH_DESC_KEY[state.researchDepth] || 'depthBasicDesc', lssLang());
    syncSynthToggle();
  }

  /** Paint the status-context chip from state (empty slot when there is none). */
  function syncVisaContextUI() {
    if (!root) return;
    var slot = root.querySelector('[data-lss-ctx-slot]');
    if (!slot) return;
    slot.innerHTML = buildVisaContextChipHtml(state.visaContext, lssLang());
    var clear = slot.querySelector('[data-lss-ctx-clear]');
    if (clear) {
      clear.addEventListener('click', function () {
        stopRun();
        state.useSynthesis = false;
        syncSynthToggle();
        state.lastResearchJson = null;
        state.visaContext = '';
        status('');
        showSaved();
        syncVisaContextUI();
        focusInput('[data-lss-rinput]');
      });
    }
  }

  /**
   * Set the status context a handoff supplied. Rejected values clear the chip
   * rather than displaying unvalidated text next to a "현재 체류자격" label.
   */
  function setVisaContext(code) {
    state.visaContext = normalizeVisaContext(code);
    syncVisaContextUI();
  }

  function syncSynthToggle() {
    if (!root) return;
    var wrap = root.querySelector('[data-lss-synth-wrap]');
    var box = root.querySelector('[data-lss-synth-toggle]');
    if (!wrap || !box) return;
    // Hidden for Fast (lightweight, deterministic); shown for Basic/Pro.
    wrap.hidden = (state.researchDepth === 'fast');
    if (state.providerConfigured === false) {
      box.checked = false;
      box.disabled = true;
      state.useSynthesis = false;
      wrap.classList.add('lss-synth-off');
    } else {
      box.disabled = false;
      box.checked = !!state.useSynthesis;
      wrap.classList.remove('lss-synth-off');
    }
  }

  function researchIdleHtml(lang) {
    return '<div class="lss-state"><div class="lss-state-ic" aria-hidden="true">🔬</div>'
      + '<p class="lss-state-title">' + escapeHtml(S('researchIdleTitle', lang)) + '</p>'
      + '<p class="lss-state-body">' + escapeHtml(S('researchIdleBody', lang)) + '</p></div>';
  }

  // Elapsed time is the only live number we honestly have, so it is the only
  // thing that ticks.
  var _progTimer = null;
  function startProgressTimer(startedAt, lang) {
    stopProgressTimer();
    _progTimer = setInterval(function () {
      var el = root && root.querySelector('[data-lss-elapsed]');
      if (!el) { stopProgressTimer(); return; }
      var secs = Math.max(0, Math.round((Date.now() - startedAt) / 1000));
      el.textContent = S('progElapsed', lang).replace('%s', String(secs));
    }, 1000);
  }
  function stopProgressTimer() {
    if (_progTimer) { clearInterval(_progTimer); _progTimer = null; }
  }

  async function doResearch(question, interactive = false) {
    const input = root.querySelector('[data-lss-rinput]');
    const raw = String(question || '').trim();
    const ctx = state.visaContext;
    const q = (ctx && !raw.includes(ctx)) ? ctx+' '+raw : raw;
    if (!checkTerm(raw ? q : '', input, 800)) return;
    const key = 'research:'+q;
    if (activeRun?.key === key) return;
    state.lastResearch = raw;
    state.lastResearchJson = null;
    if (input && input.value !== raw) input.value = raw;
    const lang = lssLang();
    const effectiveDepth = state.depthManual ? state.researchDepth : clientAutoDepth(q);
    const useAI = interactive && state.useSynthesis && effectiveDepth !== 'fast';
    // A single consent cannot follow a tab switch, external handoff, automatic
    // retry, or a new question. Send an explicit mode to legacy servers too.
    state.useSynthesis = false;
    syncSynthToggle();
    const payload = {question:q, locale:lang, includePrecedents:!!state.includePrecedents,
      synthesis:useAI ? 'source_grounded_llm' : 'deterministic'};
    if (state.depthManual) payload.depth = state.researchDepth;
    root.querySelector('.lss-extras')?.removeAttribute('open');
    const run = createRun(key, 60000);
    const startedAt = Date.now();
    const steps = Object.create(null);
    function renderProgress(streaming) {
      if (activeRun !== run) return;
      setOut(buildResearchProgressHtml({lang:lssLang(),includePrecedents:payload.includePrecedents,
        elapsedMs:Date.now()-startedAt,steps,streaming}));
      startProgressTimer(startedAt, lssLang());
    }
    renderProgress(false);
    let result;
    try {
      if (typeof ReadableStream !== 'undefined' && typeof TextDecoder !== 'undefined') {
        result = await runResearchStream(q, payload, lang, steps, renderProgress, run);
      }
      if (!result && activeRun === run) {
        const response = await safeFetch(apiBase()+'/api/legal/research',payload,run);
        if (response.ok === false) throw new Error('request rejected');
        result = await response.json();
      }
      result = checkedResearch(result,useAI);
    } catch {
      result = {ok:false, error:'search_failed'};
    }
    if (!complete(run)) return;
    try { finishResearch(raw, result); }
    catch { finishResearch(raw, {ok:false,error:'search_failed'}); }
  }

  // The server validates statements against the retrieved evidence. Check
  // the response envelope as well, so a partial stream, unsolicited summary
  // or reference to a missing source cannot look like a verified answer.
  function checkedResearch(result, allowed) {
    if (!result || typeof result.ok !== 'boolean') throw new Error('invalid response');
    if (!result.ok) return result;
    if (!['fast','basic','pro'].includes(result.depth) || !Array.isArray(result.laws) ||
        !Array.isArray(result.precedents)) throw new Error('missing evidence lists');
    if (result.synthesisStatus !== 'llm') {
      // Retain the structured findings when optional synthesis did not run.
      return {...result, noSummary:allowed && (!result.synthesisStatus || result.synthesisStatus === 'deterministic')};
    }
    let backed = false;
    if (allowed && result.depth !== 'fast' && Array.isArray(result.synthesisSources) &&
        (result.laws.length || result.precedents.length)) {
      try {
        const sources = new Set(result.synthesisSources.map(item=>item.sourceId)
          .filter(id => typeof id === 'string' && id.trim()));
        const syn = normalizeSynthesis(result.synthesis);
        const ids = [...syn.sourceBackedRules,...syn.issueMap,...syn.applicationPoints,...syn.riskFlags]
          .flatMap(item=>item.sourceIds);
        backed = !!(syn.summary && syn.limitations.length && ids.length && ids.every(id=>sources.has(id)));
      } catch { /* Retain independent deterministic sources. */ }
    }
    if (backed) return result;
    return {...result,synthesis:null,synthesisSources:[],synthesisStatus:'validation_failed',synthesisWarning:''};
  }

  async function runResearchStream(q, payload, lang, steps, renderProgress, run = {controller:new AbortController()}) {
    let result;
    const res = await safeFetch(apiBase()+'/api/legal/research/stream',payload,run,'text/event-stream');
    if (run.controller.signal.aborted) return null;
    // Unsupported streaming endpoints can safely fall back. Once accepted,
    // never start a duplicate synthesis if the connection drops midway.
    if (![404,405,501].includes(res.status)) {
      if (res.ok === false) throw new Error('request rejected');
      if (res.headers?.get('content-type')?.includes('application/json')) {
        result = await res.json();
        if (!result) throw new Error('empty response');
      }
      else if (res.body && typeof res.body.getReader === 'function') {
        result = await readResearchStream(res.body, steps, renderProgress);
        if (!result) throw new Error('incomplete stream');
      } else throw new Error('stream unavailable');
    }
    return result || null;
  }

  async function readResearchStream(body, steps, renderProgress) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    try {
      while (true) {
        const chunk = await reader.read();
        buffer += decoder.decode(chunk.value, {stream:!chunk.done});
        if (buffer.length > 2000000) throw new Error('invalid frame');
        const frames = buffer.replace(/\r\n/g,'\n').split('\n\n');
        buffer = chunk.done ? '' : frames.pop() || '';
        for (const frame of frames) {
          const type = /^event:\s*(.+)$/m.exec(frame)?.[1]?.trim();
          if (type !== 'done' && type !== 'step') continue;
          const data = JSON.parse(frame.split('\n').filter(line=>line.startsWith('data:'))
            .map(line=>line.slice(5).trimStart()).join('\n'));
          if (type === 'done') return data;
          if (data && typeof data.step === 'string') {
            steps[data.step] = data;
            renderProgress(true);
          }
        }
        if (chunk.done) return null;
      }
    } finally {
      reader.cancel().catch(()=>{});
    }
  }

  function finishResearch(q, json) {
    if (state.lastResearch !== q) return;
    state.lastResearchJson = json;
    if (json && json.ok && !state.depthManual && json.depth) {
      state.researchDepth = json.depth; syncDepthUI();
    }
    if (json && typeof json.providerConfigured === 'boolean') {
      state.providerConfigured = json.providerConfigured;
      syncSynthToggle();
    }
    setOut(buildResearchHtml(json, lssLang()));
    status(out().querySelector('.lss-badge,.lss-state-title')?.textContent);
  }

  function showSaved() {
    const q = root.querySelector('[data-lss-input]').value.trim();
    if (state.kind === 'research') {
      const draft = root.querySelector('[data-lss-rinput]').value.trim();
      setOut(state.lastResearchJson && state.lastResearch === draft
        ? buildResearchHtml(state.lastResearchJson,lssLang()) : researchIdleHtml(lssLang()));
    } else {
      const saved = storedLists.get(state.kind);
      if (saved && saved.q === q) displayList(saved);
      else setOut(buildResultsHtml('idle',state.kind,[],lssLang()));
    }
    controls();
  }

  function setTab(kind, user = false) {
    const valid = (kind === 'precedents' || kind === 'research') ? kind : 'laws';
    if (valid !== state.kind) {
      stopRun();
      state.useSynthesis = false;
      syncSynthToggle();
      status('');
    }
    state.kind = valid;
    root.querySelectorAll('[data-lss-tab]').forEach(btn => {
      const on = btn.dataset.lssTab === valid;
      btn.classList.toggle('lss-tab-on',on);
      btn.setAttribute('aria-selected',String(on));
      btn.tabIndex = on ? 0 : -1;
    });
    const research = valid === 'research';
    const searchArea = root.querySelector('.lss-search-area');
    searchArea.hidden = research;
    root.querySelector('.lss-research-area').hidden = !research;
    if (!research) searchArea.setAttribute('aria-labelledby', 'lssTab-'+valid);
    if (activeRun) return;
    const q = root.querySelector('[data-lss-input]').value.trim();
    if (user && !research && q && q === state.lastQuery && storedLists.get(valid)?.q !== q) {
      doSearch(q);
    } else showSaved();
  }

  function resetLookup() {
    stopRun();
    storedLists.clear();
    caseBodies.clear();
    Object.assign(state, {lastQuery:'',lastResearch:'',lastResearchJson:null,visaContext:'',
      depthManual:false,researchDepth:'basic',useSynthesis:false,includePrecedents:true,showOriginal:false});
    setShowOriginal(false);
    root.querySelector('[data-lss-input]').value='';
    root.querySelector('[data-lss-rinput]').value='';
    root.querySelector('[data-lss-opt-prec]').checked=true;
    root.querySelector('[data-lss-opt-orig]').checked=false;
    root.querySelectorAll('[aria-invalid]').forEach(el=>el.removeAttribute('aria-invalid'));
    syncDepthUI();
    syncVisaContextUI();
    status('');
    showSaved();
  }

  function wire() {
    root.querySelector('[data-lss-cancel]').onclick = () => {
      stopRun();
      showSaved();
      status(ui('cancelled','요청을 중단했습니다.','Request cancelled.'));
      focusInput(state.kind === 'research' ? '[data-lss-rinput]' : '[data-lss-input]');
    };
    root.querySelector('[data-lss-clear]').onclick = () => {
      resetLookup();
      focusInput(state.kind === 'research' ? '[data-lss-rinput]' : '[data-lss-input]');
    };
    var toggle = root.querySelector('[data-lss-toggle]');
    var body = root.querySelector('#lssBody');
    if (toggle && body) {
      toggle.addEventListener('click', function () {
        var open = body.hasAttribute('hidden');
        if (open) { body.removeAttribute('hidden'); toggle.setAttribute('aria-expanded', 'true'); }
        else {
          stopRun();
          state.useSynthesis = false;
          syncSynthToggle();
          showSaved();
          body.setAttribute('hidden', ''); toggle.setAttribute('aria-expanded', 'false');
        }
      });
    }
    root.querySelectorAll('[data-lss-tab]').forEach(function (btn) {
      btn.addEventListener('click', () => setTab(btn.dataset.lssTab, true));
      btn.addEventListener('keydown', e => {
        const tabs = [...root.querySelectorAll('[data-lss-tab]')];
        const i = tabs.indexOf(btn);
        const dir = lssLocale()==='ar' ? -1 : 1;
        const delta = {ArrowRight:dir,ArrowLeft:-dir,Home:-i,End:tabs.length-1-i}[e.key];
        if (typeof delta !== 'number') return;
        e.preventDefault();
        const next = tabs[(i+delta+tabs.length)%tabs.length];
        next.focus();
        next.click();
      });
    });
    var searchBtn = root.querySelector('[data-lss-search]');
    var input = root.querySelector('[data-lss-input]');
    if (searchBtn && input) {
      searchBtn.addEventListener('click', function () { doSearch(input.value); });
      input.addEventListener('input', function () {
        input.removeAttribute('aria-invalid');
        if (activeRun) stopRun();
        status('');
        if (out().querySelector('.lss-results,[data-lss-state]:not([data-lss-state="idle"]),.lss-loading')) {
          setOut(buildResultsHtml('idle',state.kind,[],lssLang()));
        }
        controls();
      });
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); doSearch(input.value); } });
    }
    root.querySelectorAll('[data-lss-chip]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var idx = parseInt(btn.getAttribute('data-lss-chip'), 10);
        var chip = CHIPS[idx];
        if (chip) doSearch(chip.query);
      });
    });
    // research: depth selector
    root.querySelectorAll('[data-lss-depth]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.useSynthesis = false;
        state.researchDepth = btn.getAttribute('data-lss-depth');
        state.depthManual = true;
        syncDepthUI();
      });
    });
    // research: question + run
    var runBtn = root.querySelector('[data-lss-run]');
    var rinput = root.querySelector('[data-lss-rinput]');
    if (runBtn && rinput) {
      runBtn.addEventListener('click', function () { doResearch(rinput.value, true); });
      rinput.addEventListener('keydown', function (e) {
        if (!e.isComposing && e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); doResearch(rinput.value, true); }
      });
      // Live depth suggestion until the user manually overrides.
      rinput.addEventListener('input', function () {
        rinput.removeAttribute('aria-invalid');
        if (activeRun) stopRun();
        if (state.useSynthesis) { state.useSynthesis=false; syncSynthToggle(); }
        if (state.lastResearchJson || out().querySelector('.lss-progress')) {
          state.lastResearchJson=null;
          setOut(researchIdleHtml(lssLang()));
        }
        status('');
        controls();
        if (state.depthManual) return;
        var suggested = clientAutoDepth(rinput.value);
        if (suggested !== state.researchDepth) { state.researchDepth = suggested; syncDepthUI(); }
      });
    }
    // research: example questions → prefill (+ suggest depth), let the user run it
    root.querySelectorAll('[data-lss-example]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var ex = RESEARCH_EXAMPLES[parseInt(btn.getAttribute('data-lss-example'), 10)];
        if (!ex) return;
        var ri = root.querySelector('[data-lss-rinput]');
        if (ri) {
          ri.value = exampleText(ex, lssLang());
          ri.dispatchEvent(new window.Event('input'));
          root.querySelector('.lss-extras').open = false;
          ri.focus();
        }
        if (!state.depthManual) {
          var suggested = clientAutoDepth(exampleText(ex, lssLang()));
          if (suggested !== state.researchDepth) { state.researchDepth = suggested; syncDepthUI(); }
        }
      });
    });
    // research: AI synthesis toggle
    var synthBox = root.querySelector('[data-lss-synth-toggle]');
    if (synthBox) {
      synthBox.addEventListener('change', function () { state.useSynthesis = !!synthBox.checked; });
    }
    // research: "search precedents too" option
    var precBox = root.querySelector('[data-lss-opt-prec]');
    if (precBox) {
      precBox.addEventListener('change', function () {
        state.includePrecedents = !!precBox.checked;
        state.useSynthesis = false;
        syncSynthToggle();
      });
    }
    // research: "show official source text" option → re-render last result with
    // the Korean original expanded (never machine-translated, just made visible).
    var origBox = root.querySelector('[data-lss-opt-orig]');
    if (origBox) {
      origBox.addEventListener('change', function () {
        state.showOriginal = !!origBox.checked;
        setShowOriginal(state.showOriginal);
        if (state.lastResearchJson) setOut(buildResearchHtml(state.lastResearchJson, lssLang()));
      });
    }
  }

  function render() {
    if (!root) return;
    const previous = root.querySelector('#lssBody');
    const expanded = previous && !previous.hidden;
    const input = root.querySelector('[data-lss-input]')?.value ?? state.lastQuery;
    const draft = root.querySelector('[data-lss-rinput]')?.value ?? state.lastResearch;
    const extras = root.querySelector('.lss-extras')?.open || false;
    var lang = lssLang();
    root.dataset.locale = lssLocale();
    root.lang = lssLocale();
    root.dir = lssLocale()==='ar' ? 'rtl' : 'ltr';
    root.setAttribute('aria-label', S('title',lang));
    root.innerHTML = panelHtml(lang);
    if (window.VisableLegalCopy?.names) {
      const title = root.querySelector('[data-lss-toggle]');
      const header = document.createElement('div');
      const select = document.createElement('select');
      header.className = 'lss-bar';
      title.before(header);
      header.append(title,select);
      select.id = 'lssLanguage';
      select.setAttribute('aria-label','Language / 언어');
      for (const [code,name] of window.VisableLegalCopy.names) select.add(new Option(name,code));
      select.value = lssLocale();
      select.onchange = () => {
        displayLocale=select.value;
        render();
        root.querySelector('#lssLanguage').focus({preventScroll:true});
      };
    }
    root.querySelector('[data-lss-input]').value = input;
    root.querySelector('[data-lss-rinput]').value = draft;
    root.querySelector('[data-lss-opt-prec]').checked = state.includePrecedents;
    root.querySelector('[data-lss-opt-orig]').checked = state.showOriginal;
    root.querySelector('.lss-extras').open = extras;
    state.useSynthesis = false;
    wire();
    syncDepthUI();
    syncVisaContextUI();
    // Re-open when this is the selected workspace route.  Previously the
    // sidebar took users to the research screen and then made them discover a
    // second collapsed disclosure before they could search.
    var routeOpen = false;
    try {
      routeOpen = (location.hash === '#legalSourceSearchRoot')
        || !!(document.body && document.body.classList.contains('wm-research-open'));
    } catch (e) { routeOpen = false; }
    if (state.lastQuery || state.lastResearch || routeOpen || expanded) {
      var body = root.querySelector('#lssBody');
      var toggle = root.querySelector('[data-lss-toggle]');
      if (body) body.removeAttribute('hidden');
      if (toggle) toggle.setAttribute('aria-expanded', 'true');
      setTab(state.kind);
      if (activeRun) {
        status(ui('waiting','검색 중…','Searching…'));
        setOut(buildResultsHtml('loading',state.kind,[],lang));
      }
    }
    controls();
  }

  function mount() {
    root = document.getElementById('legalSourceSearchRoot');
    if (!root) return false;
    if (!root.classList.contains('lss-root')) root.classList.add('lss-root');
    // index.html's Waymaker CTA hands the status over in the URL
    // (buildWaymakerHandoffUrl → ?visa_code=…). Picking it up here is what makes
    // the chip appear on a cold load rather than only after an in-page handoff.
    try {
      var p = new URLSearchParams(location.search);
      state.visaContext = normalizeVisaContext(p.get('visa_code'));
    } catch (e) { /* non-fatal: no context rather than a wrong one */ }
    render();
    return true;
  }

  // Expose a tiny runtime surface for the DOM smoke test + future integrations.
  api.mount = mount;
  api.setShowOriginal = setShowOriginal;
  api.doSearch = function (q) { if (root) doSearch(q); };
  api.doResearch = function (q) { if (!root && !mount()) return; setTab('research'); doResearch(q); };
  api.openPanel = function () {
    if (!root && !mount()) return;
    var bodyEl = root.querySelector('#lssBody');
    var toggleEl = root.querySelector('[data-lss-toggle]');
    if (bodyEl) bodyEl.removeAttribute('hidden');
    if (toggleEl) toggleEl.setAttribute('aria-expanded', 'true');
  };
  api.openWith = function (q, kind) {
    if (!root && !mount()) return;
    api.openPanel();
    setTab(kind);
    doSearch(q);
  };
  api.leavePanel = function () {
    if (!root) return;
    stopRun();
    state.useSynthesis = false;
    syncSynthToggle();
    showSaved();
  };
  window.addEventListener('pagehide', () => { if (root) resetLookup(); });
  // Waymaker → Legal Research handoff (§6): open the Research tab prefilled with
  // the visa code + question + suggested depth, then run.
  api.openResearch = function (opts) {
    opts = opts || {};
    if (!root && !mount()) return;
    var bodyEl = root.querySelector('#lssBody');
    var toggleEl = root.querySelector('[data-lss-toggle]');
    if (bodyEl) bodyEl.removeAttribute('hidden');
    if (toggleEl) toggleEl.setAttribute('aria-expanded', 'true');
    var q = String(opts.question || opts.query || '').trim();
    // The status code becomes a visible, removable chip (434:33) rather than an
    // invisible prefix on the question. doResearch() still sends it upstream.
    setVisaContext(opts.visaCode);
    if (opts.depth && DEPTHS.indexOf(opts.depth) !== -1) { state.researchDepth = opts.depth; state.depthManual = true; }
    setTab('research');
    var ri = root.querySelector('[data-lss-rinput]');
    if (ri) ri.value = q;
    syncDepthUI();
    if (q) doResearch(q);
    try { if (root.scrollIntoView) root.scrollIntoView({ block: 'start' }); } catch (e) { /* non-fatal */ }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
  function syncLanguage() {
    displayLocale = '';
    if (root && root.dataset.locale !== lssLocale()) render();
  }
  window.addEventListener('paradiso-language-applied', syncLanguage);
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(syncLanguage).observe(document.documentElement, {attributes:true,attributeFilter:['lang']});
  }

  // Decoupled integration seam (§5): Waymaker answers / scenario results can
  // suggest a source check by dispatching
  //   window.dispatchEvent(new CustomEvent('paradiso:legal-search', {detail:{query:'결혼이민 F-6', kind:'laws'}}))
  // which opens this panel and runs the search — without coupling to (or
  // weakening) the gated /api/ask answer pipeline.
  window.addEventListener('paradiso:legal-search', function (e) {
    var d = (e && e.detail) || {};
    if (d && d.query) { try { api.openWith(d.query, d.kind); } catch (err) { /* non-fatal */ } }
  });

  // Richer handoff: open the Legal Research tab prefilled (visa code + question +
  // depth). Dispatched by Waymaker answers via the "법령·판례 기준으로 더 분석하기 /
  // Analyze with legal sources" action.
  //   window.dispatchEvent(new CustomEvent('paradiso:legal-research',
  //     {detail:{question:'...', visaCode:'F-6', depth:'pro'}}))
  window.addEventListener('paradiso:legal-research', function (e) {
    var d = (e && e.detail) || {};
    if (d && (d.question || d.query)) {
      try { api.openResearch({ question: d.question || d.query, visaCode: d.visaCode, depth: d.depth }); }
      catch (err) { /* non-fatal */ }
    }
  });
})();
