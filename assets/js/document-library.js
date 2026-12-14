/* A descriptive lookup only. Never use these matches to add a requirement,
   infer an alternative or change a procedure's checklist. */
(function () {
  'use strict';
  const refs = new Map(Object.entries({
    app_form_34:'app_form', app_form:'app_form', passport:'passport', passport_and_copy:'passport',
    arc:'id', arc_existing_original:'id', photo:'photo', photo_reissue:'photo', residence_proof:'address', residence_move_proof:'address',
    employment_contract:'emp_contract', family_relation_cert:'fam_rel', tb_cert:'tb',
    enrollment_cert:'enroll', student_enrollment_proof:'enroll', finance_proof:'finance',
    income_proof:'inc_proof', guarantor:'guarantee', residence_change_form:'address_change',
    passport_original:'passport_org', passport_copy:'passport_copy', passport_and_arc:'passport_and_arc',
    fee:'fee_generic', business_reg:'biz_reg', business_reg_copy:'biz_reg', occupation_report:'job_report',
    tax_clearance:'tax_cert', job_plan:'job_search_plan', resident_reg:'resident_reg', photo1:'standard_photo_one',
    overseas_criminal_record:'crim', app_form_dongpo:'form_f04', residence_proof_f3:'address'
  }));
  const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[\s·(),.‐‑–—-]/g,'');
  let catalogue = [], request, masterRequest, helpRequest, modal, origin, incomplete=false, visit=0;
  const text = () => window.VisableJourneyText?.() || {docs:'Documents',search:'Search',back:'Back',close:'Close',retry:'Retry',more:'More',source:'Sources'};
  const locales = new Set('ko en zh-CN zh-TW vi id ja tl ru fr es ar de tr uk'.split(' '));
  const locale = () => locales.has(document.documentElement.lang) ? document.documentElement.lang : 'en';
  const ko = () => locale()==='ko';
  const localized = doc => doc.locale===locale() && doc.translation;
  // Dedicated Traditional Chinese is final copy. The general converter
  // is for labels inherited from Simplified Chinese, not these entries.
  function authored(node) {
    if (locale()==='zh-TW') node.dataset.s2t='off';
    return node;
  }
  const title = doc => ko() ? doc.ko : localized(doc) || doc.en || doc.ko;
  const docLang = doc => ko() ? 'ko' : localized(doc) ? locale() : doc.en ? 'en' : 'ko';
  // Accent folding is for discovery only. Never fold or fuzzy-match a checklist rule.
  const fold = value => normalize(value).normalize('NFD').replace(/[\u0300-\u036f\u064B-\u065F\u0670]/g,'')
    .normalize('NFC').replace(/[’'ʼ]/g,'').replace(/ı/g,'i').replace(/đ/g,'d').replace(/僱主/g,'雇主');
  const groups = {
    passport:'passport passport_copy passport_org passport_and_arc passport_change',
    card:'id arc_reissue form_f09',
    address:'address accom form_f06',
    form:'app_form address_change unified_application_form_change visa_application_form guarantee form_f04 form_f10 form_f11 form_f12 form_f13 form_f14',
    photo:'photo photo_one_optional standard_photo_one',
    charge:'fee_generic fee fee_ext fee_new arc_fee',
    family:'fam_rel fam_rel_kr mar_rel basic family_guardian_proof',
    job:'emp_contract emp_certificate employment_proof',
    school:'enroll attend transcript',
    bank:'bank_bal',
    income:'income_tax inc_proof tax_cert tax vat',
    clinic:'health tb medical'
  };
  const hints=new Map(Object.entries(groups).flatMap(([key,list])=>list.split(' ').map(name=>['doc_'+name,key])));
  let words={}, language='', savedDate='';
  const translations=new Map();
  function terms(lang) {
    if (!translations.has(lang)) translations.set(lang,records('data/document_terms/'+lang+'.json').then(data=>{
      if (data.locale!==lang||data.version!==1||!data.tips?.pending || !data.tips?.proof ||
        (lang!=='ko' && !data.labels?.doc_passport)) throw Error('language');
      return data;
    }).catch(err=>{translations.delete(lang);throw err;}));
    return translations.get(lang);
  }
  // These are explanations of exact phrases in published checklists. Use
  // a distinct namespace: they cannot supply a required document identifier,
  // a procedure, a form preset, a translation of a partial match or an
  // automatic checkmark. Each source link is a fixed example, never a user's
  // selected status, draft or history.
  const examples = [
    ['identityCopy', '신분증 사본', 'Copy of an identity document', 'e-0640'],
    ['employerIdentity', '고용주 신분증', 'Employer’s identity document', 'e-0682'],
    ['drugTest', '마약검사확인서', 'Drug test certificate', 'r-0404'],
    ['designatedDrugTest', '법무부 지정 의료기관 마약검사확인서', 'Drug test certificate from a Ministry of Justice designated clinic', 'r-0413'],
    ['traffickingIndicators', '인신매매 피해 식별지표', 'Indicators of possible human trafficking', 'e-0682'],
    ['seasonalExtension', '체류기간 만료 계절근로자 체류기간 연장추천서', 'Extension recommendation for a seasonal worker near the end of their stay', 'e-0682'],
    ['travelInsurance', '여행자보험 가입증명서', 'Proof of travel insurance', 'r-0404'],
    ['pregnancy', '임신 시 임신진단서 또는 산모수첩', 'If pregnant, a pregnancy certificate or maternity record book', 'e-0713'],
    ['nonEmployment', '비취업서약서', 'Pledge not to work', 'e-0713'],
    ['schoolRegistration', '학교 사업자등록/고유번호증 사본', 'Copy of the school’s business registration / identification certificate', 'c-0093'],
    ['education', '최종학력 입증', 'Proof of highest completed education', 'c-0093'],
    ['companyRegistration', '투자기업등록증 사본', 'Copy of the investment company registration certificate', 'e-0625'],
    ['familyProof', '가족관계 입증서류', 'Proof of family relationship', 'e-0718'],
    ['taxPayment', '국세·지방세 납세', 'National and local tax payments', 'c-0156'],
  ];
  const phrases = new Map(examples.map(([key,ko])=>[ko.replace(/\s+/gu,''),'term_'+key]));
  phrases.set('가족관계입증','term_familyProof');
  function readingKey(label) {
    if (typeof label!=='string') return '';
    return phrases.get(label.normalize('NFC').replace(/\s+/gu,'')) || '';
  }
  const plain = (value,max) => typeof value==='string' && value.length<=max && value.trim() &&
    !/[<>\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value);
  function reading(pack,key) {
    const data=pack?.reading;
    const entry=data?.terms?.[key];
    if (!plain(data?.label,80) || !plain(data?.example,110) ||
        !plain(entry?.title,135) || !plain(entry?.meaning,360)) return null;
    return {name:entry.title, meaning:entry.meaning, label:data.label, example:data.example};
  }
  // Readers with existing source identifiers need only the current language,
  // not the full master, form catalogue or government guide. Share this fetch
  // with the detail sheet. A missing translation leaves the source untouched.
  async function labels(lang) {
    if (!locales.has(lang) || lang==='ko') return null;
    const pack = await terms(lang);
    const names=Object.fromEntries(Object.entries(pack.labels).filter(([id,title]) =>
      /^doc_[a-z0-9_]+$/.test(id) && plain(title,90)
    ));
    for (const [key] of examples) {
      const word=reading(pack,key);
      if (word) names['term_'+key]=word.name;
    }
    return Object.freeze(names);
  }
  const known = new Map();
  const familyId = key => ({
    F01:'doc_app_form', F07:'doc_guarantee', F08:'doc_address_change'
  })[key] || 'doc_form_'+key.toLowerCase();

  const enTitle = {
    doc_case_specific_evidence:'Evidence for your specific case',
    doc_change_reason_evidence:'Proof of the reason for a status change',
    doc_visa_application_form:'Visa application form (Annex 17)',
    doc_photo_one_optional:'One photo, if applicable',
    doc_fee_generic:'Fee',
    doc_passport_and_arc:'Passport and residence card',
    doc_status_specific_attachments:'Additional documents by status',
    doc_unified_application_form_change:'Integrated application for a change of status',
    doc_standard_photo_one:'One standard photo'
  };
  function index(master,help,families,pack) {
    known.clear();
    const groups = new Map();
    for (const item of master) {
      if (!item?.ko_name || !/^doc_[a-z0-9_]+$/.test(item.id)) continue;
      const key = normalize(item.ko_name);
      if (groups.has(key)) { known.set(item.id,groups.get(key)); continue; }
      const en = enTitle[item.id] || (item.en_name === 'Required Supporting Document' ? '' : item.en_name);
      const detail = help.find(x=>x.docIds?.includes(item.id) &&
        !(x.id==='accommodation_provision_confirmation' && families.some(f=>f.id==='F06')));
      const aliases = [item.ko_name,en];
      if (detail && detail.docIds[0] === item.id) aliases.push(detail.titleKo,detail.titleEn,...detail.aliasesKo,...detail.aliasesEn);
      // No unscoped fee amounts or generic instructions from older form records.
      const description = /^doc_.*fee/.test(item.id) || /필수|면제|개월|만원|\d+일 이내/.test(item.description) ? '' : item.description;
      const record = {id:item.id,ko:item.ko_name,en,description,detail,terms:aliases.filter(Boolean).map(normalize)};
      known.set(item.id,record);
      groups.set(key,record);
    }
    for (const family of families) {
      let doc = known.get(family.ref);
      if (!doc) {
        doc = {id:family.ref,ko:family.name.ko,en:family.name.en,terms:[]};
        if (family.id==='F06') {
          doc.detail=help.find(x=>x.id==='accommodation_provision_confirmation');
          if (doc.detail) doc.terms.push(...[doc.detail.titleKo,doc.detail.titleEn,...doc.detail.aliasesKo,...doc.detail.aliasesEn].map(normalize));
        }
        known.set(doc.id,doc);
        groups.set(normalize(doc.ko),doc);
      }
      doc.family=family;
      for (const pair of [family.name,family.short,family.number]) {
        doc.terms.push(normalize(pair.ko),normalize(pair.en));
      }
    }
    for (const [alias,id] of byName) known.get(id)?.terms.push(alias);
    words=pack?.tips||{};
    for (const [key,ko,en,example] of examples) {
      const word=reading(pack,key);
      if (!word || groups.has(normalize(ko))) continue;
      const item={id:'term_'+key,ko,en,word,example,terms:[ko,en,word.name],
        translation:word.name,locale:pack.locale};
      known.set(item.id,item);
      groups.set(normalize(ko),item);
    }
    catalogue = [...groups.values()];
    for (const doc of catalogue) {
      const translation=pack?.labels?.[doc.id];
      if (typeof translation==='string' && translation) {
        doc.translation=translation; doc.locale=pack.locale;
        doc.terms.push(translation);
      }
      doc.exact=new Set([doc.ko,doc.en,doc.translation,doc.family?.name.ko,doc.family?.name.en].filter(Boolean).map(fold));
      doc.terms=[...new Set(doc.terms.map(fold))];
    }
    return catalogue;
  }
  async function readJson(path,options) {
    const pending = new AbortController();
    const timer = setTimeout(()=>pending.abort(),10000);
    try {
      const response = await fetch(path,{...options,signal:pending.signal});
      if (!response.ok) throw Error('library');
      const snapshot=response.headers?.get('X-Visable-Snapshot-Date');
      if (/^\d{4}-\d{2}-\d{2}$/.test(snapshot) && (!savedDate||savedDate>snapshot)) savedDate=snapshot;
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  async function json(path,options) {
    const data = await readJson(path,options);
    if (!Array.isArray(data)||!data.length) throw Error('catalogue');
    return data;
  }
  // Also used by the existing source panel. Share in-flight reads and let
  // users retry a transient failure instead of caching a rejected promise.
  function help() {
    if (!helpRequest) helpRequest = json('data/document_help.json').catch(err=>{helpRequest=null;throw err;});
    return helpRequest;
  }
  function master() {
    if (!masterRequest) masterRequest = json('doc_master.json',{cache:'no-cache'}).catch(err=>{masterRequest=null;throw err;});
    return masterRequest;
  }
  let formRequest;
  function formCatalog() {
    if (!formRequest) formRequest=records('data/document_forms.json').then(({version,forms})=>{
      const ids=new Set();
      const named = item => ['ko','en'].every(key=>typeof item?.[key]==='string'&&item[key].length>0);
      if (version!==1 || !Array.isArray(forms) || !forms.length) throw Error('catalogue');
      for (const form of forms) {
        if (!/^F(?:0[14789]|1[0-5])$/.test(form?.id) && form?.id!=='F06') throw Error('family');
        if (ids.has(form.id) || form.ref!==familyId(form.id) || ![form.name,form.short,form.number,form.summary,form.where].every(named) ||
          !Array.isArray(form.editions)) throw Error('edition');
        ids.add(form.id);
        const valid = {F01:['F01','F02','F03'],F04:['F04','F05'],F06:form.editions.length?['F06']:[]}[form.id] || [form.id];
        if (valid.length!==form.editions.length || new Set(form.editions.map(e=>e.id)).size!==valid.length ||
            !form.editions.every(e=>valid.includes(e.id)&&named(e.label))) throw Error('source');
      }
      return forms;
    }).catch(e=>{formRequest=null;throw e;});
    return formRequest;
  }
  function load() {
    const lang=locale();
    if (request && language===lang) return request;
    language=lang;
    const loading = Promise.all([master(),help().catch(()=>null),formCatalog().catch(()=>null),terms(lang).catch(()=>null)])
      .then(([master,help,families,pack])=>{
        // Only the latest language may publish a catalogue. Keep failed
        // optional layers retriable while preserving the usable records.
        if (loading!==request || lang!==locale()) return load();
        incomplete=!help||!families||!pack;
        const rows=index(master,help||[],families||[],pack);
        if (incomplete) request=null;
        return rows;
      }).catch(err=>{if (loading===request) request=null;throw err;});
    request=loading;
    return loading;
  }
  function matches(value,limit=6) {
    const q = fold(value);
    if (q.length < 2 || q.length > 115) return [];
    const hits = [];
    if (language!==locale()) return hits;
    for (const doc of catalogue) {
      const exact = doc.exact.has(q);
      const rank = exact ? 5 : byName.get(q)===doc.id ? 4 :
        Math.max(...doc.terms.map(t=>t===q ? 3 : t.startsWith(q) ? 2 : t.includes(q) ? 1 : 0));
      if (rank) hits.push({rank,doc});
    }
    return hits.sort((a,b)=>b.rank-a.rank || a.doc.ko.length-b.doc.ko.length).slice(0,limit).map(x=>x.doc);
  }
  function node(parent,tag,value,cls) {
    const n=document.createElement(tag);
    if (value) n.textContent=value;
    if (cls) n.className=cls;
    parent.append(n);
    return n;
  }
  function button(parent,label,fn) {
    const b=node(parent,'button',label);
    b.type='button'; b.onclick=fn; return b;
  }
  function link(parent,label,url) {
    const a=node(parent,'a',label);
    a.href=url;
    if (a.origin!==location.origin || location.pathname.endsWith('/form-helper.html')) {
      a.target='_blank';a.rel='noopener noreferrer';
    }
    return a;
  }
  // Exact, unambiguous names only. Do not use fuzzy catalogue search to
  // choose a form or turn an alternative group into one required document.
  // Preserve separators in a submitted name. “여권·사본” may refer to
  // two things. The broader search normalizer must not turn it into “여권 사본”.
  const referenceKey = value => String(value || '').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
  const byName = new Map([
    ['여권','passport'],['여권사본','passport_copy'],['여권원본','passport_org'],
    ['여권(사본)','passport_copy'],['여권(원본)','passport_org'],
    ['외국인등록증','id'],['통합신청서','app_form'],['통합신청서(신고서)','app_form'],
    ['신원보증서','guarantee'],['고용계약서','emp_contract'],['근로계약서','emp_contract'],
    ['체류지입증서류','address'],['거주숙소제공확인서','form_f06'],['재학증명서','enroll'],
    ['사증발급신청서','visa_application_form'],['사증발급신청서 (별지 제17호 서식)','visa_application_form'],['초청장','invitation'],
    ['표준규격사진 1매','standard_photo_one'],['사진 1매','photo'],['여권용 사진','photo'],
    ['재정입증서류','finance'],['재정능력 입증서류','finance'],['결핵진단서','tb'],['결핵진단서(해당자)','tb'],
    ['사진','photo'],['증명사진','photo'],['가족관계증명서','fam_rel'],
    ['혼인관계증명서','mar_rel'],['기본증명서','basic'],['소득금액증명원','income_tax'],['소득금액증명','income_tax'],
    ['표준규격사진 1매(3.5×4.5cm)','standard_photo_one'],['표준규격사진 1장','standard_photo_one'],
    ['외국인등록증(등록자 지참)','id'],['외국인등록증(해당자)','id'],['여권 사본 1부','passport_copy'],
    ['외국인등록증 발급 수수료','arc_fee'],['수수료','fee_generic'],['수수료 납부증빙','fee'],
    ['사업자등록증','biz_reg'],['사업자등록증 사본','biz_reg'],['법인등기사항증명서','corp_reg'],
    ['신원보증서 원본','guarantee'],['외국인 직업 신고서','job_report'],['구직활동계획서','job_search_plan'],
    ['거주/숙소 제공확인서','form_f06'],['숙소제공확인서','form_f06'],
    ['재외동포 통합신청서','form_f04'],['재외동포 통합신청서(별지 제1호)','form_f04'],
    ['재외동포 통합신청서(별지1호)','form_f04'],['재외동포(F-4) 통합신청서(신고서)','form_f04'],
    ['체류지 입증','address'],['재직증명서','emp_certificate'],['경력증명서','career'],['학위증명서','degree'],
    ['재학증명(재학자)','enroll'],['재학(연구생)증명서','enroll'],['성적증명서','transcript'],
    ['고용계약서 원본·사본','emp_contract'],['고용계약서 사본','emp_contract'],['고용계약 사본','emp_contract'],
    ['지자체 추천서','local_recommendation'],['노동관서 진정서 사본','labor_complaint'],
    ['고용계약 원본·사본','emp_contract'],['표준근로계약서 사본','emp_contract'],['잔고증명서','bank_bal'],
    ['납세증명서','tax_cert'],['국내법인 납세증명서','tax_cert'],['범죄경력증명서','crim'],
    ['주민등록등본','resident_reg'],['건강진단서','health'],['사회통합프로그램 이수증','kiip_cert'],
    ['자녀 명의 가족관계증명서(2명 이상이면 모두)','fam_rel'],['고용허가서 사본','eps'],
    ['사증발급인정서','cvi'],['표준입학허가서','enroll'],['출석확인서','attend'],['신상기술서','personal_statement']
  ].map(([name,id])=>[referenceKey(name),'doc_'+id]));
  // Build the reader's local text index from the same titles as the sheet.
  // Return words for discovery only. An exact localized title such as
  // “Passport copy” takes precedence over a broader alias such as “passport”.
  function vocabulary(headings) {
    const translated = new Map();
    for (const [source,ref] of [...byName,...phrases]) {
      if (!headings?.[ref]) continue;
      const term = fold(headings[ref]);
      if (!translated.has(term)) translated.set(term,{refs:new Set(),words:new Set()});
      const match = translated.get(term);
      match.refs.add(ref);
      match.words.add(source);
    }
    return function (value) {
      const term = fold(value);
      if (translated.has(term)) return translated.get(term);
      if (term.length<3 || term.length>115) return null;
      const partial = {refs:new Set(),words:new Set()};
      for (const [name,entry] of translated) {
        if (!name.includes(term)) continue;
        for (const id of entry.refs) partial.refs.add(id);
        for (const word of entry.words) partial.words.add(word);
      }
      return partial.refs.size ? partial : null;
    };
  }
  function reference(label,code) {
    const id=byName.get(referenceKey(label));
    // The two master entries describe a regional programme and an unpaid
    // wage complaint. An identical title alone cannot supply that context.
    if (id==='doc_local_recommendation' && code!=='F-3-2R') return '';
    if (id==='doc_labor_complaint' && code!=='G-1-4') return '';
    if (id==='doc_form_f04' && code && !/^F-4(?:-|$)/i.test(code)) return '';
    return id==='doc_app_form' && /^F-4(?:-|$)/i.test(code||'')?'':id||'';
  }
  const application = ref => ['app_form','app_form_34','app_form_dongpo'].includes(ref);
  const visaApplication=procedure=>/^visa[_-]?issuance/i.test(procedure||'');
  function id(ref, context={}) {
    // The same generic ref is used by the stay and consular datasets.
    // Never select a Korean stay form for a visa or issuance confirmation.
    if (application(ref)) {
      if (visaApplication(context.procedure)) return '';
      if (/^F-4(?:-|$)/i.test(context.status||'')) return 'doc_form_f04';
    }
    const doc=refs.has(ref)?'doc_'+refs.get(ref):reference(context.label,context.status);
    if (visaApplication(context.procedure) && ['doc_app_form','doc_form_f04','doc_address_change'].includes(doc)) return '';
    if (doc==='doc_address_change' && /^F-4(?:-|$)/i.test(context.status||'')) return '';
    return doc;
  }
  const forms = new Map([
    ['doc_app_form','F01'],['doc_unified_application_form_change','F01'],
    ['doc_guarantee','F07'],['doc_address_change','F08']
  ]);
  let schemas, guides;
  async function records(path) {
    const data=await readJson(path);
    if (!data || Array.isArray(data) || typeof data!=='object') throw Error('reference');
    return data;
  }
  function loadGuides() {
    if (typeof docGuideData!=='undefined' && docGuideData) return Promise.resolve(docGuideData);
    if (!guides) guides=records('data/doc_guide.json').catch(e=>{guides=null;throw e;});
    return guides;
  }
  // Read the edition number ON the page. The archived Russian copy has
  // "34호의9" in its filename but the facsimile itself says 34호의8.
  // The editable Korean/English form (F08) remains a separate 34호의4.
  const annexes = new Map([
    ['doc_app_form',['01_통합신청서_별지34호_KO-182.jpg','34','통합신청서(신고서)','2022-04-12','KO / EN']],
    ['doc_unified_application_form',['03_통합신청서_별지34호의3_KO-184.jpg','34호의3','통합신청서(신고서)','2023-06-14','KO / 中文']],
    ['doc_id',['07_외국인등록증_별지67호-250.jpg','67','외국인등록증','2024-12-24','KO / EN']],
    ['doc_health',['06_건강확인서_별지21호의3-152.jpg','21호의3','회화지도(E-2) 자격 사증신청자 건강확인서 (앞면)','2018-05-15','KO']],
    ['doc_guarantee',['09_신원보증서_별지129호-359.jpg','129','신원보증서','2022-02-07','KO']],
    ['doc_address_change',['10_체류지변경신고서_별지34호의9-189.jpg','34호의8','체류지 변경신고서','2023-12-14','KO / RU']]
  ]);
  const annexRoot='docs/source-manuals/law/forms/';
  function guideForDisplay(id,g) {
    if (id!=='doc_address_change' || !g) return g;
    // Rule 1106, annexes 34-4 through 34-8. 34-9 is the mobile residence
    // card application. Leave the versioned file and its review flags intact.
    const fix=value=>typeof value==='string'?value.replace('별지 제34호의9','별지 제34호의4~제34호의8'):value;
    return {...g,source:fix(g.source),accept:Array.isArray(g.accept)?g.accept.map(fix):g.accept};
  }
  function annexPreview(id,g,context) {
    const page=annexes.get(id);
    if (!page || !g?.source || g.image_url!==annexRoot+page[0]) return null;
    const {status='',procedure=''}=context||{};
    const visa=visaApplication(procedure);
    if (id==='doc_health' && (status!=='E-2' || (procedure && !visa))) return null;
    if (['doc_app_form','doc_unified_application_form','doc_address_change','doc_id'].includes(id)
        && (visa || /^F-4(?:-|$)/i.test(status))) return null;
    const t=text();
    const detail=document.createElement('details');
    detail.className='dl-annex';
    detail.dataset.annex=id;
    const [,number,name,revision,lang]=page;
    const summary=node(node(detail,'summary'),'span',t.examples+' · ');
    node(summary,'span',name).lang='ko';
    node(summary,'bdi',' · '+lang);
    const ref=number.includes('호의')?number:number+'호';
    const edition=node(detail,'p','출입국관리법 시행규칙 (법무부령 제1106호, 2026-01-23) · 별지 제'+ref+'서식 · '+revision);
    edition.lang='ko';edition.dir='ltr';
    node(detail,'p',t.verify);
    return detail;
  }
  // Also handles the serialized markup in legacy cards. Do not fetch any
  // of these large images until the reader explicitly expands a reference.
  document.addEventListener('toggle',event=>{
    const details=event.target;
    if (!details.open || !details.matches?.('details.dl-annex') || details.querySelector('.vs-sheets')) return;
    const page=annexes.get(details.dataset.annex);
    if (!page) return;
    const t=text();
    const bar=node(details,'div','','dl-links');
    const sheets=node(details,'div','','vs-sheets');
    sheets.dir='ltr';sheets.tabIndex=0;
    sheets.setAttribute('role','region');
    sheets.setAttribute('aria-label',details.querySelector('summary').textContent);
    const image=node(sheets,'img');
    image.width=1240;image.height=1753;image.alt=page[2];image.lang='ko';image.decoding='async';
    const zoom=button(bar,t.zoom,()=>{
      const on=sheets.classList.toggle('magnify');
      zoom.textContent=on?t.fit:t.zoom;
      sheets.scrollLeft=0;
    });
    // A WebKit memory-cache error can survive an identical src assignment.
    // Only explicit retries request a different cache key.
    let attempt=0;
    const load=()=>{
      bar.replaceChildren(zoom);
      zoom.disabled=true;
      image.hidden=false;
      sheets.setAttribute('aria-busy','true');
      image.src=annexRoot+page[0]+(attempt?'?retry='+attempt:'');
    };
    image.onload=()=>{
      sheets.removeAttribute('aria-busy');
      zoom.disabled=false;
      if (attempt && details.open && document.activeElement===bar) zoom.focus({preventScroll:true});
    };
    image.onerror=()=>{
      image.hidden=true;zoom.remove();
      sheets.removeAttribute('aria-busy');
      node(bar,'span',t.failed).setAttribute('role','status');
      const retry=button(bar,t.retry,()=>{
        attempt++;
        bar.tabIndex=-1;bar.focus({preventScroll:true});
        load();
      });
      if (attempt && details.open && document.activeElement===bar) retry.focus({preventScroll:true});
    };
    load();
  },true);
  // Public instructions consulted 2026-12-13. Scope and source titles are
  // recorded in docs/simplicity/SOURCES.md. No lookup, account, or user input
  // goes to an issuer until the reader follows a link. They decide which
  // certificate matches the procedure, especially for local vs national tax.
  const gov = 'https://www.gov.kr/mw/AA020InfoCappView.do?CappBizCD=';
  const court = 'https://efamily.scourt.go.kr/';
  const familyRegister = new Set(['doc_fam_rel','doc_fam_rel_kr','doc_mar_rel','doc_basic']);
  const issueSources = new Map([
    ['doc_income_tax',['issueIncome',['소득금액증명', '12100000021']]],
    ['doc_resident_reg',['issueRegister',['주민등록표 등본(초본)', '13100000015']]],
    ['doc_tax_cert',['issueTax',['nationalTax', '12100000011'],['localTax', '13100000056']]]
  ]);
  function issuer(panel,doc) {
    const family=familyRegister.has(doc.id);
    const issue=issueSources.get(doc.id);
    // Older explicitly saved text packs don't contain these instructions.
    if (!words.issuers || (!family && !issue)) return;
    const box=node(panel,'details','','dl-issue');
    node(box,'summary',words.issuers);
    const tip=family?words.issueFamily:words[issue[0]];
    node(box,'p',tip);
    const links=node(box,'div','','dl-portal');
    if (family) {
      link(links,words.courtPortal,court+'index.jsp');
      link(links,words.courtGuide,court+'cs/CsBltnWrtGuide.do?bltnbordId=0000009&guideCd=0000009001&guideYn=Y');
    } else {
      node(links,'p',words.issueOnline);
      for (const [label,code] of issue.slice(1)) {
        const a=link(links,'',gov+code);
        node(a,'bdi',ko()?'정부24':'GOV.KR').dir='ltr';
        a.append(' · ');
        const name=node(a,'bdi',words[label]||label);
        if (!words[label]) name.lang='ko';
      }
    }
    const stamp=node(box,'small',words.checked+' ');
    const time=node(stamp,'time','2026-12-13');
    time.dateTime=time.textContent;
    time.dir='ltr';
  }

  function notes(panel,id,t,context) {
    if (/^doc_.*fee/.test(id)) return;
    const slot=node(panel,'div');
    loadGuides().then(data=>{
      const g=guideForDisplay(id,data[id]);
      if (!slot.isConnected || !g?.source || !g.spec) return;
      const more=node(slot,'details','','dl-notes');
      node(more,'summary',t.notes+' · 한국어');
      node(more,'p',t.verify);
      node(more,'p',g.spec).lang='ko';
      if (g.conditional) node(more,'p',g.conditional,'dl-condition').lang='ko';
      for (const [key,title] of [['accept',t.examples],['reject',t.caution]]) {
        if (!Array.isArray(g[key]) || !g[key].length) continue;
        node(more,'strong',title);
        const items=node(more,'ul');
        items.lang='ko';items.dir='ltr';
        for (const x of g[key]) node(items,'li',x);
      }
      if (g.tip) node(more,'p',g.tip).lang='ko';
      if (g.applies_to?.length) node(more,'small',t.status+' · '+g.applies_to.join(', ')).dir='auto';
      node(more,'small',t.source+' · '+g.source).dir='auto';
      const annex=annexPreview(id,g,context);
      if (annex) more.append(annex);
    }).catch(()=>{
      if (!slot.isConnected) return;
      button(slot,t.notes+' · '+t.retry,()=>{slot.replaceChildren();notes(slot,id,t,context);});
    });
  }

  const hiKoreaBoard='https://www.hikorea.go.kr/board/BoardApplicationListR.pt';
  // A stale schema and a recent catalogue can meet during a deployment or
  // offline. Neither a family ID nor a supported flag proves the PDF edition.
  function verifiedForm(id,schema) {
    const meta=schema?.template, checked=meta?.verifiedAgainst;
    if (!/^F(?:0[1-9]|1[0-5])$/.test(id) || meta?.verification!=='VERIFIED_CURRENT' ||
      !/^\d{4}-\d\d-\d\d$/.test(checked?.checkedOn||'') ||
      !Number.isInteger(meta.pages) || meta.pages<1 || meta.pages>5 || schema.pages!==meta.pages ||
      schema.pdf!=='assets/forms/pdf/'+id+'.pdf') return false;
    if (id==='F06') {
      return schema.support?.law==='hikorea' && schema.support.annex==='거주숙소제공확인서' &&
        schema.support.status==='SUPPORTED' && schema.support.qa==='PASS' &&
        !checked.law && !checked.annex && !checked.mst && checked.distribution==='HiKorea' &&
        checked.source===hiKoreaBoard && checked.fileId==='down-1-37-2.pdf' &&
        checked.filename==='거주숙소제공사실확인서(영문병기).pdf' &&
        checked.checkedOn==='2026-12-14' && checked.headerOnCurrentText==='[개정 2024. 5.]' &&
        meta.revisionOnForm==='개정 2024. 5.' && meta.pages===1 &&
        meta.bytes===70911 && checked.bytes===meta.bytes && checked.sha256===meta.sha256 &&
        meta.sha256==='b49a3d6b4aad93974069d0e4fdbbb74d80149d9e31e34caad3383b3a615aed75' &&
        checked.previewSHA256==='f2578e486594c943da015ffda75798e8e817f13f78ed790964da5b1dd0a45fd6';
    }
    const printed=String(meta.revisionOnForm||'').replace(/\D/g,'');
    return !!(checked.law && checked.annex && checked.mst && printed &&
      String(checked.headerOnCurrentText||'').replace(/\D/g,'')===printed);
  }
  async function blankSchema(id) {
    if (!schemas) schemas=records('data/form_schemas.json').catch(e=>{schemas=null;throw e;});
    return (await schemas).forms[id];
  }
  // Only use the versioned, blank source pages used by the PDF renderer.
  // No user fields, draft canvas or uploaded document are read here.
  function preview(parent,id,schema) {
    if (!/^F(?:0[1-9]|1[0-5])$/.test(id)) return;
    const t=text();
    const details=node(parent,'details','','vs-blank');
    node(details,'summary',t.blank);
    const content=node(details,'div');
    let started=false;
    function fail(again) {
      content.removeAttribute('aria-busy');
      content.replaceChildren();
      node(content,'p',t.failed).setAttribute('role','status');
      button(content,t.retry,again);
    }
    async function read() {
      started=true;
      content.replaceChildren();
      content.setAttribute('aria-busy','true');
      try {
        if (!schema) schema=await blankSchema(id);
        if (!details.isConnected) return;
        if (!verifiedForm(id,schema)) throw Error('edition');
        const meta=schema.template;
        const name=ko()?schema.nameKo:schema.nameEn || schema.nameKo;
        node(content,'p',name);
        const checked=meta.verifiedAgainst;
        const info=node(content,'p',[checked.distribution||checked.law,checked.filename||checked.annex,meta.revisionOnForm,checked.checkedOn].filter(Boolean).join(' · '));
        info.lang='ko';info.dir='ltr';
        const bar=node(content,'div','','dl-links');
        const pdf=link(bar,'PDF ↗',schema.pdf);
        pdf.target='_blank';pdf.rel='noopener noreferrer';
        const images=node(content,'div','','vs-sheets');
        images.tabIndex=0;images.dir='ltr';
        images.setAttribute('role','region');images.setAttribute('aria-label',t.blank+' · '+name);
        const zoom=button(bar,t.zoom,()=>{
          const on=images.classList.toggle('magnify');
          zoom.textContent=on?t.fit:t.zoom;
          images.scrollLeft=0;
        });
        for(let n=1;n<=meta.pages;n++) {
          const img=node(images,'img');
          img.alt=name+' · '+n+' / '+meta.pages;
          img.width=Math.round(meta.pageWidth*1.5);
          img.height=Math.round(meta.pageHeight*1.5);
          img.decoding='async';
          let attempt=0;
          img.onerror=()=>{
            if (!img.isConnected) return;
            img.hidden=true;
            const retry=button(images,t.failed+' '+t.retry,()=>{
              retry.remove();img.hidden=false;img.src='assets/forms/preview/'+id+'-'+n+'.png?retry='+(++attempt);
            });
          };
          img.src='assets/forms/preview/'+id+'-'+n+'.png';
        }
        content.removeAttribute('aria-busy');
      } catch { fail(read); }
    }
    details.ontoggle=()=>{if (details.open && !started) read();};
  }
  const contexts=new WeakMap();
  function bind(control,ref,context) {
    control.dataset.library=ref;
    contexts.set(control,context);
  }
  // A shorthand in a particular checklist can point to a term for reading.
  // These references never flow into reference(), id(), form presets, progress
  // or the document requirements. In particular, do not equate 신분증 with
  // 외국인등록증, and do not split one alternative into extra tasks.
  const shorthand = new Map([
    ['체류지','address'],['등록증','id'],['사업자등록','biz_reg'],['고용계약','emp_contract'],
    ['재정능력입증','finance'],['신원보증','guarantee'],['해외범죄경력','crim'],
    ['가족관계','fam_rel'],['법인등기사항전부증명서','corp_reg'],['법인등기부등본','corp_reg'],
    ['학교사업자등록증','biz_reg'],['재학증명','enroll'],['범죄경력','crim'],
    ['근로계약','emp_contract'],['초청인기본증명서','basic'],['입학허가서','enroll'],
    ['여권원본·사본','passport'],['학위증','degree'],['해외범죄경력증명서','crim'],
    ['개인소득금액증명','income_tax'],['재직증명','emp_certificate'],['근로계약서사본','emp_contract']
  ]);
  function related(label,status,source) {
    const terms=new Set();
    // Do not extract possible alternatives from an omission or exemption.
    if (!label || /면제|생략|불요|제외|불필요|않(?:음|은)|불가/.test(label)) return [];
    if (!source?.kind) {
      for (const key of window.VisableChecklistTerms?.related(label) || []) terms.add(key);
    }
    if (source?.kind==='e7-pilot') {
      // Only the printed names in this edition. A term is for reading.
      // Never infer form 34 from a bare 'application' or an invitation.
      const row=label.replace(/^\((외국인|기업)\)\s*/, '');
      if (!source.invitation && /^통합신청서\(별지 제34호\),/.test(row)) terms.add('doc_app_form');
      if (/여권 및 외국인등록증/.test(row)) {
        terms.add('doc_passport');
        terms.add('doc_id');
      }
      if (/^(새 근무처와의 고용계약서|표준근로계약서)$/.test(row)) terms.add('doc_emp_contract');
      if (/^세무서 발행 직전 1년간 소득금액증명\(/.test(row)) terms.add('doc_income_tax');
      if (/^새 근무처 사업자등록증($| 등)/.test(row)) terms.add('doc_biz_reg');
      if (/^(고용업체 설립 관련 서류|사업자등록증 등 설립 관련 서류)\(/.test(row)) terms.add('doc_biz_reg');
      label=row;
    }
    if (referenceKey(label)==='여권·사본') return ['doc_passport','doc_passport_copy'];
    for (const part of label.split(/(?:\s+(?:또는|혹은)\s+|[·,()/])/u)) {
      const key=normalize(part);
      if (!key) continue;
      const name=shorthand.get(key);
      const ref=name?'doc_'+name:reference(part,status);
      if (!ref || (ref==='doc_id' && /^F-4(?:-|$)/i.test(status||''))) continue;
      if (ref.startsWith('doc_form_') || forms.has(ref)) {
        // A form with the same name might be a different edition.
        if (ref!=='doc_guarantee') continue;
      }
      terms.add(ref);
    }
    return [...terms];
  }
  function rule(parent,context) {
    const section=node(parent,'section','','dl-rule');
    node(section,'strong',[context.task,context.applies].filter(Boolean).join(' · ')).dir='auto';
    const detail=node(section,'p',[context.item,context.condition].filter(Boolean).join(' · '));
    detail.lang=context.language;
    detail.dir='auto';
  }
  function checklistSource(parent,context) {
    const data=context?.source;
    const copy=window.VisableSourceText?.(locale());
    if (!data || !copy) return;
    const scope=window.VisableChecklistText?.(locale()).caseConditions;
    if (scope && data.caseConditions && data.caseConditions!=='별도 기재 없음') {
      const exceptions=node(parent,'details','','dl-case');
      node(exceptions,'summary',scope);
      const passage=node(exceptions,'p',data.caseConditions);
      passage.lang='ko';passage.dir='ltr';
      exceptions.open=!!data.caveat;
    }
    const raw=node(parent,'details','','dl-source');
    node(raw,'summary',[copy.sourceText,data.location].filter(Boolean).join(' · '));
    for (const value of [data.section, data.scenario, data.text, data.note]) {
      if (!value || value==='별도 기재 없음') continue;
      const line=node(raw,'p',value);
      line.lang='ko';line.dir='ltr';
    }
    node(raw,'p',window.VisableChecklistText?.(locale()).reference || text().verify,'dl-note');
    return raw;
  }
  function manualLink(parent,context) {
    const lang=encodeURIComponent(locale());
    const source=context?.source||context?.linkSource;
    const route=window.VisableManualReaderRoute;
    const code=source?.status;
    const base='manual.html?lang='+lang;
    if (source?.kind==='e7-pilot') {
      const chapter=source.invitation?'v':'s';
      link(parent,source.location,'https://www.immigration.go.kr/sites/immigration/file/e7guide.html');
      const a=link(parent,source.manual,base+'#c-E-7.'+chapter);
      a.target='_blank';a.rel='noopener noreferrer';
      return;
    }
    const url=code && route?.href(code,context.procedure,{base,domain:'stay'});
    const chapter=url && route.chapterFor(code);
    const label=window.VisableSourceText?.(locale()).sourceManual;
    const citation=source?.citation;
    const pdf=route?.citedStayPdf?.(citation);
    if (pdf) {
      const doc=link(parent,'PDF · '+citation.edition+' · p. '+citation.page_range,pdf);
      doc.target='_blank';doc.rel='noopener noreferrer';
    }
    const a=link(parent,chapter && label ? label+' · '+chapter : text().source,url||base);
    if (source) {a.target='_blank';a.rel='noopener noreferrer';}
  }
  // Keep the actual checklist text usable while the optional glossary loads
  // or when it is unreachable. Do not replace the focused control on success.
  function loadReading(lang,word) {
    return terms(lang).then(pack=>reading(pack,word.slice('term_'.length))).catch(()=>null);
  }
  function readChecklist(context,active,returnIndex=-1) {
    const copy=window.VisableSourceText(locale()), t=text();
    modal.replaceChildren();
    modal.scrollTop=0;
    const header=node(modal,'header');
    const terms=related(context.item,context.source.status,context.source);
    const word=readingKey(context.item);
    node(header,'h2',(terms.length||word)?copy.readTerms:copy.sourceText).id='libraryTitle';
    button(header,t.close,()=>modal.close());
    const heading=node(modal,'h3',context.item,'dl-title');
    heading.tabIndex=-1;heading.lang='ko';heading.dir='ltr';
    const detail=node(modal,'p',[context.task,context.applies].filter(Boolean).join(' · '),'dl-canonical');
    detail.dir='auto';
    const note=node(modal,'p',terms.length?copy.relatedHint:copy.noTerm,'dl-note');
    const slot=node(modal,'div','','dl-list');
    const original=checklistSource(modal,context);
    if (!context.source.kind && window.VisableChecklistTerms?.related(context.item).length) {
      // These used to be source-only rows. Keep the entire original open.
      original.open=true;
    }
    const links=node(modal,'div','','dl-links');
    manualLink(links,context);
    link(links,'HiKorea','https://www.hikorea.go.kr/');
    link(links,'1345','tel:1345').removeAttribute('target');
    heading.focus({preventScroll:true});
    if (!terms.length) {
      original.open=true;
      if (!word) {
        original.before(links);
        return;
      }
      // A local explanation is optional, including when the glossary is
      // offline. Keep this row's source visible and focus on its own text.
      note.hidden=true;
      const lang=locale();
      slot.setAttribute('aria-busy','true');
      loadReading(lang,word).then(entry=>{
        if (active!==visit || !slot.isConnected || locale()!==lang) return;
        slot.setAttribute('aria-busy','false');
        if (!entry) {note.hidden=false;return;}
        authored(node(slot,'strong',!ko()?entry.name:entry.label)).dir='auto';
        authored(node(slot,'p',entry.meaning,'dl-meaning')).dir='auto';
        node(slot,'small',copy.relatedHint,'dl-note');
      });
      return;
    }
    const showTerms=async()=>{
      if (slot.contains(document.activeElement)) heading.focus({preventScroll:true});
      slot.replaceChildren();
      slot.setAttribute('aria-busy','true');
      try {
        await load();
        if (active!==visit || !slot.isConnected) return;
        const matches=terms.map(key=>known.get(key)).filter(Boolean);
        if (!matches.length) throw Error('glossary');
        node(slot,'strong',copy.relatedTerms);
        const controls=matches.map((doc,i)=>{
          const row=button(slot,title(doc),()=>{
            // Preserve the invitation/stay chapter, not the submission
            // rule. Only an explicit form 34 gets the task's form preset.
            let destination=null;
            if (context.source.kind==='e7-pilot') {
              destination={linkSource:context.source};
              if (doc.id==='doc_app_form' && !context.source.invitation) destination.procedure=context.procedure;
            }
            render(doc.id,'',true,destination,{back:()=>readChecklist(context,active,i)});
          });
          authored(row).lang=docLang(doc);row.dir='auto';
          if (!ko() && title(doc)!==doc.ko) node(row,'small',doc.ko).lang='ko';
          return row;
        });
        if (returnIndex>=0) controls[returnIndex]?.focus();
      } catch {
        if (active!==visit || !slot.isConnected) return;
        node(slot,'p',t.failed).setAttribute('role','alert');
        button(slot,t.retry,showTerms);
      } finally {
        slot.removeAttribute('aria-busy');
      }
    };
    showTerms();
  }
  function formUrl(form,context) {
    const procedure=context?.procedure;
    let query='form='+form;
    if (/^F0[123]$/.test(form) && [
      'registration','extension','card_reissue','status_change','registration_info_report','status_grant',
      'activities_outside_status','part_time_work','workplace_change','workplace_report','reentry'
    ].includes(procedure)) {
      query=(form==='F01'?'':query+'&')+'procedure='+procedure;
    }
    if (form==='F04'||form==='F05') {
      const types={registration:'overseas_reg',residence_report:'move_report',extension:'extension',
        card_reissue:'card_reissue',status_change:'status_change',status_grant:'status_grant'};
      if (Object.hasOwn(types,procedure)) query+='&type='+types[procedure];
    }
    const lang=encodeURIComponent(document.documentElement.lang);
    return 'form-helper.html?'+query+'&lang='+lang+(location.pathname.endsWith('/prepare.html')?'&from=prepare':'');
  }
  function editions(panel,doc,t,context) {
    if (['doc_app_form','doc_address_change','doc_unified_application_form_change','doc_form_f04'].includes(doc.id)) {
      if (visaApplication(context?.procedure)) return '';
      if (doc.id!=='doc_form_f04' && /^F-4(?:-|$)/i.test(context?.status||'')) return '';
    }
    const family=doc.family, versions=family?.editions||[];
    const first=versions[0]?.id||forms.get(doc.id);
    if (!first) return '';
    if (versions.length<=1) {preview(panel,first);return first;}
    const box=node(panel,'div','','dl-editions');
    const select=node(box,'select');
    select.setAttribute('aria-label',t.blank+' · '+title(doc));
    const picked=context?.edition;
    for (const version of versions) {
      const label=ko()?version.label.ko:version.label.en;
      select.add(new Option(label,version.id,false,version.id===picked));
    }
    const slot=node(box,'div');
    preview(slot,select.value);
    select.onchange=()=>{
      const fill=panel.querySelector('[data-dl-form]');
      if (fill) fill.href=formUrl(select.value,context);
      slot.replaceChildren();
      preview(slot,select.value);
      slot.querySelector('details').open=true;
    };
    return select.value;
  }
  function render(id,filter='',fromList=false,context=null,position=null) {
    modal.replaceChildren();
    const t=text();
    const doc=known.get(id);
    const header=node(modal,'header');
    if (doc) button(header,(locale()==='ar'?'→ ':'← ')+t.back,position?.back || (()=>render('',filter,true,null,position)));
    const heading=node(header,'h2',t.docs);heading.id='libraryTitle';
    button(header,t.close,()=>modal.close());
    const saved=window.VisableOffline?.notice?.(locale(),savedDate);
    if (saved) node(modal,'p',saved,'dl-snapshot').setAttribute('role','note');
    if (incomplete || (id && !doc)) {
      const note=node(modal,'div','','dl-condition');
      note.setAttribute('role','status');
      node(note,'span',t.failed+' ');
      button(note,t.retry,()=>open(id,origin,context,modal.querySelector('input')?.value||filter));
    }
    if (!doc) node(modal,'p',t.scope,'dl-note');
    modal.scrollTop=0;
    if (!doc) {
      const input=node(modal,'input');input.type='search'; input.placeholder=t.search; input.autocomplete='off'; input.maxLength=90;
      input.setAttribute('aria-label',t.search+' · '+t.docs);
      input.value=filter;
      const count=node(modal,'p');count.setAttribute('role','status');
      const list=node(modal,'div','','dl-list');
      function draw(limit=12) {
        const rows=input.value.trim()?matches(input.value,200):catalogue;
        count.textContent=t.docs+' · '+rows.length;
        list.replaceChildren();
        if (!rows.length) button(list,t.back,()=>{input.value='';draw();input.focus();});
        rows.slice(0,limit).forEach((row,index)=>{
          const b=button(list,title(row),()=>render(row.id,input.value,true,null,{
            limit,index,top:modal.scrollTop
          }));
          authored(b).lang=docLang(row);
          b.dir='auto';
          if (row.en) {
            const secondary=node(b,'small',ko()?row.en:row.ko);
            secondary.lang=ko()?'en':'ko';secondary.dir='auto';
          }
        });
        if (rows.length>limit) button(list,t.more,()=>{draw(limit+12);list.children[limit].focus();});
      }
      input.oninput=()=>draw();draw(position?.limit);
      if (position) {
        modal.scrollTop=position.top;
        (list.children[position.index]||input).focus({preventScroll:true});
      } else if (fromList) input.focus();
      return;
    }
    const titleEl=authored(node(modal,'h3',title(doc),'dl-title'));
    titleEl.tabIndex=-1;titleEl.dir='auto';titleEl.lang=docLang(doc);
    if (doc.en) {
      const secondary=node(modal,'p',ko()?doc.en:doc.ko,'dl-canonical');
      secondary.lang=ko()?'en':'ko';secondary.dir='auto';
    }
    if (context && (context.item || context.condition || context.task || context.source)) {
      // Apply the task rule only to the opened item. Following a dictionary
      // link never carries applicability to a different document.
      rule(modal,context);
      checklistSource(modal,context);
    }
    if (doc.word) {
      node(modal,'strong',doc.word.label,'dl-reading-label');
      authored(node(modal,'p',doc.word.meaning,'dl-meaning'));
      node(modal,'p',[!ko() && words.translated,t.scope].filter(Boolean).join(' · '),'dl-note');
      const links=node(modal,'div','','dl-links');
      const procedure={c:'change',e:'extension',r:'registration'}[doc.example[0]];
      const url='immigration-checklists.html?procedure='+procedure+'&scenario='+doc.example+'&lang='+locale();
      const example=link(links,doc.word.example+' · 2026.09',url);
      example.target='_blank';
      example.rel='noopener noreferrer';
      manualLink(links,context);
      link(links,'HiKorea','https://www.hikorea.go.kr/');
      if (fromList) titleEl.focus({preventScroll:true});
      return;
    }
    if (doc.family && !doc.family.editions.length) node(modal,'p',words.pending||t.verify,'dl-condition');
    const tip=words[hints.get(doc.id)||'proof'];
    if (tip) authored(node(modal,'p',tip,'dl-tip'));
    issuer(modal,doc);
    const primary=ko()?'ko':'en';
    if (doc.family) {
      node(modal,'small',doc.family.number[primary]).lang=primary;
      if (locale()===primary) {
        node(modal,'p',doc.family.summary[primary]).lang=primary;
        node(modal,'p',doc.family.where[primary]).lang=primary;
      }
    }
    const isAccommodation=doc.family?.id==='F06';
    const form=isAccommodation?'':editions(modal,doc,t,context);
    const links=node(modal,'div','','dl-links');
    function allowFill(id) {
      if (!id || location.pathname.endsWith('/form-helper.html')) return;
      const fill=link(links,t.fill,formUrl(id,context));
      links.prepend(fill);
      fill.dataset.dlForm='';
      if ((context?.source||context?.linkSource)?.kind==='e7-pilot') {
        fill.target='_blank';fill.rel='noopener noreferrer';
      }
    }
    allowFill(form);
    manualLink(links,context);
    if (isAccommodation) {
      if (doc.family.editions.length) {
        const slot=document.createElement('div');
        slot.className='dl-check-edition';
        links.before(slot);
        const check=async()=>{
          if (slot.hasAttribute('aria-busy')) return;
          slot.setAttribute('aria-busy','true');
          const retry=slot.querySelector('button');
          if (retry) retry.setAttribute('aria-disabled','true');
          const progress=retry||node(slot,'p');
          progress.textContent=t.blank+' …';
          try {
            const schema=await blankSchema('F06');
            if (!slot.isConnected || !modal.open) return;
            const restoreFocus=retry && retry===document.activeElement;
            slot.replaceChildren();
            if (context?.pendingEdition || !verifiedForm('F06',schema)) {
              node(slot,'p',words.pending||t.verify,'dl-condition').setAttribute('role','status');
              if (restoreFocus) links.querySelector('a[href="'+hiKoreaBoard+'"]')?.focus();
              return;
            }
            preview(slot,'F06',schema);
            allowFill('F06');
            if (restoreFocus) slot.querySelector('summary').focus();
          } catch {
            if (!slot.isConnected || !modal.open) return;
            if (!retry) progress.remove();
            const control=retry||button(slot,'',check);
            control.removeAttribute('aria-disabled');
            control.textContent=t.failed+' '+t.retry;
          } finally {
            slot.removeAttribute('aria-busy');
          }
        };
        check();
      }
      link(links,'HiKorea ↗',hiKoreaBoard);
      link(links,'1345','tel:1345').removeAttribute('target');
    } else {
      link(links,'HiKorea','https://www.hikorea.go.kr/');
    }
    node(modal,'p',[!ko() && words.translated,t.scope].filter(Boolean).join(' · '),'dl-note');
    const externalLanguage=locale()!==primary;
    const extra=externalLanguage && (doc.detail||doc.family||doc.description) ? node(modal,'details','','dl-notes') : modal;
    if (extra!==modal) {
      const languages=[(doc.family||doc.detail)&&'English',doc.description&&'한국어'].filter(Boolean).join(' · ');
      node(extra,'summary',(words.sourceText||t.source)+' · '+languages);
      if (doc.family) {
        node(extra,'p',doc.family.summary[primary]).lang=primary;
        node(extra,'p',doc.family.where[primary]).lang=primary;
      }
    }
    if (doc.description && !doc.family) {
      const where=!ko() && extra===modal ? node(modal,'details','','dl-notes') : extra;
      if (where!==extra) node(where,'summary',(words.sourceText||t.source)+' · 한국어');
      node(where,'p',doc.description).lang='ko';
    }
    notes(modal,doc.id,t,context);
    if (doc.detail) {
      const record=doc.detail;
      // The move-report entry includes a report AND proof of residence.
      // Scope the supporting proof guidance to its own disclosure.
      const relatedProof=doc.id==='doc_address_change' && record.id==='residence_proof';
      const host=relatedProof?node(extra,'details','','dl-notes'):extra;
      if (relatedProof) node(host,'summary',known.has('doc_address')?title(known.get('doc_address')):record.titleKo);
      const panel=node(host,'article');
      panel.lang=ko()?'ko':'en';panel.dir='ltr';
      const official=ko()?record.titleKo:record.titleEn;
      if (official!==title(doc)) node(panel,'p',official);
      if (window.ParadisoDocumentHelp) {
        const content=node(panel,'div');
        content.innerHTML=window.ParadisoDocumentHelp.renderPanel(record,panel.lang);
        // Keep warnings and the short explanation open. The prep steps,
        // common mistakes and references can be read one question at a time.
        const sections=[...content.querySelectorAll('.document-help-section')];
        for (const section of sections.slice(1)) {
          const heading=section.querySelector('h3');
          if (!heading) continue;
          const group=document.createElement('details');
          node(group,'summary',heading.textContent);
          heading.remove();
          section.replaceWith(group);
          group.append(section);
        }
      } else {
        for (const key of ['summary','warning','disclaimer']) node(panel,'p',record[key+(ko()?'Ko':'En')]);
        for (const source of record.sourceRefs || []) {
          if (!/^https:\/\//.test(source.url)) continue;
          const a=link(panel,[ko()?source.labelKo:source.labelEn,source.checkedAt].filter(Boolean).join(' · '),source.url);
          a.target='_blank';a.rel='noopener noreferrer';
        }
      }
    }
    if (fromList) titleEl.focus({preventScroll:true});
  }
  async function open(id,trigger,context=null,filter='') {
    if (!modal) {
      modal=node(document.body,'dialog','','vs-library');
      modal.id='documentLibrary';
      modal.setAttribute('aria-labelledby','libraryTitle');
      // A populated search input consumes Escape in Chromium. One keystroke
      // should dismiss the sheet unless an IME is composing.
      modal.addEventListener('keydown',event=>{
        if (event.key==='Escape' && !event.isComposing && event.keyCode!==229) {
          event.preventDefault();event.stopPropagation();modal.close();
        }
      });
      modal.addEventListener('close',()=>{
        if(modal.open)return;
        modal.replaceChildren();
        if(origin?.isConnected && !document.querySelector('dialog[open]'))origin.focus({preventScroll:true});
        modal.dispatchEvent(new Event('visable:close'));
      });
    }
    const active=++visit;
    origin=trigger||document.activeElement;
    modal.replaceChildren();
    const label=node(modal,'h2',text().docs+' …');label.id='libraryTitle';
    button(modal,text().close,()=>modal.close());
    if (!modal.open) {
      modal.showModal();
      // Inline document details belong to the checklist that opened them.
      if (!id && !context?.source) modal.dispatchEvent(new CustomEvent('visable:open', {detail:{opener:origin}}));
    }
    if (!id && context?.source && window.VisableSourceText) {
      readChecklist(context,active);
      return;
    }
    try {
      await load();
      if (visit!==active || !modal.open) return;
      render(id,filter,false,context);
      (modal.querySelector('h3')||modal.querySelector('input')).focus({preventScroll:true});
    } catch {
      if (visit!==active || !modal.open) return;
      label.textContent=text().docs;
      if (context?.source && window.VisableSourceText) {
        rule(modal,context);
        checklistSource(modal,context);
        manualLink(node(modal,'div','','dl-links'),context);
      }
      const error=node(modal,'p',text().failed);
      error.setAttribute('role','alert');
      button(modal,text().retry,()=>open(id,origin,context,filter)).focus();
    }
  }
  document.addEventListener('click',event=>{
    const b=event.target.closest('[data-library]');
    if (b) {
      event.preventDefault();
      let context=contexts.get(b);
      const row=b.closest('.sg-doc');
      if (!context && row && b.dataset.libraryProcedure) {
        context={
          procedure:b.dataset.libraryProcedure, status:b.dataset.libraryStatus,
          task:row.closest('.sg-doc-group')?.querySelector('h4')?.firstChild?.textContent,
          item:row.querySelector('.sg-doc-name')?.textContent,
          condition:row.querySelector('.sg-doc-cond')?.textContent,
          language:b.dataset.libraryLanguage
        };
      }
      if (!context && b.dataset.library==='doc_form_f04' && b.dataset.libraryProcedure) {
        context={procedure:b.dataset.libraryProcedure};
      }
      open(b.dataset.library,b,context);
    }
  });
  window.VisableDocuments = Object.freeze({load,labels,vocabulary,readingKey,help,loadGuides,guideForDisplay,annexPreview,master,matches,open,title,language:docLang,verifiedForm,preview,reference,id,bind,familyId,related});
})();
