// Approved edition, not a determination of personal eligibility. The manual
// reader and the page-anchored PDF have separate editions and separate links.
var VisableEvidence = (() => {
'use strict';
/**
 * @typedef {{id:string, label:string[], condition:string[], kind:PrepRequirement['kind'], sourceId:string, revision:string}} EvidenceRow
 * @typedef {{id:string, code:string, procedure:string, title:string[], line:number, requirements:string[]}} PendingNotice
 * @typedef {{title:string[], article:string, href:string, effective:string, bodyReview:string, bodyCheckedAt:string}} LawRef
 * @typedef {PrepEvidenceRef & {reviewedAt?:string, pages?:number[], scope?:string, reviewState?:string, previousBodyCheckedAt?:string}} Ref
 * @typedef {{title:string, version:string, conditions:string[], requirements:(PrepRequirement & {labelKo:string})[], sources:Ref[], supported:boolean}} PrepEvidence
 */
/** @type {{edition:string, reviewedAt:string, source:string, pdf:string, scopes:Record<string,string[]>, laws:Record<string,LawRef>,
 * reader:{date:string,id:string,state:string}, pending:PendingNotice[], pages:Record<string,number[]>, rows:Record<string,EvidenceRow[]>}} */
// BEGIN PINNED EVIDENCE
const data = {
  "edition": "2026-11-02",
  "reviewedAt": "2026-11-03",
  "source": "stay_manual_2026_11_02_pdf",
  "pdf": "docs/source-manuals/2026-11-02/stay_manual_261102.pdf",
  "scopes": {
    "D-2": [
      "D-2",
      "D-2-1",
      "D-2-2",
      "D-2-3",
      "D-2-4",
      "D-2-5",
      "D-2-6",
      "D-2-7",
      "D-2-8"
    ],
    "D-1": [
      "D-1"
    ],
    "F-3": [
      "F-3",
      "F-3-1"
    ],
    "E-7": [
      "E-7",
      "E-7-1",
      "E-7-2",
      "E-7-3",
      "E-7-4"
    ]
  },
  "laws": {
    "act_36": {
      "title": [
        "출입국관리법",
        "Immigration Act"
      ],
      "article": "제36조",
      "href": "https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=290729",
      "effective": "2026-10-02",
      "bodyReview": "PREVIOUS_VERSION_SUMMARY_ONLY",
      "bodyCheckedAt": "2026-09-22"
    },
    "rule_49_3": {
      "title": [
        "출입국관리법 시행규칙",
        "Enforcement Rule of the Immigration Act"
      ],
      "article": "제49조의3",
      "href": "https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=291289",
      "effective": "2026-10-23",
      "bodyReview": "PREVIOUS_VERSION_SUMMARY_ONLY",
      "bodyCheckedAt": "2026-09-22"
    }
  },
  "reader": {
    "date": "2026-12-04",
    "id": "stay_manual_2026_12_04_reader_md",
    "state": "needs_review"
  },
  "pending": [
    {
      "id": "s-f4-adaptation-program-targets",
      "code": "F-4",
      "procedure": "registration",
      "title": [
        "재외동포(F-4): 조기적응프로그램 이수 대상과 제출 유예 범위 문구 변경",
        "Overseas Korean (F-4): wording on who must complete the early adaptation program and on the deferral"
      ],
      "line": 15259,
      "requirements": []
    },
    {
      "id": "s-f4-residence-report-exemption-wording",
      "code": "F-4",
      "procedure": "registration",
      "title": [
        "재외동포(F-4) 거소신고: 조기적응프로그램 이수증 각주 문구 변경",
        "Overseas Korean (F-4) residence report: footnote on the early adaptation program certificate reworded"
      ],
      "line": 15269,
      "requirements": []
    }
  ],
  "pages": {
    "D-2.extension": [
      43,
      44
    ],
    "D-2.registration": [
      44,
      45
    ],
    "D-1.extension": [
      33,
      34
    ],
    "D-1.registration": [
      34
    ],
    "F-3.extension": [
      433
    ],
    "F-3.registration": [
      433
    ],
    "E-7.extension": [
      228
    ],
    "E-7.registration": [
      230
    ]
  },
  "rows": {
    "D-2.extension": [
      {"id": "extension.app_form", "label": ["신청서", "Application form"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "7238d7d555a6"},
      {"id": "extension.passport", "label": ["여권", "Passport"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "b3bceae4e12c"},
      {"id": "extension.arc", "label": ["외국인등록증", "Residence card (ARC)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "2201e1c7ac59"},
      {"id": "extension.fee", "label": ["수수료", "Fee"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "fc1df1ba4bad"},
      {"id": "extension.course_completion_cert", "label": ["수료증명서, 지도교수 및 유학담당자 확인서", "Course completion certificate; adviser and international-office confirmation"], "kind": "conditional", "condition": ["수료 관련 서류가 현재 학업 단계에 어떻게 적용되는지 학교에 확인하세요.", "Ask your school how the listed completion documents apply to your stage of study."], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "06653b008a83"},
      {"id": "extension.academic_progress_proof", "label": ["학업을 정상적으로 수행하고 있음을 입증하는 서류(재학증명서, 성적증명서, 출석확인서 등)", "Proof of normal academic progress (enrollment, transcript, attendance)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "a39cc9097ac9"},
      {"id": "extension.finance_proof", "label": ["재정입증 서류", "Proof of finances"], "kind": "conditional", "condition": ["대학 인증, 성적, 국적에 따라 생략 가능 여부를 확인하세요. 43쪽의 제외 대상도 확인하세요.", "Check university accreditation, grades and nationality, including exclusions on p. 43, before omitting proof."], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "2711b1aec637"},
      {"id": "extension.residence_proof", "label": ["체류지 입증서류", "Proof of residence"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "7a1f833ca61c"}
    ],
    "D-2.registration": [
      {"id": "registration.app_form", "label": ["신청서", "Application form"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "71e92f29f749"},
      {"id": "registration.passport_and_copy", "label": ["여권 및 사본 1부", "Passport and one copy"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "e11af003e294"},
      {"id": "registration.photo", "label": ["표준규격 사진 1매", "One standard-size photo"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "11ecd18d36be"},
      {"id": "registration.fee", "label": ["수수료", "Fee"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "7a894d973863"},
      {"id": "registration.enrollment_or_research_cert", "label": ["재학(연구생)증명서", "Enrollment (research student) certificate"], "kind": "conditional", "condition": ["대학 인증과 개별·단체 접수 방식에 따라 45쪽의 대체서류를 확인하세요.", "Check p. 45 for substitutions by accreditation and individual or group filing."], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "a6f50d6224e7"},
      {"id": "registration.residence_proof", "label": ["체류지 입증서류", "Proof of residence"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "89011312c173"}
    ],
    "D-1.extension": [
      {"id": "extension.d-1.app_form_34", "label": ["통합신청서 (별지 제34호 서식)", "Integrated application form (Form 34)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "b497cb292625"},
      {"id": "extension.d-1.passport_original", "label": ["여권 원본", "Passport (original)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "e9577187f126"},
      {"id": "extension.d-1.arc", "label": ["외국인등록증", "Residence card (ARC)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "f88af121f732"},
      {"id": "extension.d-1.fee", "label": ["수수료", "Fee"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "344bcf21a77f"},
      {"id": "extension.d-1.training_schedule", "label": ["연수기관이 작성한 연수일정표", "Training schedule prepared by the institution"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "b24b4dc3aa52"},
      {"id": "extension.d-1.culture_org_proof", "label": ["사업자등록증 등 문화예술단체 입증서류", "Business registration or other proof of the arts organization"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "901b74c64bc7"},
      {"id": "extension.d-1.residence_proof", "label": ["체류지 입증서류", "Proof of residence"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "c6cb6a438b1a"},
      {"id": "extension.d-1.training_cert", "label": ["연수증명서", "Training certificate"], "kind": "conditional", "condition": ["추가서류로 표시됩니다. 제출 대상인지 관할 관서에 확인하세요.", "Listed as additional. Check with the immigration office whether it applies."], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "ece4587a51af"}
    ],
    "D-1.registration": [
      {"id": "registration.d-1.app_form_34", "label": ["통합신청서 (별지 제34호 서식)", "Integrated application form (Form 34)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "89cee2e6b59e"},
      {"id": "registration.d-1.passport_original", "label": ["여권 원본", "Passport (original)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "39d84d2e10e9"},
      {"id": "registration.d-1.photo", "label": ["표준규격 사진 1매", "One standard-size photo"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "fa5deed2d8db"},
      {"id": "registration.d-1.fee", "label": ["수수료", "Fee"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "8304d14b636e"},
      {"id": "registration.d-1.culture_org_proof", "label": ["사업자등록증 등 문화예술단체 입증서류", "Business registration or other proof of the arts organization"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "99d5483287b2"},
      {"id": "registration.d-1.residence_proof", "label": ["체류지 입증서류", "Proof of residence"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "09ddad8b19ea"}
    ],
    "F-3.extension": [
      {"id": "extension.f-3.app_form_34", "label": ["통합신청서 (별지 제34호 서식)", "Integrated application form (Form 34)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "d4ce5331ed92"},
      {"id": "extension.f-3.passport", "label": ["여권", "Passport"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "3c73495b8eb3"},
      {"id": "extension.f-3.arc", "label": ["외국인등록증", "Residence card (ARC)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "a2fc105fa779"},
      {"id": "extension.f-3.fee", "label": ["수수료", "Fee"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "781e5113be31"},
      {"id": "extension.f-3.residence_proof_f3", "label": ["체류지 입증서류(임대차계약서, 부동산 등기부등본, 전세계약서, 매매계약서 등 및 숙소제공 확인서)", "Proof of residence (lease, property register, jeonse/sale contract, accommodation confirmation)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "e61ef22ee2d4"},
      {"id": "extension.f-3.spouse_or_parent_arc", "label": ["배우자 또는 부모의 외국인등록증", "Spouse's or parent's residence card"], "kind": "conditional", "condition": ["추가서류로 표시됩니다. 제출 대상인지 관할 관서에 확인하세요.", "Listed as additional. Check with the immigration office whether it applies."], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "9126f42bf6a0"}
    ],
    "F-3.registration": [
      {"id": "registration.f-3.app_form_34", "label": ["통합신청서 (별지 제34호 서식)", "Integrated application form (Form 34)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "07c1abd56906"},
      {"id": "registration.f-3.passport", "label": ["여권", "Passport"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "1f2f3a17deb4"},
      {"id": "registration.f-3.photo", "label": ["표준규격 사진 1매", "One standard-size photo"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "9c622b31dea9"},
      {"id": "registration.f-3.fee", "label": ["수수료", "Fee"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "98529c91b911"},
      {"id": "registration.f-3.family_relation_f3_reg", "label": ["가족관계 입증서류(연장 등 추가 체류허가가 필요한 경우에만 제출, 공적확인 불요, 사본 제출 가능)", "Proof of family relationship (only when a further permit such as an extension is needed; no legalisation; copies accepted)"], "kind": "conditional", "condition": ["연장 등 추가 체류허가가 필요한 경우", "Only when a further permit such as an extension is needed"], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "bf81325db36b"},
      {"id": "registration.f-3.residence_proof", "label": ["체류지 입증서류", "Proof of residence"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "fecc45671393"}
    ],
    "E-7.extension": [
      {"id": "extension.e-7.app_form_34", "label": ["통합신청서 (별지 제34호 서식)", "Integrated application form (Form 34)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "02cbd481ecb8"},
      {"id": "extension.e-7.passport", "label": ["여권", "Passport"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "700875d295e1"},
      {"id": "extension.e-7.arc", "label": ["외국인등록증", "Residence card (ARC)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "33b4a2a1602b"},
      {"id": "extension.e-7.fee", "label": ["수수료", "Fee"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "95e1fbf329f0"},
      {"id": "extension.e-7.employment_contract", "label": ["고용계약서", "Employment contract"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "08a5e67bd60c"},
      {"id": "extension.e-7.income_cert", "label": ["개인 소득금액 증명(소득금액증명원 또는 근로소득원천징수부)", "Personal income certificate (tax office certificate or withholding ledger)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "bc8c3c7d89d0"},
      {"id": "extension.e-7.business_reg_or_corp", "label": ["사업자등록증 사본 또는 법인등기부등본", "Business registration copy or corporate register"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "0dfe6c29f25b"},
      {"id": "extension.e-7.guarantor_original_occupations", "label": ["신원보증서 원본", "Letter of guarantee (original)"], "kind": "conditional", "condition": ["매뉴얼 228쪽 ⑤에 열거된 직종에 한합니다. 세부 직종과 코드를 확인하세요.", "Only for occupations listed under ⑤ on p. 228. Check the job description and code."], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "74eb24363b36"},
      {"id": "extension.e-7.residence_proof", "label": ["체류지 입증서류", "Proof of residence"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "2888f13d7c31"},
      {"id": "extension.e-7.employer_tax_certs", "label": ["고용주 납부내역증명, 납세증명서, 지방세 납세증명서", "Employer's payment record, tax clearance and local tax certificates"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "23131e8b3fbb"}
    ],
    "E-7.registration": [
      {"id": "registration.e-7.app_form_34", "label": ["통합신청서 (별지 제34호 서식)", "Integrated application form (Form 34)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "ba6bd072bb93"},
      {"id": "registration.e-7.passport_original", "label": ["여권 원본", "Passport (original)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "e2f6d4219ea3"},
      {"id": "registration.e-7.photo", "label": ["표준규격 사진 1매", "One standard-size photo"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "aba9f28cf6fb"},
      {"id": "registration.e-7.fee", "label": ["수수료", "Fee"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "bb48ec7dd5c5"},
      {"id": "registration.e-7.biz_reg_vat", "label": ["'부가가치세법'에 따른 사업자등록증", "Business registration certificate (VAT Act)"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "0ef192331cd3"},
      {"id": "registration.e-7.recruit_medical_e7", "label": ["채용신체검사서(외국인학교 등의 교사만 해당)", "Pre-employment medical report (foreign-school teachers etc. only)"], "kind": "conditional", "condition": ["외국인학교 등의 교사인 경우만", "Teachers at foreign schools etc. only"], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "c443cf8a4f5e"},
      {"id": "registration.e-7.residence_proof", "label": ["체류지 입증서류", "Proof of residence"], "kind": "required", "condition": ["", ""], "sourceId": "stay_manual_2026_11_02_pdf", "revision": "b801675b64a3"}
    ],
    "COMMON.address": [
      {"id": "address.residence_change_form", "label": ["체류지 변경신고서 (통합신청서 별지 제34호 서식 / 주민센터 제출 시 별지 제34호의4~8 서식)", "Change-of-residence report (integrated form 34 at the immigration office; forms 34-4 to 34-8 at the community centre)"], "kind": "conditional", "condition": ["등록외국인 신고인지 확인하고 접수처에 맞는 서식을 선택하세요.", "Check whether you are reporting as a registered foreign resident and confirm the form with the receiving office."], "sourceId": "rule_49_3", "revision": "71ab9f67fe99"},
      {"id": "address.arc", "label": ["외국인등록증", "Residence card (ARC)"], "kind": "conditional", "condition": ["방문·온라인 신고에 따라 등록증 제시 방법을 확인하세요.", "Check how to present your residence card for an in-person or online report."], "sourceId": "act_36", "revision": "c2132d3535cd"},
      {"id": "address.residence_move_proof", "label": ["체류지를 이전한 사실을 확인할 수 있는 서류", "A document confirming the move to the new residence"], "kind": "conditional", "condition": ["임대차계약서, 매매계약서 등 인정되는 서류 중 해당하는 한 가지를 확인하세요.", "Confirm one accepted proof, such as a lease or sale contract."], "sourceId": "rule_49_3", "revision": "0449518289c4"}
    ]
  }
};
// END PINNED EVIDENCE

const titles = {
  extension: ['체류기간 연장', 'Extension of stay'],
  registration: ['외국인등록', 'Foreign resident registration'],
  address: ['체류지 변경 신고', 'Change of residence']
};
const warning = [
  'D-2 공통 안내입니다. 본인 세부자격과 추가·면제 서류는 관할 출입국관서에 확인하세요.',
  'General D-2 guidance. Confirm your specific status, additional documents and exemptions with the immigration office.'
];
const unsupported = [
  '이 비교표는 D-1, D-2, E-7, F-3의 일부 경우만 다룹니다. 선택한 세부자격의 서류는 원문에서 확인하세요.',
  'Coverage is limited to selected D-1, D-2, E-7 and F-3 cases. Check the manual for this specific status.'
];
const notes = {
  extension: [
    ['재학·수료·휴학 중 어느 경우인가요? 휴학 사유와 야간·주말 수업에 따른 제한 및 예외는 43쪽을 확인하세요.',
     'Are you enrolled, finished with coursework or on leave? See p. 43 for restrictions and exceptions for leave, evening or weekend classes.'],
    warning
  ],
  registration: [
    ['처음 등록하시나요? 이미 등록한 뒤 학교나 여권 정보가 바뀌었다면 45쪽의 등록사항 변경신고를 확인하세요.',
     'Registering for the first time? For school or passport changes after registration, see the separate report on p. 45.'],
    warning
  ],
  address: [
    ['외국인등록 후 이사한 경우를 위한 확인 목록입니다. 국내거소를 신고한 경우에는 거소이전신고 절차를 확인하세요.',
     'For moves after foreign resident registration. If you filed a domestic residence report, check the separate domestic residence change procedure.'],
    ['출입국관서와 주민센터의 서식이 다릅니다. 법령 본문 재확인 전이므로 접수처에 서식과 첨부서류를 확인하세요.',
     'Immigration offices and community centres use different forms. The legal text is pending recheck. Confirm forms and attachments with the receiving office.']
  ]
};

/** @param {PrepProcedure} procedure @param {string} [current] @param {string} [lang] @returns {PrepEvidence} */
function get(procedure, current = '', lang = 'ko') {
  if (!Object.prototype.hasOwnProperty.call(titles, procedure)) throw new RangeError('Unknown procedure');
  const i = lang === 'ko' ? 0 : 1;
  const code = typeof current === 'string' ? current.trim().toUpperCase() : '';
  const address = procedure === 'address';
  const domestic = /^F-4(?:-|$)/.test(code);
  const base = address ? 'COMMON' : Object.keys(data.scopes).find(group => data.scopes[group].includes(code));
  const key = base + '.' + procedure;
  const supported = address ? !domestic : Boolean(base);
  const section = procedure === 'extension' ? 'extend' : 'reg';
  /** @type {Ref[]} */
  const sources = [];
  let conditions = notes[procedure];
  if (address && !domestic) {
    for (const [id, law] of Object.entries(data.laws)) {
      sources.push({
        id, title: law.title[i], version: law.effective,
        location: law.article + (i ? ' · recheck current text' : ' · 본문 확인 필요'),
        href: law.href, effective: law.effective, reviewState: law.bodyReview,
        previousBodyCheckedAt: law.bodyCheckedAt
      });
    }
  } else if (base && !address) {
    const pages = data.pages[key];
    const first = pages[0];
    const location = base + ' · ' + (i ? (pages.length > 1 ? 'pp. ' : 'p. ') : '') + pages.join('–') + (i ? '' : '쪽');
    if (base !== 'D-2') {
      conditions = [[
        base + ' 공통 안내입니다. 세부자격과 추가·면제 서류는 관할 출입국관서에 확인하세요.',
        'General ' + base + ' guidance. Confirm your specific status, additional documents and exemptions with the immigration office.'
      ]];
      if (base === 'E-7') conditions.push(procedure === 'extension' ?
        ['신원보증서 대상 직종과 협정상 특례 적용 여부를 확인하세요.', 'Check the occupation list for guarantees and any treaty exceptions.'] :
        ['외국인학교 등의 교사에 해당하는지 확인하세요.', 'Check whether the teaching role at a foreign school or similar institution applies.']);
    }
    sources.push({
      id: data.source, title: i ? 'Stay manual · PDF' : '외국인체류 안내매뉴얼 · PDF',
      version: data.edition, location, pages: pages.slice(),
      href: data.pdf + '#page=' + first, reviewedAt: data.reviewedAt, scope: base
    });
    sources.push({
      id: data.reader.id, reviewState: data.reader.state, title: i ? 'Compare reader edition · review pending' : '다른 판본과 대조 · 검토 중',
      version: data.reader.date, location: base + ' · ' + titles[procedure][i],
      href: 'manual.html?from=prepare#c-' + base + '.s.' + section
    });
  } else {
    conditions = address ? [[
      '국내거소신고를 한 경우 거소이전신고 절차와 적용 서식을 확인하세요. 일반 체류지 변경 목록을 적용하지 않았습니다.',
      'If you reported domestic residence, verify the separate change procedure and form. The general address checklist is excluded.'
    ]] : [unsupported];
    sources.push({
      id: data.reader.id, reviewState: data.reader.state, title: i ? 'Manual reader · review pending' : '매뉴얼 열기 · 검토 중',
      version: data.reader.date, location: domestic ? (i ? 'Overseas Koreans' : '동포') : (i ? 'Contents' : '목차'),
      href: 'manual.html?from=prepare' + (domestic ? '#c-dongpo.s' : '')
    });
  }
  const notices = data.pending.filter(r => r.procedure === procedure &&
    (r.code === code || r.code === base || (r.code === 'F-4' && domestic)));
  return {
    title: titles[procedure][i],
    version: supported && !address ? data.edition : sources.map(s => s.version).join('/'),
    conditions: conditions.map(row => row[i]).concat(notices.map(r =>
      (i ? 'Pending review · ' : '변경 문구 검토 중 · ') + r.title[i])),
    requirements: supported ? data.rows[key].map(row => ({
      ...row, label: row.label[i], labelKo: row.label[0], condition: row.condition[i]
    })) : [],
    sources, supported
  };
}

/** @param {HTMLElement} host @param {string} current @param {string} [lang] @param {string} [target] */
function compare(host, current, lang = 'ko', target = '') {
  const doc = host.ownerDocument;
  const i = lang === 'ko' ? 0 : 1;
  /** @param {string} ko @param {string} en */
  const pick = (ko, en) => i ? en : ko;
  /** @template {keyof HTMLElementTagNameMap} T
   * @param {HTMLElement | DocumentFragment} parent @param {T} tag @param {string} [text] */
  function append(parent, tag, text) {
    const node = doc.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  }
  const panel = doc.createDocumentFragment();
  const context = append(panel, 'p');
  append(context, 'span', pick('현재 자격 ', 'Current status '));
  append(context, 'bdi', current || pick('미확인', 'Unknown'));
  if (target) {
    append(context, 'span', pick(' · 목표 자격 ', ' · Target '));
    append(context, 'bdi', target);
    append(panel, 'p', pick('현재 자격 기준 비교이며 목표 자격으로의 변경 가능성은 판단하지 않습니다.',
                            'This compares your current status only. It does not assess eligibility to switch.'));
  }
  const filter = append(panel, 'label', pick('표에 표시할 절차 ', 'Show in table '));
  const select = append(filter, 'select');
  append(select, 'option', pick('전체 비교', 'Compare all')).value = 'all';
  const table = append(panel, 'table');
  table.className = 'prep-comparison';
  table.lang = i ? 'en' : 'ko';
  table.dir = 'ltr';
  append(table, 'caption', pick('절차별 확인할 조건과 서류', 'Conditions and documents by procedure'));
  /** @type {PrepProcedure[]} */
  const procedures = ['extension', 'registration', 'address'];
  const columns = procedures.map(proc => get(proc, current, lang));
  for (const [idx, col] of columns.entries()) append(select, 'option', col.title).value = procedures[idx];
  const header = append(append(table, 'thead'), 'tr');
  append(header, 'th', pick('비교 항목', 'Compare')).scope = 'col';
  for (const col of columns) append(header, 'th', col.title).scope = 'col';
  const body = append(table, 'tbody');
  /** @param {string} title @param {(td: HTMLTableCellElement,col: PrepEvidence)=>void} render */
  function row(title, render) {
    const tr = append(body, 'tr');
    append(tr, 'th', title).scope = 'row';
    for (const col of columns) render(append(tr, 'td'), col);
  }
  row(pick('상황', 'Situation'), (td, col) => {
    col.conditions.forEach(line => append(td, 'p', line));
  });
  row(pick('기본 서류·비용', 'Listed items'), (td, col) => {
    const required = col.requirements.filter(r => r.kind === 'required');
    td.textContent = required.length ? required.map(r => r.label).join(i ? ', ' : ' · ') :
      pick('확정 목록 없음', 'No confirmed list');
  });
  row(pick('적용 여부 확인', 'Check applicability'), (td, col) => {
    const optional = col.requirements.filter(r => r.kind !== 'required');
    if (!optional.length) td.textContent = pick('원문 확인', 'Check source');
    for (const item of optional) {
      const detail = append(td, 'details');
      append(detail, 'summary', item.label);
      append(detail, 'p', item.condition);
    }
  });
  row(pick('근거와 판본', 'Sources and editions'), (td, col) => {
    for (const source of col.sources) {
      const a = append(td, 'a', [source.title, source.location, source.version].join(' · '));
      a.href = source.href;
      if (source.href.startsWith('manual.html')) {
        a.href = source.href.replace('?from=prepare', '?from=prepare&return=compare');
        a.onclick = event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          // Only fixed positions in the table, never codes or user text.
          const link = Array.from(host.querySelectorAll('a')).indexOf(a);
          const column = select.selectedIndex;
          try {
            history.replaceState({...history.state, prepComparison:{link, column}}, '');
          } catch { /* Normal browser navigation remains available. */ }
        };
      } else {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
    }
  });
  select.onchange = () => {
    const position = select.selectedIndex;
    table.toggleAttribute('data-single', position > 0);
    for (const tr of table.rows) {
      for (const cell of tr.cells) cell.hidden = Boolean(position && cell.cellIndex && cell.cellIndex !== position);
    }
  };
  host.lang = i ? 'en' : 'ko';
  host.dir = 'ltr';
  host.replaceChildren(panel);
  if (host.clientWidth && host.clientWidth < 575) {
    const selected = typeof VisablePrep !== 'undefined' ? VisablePrep.get()?.task.procedure : undefined;
    select.value = selected || 'extension';
    select.dispatchEvent(new Event('change'));
  }
}

/** Restore only the comparison link that opened a local source reader.
 * @param {HTMLElement} host */
function resume(host) {
  host.id = 'compare';
  const marker = history.state?.prepComparison;
  const details = host.closest('details');
  if (!details) return;
  if (location.hash === '#compare' && !marker) {
    details.open = true;
    return;
  }
  if (!marker || !Number.isInteger(marker.column) || marker.column < 0 || marker.column > 3 ||
      !Number.isInteger(marker.link) || marker.link < 0 || marker.link > 5) return;
  try { history.replaceState({...history.state, prepComparison:null}, ''); } catch { return; }
  details.addEventListener('toggle', () => {
    const select = host.querySelector('select');
    if (!select) return;
    select.selectedIndex = marker.column;
    select.dispatchEvent(new Event('change'));
    const anchor = host.querySelectorAll('a')[marker.link];
    if (!anchor || !anchor.getClientRects().length) return;
    anchor.focus({preventScroll:true});
    anchor.scrollIntoView({block:'center', inline:'nearest'});
  }, {once:true});
  details.open = true;
}

return Object.freeze({ get, compare, resume });
})();
