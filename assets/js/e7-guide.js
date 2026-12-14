/* Visable E-7 guide — page UI. Decisions come from E7GuideCore (assets/js/e7-guide-core.js);
 * legal content from data/e7-guide/moj_e7guide.json. Every string from data is escaped.
 * UI labels and discovery names are translated; requirement texts stay in the official Korean wording. */
(function () {
  'use strict';
  const Core = window.E7GuideCore;
  const DATA_URL = 'data/e7-guide/moj_e7guide.json?v=20261206';
  const CODE_URL = 'data/e7-guide/manual_code_check.json?v=20261202';
  let CODES = null;
  const LS_BASE = 'visable.e7guide.base.v1';
  const LS_LANG = 'visable.e7guide.lang';
  const TABS = ['occ', 'foreigner', 'company', 'e74', 'calc', 'check', 'help'];
  let DATA = null, BASE = null, OVERRIDDEN = false, LANG = 'ko';
  const PICK = {};
  const STATE = { e74: 'f', calc: 'q', faqCat: '' };
  // Apply the edition's calendar dates in Korea (UTC+09). No filing
  // times or additional deadlines are derived from these day boundaries.
  const today=()=>new Date(Date.now()+9*60*60*1000).toISOString().slice(0,10);
  let renderedDay;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
  const ctx = () => ({ data: DATA, base: BASE, today: today() });
  const storage = {
    get(k){try{return localStorage.getItem(k);}catch{return null;}},
    set(k,v){try{localStorage.setItem(k,v);return true;}catch{return false;}},
    del(k){try{localStorage.removeItem(k);return true;}catch{return false;}}
  };

  const dictionary = window.VisableE7Copy;
  const t = (key, vars) => {
    if (!dictionary) return {
      loadError:'자료를 불러오지 못했어요. 원문을 확인하거나 1345로 문의하세요.',
      retry:'다시 불러오기',footerTitle:'E-7 취업비자 길잡이'
    }[key] || '';
    let value = dictionary.present(LANG).labels[key] || '';
    for (const [name, text] of Object.entries(vars || {})) value=value.replace(`{${name}}`,text);
    return value;
  };

  function applyStaticI18n() {
    document.documentElement.lang = LANG === 'zh' ? 'zh-CN' : LANG;
    document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
    $$('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
    $('#tabs').setAttribute('aria-label', t('guideMenu'));
    $('#e7Theme').setAttribute('aria-label', t('darkMode'));
    $('.e7-brand').href='index.html?lang='+document.documentElement.lang;
    document.title=t('footerTitle')+' · Visable';
  }

  /* ---------------- small builders ---------------- */
  const GROUP_TAG = { 'E-7-1': 'g1', 'E-7-2': 'g2', 'E-7-3': 'g3', 'E-7-4': 'g4' };
  const tag = (g) => `<span dir="ltr" class="tag ${GROUP_TAG[g] || ''}">${esc(g)}</span>`;
  const statusKeys = { ok:'met', bad:'unmet', warn:'check', na:'note' };
  const icon = status => `<span class="ic ${status}">${esc(t(statusKeys[status]))}</span>`;
  const items = (arr) => `<ul class="items">${arr.map((i) => `<li>${icon(i.status)}<span lang="ko" dir="ltr">${esc(i.text)}</span></li>`).join('')}</ul>`;
  const docList = (arr) => `<ul class="items">${arr.map((d) => `<li>${icon('na')}<span lang="ko" dir="ltr">${esc(d)}</span></li>`).join('')}</ul>`;
  let uid = 0; const nid = (p) => `${p}-${++uid}`;
  function radios(name, label, opts, val, hint) {
    return `<fieldset><legend>${esc(label)}${hint ? `<span class="hint">${esc(hint)}</span>` : ''}</legend><div class="choices">${opts.map(([v, l]) => `<label class="choice"><input type="radio" name="${name}" value="${esc(v)}"${v === val ? ' checked' : ''}><span>${withCodes(l)}</span></label>`).join('')}</div></fieldset>`;
  }
  // The source expresses different amounts in units of 10,000 and
  // 100,000,000 KRW. Echo an exact conversion without changing the input.
  const tenThousands=new Set(['wage','cwage','inc1','inc2','r_vat','d_sales','gniPrev','wageE71','wageE72','wageE74','wageE74Agri']);
  const hundredMillions=new Set(['s_sales','h_sales','x_sales','constAmt']);
  const unitFor=name=>tenThousands.has(name)?10000:hundredMillions.has(name)?100000000:0;
  function displayWon(input){
    const output=input.closest('.field')?.querySelector('.e7-won');
    if(!output)return;
    const scaled=input.valueAsNumber*unitFor(input.name), whole=Math.round(scaled);
    output.hidden=!!numberIssue(input)||!Number.isSafeInteger(whole)||Math.abs(scaled-whole)>1e-5;
    if(output.hidden){output.textContent='';return;}
    const formatter=new Intl.NumberFormat(document.documentElement.lang,{
      style:'currency',currency:'KRW',currencyDisplay:'code',maximumFractionDigits:0
    });
    output.textContent=formatter.format(whole);
  }
  function num(name, label, opts) {
    const id = nid(name); opts = opts || {};
    return `<div class="field"><label class="lbl" for="${id}">${withCodes(label)}${opts.hint ? `<span class="hint">${withCodes(opts.hint)}</span>` : ''}</label><input type="number" inputmode="${wholeNumbers.has(name)?'numeric':'decimal'}" autocomplete="off" id="${id}" name="${name}" min="${opts.min ?? 0}" step="${wholeNumbers.has(name)?1:'any'}"${opts.value != null ? ` value="${opts.value}"` : ''}${opts.ph ? ` placeholder="${esc(opts.ph)}"` : ''}>
      ${unitFor(name)?`<output class="e7-won" for="${id}" dir="auto" hidden></output>`:''}
    </div>`;
  }
  const check = (name, label, opts) => { opts = opts || {}; return `<label class="check"><input${opts.multiple?' data-multi':''} type="checkbox" name="${name}"${opts.value ? ` value="${esc(opts.value)}"` : ''}${opts.checked ? ' checked' : ''}${opts.disabled ? ' disabled' : ''}><span>${label}</span></label>`; };
  function select(name, label, opts, hint) {
    const id = nid(name);
    return `<div class="field"><label class="lbl" for="${id}">${esc(label)}${hint ? `<span class="hint"${name.startsWith('pen_')?' lang="ko" dir="ltr"':''}>${esc(hint)}</span>` : ''}</label><select class="in" id="${id}" name="${name}">${opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></div>`;
  }
  /** Read a form into a plain object for the core (numbers → number|null, checkboxes → bool or array). */
  function collect(form) {
    const x = {};
    $$('input,select', form).forEach((el) => {
      const n = el.name; if (!n || el.disabled || el.closest('#f-general[hidden]')) return;
      if (el.type === 'radio') { if (el.checked) x[n] = el.value; else if (!(n in x)) x[n] = null; }
      else if (el.type === 'checkbox') {
        if (el.dataset.multi != null) { x[n] = x[n] || []; if (el.checked) x[n].push(el.value); }
        else x[n] = el.checked;
      } else if (el.type === 'number') { const v = parseFloat(el.value); x[n] = Number.isFinite(v) ? v : null; }
      else x[n] = el.value;
    });
    return x;
  }
  // The engine deliberately accepts missing operands for backwards
  // compatibility. On screen, distinguish a blank count from a reported zero.
  const wholeNumbers=new Set([
    'nat','forn','cur','nw','all','qnat','qfor','qsnat','qsfor','q4nat','q4for','r_nat','d_nat','m_cnt','x_all','age','minWageHour'
  ]);
  const thresholdKeys=['gniPrev','wageE71','wageE72','wageE74','wageE74Agri','minWageHour'];
  function needsNumber(el){
    const form=el.form, name=el.name;
    if(!form)return name==='qfor'||name==='qnat';
    const id=form.id;
    if(id==='st-form')return true;
    if(id==='f-form')return false;
    if(id==='k-form')return (name==='stay'&&!form.elements.nonmetro.checked)||name==='tenure';
    if(['nw','cur','forn'].includes(name))return true;
    if(id==='kc-form'||id==='calc-k-form'){
      return name===(form.elements.ind.value==='const'?'constAmt':'nat');
    }
    const occupation=PICK[id==='c-form'?'company':'calc'];
    if(!occupation)return false;
    if(name==='all')return ['2351','2395'].includes(occupation.code);
    if(['nat','s_sales','x_sales','x_all'].includes(name))return !el.disabled;
    return /^(?:r_|d_|t_|h_|m_|x_)/.test(name);
  }
  function numberIssue(el){
    const n=el.name, whole=wholeNumbers.has(n);
    if(el.validity.badInput)return whole?'wholeError':'numberError';
    if(el.value==='')return needsNumber(el)?'required':'';
    const value=el.valueAsNumber;
    if(!Number.isFinite(value)||value>Number.MAX_SAFE_INTEGER / (unitFor(n)||10000))return 'outOfRange';
    if(n==='stay' && (value<0||value>10))return 'stayRange';
    if(n==='nw' && (!Number.isInteger(value)||value<1))return 'oneOrMore';
    if(thresholdKeys.includes(n) && value<=0)return 'aboveZero';
    if(whole && (value<0||!Number.isInteger(value)))return 'wholeError';
    return value<0?'numberError':'';
  }
  function indicateIssue(el,key){
    const box=el.closest('.field');
    let message=$('.field-error',box);
    if(!key){
      message?.remove();
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
      return;
    }
    if(!message){
      message=document.createElement('p');
      message.id=el.id+'-error';
      message.className='field-error';
      box.append(message);
    }
    message.textContent=t(key);
    el.setAttribute('aria-invalid','true');
    el.setAttribute('aria-describedby',message.id);
  }
  function hasResponse(form){
    if(!['f-form','c-form'].includes(form.id))return true;
    return $$('input,select',form).some(el=>{
      if(el.disabled || el.closest('[hidden]'))return false;
      if(el.type==='number')return el.value!=='' && el.value!==el.defaultValue;
      if(el.tagName==='SELECT')return el.selectedIndex>0;
      if(el.type==='radio')return el.checked && el.value!=='unknown' && !el.defaultChecked;
      return el.type==='checkbox' && el.checked;
    });
  }
  function validNumbers(form){
    let first=null;
    for(const el of $$('input[type="number"]',form)){
      if(el.disabled||el.closest('#f-general[hidden]'))continue;
      const key=numberIssue(el);
      indicateIssue(el,key);
      if(key && !first)first=el;
    }
    if(first){
      first.focus({preventScroll:true});
      first.closest('.field').scrollIntoView({block:'center'});
      return false;
    }
    return true;
  }

  function showResult(box, html) {
    delete box.dataset.message;
    box.innerHTML = html + `<div class="job-references noprint">
      <a href="${sourceLink()}">${esc(t('manual'))} · <bdi>E-7</bdi></a>
      <a href="manual.html?lang=${document.documentElement.lang}#c-E-7.s">${esc(t('stayManual'))} · <bdi>E-7</bdi></a>
      <a href="tel:1345"><bdi>1345</bdi></a>
    </div>`;
    if(refreshing)return;
    const h = $('[role="note"],.verdict', box); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    // A moving result could leave the next radio in the path of the
    // user's tap. Finish positioning synchronously before the next input.
    box.scrollIntoView({ block: 'start', behavior: 'auto' });
  }
  // The source may mark an occupational qualification as satisfied
  // independently of a restriction on changing status. Never headline a
  // positive assessment when its own item list contains a restriction.
  function verdictBox(result,note,original=''){
    const blocked=result.items.some(row=>row.status==='bad');
    const caution=result.items.some(row=>row.status==='warn');
    const kind=blocked && result.cls==='ok'?'warn':result.cls;
    const title=blocked||kind==='bad'?'reviewLimits':kind==='warn'?'verifyResult':'matchedResult';
    const summary=LANG==='ko' && !blocked && !caution ? result.title : t(title);
    return `<div class="verdict ${kind}" role="status"><b>${esc(summary)}</b>
      ${kind==='ok'&&caution?`<span class="review-notice">${esc(t('verifyResult'))}</span>`:''}
      <span class="small">${esc(note||t('refOnly'))}</span>
      ${original?`<p class="small" lang="ko" dir="ltr">${esc(original)}</p>`:''}
    </div>`;
  }
  function assessmentItems(rows){
    const priority={bad:0,warn:1,ok:2,na:3};
    return items([...rows].sort((a,b)=>priority[a.status]-priority[b.status]));
  }

  /* ---------------- occupation picker ---------------- */
  const occBy = (code) => DATA.ALL_OCC.find((o) => o.code === code);
  function picker(key) {
    const id = nid('q');
    const chosen = key==='occ'?null:PICK[key];
    return `<div class="picker" data-picker="${key}">
      <label class="${key==='occ'?'sr':'lbl'}" for="${id}">${esc(t(key==='check'?'listJob':'occupation'))}</label>
      <div class="chosen"${chosen ? '' : ' hidden'} data-chosen>${chosen ? chosenHtml(chosen) : ''}</div>
      <div data-search${chosen ? ' hidden' : ''}>
        <input type="search" dir="auto" id="${id}" data-q="${key}" autocomplete="off" placeholder="${key==='occ'?esc(t('occupation')):''}" aria-controls="${id}-list">
        <div class="job-examples" role="group" aria-label="${esc(t('searchPh'))}">
          ${[t('developer'),t('cook'),'2223'].map(word=>`<button type="button" data-act="example" data-key="${key}" data-word="${esc(word)}"><bdi>${esc(word)}</bdi></button>`).join('')}
        </div>
        <div class="job-groups" role="group" aria-label="${esc(t('byGroup'))}">
          <span class="fine">${esc(t('byGroup'))}</span>
          ${['E-7-1','E-7-2','E-7-3'].map((g,i)=>`<button type="button" aria-pressed="false" data-act="group" data-key="${key}" data-g="${g}">
            <bdi>${g}</bdi> <span>${esc(t('jobGroup'+(i+1)))}</span></button>`).join('')}
          ${key==='occ'?`<a href="#e74"><bdi>E-7-4</bdi> <span>${esc(t('jobGroup4'))}</span></a>`:''}
        </div>
        <div class="olist" id="${id}-list" data-list="${key}" aria-live="polite"></div>
      </div>
    </div>`;
  }
  const sourceLink = () => `manual.html?lang=${document.documentElement.lang}#c-E-7.v`;
  function codeLabels(o, includeFormer=false) {
    const row=CODES?.codes[o.code];
    const guide=`${esc(t('pilot'))} <bdi dir="ltr">${esc(o.code)}</bdi>`;
    if(!row)return guide;
    const manual=`${esc(t('handbook'))} <bdi dir="ltr">${row.manual_codes.map(esc).join(' / ')}</bdi>`;
    const old=includeFormer && row.manual_old_code
      ? ` · ${esc(t('oldCode'))} <bdi dir="ltr">${esc(row.manual_old_code)}</bdi>` : '';
    return guide+' · '+manual+old;
  }
  function compareCode(o,q){
    if(!q)return '';
    if(compact(o.code)===q)return 'guide';
    const r=CODES?.codes[o.code];
    if(r?.manual_codes.some(code=>compact(code)===q))return 'manual';
    if(r?.manual_old_code && compact(r.manual_old_code)===q)return 'former';
    return '';
  }
  const differs = row => row?.status==='code differs'||row?.manual_codes.length>1;
  function jobName(o) {
    const translation = dictionary.present(LANG).jobs[o.code];
    const official = `<bdi lang="ko">${esc(o.name)}</bdi>`;
    return translation ? `<bdi>${esc(translation)}</bdi> <span class="ko-name">${official}</span>` : official;
  }
  const chosenHtml = (o) => `${tag(o.group)}<b>${jobName(o)}</b><span class="muted"><span lang="ko">${esc(o.sub)}</span> · ${codeLabels(o,true)}</span><button type="button" class="btn sm sec" data-act="unpick" data-key="${o.__key || ''}">${esc(t('change'))}</button>`;
  // These are discovery terms, never evidence of an occupation. Every displayed
  // candidate comes from ALL_OCC and must be selected before self-assessment.
  const software = '소프트웨어개발자|웹개발자|네트워크시스템개발자';
  const cooking = '주방장및조리사';
  const occupationTerms = [
    [/^(webdev(eloper)?|웹개발|网站开发|网页开发)$/, '웹개발자'],
    [/^(developer|programmer|coder|개발자|프로그래머|程序员|开发者|開發者|程式設計師|软件开发)$/, software],
    [/^(chef|cook|요리사|주방|厨师|餐厅厨师)$/, cooking],
    [/^(welder|용접|焊工)$/, '용접공'],
    [/^(hotelreception(ist)?|호텔프론트|酒店前台)$/, '호텔접수사무원'],
    [/^(designer|设计师)$/, '디자이너'],
    [/^(translator|interpreter|통번역|翻译)$/, '번역가·통역가'],
    [/^(nurse|护士)$/, '간호사'],
    [/^(caregiver|护理员)$/, '요양보호사'],
    [/^(marketing|마케팅|市场营销)$/, '광고및홍보전문가'],
    [/^(datascientist|데이터분석|数据分析)$/, '데이터전문가']
  ];
  // Remove Latin accent marks only. Do not strip marks from Korean or Japanese.
  const compact = text => String(text || '').normalize('NFKC').toLowerCase()
    .replace(/[٠-٩۰-۹]/g, digit => digit.charCodeAt(0) & 15)
    .normalize('NFD').replace(/([a-z])[\u0300-\u036f]+/g, '$1').normalize('NFC')
    .replace(/đ/g,'d').replace(/ı/g,'i').replace(/ł/g,'l')
    .replace(/[\s‐‑–—-]/g,'');
  // Keep matching the query a user has already typed when they switch UI
  // languages. Cache only public labels, never user text or questionnaire values.
  const discoveryNames=new Map(), exampleTerms=new Map(), indexed=new Set();
  function indexLanguage(lang){
    if(indexed.has(lang))return;
    const {labels,jobs}=dictionary.present(lang);
    for(const [code,name] of Object.entries(jobs)){
      if(!discoveryNames.has(code))discoveryNames.set(code,new Set());
      discoveryNames.get(code).add(compact(name));
    }
    exampleTerms.set(compact(labels.developer),software);
    exampleTerms.set(compact(labels.cook),cooking);
    indexed.add(lang);
  }
  function discoveryTerms(text){
    const words=exampleTerms.get(text) || occupationTerms.find(([pattern])=>pattern.test(text))?.[1];
    return words?.split('|');
  }
  function filterList(key, q, group) {
    const list = $(`[data-list="${key}"]`); if (!list) return;
    const scope=list.closest('[data-picker]');
    if (group!==undefined) scope.dataset.groupFilter=group;
    const selected=scope.dataset.groupFilter||'';
    $$('[data-g]',scope).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.g===selected)));
    const text=compact(q);
    scope.classList.toggle("has-query",Boolean(text||selected));
    if (!text && !selected) { list.replaceChildren(); return; }
    const alias=discoveryTerms(text);
    const ranked=[];
    for(const o of DATA.ALL_OCC){
      if (selected && o.group!==selected) continue;
      const name=compact(o.name),code=compact(o.code);
      const row=CODES?.codes[o.code];
      const manualName=compact(row?.manual_name);
      const translated=discoveryNames.get(o.code);
      const match=compareCode(o,text);
      // A guide identifier is never enough to decide which rule applies.
      const rank=match==='guide'?10:match==='manual'?9:match==='former'?8:
        name===text||manualName===text||translated?.has(text)?7:code.startsWith(text)?6:
        name.includes(text)||manualName.includes(text)||(!alias && translated && [...translated].some(value=>value.includes(text)))?5:
        alias?.some(w=>name.includes(w))?4:compact(o.examples).includes(text)?3:compact(o.desc).includes(text)?2:0;
      if(rank)ranked.push({o,rank,match});
    }
    const found=ranked.sort((a,b)=>b.rank-a.rank).map(x=>x.o);
    const title=`${found.length}${LANG==='ko'?'개':' '+t('results')}`;
    const multiple=ranked.filter(r=>r.match).length>1;
    list.innerHTML = `<p class="count">${esc(title)}${multiple?' · '+esc(t('collision')):alias?' · '+esc(t('related')):''}</p>`;
    if (!found.length) {
      list.insertAdjacentHTML('beforeend',`<p class="muted small">${esc(t('noResults'))}</p>
        <a class="btn sec sm" href="index.html?lang=${document.documentElement.lang}#job-codes">${esc(t('classifier'))}</a>`);
      return;
    }
    let offset=0;
    function next(focus) {
      const batch=found.slice(offset,offset+10);
      list.insertAdjacentHTML('beforeend',batch.map(o=>{
        const match=compareCode(o,text);
        const code=match?codeLabels(o, true):`<bdi dir="ltr">${esc(o.code)}</bdi> · <span lang="ko">${esc(o.sub)}</span>`;
        return `<button type="button" data-act="pick" data-key="${key}" data-code="${esc(o.code)}" data-code-match="${match}">
          ${tag(o.group)}<b>${jobName(o)}</b><span class="muted">${code}</span></button>`;
      }).join(''));
      if(focus)$$('[data-act="pick"]',list)[offset]?.focus();
      offset+=batch.length;
      if(offset>=found.length)return;
      const more=document.createElement('button');
      more.type='button';more.className='btn sec occ-more';
      more.textContent=(window.VisableJourneyText?.().more||'More')+' · '+(found.length-offset);
      more.onclick=()=>{more.remove();next(true);};
      list.append(more);
    }
    next(false);
  }
  function setPick(key, code) {
    if(key==='check'&&!code)window.VisableJobList?.forget();
    const o = code ? occBy(code) : null;
    PICK[key] = o ? Object.assign({}, o, { __key: key }) : null;
    const root = $(`[data-picker="${key}"]`);
    if (root && key!=='occ') {
      $('[data-chosen]', root).hidden = !o; $('[data-chosen]', root).innerHTML = o ? chosenHtml(PICK[key]) : '';
      $('[data-search]', root).hidden = !!o;
      if (!o) { const q = $('[data-q]', root); filterList(key, q.value); q.focus(); }
    }
    ON_PICK[key] && ON_PICK[key](PICK[key]);
  }
  const ON_PICK = {};

  // The pilot row for 2842 also covers non-online overseas sales.
  // Its online subgroup is named in the stay manual’s "work" and "extend"
  // sections. Do not use the general report flag for that subgroup.
  function salesGuidance() {
    return `<div class="sales-note" role="note">
      <p>${esc(t('salesScope'))}</p>
      <div lang="ko" dir="ltr">
        <p>일반 해외영업은 신고 대상 여부를, 해외 온라인상품 판매는 사전 허가와 신원보증서 제출 조건을 확인하세요.</p>
        <a href="manual.html?lang=${document.documentElement.lang}#c-E-7.s.work">체류 매뉴얼 · 근무처 변경·추가</a>
      </div><a href="tel:1345">1345</a>
    </div>`;
  }
  /** Notice when the visa manual lists this occupation under another code (scripts/audit_e7_guide_manual.py). */
  function codeNotice(o, compact) {
    const row=CODES?.codes[o.code];
    if(!row)return compact?esc(t('comparisonMissing')):'';
    const different=differs(row);
    if(!different && row.status!=='name differs')return '';
    const name=`<bdi lang="ko">${esc(row.manual_name)}</bdi>`;
    const source=`${esc(t('manual'))} · <bdi>${esc(CODES.manual.date)}</bdi>`;
    const label=compact?source:`<a href="${sourceLink()}">${source}</a>`;
    const text=`<b>${esc(t(different?'differentCode':'differentName'))}</b><br>
      ${codeLabels(o, true)}<br>${label} · ${name}<br>${esc(t('checkWithOffice'))}`;
    return compact?text:`<div class="verdict warn" role="note"><span class="small">${text}</span></div>`;
  }

  /* ---------------- 직종 찾기 ---------------- */
  // Keep the original wording, including its circled numbering. A new line
  // is a reading aid, not a decision about whether the clauses are alternatives.
  function readClauses(text){
    return esc(text).replace(/\s+(?=[①-⑳])/gu,' <br>');
  }
  function qualText(o) {
    if (o.qual.type === 'none') return esc(o.qual.text);
    if (o.qual.type === 'special') return '<b>별도 요건</b> — ' + readClauses(o.qual.text);
    return '<b>일반 요건</b>(다음 중 하나): ' + DATA.COMMON.generalQual.map(esc).join(' / ') + (o.qual.text ? '<br><span class="small">' + esc(o.qual.text) + '</span>' : '') + '<br><span class="small muted">국내 대학 졸업자, 세계 우수대학 졸업자, 고소득자 등은 특별요건으로 완화됩니다(자가진단 참고).</span>';
  }
  function occDetail(o) {
    const req = o.rec.required === true ? '<span class="tag req">고용추천 필수</span>' : (o.rec.required === 'partial' ? '<span class="tag req">일부 필수</span>' : '');
    const w = Core.wageReq(o, BASE); const p = o.prot || {};
    const protP = (!p.apply && !p.company && !p.text) ? '<p>국민고용 보호 기준(업체규모·외국인 고용비율) <b>비적용</b> 직종입니다. 임금요건은 적용됩니다.</p>' : (p.apply ? '<p>국민고용 보호 기준 <b>적용</b> 직종입니다.</p>' : '<p>국민고용 보호 기준 비적용 직종이지만 아래 별도 요건이 있습니다.</p>');
    const rows = [];
    if (p.company) rows.push(['고용업체 요건', p.company]);
    rows.push(['고용허용 인원', p.limit || (p.apply ? '원칙: 국민고용인원의 20% 이내(국민 근로자 5명 이상)' : '별도 제한 없음')]);
    rows.push(['임금요건', p.wage || w.text]);
    if (p.text) rows.push(['참고', p.text]);
    const guarantee = DATA.COMMON.guaranteeCodes.includes(o.code);
    return `<article class="card occupation-record">
      <div class="job-heading">
        <h2 class="occ-title" tabindex="-1" id="occ-detail-title">${jobName(o)} <bdi dir="ltr" class="muted small">${esc(o.code)}</bdi></h2>
        <button type="button" class="btn sm sec" data-act="unpick" data-key="occ">${esc(t('change'))}</button>
      </div>
      <div class="row" lang="ko" dir="ltr">${tag(o.group)}<span>${esc(o.sub)}</span>${req}</div>
      ${codeNotice(o)}
      <h3>${esc(t('whatJob'))}</h3><p lang="ko" dir="ltr">${esc(o.desc)}</p>
      <p class="small"><b>${esc(t('examples'))}</b> · <bdi lang="ko">${esc(o.examples)}</bdi></p>
      <div class="row occupation-actions noprint"><a class="btn sm" href="#foreigner" data-act="use" data-code="${esc(o.code)}" data-to="foreigner">${esc(t('toForeigner'))}</a><a class="btn sm sec" href="#company" data-act="use" data-code="${esc(o.code)}" data-to="company">${esc(t('toCompany'))}</a><a class="btn sm sec" href="#check" data-act="use" data-code="${esc(o.code)}" data-to="check">${esc(t('toChecklist'))}</a></div>
      <h3>${esc(t('workerReq'))}</h3><p lang="ko" dir="ltr">${qualText(o)}</p>
      <h3>${esc(t('recommendation'))}</h3><p lang="ko" dir="ltr">${esc(o.rec.org)}${o.rec.required === true ? ' — <b>반드시 추천서를 받아 접수해야 합니다.</b>' : (o.rec.required === 'partial' ? ' — 표시된 경우에 한해 필수입니다.' : ' — 선택 사항(고용 필요성 판단이 어려우면 요구될 수 있음)')}</p>
      <h3>${esc(t('employerReq'))}</h3><div lang="ko" dir="ltr">${protP}
        <div class="tbl-wrap"><table>${rows.map((r) => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</table></div>
      </div>
      <h3>${esc(t('visaStay'))}</h3><p lang="ko" dir="ltr">1회 체류기간 상한: <b>${esc(o.visa)}</b> ${o.code==='2842'?'':`· 근무처 변경·추가: <b>${o.wc === 'permit' ? '사전 허가 필요' : '15일 이내 신고'}</b>${guarantee ? ' · 신원보증서 제출 직종' : ''}`}</p>
      ${o.code==='2842'?salesGuidance():''}
      ${o.docs && o.docs.length ? `<h3>${esc(t('extraDocs'))}</h3><ul class="list" lang="ko" dir="ltr">${o.docs.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
      ${o.notes && o.notes.length ? `<h3>${esc(t('cautions'))}</h3><ul class="list" lang="ko" dir="ltr">${o.notes.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
      <div class="job-references">
        <a href="${sourceLink()}">${esc(t('manual'))} · E-7</a>
        <a href="manual.html?lang=${document.documentElement.lang}#c-E-7.s">${esc(t('stayManual'))} · E-7</a>
        <a class="btn sm sec" href="index.html?lang=${document.documentElement.lang}#job-codes">${esc(t('classifier'))}</a>
      </div>
    </article>`;
  }
  function displayOccupation(o,focus){
    const page=$('#p-occ');
    page.setAttribute('aria-labelledby',o?'occ-detail-title':'h-occ');
    $('#occ-start').hidden=Boolean(o);
    $('.split',page).classList.toggle('has-occupation', Boolean(o));
    $('#occ-detail').innerHTML=o?occDetail(o):overviewHtml();
    if(!focus)return;
    const target=o?$('#occ-detail-title'):$('[data-q="occ"]');
    target.focus({preventScroll:true});
    target.scrollIntoView({block:o?'start':'nearest'});
  }
  function renderOcc() {
    $('#p-occ').innerHTML = `<div class="split">
      <div class="card" id="occ-start">
        <h2 id="h-occ">${esc(t('occupationQuestion'))}</h2>
        <p class="lead">${esc(t('occupationLead'))}</p>${picker('occ')}
      </div>
      <div id="occ-detail"></div>
    </div>`;
    ON_PICK.occ = o => displayOccupation(o,true);
    displayOccupation(PICK.occ,false);
  }
  // This is a public guide code, never the search string or questionnaire.
  // Same-URL entries keep Back, Forward and the selected list in one tab.
  function openOccupation(code){
    if(!occBy(code))return;
    try{
      history.replaceState({e7List:true},'', '#occ');
      history.pushState({e7Occupation:code},'', '#occ');
    }catch{}
    setPick('occ',code);
  }
  function changeOccupation(){
    if(history.state?.e7Occupation){
      history.back();
      return;
    }
    // An old bookmarked #occ?code= link has no preceding in-page list.
    try{ history.replaceState({e7List:true},'', '#occ'); }catch{}
    setPick('occ',null);
  }
  function overviewHtml() {
    const g = (k) => DATA.ALL_OCC.filter((o) => o.group === k).length;
    const locale=document.documentElement.lang;
    return `<div class="guide-sources">
      <h2>${esc(t('sources'))}</h2>
      <details><summary>${esc(t('comparePay'))}</summary>
      <div lang="ko" dir="ltr"><h3>E-7 비자 한눈에 보기</h3><div class="tbl-wrap" tabindex="0"><table><tr><th scope="col">구분</th><th scope="col">대상</th><th scope="col" class="n">직종 수</th><th scope="col" class="n">임금요건(’${String(BASE.year).slice(2)})</th></tr>
      <tr><td>${tag('E-7-1')} 전문인력</td><td>관리자·전문가</td><td class="n">${g('E-7-1')}개</td><td class="n">연 ${Core.fmt(BASE.wageE71)}만원↑</td></tr>
      <tr><td>${tag('E-7-2')} 준전문인력</td><td>사무·서비스 종사자</td><td class="n">${g('E-7-2')}개</td><td class="n">연 ${Core.fmt(BASE.wageE72)}만원↑</td></tr>
      <tr><td>${tag('E-7-3')} 일반기능인력</td><td>기능원 등</td><td class="n">${g('E-7-3')}개</td><td class="n">연 ${Core.fmt(BASE.wageE73)}만원↑</td></tr>
      <tr><td>${tag('E-7-4')} 숙련기능인력</td><td>E-9·E-10·H-2 4년 이상 체류자(점수제 전환)</td><td class="n">${DATA.E74.jobs.length}개</td><td class="n">연 ${Core.fmt(BASE.wageE74)}만원↑</td></tr></table></div>
      <p class="small muted">※ 조선용접공 등 일부 직종은 전전년도 1인당 GNI의 80%·70% 등 별도 임금기준이 적용됩니다. 그 밖에 고소득자·첨단산업 종사자를 위한 E-7-S, 국내성장인력 E-7-Y, 최우수인재 E-7-T가 있습니다.</p>
      </div></details>
      <details><summary>${esc(t('process'))}</summary><div lang="ko" dir="ltr">${DATA.INFO.procedure.map((s, i) => `<div class="step"><div class="n">${i + 1}</div><div><b>${esc(s.t)}</b><span>${esc(s.d)}</span></div></div>`).join('')}</div></details>
      <a href="${sourceLink()}">${esc(t('manual'))} · E-7</a>
      <a href="manual.html?lang=${locale}#c-E-7.s">${esc(t('stayManual'))} · E-7</a>
      <a href="index.html?lang=${locale}#job-codes">${esc(t('classifier'))}</a>
    </div>`;
  }

  /* ---------------- 외국인 자가진단 ---------------- */
  function syncWorkerFields(){
    const form=$('#f-form');
    if(!form)return;
    const selected=$$('input[name="special"]:checked:not(:disabled)',form).length;
    $('#special-count').textContent=selected?t('specialCount')+' '+selected:'';
    const status=form.elements.status;
    const full=$('#status-explanation');
    full.hidden=status.value==='unknown';
    full.textContent=full.hidden?'':status.selectedOptions[0]?.textContent || '';
  }
  function renderForeigner() {
    const sp = DATA.COMMON.specialQual.map(s => {
      const active = Core.isActive('special_' + s.k, today());
      // A translated topic is not sufficient to claim an exemption.
      const entry=`<b>${esc(t('sp_'+s.k))}</b>
        <span class="e7-original" lang="ko" dir="ltr">${esc(s.t)}
        <span class="muted">→ ${esc(s.e)}</span></span>
        ${active?'':`<b class="expired">${esc(t('expired'))}</b>`}`;
      return check('special',entry,{value:s.k,disabled:!active,multiple:true});
    }).join('');
    $('#p-foreigner').innerHTML = `<div class="card"><h2 id="h-foreigner">${esc(t('fTitle'))}</h2>
      <p class="lead small">${esc(t('fLead'))}</p>${picker('foreigner')}
      <form id="f-form" class="noprint" hidden novalidate>
        <div id="f-occ-note"></div>
        ${select('status',t('currentVisa'),[
          ['unknown',t('unsure')],['abroad',t('outsideKorea')],['d2',t('studentOrSeeker')],
          ['e7',t('specialActivity')],['short',t('shortTerm')],['e9',t('restrictedStatus')]
        ],t('inKorea'))}
        <p id="status-explanation" class="fine" hidden></p>
        <div id="f-own" hidden></div>
        <div id="f-general">
          ${radios('deg',t('degree'),[
            ['none',t('secondary')],['assoc',t('associate')],['bach',t('bachelor')],['master',t('masters')]
          ])}
          ${radios('where',t('degreePlace'),[
            ['kr',t('krUni')],['abroad',t('overseasUni')],['na',t('doesNotApply')]
          ],null,t('krUniHint'))}
          ${radios('rel',t('relatedMajor'),[
            ['yes',t('fieldRelated')],['no',t('fieldUnrelated')],['na',t('noDegree')]
          ])}
          ${num('exp',t('workYears'),{ph:'2',hint:t('countAfter')})}
          <details class="e7-special">
            <summary>${esc(t('specialChoices'))}<span id="special-count" role="status"></span></summary>
            <fieldset>
              <legend class="hint">${esc(t('checkOriginal'))}</legend>${sp}
            </fieldset>
          </details>
        </div>
        ${num('wage',t('annualOffer'),{ph:'3300',hint:t('annualHint')})}
        <button type="submit" class="btn">${esc(t('run'))}</button>
      </form><div id="f-result" class="result"></div></div>`;
    const form=$('#f-form');
    form.elements.status.setAttribute('aria-describedby','status-explanation');
    ON_PICK.foreigner = o => {
      form.hidden=!o;
      $('#f-result').replaceChildren();
      if(!o)return;
      const own=$('#f-own'), note=$('#f-occ-note');
      const special=o.qual.type==='special';
      $('#f-general').hidden=o.qual.type!=='general';
      own.hidden=!special;
      own.innerHTML=special?radios('own',t('requirementMet'),[
        ['yes',t('yesAnswer')],['no',t('noAnswer')],['unsure',t('unsure')]
      ]):'';
      const intro=special?t('hasSpecial'):o.qual.type==='none'?t('noSeparate'):'';
      note.innerHTML=codeNotice(o)+(intro||o.qual.text?`<div class="box">
        ${intro?`<b>${esc(intro)}</b>`:''}
        <span class="e7-original" lang="ko" dir="ltr">${readClauses(o.qual.text)}</span></div>`:'');
      syncWorkerFields();
    };
    if(PICK.foreigner)ON_PICK.foreigner(PICK.foreigner);
  }
  function runForeigner() {
    const o = PICK.foreigner; if (!o) return;
    const input=collect($('#f-form'));
    const r = Core.diagnoseForeigner(o, input, ctx());
    // Some general occupations include a second condition or an exception
    // for part of the group. The general form cannot resolve that alone.
    const exception=o.qual.type==='general' && o.qual.text;
    const summary=exception && r.cls==='ok'?{...r,cls:'warn',title:t('verifyResult')}:r;
    const note=input.status==='unknown'?`<p class="banner" role="note">${esc(t('statusNotChecked'))}</p>`:'';
    showResult($('#f-result'), `${note}${verdictBox(summary,t('workerNote'),exception)}${assessmentItems(r.items)}<h3>${esc(t('docsWorker'))}</h3>${docList(r.docs)}<p class="fine" lang="ko" dir="ltr">${r.docsNote.map(esc).join(' ')}</p>
      <div class="row noprint"><a class="btn sm sec" href="#check" data-act="use" data-code="${esc(o.code)}" data-to="check">${esc(t('toChecklist'))}</a><a class="btn sm sec" href="#company" data-act="use" data-code="${esc(o.code)}" data-to="company">${esc(t('toCompany'))}</a></div>`);
  }

  /* ---------------- 기업 자가진단 ---------------- */
  const SP_OPTS = [['', '해당 없음'], ['fdi', '외투기업·특수언어 무역업체·벤처(매출 10만불+국민 1명, 주무부처 추천) → 1명'], ['fez', '새만금·경제자유구역·식품클러스터 입주기업 → 30%'], ['hitech', '첨단산업분야 제조업체(KOTRA·무역협회 추천) → 50%'], ['lang', '특수언어지역 연 50만불 이상 수출업체(추천) → 70%'], ['startup', '창업 2년 이내 소규모 외투·벤처기업 → 허용기준 유예'], ['d27', '채용 대상이 일-학습연계유학(D-2-7) 졸업자 → 비율·규모 면제']];
  const originalLine=text=>`<span class="e7-original" lang="ko" dir="ltr">${esc(text)}</span>`;
  function occExtras(o) {
    const c = o.code;
    if (c === '451') return `<div class="box"><b>${esc(t('cookInputs'))}</b>
      ${radios('r_type',t('restaurantType'),[['cn',t('chineseRestaurant')],['gen',t('regularRestaurant')],['zone',t('specialZone')]],'gen')}
      ${num('r_area',t('area'),{ph:'120'})}
      ${num('r_vat',t('annualVat'),{ph:'800',hint:t('vatBasis')})}
      ${num('r_nat',t('cookLocal'),{ph:'4',hint:t('localBasis')})}
      ${check('r_tour',esc(t('tourismFirm')))}</div>`;
    if (c === '31124') return `<div class="box"><b>${esc(t('dutyFreeInputs'))}</b>
      ${num('d_area',t('area'),{ph:'400'})}
      ${num('d_sales',t('salesSmall'),{ph:'60000'})}
      ${num('d_nat',t('regularKoreans'),{ph:'6'})}
      ${check('d_good',esc(t('bestFirm'))+originalLine('관리우수업체(연매출 36억↑ + 국민 8명↑ + 1년 내 이탈자·범칙금 200만원↑ 없음)'))}
      <p class="fine">${esc(t('jejuRule'))}</p></div>`;
    if (Core.R.gni80Codes.includes(c)) return `<div class="box">
      ${check('s_small',esc(t('smallShipyard'))+originalLine('소규모 조선업체(업력 1년 이상 + 소기업 확인서) → 최소 5명 + 연매출 20억당 1명'))}
      <div data-when="shipSales">${num('s_sales',t('salesLarge'),{ph:'45'})}</div></div>`;
    if (c === '7103') return num('h_sales',t('salesLarge'),{ph:'60'});
    if (c === '2832' || c === '44213') return num('t_cnt',t('touristAverage'),{ph:'3500'})+
      (c==='2832'?check('t_kr',esc(t('koreanGraduate'))+originalLine('한국학 전공·국내 졸업자 +1명')):'');
    if (c === 'S3612') return `<div class="box">
      ${radios('m_type',t('agencyType'),[['hosp',t('patientHospital')],['agent',t('patientAgency')],
        ['dhosp',t('designatedHospital')],['dagent',t('designatedAgency')]],'hosp')}
      ${num('m_cnt',t('patients'),{ph:'1500'})}</div>`;
    if(c==='3620' || c==='2842'){
      const overseas=c==='2842';
      return `${overseas?radios('salesKind',t('salesKind'),[['general',t('overseasRep')],['online',t('onlineRep')],['unknown',t('unsure')]],'unknown'):''}
        <div class="box"${overseas?' data-when="online"':''}>
          ${num('x_sales',t(overseas?'onlineExports':'serviceRevenue'),{ph:'70'})}
          ${num('x_all',t('sectorStaff'),{ph:'100'})}
          ${overseas?originalLine(o.prot.company):''}
        </div>`;
    }
    return '';
  }

  // Keep operands in step with allowCalc and diagnoseCompany. A separate
  // company-size check can still need nat when the quota itself does not.
  const noNationalCount=['2351','2832','44213','3612','S3612','3620','7103','76231','6301'];
  const standardRatio=['2224','2842','2914','32222','441','44291','61395','7303','7521'];
  function occupationFields(o, employer){
    if(!o.prot?.apply)return '';
    const c=o.code, ship=Core.R.gni80Codes.includes(c);
    const sizeCheck=employer&&!Core.R.companyRatioExemptCodes.includes(c);
    const national=sizeCheck || (!Core.R.ownCalcCodes.includes(c)&&!noNationalCount.includes(c));
    const special=standardRatio.includes(c);
    // The 3 size exceptions are also read by diagnoseCompany for a few
    // jobs with a separate cap formula. Do not offer irrelevant percentages.
    const exceptions=SP_OPTS.filter(([key])=>special||!key||['fdi','startup','d27'].includes(key));
    const options=exceptions.map(([key])=>[key,t(key?'ex_'+key:'doesNotApply')]);
    return `${occExtras(o)}
      ${special||sizeCheck?`<div data-when="exception">
        ${select('sp',t('exception'),options)}
        <div class="e7-exception" aria-live="polite"><b></b><span class="e7-original" lang="ko" dir="ltr"></span></div>
      </div>`:''}
      ${national?`<div data-when="national">${num('nat',t('koreanStaff'),{ph:'12',hint:t('koreanStaffHint')})}</div>`:''}
      ${['2351','2395'].includes(c)?num('all',t('permanentStaff'),{ph:'25',hint:t('allWorkers')}):''}
      <div class="grid2" data-when="hiring">
        ${num('forn',t(ship?'currentShip':'foreignStaff'),{value:0,hint:ship?t('shipRule'):staffHint()})}
        ${num('nw',t('newHires'),{value:1,min:1})}
      </div>
      ${sizeCheck?`<div data-when="market">${radios('dom',t('firmType'),[['export',t('exportMarket')],['dom',t('localMarket')],['unknown',t('unsure')]],'unknown')}</div>`:''}`;
  }
  function syncOccupationFields(form){
    const c=form.dataset.code;
    if(!c)return;
    const employer=form.id==='c-form';
    const sale=form.elements.salesKind?.value;
    const online=sale==='online', unspecific=sale==='unknown';
    const exemption=form.elements.sp;
    const applicable=!unspecific&&(!online||employer);
    const key=applicable?exemption?.value:'';
    const ownLimit=(!standardRatio.includes(c)||online);
    const noLimit=!ownLimit&&['d27','startup'].includes(key);
    const covered=['fdi','startup','d27'].includes(key);
    const small=form.elements.s_small?.checked;
    const show={
      shipSales:small,online,exception:applicable,
      national:!small&&!unspecific&&!noLimit&&(!online||(employer&&!covered)),
      market:!unspecific&&!covered,hiring:!unspecific&&!noLimit
    };
    if(!employer&&sale){
      $('[type=submit]',form).textContent=t(unspecific?'seeBasis':'calculate');
    }
    for(const block of $$('[data-when]',form)){
      block.hidden=!show[block.dataset.when];
      for(const el of $$('input,select',block)){
        el.disabled=block.hidden;
        if(el.disabled&&el.hasAttribute('aria-invalid'))indicateIssue(el,'');
      }
    }
    if(exemption){
      for(const option of exemption.options){
        const ratioOnly=online&&['fez','hitech','lang'].includes(option.value);
        option.disabled=ratioOnly;
        option.hidden=ratioOnly;
        if(ratioOnly&&option.selected)exemption.value='';
      }
      const basis=$('.e7-exception',form);
      basis.id=form.id+'-exception';
      exemption.setAttribute('aria-describedby',basis.id);
      const chosen=exemption.value;
      $('b',basis).textContent=chosen?t('ex_'+chosen):'';
      $('.e7-original',basis).textContent=chosen?(SP_OPTS.find(([v])=>v===chosen)?.[1]||''):'';
      basis.hidden=!chosen;
    }
  }

  function companyRequirements(o){
    const p=o.prot||{};
    let details='';
    if(p.company)details+=check('cmp',esc(t('meetCompany'))+originalLine(p.company));
    if(o.rec.required)details+=check('rec',esc(t(o.rec.required===true?'recommendationRequired':'recommendationIf'))+originalLine(o.rec.org));
    return details||`<p class="small muted">${esc(t('noCompany'))}</p>`;
  }
  function applyOccupation(o,employer){
    const id=employer?'c':'calc-o';
    const form=$('#'+id+'-form');
    form.hidden=!o;
    const output=$('#'+id+'-result');
    output.replaceChildren();
    delete output.dataset.message;
    if(!o||form.dataset.code===o.code)return;
    // Carry the common answers, never a declaration or foreign-worker
    // count made for a different role, scope or recommendation.
    const restore=saveFields(form,el=>['tax','noBan','m3','wage','hours','all','nat','dom'].includes(el.name));
    form.dataset.code=o.code;
    const counts=occupationFields(o,employer);
    form.innerHTML=employer?`<p class="fine">${esc(t('unchecked'))}</p>
      <h3>${esc(t('basicChecks'))}</h3>
      ${check('tax',esc(t('noDebt')))}
      ${check('noBan',esc(t('noSuspension')))}
      ${o.prot?.apply?check('m3',esc(t('insuranceProof'))):''}
      ${counts?`<h3>${esc(t('currentEmployees'))}</h3>${counts}`:''}
      <h3>${esc(t('jobConditions'))}</h3><div id="c-req">${companyRequirements(o)}</div>
      <h3>${esc(t('payHeading'))}</h3>
      ${num('wage',t('annualOffer'),{ph:'3300',hint:t('annualHint')})}
      ${Core.R.shipGniCodes.includes(o.code)?check('sme',esc(t('certifiedFirm'))+originalLine('GNI 80% 직종은 3년간 70% 적용 가능')):''}
      ${check('hours',esc(t('hoursListed')))}
      <button type="submit" class="btn">${esc(t('run'))}</button>`:
      `${counts}
      <button type="submit" class="btn">${esc(t(counts?'calculate':'seeBasis'))}</button>`;
    restore();
    syncOccupationFields(form);
  }
  function renderCompany() {
    $('#p-company').innerHTML = `<div class="card"><h2 id="h-company">${esc(t('cTitle'))}</h2><p class="lead small">${esc(t('cLead'))}</p>${picker('company')}
      <form id="c-form" class="noprint" hidden novalidate></form><div id="c-result" class="result"></div></div>`;
    ON_PICK.company = o=>applyOccupation(o,true);
    if (PICK.company) ON_PICK.company(PICK.company);
  }

  // The engine treats a reported zero for 2842 as "general". For a seller
  // who chose online sales (or does not know), only quote the source rules.
  function reviewSales(o,x,box){
    if(o.code!=='2842'||x.salesKind==='general'||(x.salesKind==='online'&&x.x_sales>0))return false;
    showResult(box,`<div class="verdict warn" role="status"><b>${esc(t('seeBasis'))}</b></div>`+
      items([o.prot.text,o.prot.company,o.prot.limit].map(text=>({status:'na',text})))+
      `<a class="btn sm sec noprint" href="#check" data-act="use" data-code="2842" data-to="check">${esc(t('toChecklist'))}</a>`);
    return true;
  }
  function runCompany() {
    const o = PICK.company; if (!o) return;
    const x=collect($('#c-form'));
    if(reviewSales(o,x,$('#c-result')))return;
    const r = Core.diagnoseCompany(o,x,ctx());
    showResult($('#c-result'), `${verdictBox(r,t('companyNote'))}${assessmentItems(r.items)}
      ${r.ratioSpecial ? `<details class="qa"><summary>${esc(t('ratioExceptions'))}</summary><ul class="list small" lang="ko" dir="ltr">${r.ratioSpecial.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></details>` : ''}
      <h3>${esc(t('docsEmployer'))}</h3>${docList(r.docs)}<p class="fine" lang="ko" dir="ltr">준법·사회공헌 기업(모범납세자 표창, 일자리 으뜸기업 등)은 설립 관련 서류와 고용 필요성 입증서류가 간소화됩니다.</p>
      <div class="row noprint"><a class="btn sm sec" href="#check" data-act="use" data-code="${esc(o.code)}" data-to="check">${esc(t('toChecklist'))}</a></div>`);
  }

  /* ---------------- E-7-4 ---------------- */
  const seg = (group, cur, opts) => `<div class="seg noprint" role="group">${opts.map(([v, l]) => `<button type="button" data-act="seg" data-group="${group}" data-v="${v}" aria-pressed="${v === cur}">${esc(l)}</button>`).join('')}</div>`;
  const shortRule=(label,text)=>LANG==='ko'?esc(text):esc(t(label))+originalLine(text);
  function skilledWorkerForm(){
    const e=DATA.E74, waiver=Core.TIME_LIMITS.e74KoreanWaiver;
    const active=Core.isActive('e74KoreanWaiver',today());
    const recommendation=e.bonus.find(b=>b.k==='company');
    const bonuses=e.bonus.filter(b=>b!==recommendation).map(b=>check('bonus',
      shortRule('b_'+b.k,b.t)+` <bdi dir="ltr">+${b.s}</bdi>`,{value:b.k,multiple:true})).join('');
    const penalties=e.penalty.map(p=>select('pen_'+p.k,LANG==='ko'?p.t:t('p_'+p.k),[
      ['0','0'],...p.s.map((points,index)=>[String(index+1),`${index+1}${index===2?'+':''}  (−${points})`])
    ],LANG==='ko'?'':p.t)).join('');
    const exclusions=['fine','tax','immi','overstay','safety','order'];
    const levels=e.korean.map(row=>{
      if(LANG==='ko')return [row.v,row.t];
      const scores={'2':'41–60','3':'61–80','4':'81+'};
      const level=row.v+(row.v==='4'?'+':'');
      return [row.v,row.s?`TOPIK ${level} / KIIP ${level} / ${t('skillTopik')} ${scores[row.v]}`:t('doesNotApply')];
    });
    return `<form id="k-form" autocomplete="off" class="noprint skilled-form" novalidate>
      <p class="fine">${esc(t('kScope'))} ${esc(t('unchecked'))}</p>
      <h3>1. ${esc(t('basicChecks'))}</h3>
      ${num('stay',t('kStay'),{ph:'4.5'})}
      ${check('nonmetro',esc(t('kRegion')))}
      ${check('working',esc(t('kRegistered')))}
      ${radios('ind',t('kIndustry'),[['manu',t('wManu')],['agri',t('wAgri')],['ship',t('wShip')]],'manu')}
      ${num('cwage',t('kWage'),{ph:'2800',hint:t('kWageHint')})}
      <div class="grid2">
        ${num('cterm',t('kContract'),{ph:'2'})}
        ${num('tenure',t('kTenure'),{ph:'1.5',hint:t('kTenureHint')})}
      </div>
      ${check('companyRec',esc(t('kLetter'))+originalLine(recommendation.t+' +'+recommendation.s))}
      <h3>2. ${esc(t('kBase'))}</h3>
      <p class="fine">${esc(t('kProof'))}</p>
      <div class="grid2">
        ${num('inc1',t('kIncome1'),{ph:'2900'})}
        ${num('inc2',t('kIncome2'),{ph:'2700'})}
      </div>
      ${select('korean',t('kKorean'),levels)}
      <div id="k-level" class="language-basis" aria-live="polite"></div>
      ${active?check('korWaiver',`${esc(t('kWaive'))} <bdi>${esc(waiver.until)} KST</bdi>
        ${LANG==='ko'?'':`<strong class="e7-original">${esc(t('kNotice'))}</strong>`}
        ${originalLine('다른 요건을 모두 갖추면 최초 연장 시까지 한국어 보완 조건으로 가능(유예 중 가족초청 불가)')}`):
        `<p class="box">${esc(t('kWaiveEnd'))} <bdi>${esc(waiver.until)} KST</bdi>
        ${originalLine('한국어 요건 한시 유예는 보관본 기준으로 끝나 계산에 넣지 않습니다. 연장 여부를 확인하세요.')}
        <a href="tel:1345"><bdi>1345</bdi></a></p>`}
      ${num('age',t('kAge'),{ph:'31'})}
      <details class="e7-special skilled-bonus">
        <summary>3. ${esc(t('kExtra'))} <span></span></summary>
        <p class="fine">${esc(t('kSelect'))}</p>${bonuses}
      </details>
      <h3>4. ${esc(t('kDeductions'))}</h3><p class="fine">${esc(t('kOccurrences'))}</p>
      <div class="skilled-penalties">${penalties}</div>
      <h3>5. ${esc(t('kExclusions'))}</h3>
      ${e.exclude.map((text,i)=>check('exclude',shortRule('x_'+exclusions[i],text),{multiple:true,value:String(i)})).join('')}
      <button type="submit" class="btn">${esc(t('kSubmit'))}</button>
    </form><div id="k-result" class="result"></div>`;
  }
  function skilledCompanyForm(employer){
    const id=employer?'kc':'calc-k';
    const industries=['root','agri','manu','const','ship','sea'].map(key=>[key,t('i_'+key)]);
    const terms=DATA.E74.company;
    const original=key=>originalLine(terms.find(entry=>entry.k===key).t);
    return `<form id="${id}-form" autocomplete="off" class="noprint skilled-form" novalidate>
      ${employer?`<p class="fine">${esc(t('kScope'))} ${esc(t('unchecked'))}</p>`:''}
      ${radios('ind',t('kIndustry'),industries,'manu')}
      ${employer?`${radios('employment',t('currentTeam'),[
        ['current',t('currentEmployees74')],['other',t('otherEmployees74')],['none',t('doesNotApply')],['unknown',t('unsure')]
      ],'unknown')}
      ${check('tax',esc(t('kTaxes'))+original('tax'))}`:''}
      <div data-industry="staff">
        ${check('shrink',esc(t('kDecline'))+originalLine('행정안전부 고시 89개 지역'))}
        ${employer?'':check('e9',withCodes(t('kForeign'))+originalLine('국민고용이 없어도 최소 1명, 특례 업종 2명'))}
        ${num('nat',t('koreanStaff'),{ph:'20',hint:t('national74')})}
      </div>
      <div data-industry="const">
        ${num('constAmt',t('kProject'),{ph:'20',hint:t('kBetter')})}
      </div>
      <div class="grid2">
        ${num('cur',t('current74'),{value:0})}
        ${num('nw',t('kConvert'),{value:1,min:1})}
      </div>
      <details class="ratio-source"><summary>${esc(t('kRatioNote'))}</summary>
        ${original('e9')}${original('ratio')}${original('count')}
      </details>
      <button type="submit" class="btn">${esc(t(employer?'run':'calculate'))}</button>
    </form><div id="${id}-result" class="result"></div>`;
  }
  function syncSkilled(form){
    if(form.id==='k-form'){
      const value=form.elements.korean.value;
      const original=DATA.E74.korean.find(row=>row.v===value);
      const label=$('.language-basis',form);
      const selectedText=form.elements.korean.selectedOptions[0]?.textContent;
      label.textContent=LANG==='ko'?'':(original?.s?selectedText:t('kNoTest'));
      if(original?.s){
        const source=document.createElement('span');
        source.lang='ko';source.dir='ltr';source.className='e7-original';
        source.textContent=original.t;
        label.append(source);
      }
      label.hidden=!label.textContent;
      form.elements.korean.setAttribute('aria-describedby',label.id);
      const selected=$$('[name=bonus]:checked',form).length;
      $('.skilled-bonus summary span',form).textContent=selected?'('+selected+')':'';
      return;
    }
    const construction=form.elements.ind.value==='const';
    for(const block of $$('[data-industry]',form)){
      block.hidden=(block.dataset.industry==='const')!==construction;
      for(const field of $$('input',block)){
        field.disabled=block.hidden;
        if(field.disabled && field.hasAttribute('aria-invalid'))indicateIssue(field,'');
      }
    }
  }
  function syncSkilledPage(page){
    for(const form of $$('.skilled-form',page))syncSkilled(form);
  }
  let openedRules=false;
  function renderE74() {
    const f=skilledWorkerForm(), c=skilledCompanyForm(true);
    $('#p-e74').innerHTML = `<div class="card"><h2 id="h-e74">${esc(t('e74Title'))}</h2><p class="lead small">${withCodes(t('e74Lead'))}</p>
      ${seg('e74', STATE.e74, [['f', t('e74F')], ['c', t('e74C')], ['i', t('e74I')]])}
      <div data-seg-e74="f"${STATE.e74 === 'f' ? '' : ' hidden'}>${f}</div><div data-seg-e74="c"${STATE.e74 === 'c' ? '' : ' hidden'}>${c}</div><div data-seg-e74="i"${STATE.e74 === 'i' ? '' : ' hidden'}>${openedRules?e74Info():''}</div></div>`;
    syncSkilledPage($('#p-e74'));
  }
  function pointsSummary(s){
    const parts=[['kIncome',s.income,120],['kKorean',s.korean,120],['kAge',s.age,60],
      ['kExtra',s.bonus?'+'+s.bonus:0],['kDeductions',s.penalty?'−'+s.penalty:0]];
    return `<dl class="score">
      ${parts.map(([key,points,max])=>`<div><dt>${esc(t(key))}</dt><dd dir="ltr"><b>${esc(points)}</b>${max?' / '+max:''}</dd></div>`).join('')}
      <div class="total"><dt>${esc(t('kTotal'))}</dt>
        <dd><b dir="ltr">${s.total}</b> / ${esc(t('kMinimum'))} <bdi>${s.need}</bdi></dd></div>
    </dl>`;
  }
  function runE74() {
    const x = collect($('#k-form')); x.penalty = {}; DATA.E74.penalty.forEach((p) => { x.penalty[p.k] = x['pen_' + p.k]; });
    x.exclude = (x.exclude || []).map(Number);
    const r = Core.diagnoseE74(x, ctx()); const s = r.score;
    const partial=['inc1','inc2','age','cwage','cterm'].some(key=>x[key]==null);
    const note=partial?`<p class="banner" role="note">${esc(t('incompleteScore'))}</p>`:'';
    showResult($('#k-result'), `${note}${verdictBox(r,t('pointsNote'))}
      ${pointsSummary(s)}
      ${assessmentItems(r.items)}
      <h3>${esc(t('kDocs'))}</h3>${docList(DATA.E74.docsBasic)}
      <h3>${esc(t('kOtherDocs'))}</h3>${docList(DATA.E74.docsExtra)}
      <h3>${esc(t('kFees'))}</h3>
      <p class="fine" lang="ko" dir="ltr">수수료: 체류자격 변경 10만원(전자민원 감면 가능), 체류기간 연장 6만원. 신청은 하이코리아 전자민원(평일 07~22시)으로 하며, 출생연도 끝자리에 따른 요일(${DATA.E74.weekday.map((w) => `${esc(w[0])} ${esc(w[1])}`).join(' · ')})에 신청합니다. 허가 시 체류기간은 고용계약기간 + 1개월(최대 2년 1개월)입니다.</p>
      <div class="row noprint"><a class="btn sm sec" href="#check" data-act="cl-e74">${esc(t('toChecklist'))}</a></div>`);
  }
  function runE74C(formSel, boxSel) {
    const x = collect($(formSel));
    if(formSel==='#kc-form'){
      x.e9=x.employment==='current';
      x.otherEmployment=x.employment==='other';
    }
    const r = Core.diagnoseE74Company(x, ctx());
    if (boxSel === '#calc-k-result') {
      const a = r.allow; const remain = a.allow - (Math.trunc(x.cur || 0)); const nw = Math.trunc(x.nw || 1);
      showResult($(boxSel),capVerdict(a,remain,nw)+items(r.items.slice(3)));
      return;
    }
    showResult($(boxSel), `${verdictBox(r,t('refOnly'), `직종 코드: ${r.job.code} ${r.job.name} · 업종 확인 서류: ${r.job.check}`)}${assessmentItems(r.items)}
      <h3>${esc(t('docsEmployer'))}</h3>${docList(['사업자등록증 사본 또는 농업경영체등록', '납세증명서, 지방세납세증명서', '4대보험 사업장 가입자명부(고용보험) / 건설업은 공사금액 입증서류(시공능력순위확인서 등)', '신원보증서(고용주 작성, 보증기간 2년 이상 권장)', '고용기업 추천서 + 추천자 신분증 사본', '고용(예정)계약서(E-7-4용, 2년 이상·연봉 2,600만원 이상 명시)', '(뿌리기업) 뿌리기업 확인서 / (조선업) 원청확인서 또는 기자재업체확인서 / (내항운송) 면허증·등록증'])}
      <h3>${esc(t('kExtension'))}</h3>${docList(DATA.E74.docsExtend.filter((d) => d.startsWith('(기업)')))}
      <p class="fine" lang="ko" dir="ltr">${esc(DATA.E74.extendNote)} 고용허용비율과 최소임금요건을 유지하지 못한 업체는 확인서 제출 후 6개월만 연장됩니다.</p>`);
  }
  function appendix(topic,title) {
    const hash=window.VisableManualReaderRoute?.skilledAnnex?.(topic) || '#c-E-7.s';
    return `<a href="manual.html?lang=${document.documentElement.lang}${hash}" data-appendix="${topic}">
      ${esc(t(title))} · <bdi>E-7-4</bdi></a>`;
  }
  function deferralNotice() {
    const active=Core.isActive('e74KoreanWaiver',today());
    const {until}=Core.TIME_LIMITS.e74KoreanWaiver;
    return `<div class="skill-deferral"><strong>${esc(t(active?'siAdjustment':'kWaiveEnd'))} · <bdi>${esc(until)} KST</bdi></strong>
      ${active?`<p>${esc(t('siWaiverPoints'))}</p>`:''}</div>`;
  }
  function e74Info() {
    const E=DATA.E74, S=DATA.E7S, P=DATA._provenance;
    const panel=(key,body,open=false,title='')=>`<details class="skill-panel" data-skill="${key}"${open?' open':''}>
      <summary><span>${withCodes(title||t(key))}</span></summary>${body}
    </details>`;
    const source=text=>`<span lang="ko" dir="ltr">${esc(text)}</span>`;
    const list=lines=>`<ul class="skill-lines" lang="ko" dir="ltr">${lines.map(line=>`<li>${esc(line)}</li>`).join('')}</ul>`;
    const pointTable=(name,rows)=>`<table class="skill-points">
      <thead><tr><th scope="col">${esc(t(name))}</th><th scope="col">${esc(t('siPoints'))}</th></tr></thead>
      <tbody>${rows.map(([label,score])=>`<tr><th scope="row">${label}</th><td dir="ltr">${esc(score)}</td></tr>`).join('')}</tbody>
    </table>`;
    const label=(key,text)=>LANG==='ko'?source(text):`<span>${esc(t(key))}</span> ${source(text)}`;
    const numbers=new Intl.NumberFormat(document.documentElement.lang);
    const fmtWon=n=>`<bdi dir="ltr">₩${numbers.format(n*10000)}</bdi>`;
    const incomeNote=DATA.INFO.amounts.find(([name])=>name==='E-7-4 평균소득 최소')?.[1];
    const points=`<div class="reference-score">
      <p class="fine">${esc(t('pointsNote'))}</p>
      <p lang="ko" dir="ltr">점수표(기본항목 300점 만점, 가점 포함 200점 이상) · 평균소득과 한국어능력은 각각 50점 이상</p>
      ${deferralNotice()}
      <div class="job-references">${appendix('points','stayManual')}</div>
      ${pointTable('kIncome',E.income.map(([amount,score])=>[
        LANG==='ko'?source(Core.fmt(amount)+'만원 이상'):`≥ ${fmtWon(amount)}`,score]))}
      ${incomeNote?`<p class="fine" lang="ko" dir="ltr">${esc(incomeNote)}</p>`:''}
      ${LANG==='ko'?'':`<p class="fine">${esc(t('wAgri'))} · ${fmtWon(E.incomeMinAgri)}</p>`}
      ${pointTable('kKorean',E.korean.filter(k=>k.s).map(k=>[source(k.t),k.s]))}
      ${pointTable('kAge',E.age.map(([a,b,score])=>[`<bdi>${a}${b>=200?'+':'–'+b}</bdi>`,score]))}
      ${pointTable('kExtra',E.bonus.map(b=>[label(b.k==='company'?'recommendation':'b_'+b.k,b.t),'+'+b.s]))}
      <p class="fine" lang="ko" dir="ltr">중앙부처·광역지자체 추천이 겹치면 하나만 인정합니다. 현 근무처 근속기간 가점도 해당 기간 하나만 적용합니다.</p>
      <p>${esc(t('kOccurrences'))}</p>
      ${pointTable('kDeductions',E.penalty.map(p=>[label('p_'+p.k,p.t),p.s.map(n=>'−'+n).join(' / ')]))}
      <p class="fine" lang="ko" dir="ltr">1회 / 2회 / 3회 기준 · 감점 최대 50점</p>
    </div>`;
    const dayName=new Intl.DateTimeFormat(document.documentElement.lang,{weekday:'long',timeZone:'UTC'});
    const days=`<dl class="skill-schedule">${E.weekday.map(([name,numbers])=>{
      // A fixed week translates weekday names only, never a filing date.
      const i=['월','화','수','목','금'].indexOf(name);
      const translated=LANG!=='ko'&&i>=0?esc(dayName.format(Date.UTC(2024,0,1+i)))+' ':'';
      return `<div><dt>${translated}${source(name)}</dt><dd dir="ltr">${esc(numbers)}</dd></div>`;
    }).join('')}</dl>`;
    const mainItems=E.contacts.central.map(([office,scope,phone])=>[office+' · '+scope,phone]);
    const contact=(entry)=>{
      const pair=/^(.+) (0\d{1,2}-\d{3,4}-\d{4})$/.exec(entry);
      if(!pair)return esc(entry);
      const [,office,phone]=pair;
      return `${esc(office)} <a href="tel:${phone.replace(/-/g,'')}" aria-label="${esc(office)} ${phone}"><bdi>${phone}</bdi></a>`;
    };
    function directory(key,rows,places=false) {
      const id=nid('contacts');
      const prompt=places?(window.VisableJourneyText?.().search || t('siPlaces')):t('siData');
      return panel(key,`<label class="sr" for="${id}">${esc(t(key))} · ${esc(prompt)}</label>
        <input type="search" id="${id}" data-skill-find name="${key}" autocomplete="off" maxlength="70"
          placeholder="${esc(prompt)}" dir="auto" aria-controls="${id}-rows">
        <div class="skill-found">
          <p class="fine" role="status" aria-live="polite" dir="ltr">${rows.length} / ${rows.length}</p>
          <button data-act="skill-clear" type="button" hidden>${esc(t('siClear'))}</button>
        </div>
        <dl lang="ko" dir="ltr" id="${id}-rows" class="skill-directory">
          ${rows.map(([a,b])=>`<div><dt>${esc(a)}</dt><dd>${places?esc(b):contact(b)}</dd></div>`).join('')}
        </dl>`,false,t(key)+(places?' · '+rows.length:''));
    }
    const areas=Object.entries(E.shrink).flatMap(([region,places])=>places.split(',').map(place=>[region,place.trim()]));
    const limits=(key,title,rows,note='')=>panel(key,`<div lang="ko" dir="ltr">
        ${note}<dl class="skill-lines">${rows.map(([a,b])=>`<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
      </div>`,false,title);
    return `<div class="skilled-reading">
      <p class="fine">${esc(t('siConditions'))}</p>
      <div class="job-references">
        <a href="${esc(P.url)}" target="_blank" rel="noopener noreferrer">${esc(t('pilot'))} · <bdi>${esc(P.retrieved_at)}</bdi></a>
        <a href="manual.html?lang=${document.documentElement.lang}#c-E-7.s">${esc(t('stayManual'))} · <bdi>E-7</bdi></a>
        <a href="tel:1345">1345</a>
      </div>
      ${panel('basicChecks',list(E.basic.map(row=>row.t))+deferralNotice(),true)}
      ${panel('kExclusions',list(E.exclude))}
      ${panel('siWhole',points)}
      ${panel('employerReq',list(E.company.map(row=>row.t)))}
      ${panel('siAfter',`<div lang="ko" dir="ltr"><ul class="list small"><li>전환 후 최초 2년(비수도권 특례 전환자 3년)은 직종·업종 변경이 제한되며, 광역지자체 추천자는 그 기간 동안 해당 지역에 주소를 두어야 합니다.</li><li>근무처 변경은 사전 허가 사항으로 계약 정상 만료 또는 본인 책임 없는 퇴직(휴·폐업, 임금체불, 폭언·폭행 등)인 경우에만 가능하고, 새 사업장의 허용인원 등을 다시 확인합니다.</li><li>체류기간 연장 시 고용계약·기업추천·소득요건·제외대상 여부와 사업장의 고용허용비율·최소임금요건을 다시 확인하며(기업의 세금 체납 이력은 확인하지 않음), 최대 2년 범위에서 계약기간 + 1개월을 부여합니다.</li><li>한국어 유예자는 최초 연장(2년) 시 한국어 요건을 갖춰야 하고, 못 갖추면 6개월만 부여되며(이수 노력자는 1년), 그 안에도 못 갖추면 추가 연장이 안 되고 체류허가가 취소됩니다.</li><li>가족 초청은 동반(F-3) 기준을 따릅니다.</li></ul></div>`)}
      ${panel('siDay',days)}
      ${directory('siMinistry',mainItems)}
      ${directory('siLocal',E.contacts.local)}
      ${directory('siPlaces',areas,true)}
      ${limits('kLocalCap',t('kLocalCap'),E.e74r,'<p>내국인 고용인원 · 최대 고용 가능(E-7-4R)</p>')}
      ${limits('siNegative','E-7-S · '+t('siNegative'),S.table,`<p>${esc(S.s1)}</p><p>${esc(S.s2)}</p>`)}
    </div>`;
  }
  function skillFind(input){
    const section=input.closest('.skill-panel');
    const rows=$$('.skill-directory > div',section);
    const query=compact(input.value);
    let count=0;
    for(const row of rows){
      row.hidden=!!query && !compact(row.textContent).includes(query);
      if(!row.hidden)count++;
    }
    $('[data-act="skill-clear"]',section).hidden=!input.value;
    $('[role=status]',section).textContent=count+' / '+rows.length;
  }

  /* ---------------- 계산기 ---------------- */
  function staffHint(){
    return t('countedStaff')+' E-1 – E-7-1, E-7-2, E-7-3 · '+t('omittedStaff')+' E-7-4, E-7-Y, E-8, E-9, E-10, H-2, F-2, F-4, F-5, F-6';
  }
  // The pilot’s ratio rows describe three different staff populations.
  // Do not subtract an E-1 … E-7-3 total from the shipbuilding or E-7-4 cap.
  const ratioGroups=[
    {key:'q', heading:'basicCap', staff:'qnat', current:'qfor', rows:[
      [0,'basicRule'],[1,'zoneRule'],[2,'highRule'],[3,'languageRule']
    ]},
    {key:'qs',heading:'shipCap',staff:'qsnat',current:'qsfor',rows:[[4,'shipRule']]},
    {key:'q4',heading:'skillCap',staff:'q4nat',current:'q4for',rows:[[5,'general74'],[6,'exception74']]}
  ];
  const withCodes=value=>esc(value).replace(/[A-Z]-\d+(?:-(?:\d+[A-Z]?|[A-Z]))?/g,
    code=>`<bdi dir="ltr" class="fixed-code">${code}</bdi>`);
  function ratioForm(group){
    const isBasic=group.key==='q', skilled=group.key==='q4';
    const title=withCodes(t(group.heading));
    const source=skilled?DATA.E74.company.filter(o=>['count','ratio'].includes(o.k)).map(o=>o.t):
      isBasic?[DATA.COMMON.ratioExclude]:Core.R.gni80Codes.map(code=>{
        const job=occBy(code);
        return job.name+' · '+code+' — '+job.prot.limit;
      });
    const original=Core.quickRatios(0,0).rows;
    const basis=group.rows.map(([i])=>`<li>${esc(original[i].label)} · ${original[i].pct}%</li>`).join('');
    const inner=`<p class="fine">${esc(t('staffScope'))}</p>
      <div class="grid2">
        ${num(group.staff,t('koreanStaff'),{hint:t(skilled?'national74':'koreanStaffHint')})}
        ${num(group.current,t(skilled?'current74':isBasic?'foreignStaff':'currentShip'),{
          value:isBasic?0:null,hint:isBasic?staffHint():skilled?null:t('shipRule')
        })}
      </div>
      <div id="${group.key}-result" aria-live="polite"></div>
      <details class="ratio-source">
        <summary>${esc(t('staffOriginal'))}</summary>
        <div lang="ko" dir="ltr"><ul class="list">${basis}</ul>${source.map(s=>`<p>${withCodes(s)}</p>`).join('')}</div>
      </details>`;
    return isBasic?`<section class="ratio-group"><h3>${title}</h3>${inner}</section>`:
      `<details class="ratio-group"><summary>${title}</summary>${inner}</details>`;
  }
  function renderCalc() {
    const q=`<div class="quick-calculator">${ratioGroups.map(ratioForm).join('')}
      <p class="fine">${withCodes(t('ratioHint'))}</p>
    </div>`;
    const o = `${picker('calc')}<form id="calc-o-form" class="noprint" hidden novalidate></form><div id="calc-o-result" class="result"></div>`;
    const k = `${skilledCompanyForm(false)}
      <details class="qa"><summary>${withCodes(t('kLocalCap'))}</summary>
        <div class="tbl-wrap" lang="ko" dir="ltr"><table>
          <thead><tr><th scope="col">내국인 고용인원</th><th scope="col">최대 고용 가능(E-7-4R)</th></tr></thead>
          <tbody>${DATA.E74.e74r.map(r=>`<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</tbody>
        </table></div>
        <p class="small muted" lang="ko" dir="ltr">E-7-4와 E-7-4R을 함께 고용하는 기업은 지역특화형 기준을 적용하되, 인구감소지역·뿌리·농축어업에서 내국인 71명 초과 또는 인구감소관심지역 내국인 135명 이상 등 본 기준이 더 유리하면 본 기준을 적용합니다.</p></details>`;
    $('#p-calc').innerHTML = `<div class="card"><h2 id="h-calc">${esc(t('calcTitle'))}</h2><p class="lead small">${esc(t('calcLead'))}</p>
      ${seg('calc', STATE.calc, [['q', t('calcQ')], ['o', t('calcO')], ['k', t('calcK')]])}
      <div data-seg-calc="q"${STATE.calc === 'q' ? '' : ' hidden'}>${q}</div><div data-seg-calc="o"${STATE.calc === 'o' ? '' : ' hidden'}>${o}</div><div data-seg-calc="k"${STATE.calc === 'k' ? '' : ' hidden'}>${k}</div></div>`;
    syncSkilledPage($('#p-calc'));
    ON_PICK.calc = o=>applyOccupation(o,false);
    if (PICK.calc) ON_PICK.calc(PICK.calc);
  }
  function quickCalc(changed) {
    for (const group of ratioGroups) {
      if(changed && changed!==group.staff && changed!==group.current)continue;
      const fields=[group.staff,group.current].map(name=>$('[name="'+name+'"]'));
      const box=$('#'+group.key+'-result');
      let ready=true;
      for(const field of fields){
        const blank=field.value===''&&!field.validity.badInput;
        const issue=blank&&field.name!=='qfor'?'':numberIssue(field);
        indicateIssue(field,issue);
        if(issue||blank)ready=false;
      }
      if(!ready){box.replaceChildren();continue;}
      const [nat,forn]=fields.map(f=>f.valueAsNumber);
      const totals=Core.quickRatios(nat,forn);
      if(!totals){box.replaceChildren();continue;}
      const count=n=>esc(n)+(LANG==='ko'?'명':'');
      const rows=group.rows.map(([i,name])=>{
        const x=totals.rows[i];
        return `<tr>
          <th scope="row"><bdi>${x.pct}%</bdi>${x.mode==='ceil'?' · '+esc(t('ceiling')):''}
            <span>${withCodes(t(name))}</span>
          </th>
          <td>${count(x.allow)}</td><td>${count(x.remain)}</td>
        </tr>`;
      }).join('');
      const warning=group.key==='q'&&totals.lowNat;
      box.innerHTML=`<table class="ratio-table">
        <caption class="sr">${esc(t(group.heading))}</caption>
        <thead><tr><th scope="col">${esc(t('ratioBasis'))}</th>
          <th scope="col">${esc(t('hireLimit'))}</th><th scope="col">${esc(t('moreStaff'))}</th>
        </tr></thead><tbody>${rows}</tbody>
      </table>
      ${warning?`<div class="verdict warn"><b>${esc(t('lowStaff'))}</b><span class="small">${esc(t('lowWarning'))}</span></div>`:''}
      <p class="fine">${esc(t('verifyIndustry'))}</p>`;
    }
  }
  function capVerdict(r,remaining,requested){
    const ok=remaining>=requested;
    const count=n=>`<bdi>${esc(n)}${LANG==='ko'?'명':''}</bdi>`;
    return `<div class="verdict ${ok?'ok':'bad'}" role="status">
      <b>${esc(t(ok?'capWithin':'capOver'))}</b>
      <span>${esc(t('hireLimit'))} ${count(r.allow)} · ${esc(t('moreStaff'))} ${count(Math.max(0,remaining))} · ${esc(t('requestCount'))} ${count(requested)}</span>
      ${originalLine(r.basis)}
    </div>`;
  }
  function runCalcO() {
    const o = PICK.calc; if (!o) return; const x = collect($('#calc-o-form'));
    if(reviewSales(o,x,$('#calc-o-result')))return;
    const r = Core.allowCalc(o, x); const p = o.prot || {}; const forn = Math.trunc(x.forn || 0), nw = Math.trunc(x.nw || 1);
    let h = '';
    if (r.allow == null) h += `<div class="verdict warn" role="status"><b>${esc(t('seeBasis'))}</b><span class="small" lang="ko" dir="ltr">${esc(r.basis)}</span></div>`;
    else h+=capVerdict(r,r.allow-forn,nw);
    const extra = [];
    if (p.limit) extra.push({ status: 'na', text: '직종 기준: ' + p.limit });
    if (p.company) extra.push({ status: 'warn', text: '업체요건도 함께 충족해야 합니다: ' + p.company });
    if (p.apply && x.nat != null && x.nat < 5 && !Core.R.companyRatioExemptCodes.includes(o.code) && !['fdi','startup','d27'].includes(x.sp)) extra.push({ status: 'warn', text: '국민 근로자 5명 미만: 내수 위주 업체는 원칙적으로 제한됩니다.' });
    if (p.apply && !Core.R.ownCalcCodes.includes(o.code)) extra.push({ status: 'na', text: DATA.COMMON.ratioExclude });
    showResult($('#calc-o-result'), h + items(extra) + `<div class="row noprint"><a class="btn sm sec" href="#company" data-act="use" data-code="${esc(o.code)}" data-to="company">${esc(t('checkEmployer'))}</a></div>`);
  }

  /* ---------------- 체크리스트 ---------------- */
  function renderCheck() {
    $('#p-check').innerHTML = `<div class="card noprint"><h2 id="h-check">${esc(t('checkTitle'))}</h2><p class="lead small">${esc(t('checkLead'))}</p>
      <form id="cl-form" novalidate>${radios('type', t('listCategory'), [['e7', 'E-7-1 · E-7-2 · E-7-3'], ['e74', 'E-7-4 '+t('jobGroup4')]], 'e7')}
      <div id="cl-occ">${picker('check')}</div>
      ${radios('apply',t('listPurpose'),[['cert',t('listCert')],['change',t('listChange')],['extend',t('listExtend')],['wc',t('listWork')]],'cert')}
      <div id="cl-sales" hidden>${radios('workMode',t('salesKind'),[
        ['general',t('overseasRep')],['online',t('onlineRep')],['unknown',t('unsure')]
      ],'unknown')}</div>
      ${radios('who',t('listAudience'),[['both',t('listBoth')],['f',t('listStaff')],['c',t('listCompany')]],'both')}</form>
      <div class="row" style="margin-top:6px"><button type="button" class="btn" data-act="print">${esc(t('print'))}</button></div></div><div id="cl-out"></div>`;
    ON_PICK.check = o => {
      if(o?.code!=='2842')$('#cl-form').elements.workMode.value='unknown';
      buildCL();
    };
    buildCL();
  }
  const ci = (text, sub) => `<label class="ci" lang="ko" dir="ltr"><input type="checkbox"><span>${text}${sub ? `<small>${sub}</small>` : ''}</span></label>`;
  // The first list is the pilot's own text. Never turn differences with
  // Appendix 3 of the stay manual into new mandatory or pre-checked rows.
  function skilledAnnex(worker) {
    const text=worker?[
      '세무서 발행 소득금액증명원(최근 2년간 평균소득 확인용)',
      '한국어 유예 후 첫 연장인 경우 한국어능력 입증서류. TOPIK으로 입증할 경우 점수표를 제출하고, 사회통합프로그램 이수나 사전평가 점수로 하는 경우 이수증이나 사전평가 성적표 제출 생략.'
    ]:[
      '4대보험 사업장 가입자 명부 또는 농업경영체등록(국립농산물품질관리원), 공사금액 입증서류(시공능력순위확인서 등)(건설업에 한함)',
      '고용기업 추천서(붙임9) 및 추천자 신분증 사본',
      '신원보증서(붙임13, 별지129호) → 고용주가 신원보증인'
    ];
    return `<div class="list-comparison" data-annex="${worker?'worker':'employer'}">
      <p>${esc(t(worker?'skIncomeGap':'skCompanyGap'))}</p>
      <details class="skill-panel"><summary><span>${esc(t('stayManual'))} · <bdi>2026-12-04</bdi></span></summary>
        <ul lang="ko" dir="ltr">${text.map(item=>`<li>${esc(item)}</li>`).join('')}</ul>
      </details>
      <div class="row noprint">
        ${appendix('extend','listSources')}
        <a href="tel:1345">1345</a>
      </div>
    </div>`;
  }
  // Keep one mark for each source row, including grouped alternatives. The
  // pilot's generic header overlaps the purpose-specific form/fee information.
  // Extra conditions for the same document stay with its checkbox.
  function checklistDocuments({skilled, apply, who, occupation, permit}) {
    const C=DATA.COMMON, E=DATA.E74;
    const worker=who!=='c', employer=who!=='f';
    let h=`<h3 id="list-documents" tabindex="-1">C. ${esc(t('listDocuments'))}</h3>
      <p class="small list-scope">${esc(t('listDetails'))}</p>`;
    const section = (number, title) => { h+=`<h4>C-${number}. ${esc(title)}</h4>`; };
    const note = text => { h+=`<p class="fine list-cross" lang="ko" dir="ltr">${esc(text)}</p>`; };
    function doc(text,extra='') {
      h+=`<div class="job-doc"><label class="ci" data-document>
        <input type="checkbox"><span><span data-source-label lang="ko" dir="ltr">${esc(text)}${extra?`<small>${esc(extra)}</small>`:''}</span></span>
      </label></div>`;
    }
    const rows = list => list.forEach(value=>doc(value));
    if (skilled) {
      if (apply==='wc') {
        // S740, S610 and S700 appear in the manual's permission section.
        // Its evidence groups have no worker/employer split.
        section(1,t('skPermitSet'));
        rows(C.docsWcPermit);
        h+=`<div class="row list-cross-links noprint">
          <a href="manual.html?lang=${document.documentElement.lang}#c-E-7.s.work">${esc(t('stayManual'))} · <bdi>E-7</bdi></a>
          <a href="tel:1345">1345</a>
          <button type="button" class="list-go noprint" data-act="list-conversion">${esc(t('listChange'))}</button>
        </div>`;
      } else if (apply==='extend') {
        // Only this E-7-4 list explicitly attributes each item to one side.
        if(worker && employer)h+='<div class="skill-sides">';
        for(const [show,side,key] of [[worker,'외국인','docsWorker'],[employer,'기업','docsEmployer']]){
          if(!show)continue;
          const isWorker=side==='외국인';
          h+='<div class="skill-party">';
          section(isWorker?1:2,t(key));
          h+=skilledAnnex(isWorker);
          rows(E.docsExtend.filter(x=>x.startsWith('('+side+')')));
          h+='</div>';
        }
        if(worker && employer)h+='</div>';
      } else {
        h+=`<div class="row list-cross-links noprint">${appendix('change','listSources')}${appendix('self','e74F')}</div>`;
        section(1,t('listCore'));
        rows(E.docsBasic);
        section(2,t('listConditional'));
        rows(E.docsExtra);
      }
      return h;
    }
    const o=occupation, sales=o.code==='2842', wc=apply==='wc';
    const company=apply==='extend'?C.docsExtend.slice(4,-1):C.docsCompany;
    const special=o.docs || [];
    if (worker) {
      section(1,t('docsWorker'));
      if (apply==='cert') {
        doc('사증발급인정신청서(별지 제21호) — 기업이 작성');
        rows(C.docsForeigner);
      } else if (apply==='change') {
        doc(C.docsChange[0],C.docsForeigner[0]);
        rows(C.docsForeigner.slice(1));
        note(C.docsChange[C.docsChange.length-1]);
      } else if (apply==='extend') rows(C.docsExtend.slice(0,4));
      else rows(permit?C.docsWcPermit:C.docsWcReport);
    }
    if (employer) {
      section(2,t('docsEmployer'));
      if (wc) {
        const business='새 근무처 사업자등록증 등 설립 서류';
        if (worker && !permit) note('위 목록 참조 · '+business);
        else doc(business);
        doc('새 근무처 납세증명서, 지방세 납세증명서');
        if(permit)doc('(허가 직종) 업체요건·허용인원 확인 서류');
        else note('허가 직종에 한함 · 업체요건·허용인원 확인 서류');
      } else {
        for (const text of company) {
          if (!text.startsWith('신원보증서(')) { doc(text); continue; }
          // The common list contains 2842. The manual explicitly narrows
          // the guarantee to overseas online merchandise sales in that job.
          if(sales){note(text+' · 해외 온라인상품 판매원은 C-3 참조');continue;}
          const guarantee=C.guaranteeCodes.includes(o.code);
          const extra=guarantee?'신원보증서(이 직종은 제출 대상, 보증기간 최대 4년)':'';
          doc(text,[extra,special.includes('신원보증서')?'직종별 추가 서류 · 신원보증서':''].filter(Boolean).join(' · '));
        }
      }
    }
    if (special.length) {
      section(3,t('listMore'));
      for (const row of special) {
        if(sales && wc && !permit)note(row);
        else if (row==='신원보증서' && employer && !wc) note('신원보증서 · C-2 참조');
        else doc(row);
      }
    }
    if (apply==='extend') {
      section(4,t('listJoint'));
      doc(C.docsExtend[C.docsExtend.length-1]);
    }
    return h;
  }

  function checklistLinks(checklist, status, apply, task, permit) {
    const lib=window.VisableDocuments;
    if (!lib || !window.VisableSourceText) return;
    const invitation=apply==='cert';
    const purpose={cert:'visa_issuance_confirmation',change:'status_change',extend:'extension',wc:permit?'workplace_change':'workplace_report'};
    const source={
      kind:'e7-pilot', status, invitation, location:'E-7 · '+t('pilot')+' · '+DATA._provenance.retrieved_at,
      manual:t(invitation?'manual':'stayManual')
    };
    const lang=document.documentElement.lang, headings=[];
    for(const row of $$('.job-doc',checklist)) {
      const span=$('[data-source-label]',row);
      const item=span.firstChild.data;
      const condition=$('small',span)?.textContent;
      const ref=lib.reference(item,status);
      const terms=ref?[ref]:lib.related(item,status,source);
      const label=ref?window.VisableJourneyText?.().detail:terms.length?t('listTerms'):t('listSources');
      const more=document.createElement('button');
      more.type='button';
      more.className='job-doc-link noprint';
      more.textContent=label || t('listSources');
      more.setAttribute('aria-label',more.textContent+' · '+item);
      more.setAttribute('aria-haspopup','dialog');
      lib.bind(more,ref,{
        item,condition,language:'ko',status,task,procedure:purpose[apply],
        source:{...source,text:item,note:condition}
      });
      row.append(more);
      if (terms.length) headings.push({span,item,terms,more});
    }
    // A translated keyword helps locate the original. It does not describe
    // a complete requirement or turn grouped alternatives into separate tasks.
    if(lang==='ko' || !headings.length)return;
    lib.labels(lang).then(names=>{
      if (!names || !checklist.isConnected || document.documentElement.lang!==lang) return;
      for (const {span,item,terms,more} of headings) {
        const labels=terms.map(id=>names[id]).filter(Boolean);
        if (!labels.length)continue;
        const caption=document.createElement('b');
        caption.lang=lang;caption.dir='auto';caption.className='job-word noprint';
        caption.textContent=labels.join(' · ');
        span.before(caption);
        more.setAttribute('aria-label',[more.textContent,...labels,item].join(' · '));
      }
    }).catch(()=>{}); // Keep the original and the per-row source if the optional pack fails.
  }
  function feeOf(apply, permit) { return { cert: '사증발급인정서 무료, 재외공관 사증 발급 단수 미화 40불·복수 90불 내외(국가별 상이), 입국 후 외국인등록증 발급 3만 5천원', change: '체류자격 변경허가 10만원(전자민원 감면 가능)', extend: '체류기간 연장허가 6만원(전자민원 감면 가능)', wc: permit ? '근무처 변경·추가 허가 12만원' : '근무처 변경·추가 신고 무료' }[apply] + ' — 접수 후에는 반환되지 않습니다.'; }
  // The E-7-4 conversion score sheet does not describe a change of employer
  // or a stay extension. Keep the three processes separate in print, too.
  function skilledChecks(apply,who) {
    const E=DATA.E74;
    const worker=who!=='c', employer=who!=='f';
    const heading=(prefix,key)=>`<h3>${prefix}. ${esc(t(key))}</h3>`;
    const mark=value=>ci(esc(value));
    const list=values=>values.map(mark).join('');
    let h='';
    if (apply==='wc') {
      if(worker) {
        h+=heading('A','workerReq')+mark('계약 정상 만료 또는 본인 책임 없는 퇴직 사유와 입증 방법 확인');
        h+=mark('전환 후 최초 2년(비수도권 특례 전환자는 3년) 이내라면 같은 직종·업종 여부 확인');
      }
      if(employer)h+=heading('B','employerReq')+mark('새 업체의 고용허용인원 등 점수제 요건 확인');
      return h+`<details class="skill-panel"><summary>${esc(t('faq29'))}</summary>
        <p lang="ko" dir="ltr">${esc(DATA.FAQ[29].a)}</p></details>`;
    }
    if (apply==='extend') {
      if(worker) {
        h+=heading('A','workerReq')+list(['고용계약과 소득요건, 본인의 제외대상 여부 확인',
          '한국어 요건을 유예받은 경우 최초 연장 시 보완 조건 확인']);
      }
      if(employer)h+=heading('B','employerReq')+list(['고용계약과 기업 추천 확인','고용허용비율·최소임금요건 유지 여부 확인']);
      return h+`<p class="fine" lang="ko" dir="ltr">${esc(E.extendNote)}</p>`;
    }
    if(worker) {
      h+=heading('A','workerReq')+list(E.basic.map(b=>b.t))+deferralNotice();
      h+=mark('제외 대상(벌금 300만원 이상, 세금 체납, 출입국관리법 4회 위반, 불법체류 3개월 등)에 해당하지 않음');
      h+=mark('점수 자체 계산(해당 기준 확인) · 평균소득 ___점 + 한국어 ___점 + 나이 ___점 + 가점 ___점 − 감점 ___점 = 총점 ___점');
    }
    if(employer) {
      h+=heading('B','employerReq')+`<h4>B-1. ${esc(t('basicChecks'))}</h4>`+list(E.company.slice(0,3).map(c=>c.t));
      h+='<h4 lang="ko" dir="ltr">B-2. 고용허용 인원</h4>'+list(E.company.slice(3).map(c=>c.t));
      h+='<h4 lang="ko" dir="ltr">B-3. 임금·계약</h4>'+list([
        'E-7-4 고용계약: 2년 이상, 연봉 2,600만원 이상(농·축산업, 어업·내항상선 2,589만원), 근무시간·급여총액 명시',
        '고용기업 추천서 작성(대표자) + 추천자 신분증 사본, 신원보증서(보증기간 확인)'
      ]);
    }
    return h;
  }
  function skilledCautions(apply) {
    const E=DATA.E74;
    const lines=[];
    if(apply==='change') {
      lines.push(`하이코리아 전자민원 온라인 접수가 원칙이며, 출생연도 끝자리에 따라 신청 요일이 정해집니다(${E.weekday.map(w=>w.join(' ')).join(' / ')}).`);
      lines.push('전환 후 최초 2년(비수도권 특례 3년)은 직종·업종 변경이 제한되고, 근무처 변경은 사전 허가가 필요합니다.');
      lines.push('체류기간은 고용계약기간 + 1개월(최대 2년 1개월) 범위에서 부여되며, 신원보증 기간을 넘을 수 없습니다.');
    } else if(apply==='wc') {
      lines.push('같은 고용주의 본사·지사 간 이동도 근무처 변경 허가가 필요합니다.');
    }
    lines.push('허위 서류 제출이나 허위 진술은 비자 신청 제한 등 불이익과 형사처벌을 받을 수 있습니다.');
    const fee={extend:'체류기간 연장 6만원',wc:'근무처 변경 허가 12만원',change:'체류자격 변경 10만원'}[apply];
    lines.push(`수수료: ${fee}(하이코리아 전자민원 신청 시 감면). 접수 후에는 반환되지 않습니다.`);
    return `<h3 id="list-cautions" tabindex="-1">D. ${esc(t('listOther'))}</h3>
      <ul class="list small" lang="ko" dir="ltr">${lines.map(l=>`<li>${esc(l)}</li>`).join('')}</ul>`;
  }
  function buildCL() {
    const form = $('#cl-form'); if (!form) return;
    const type=form.elements.type.value, skilled=type==='e74';
    const cert=$('[name=apply][value=cert]',form);
    cert.closest('label').hidden=cert.disabled=skilled;
    if(skilled&&cert.checked)form.elements.apply.value='change';
    const apply=form.elements.apply.value, who=form.elements.who.value;
    const sales=!skilled && PICK.check?.code==='2842';
    const askMode=sales && apply==='wc';
    const mode=form.elements.workMode.value;
    const unknown=askMode && !['general','online'].includes(mode);
    $('#cl-sales').hidden=!askMode;
    const print=$('[data-act=print]');
    print.disabled=unknown||(!skilled&&!PICK.check);
    print.parentElement.hidden=print.disabled;
    $('#cl-occ').hidden = type !== 'e7';
    const C = DATA.COMMON, E = DATA.E74;
    const titleKey={cert:'listCert', change:'listChange', extend:'listExtend', wc:'listWork'}[apply];
    const which={f:'listStaff', c:'listCompany', both:'listBoth'}[who];
    if(!skilled && !PICK.check) {
      $('#cl-out').innerHTML = `<p class="box small">${esc(t('pickFirst'))}</p>`;
      return;
    }
    if(unknown){
      $('#cl-out').innerHTML=`<div class="sales-prompt" role="status">${salesGuidance()}</div>`;
      return;
    }
    const occupation=skilled?null:PICK.check;
    const permit=skilled||(askMode?mode==='online':occupation.wc==='permit');
    const action=apply==='wc'?t(permit?'workPermit':'workReport'):t(titleKey);
    const status=skilled?'E-7-4':occupation.group;
    const task=action+' · '+status+(occupation?' · '+occupation.code:'');
    const job=skilled?esc(t('jobGroup4'))+' ('+E.jobs.map(j=>esc(j.code)).join(' / ')+')'
      :jobName(occupation)+' <bdi>('+esc(occupation.code)+')</bdi>';
    const warning=skilled?'':codeNotice(occupation,true);
    const rateNote=OVERRIDDEN?`<p class="banner">${esc(t('overridden'))}</p>`:'';
    const jump=(key,id)=>`<button type="button" class="list-go" data-act="list-section" data-target="${id}">${esc(t(key))}</button>`;
    let h=`<div class="cl"><h2><bdi>${esc(status)}</bdi> · ${esc(t('checkTitle'))}</h2>
      <div class="meta"><div>${job}</div><div>${esc(action)} · ${esc(t(which))}</div>
      <div class="fine" lang="ko" dir="ltr">Visable · 법무부 출입국·외국인정책본부 E-7 길잡이
      (${esc(DATA._provenance.retrieved_at)} 확인${skilled?', E-7-4 기준 2026.11.2. 시행':''})</div>
      <div class="paper" lang="ko" dir="ltr"><b>작성일</b> ${esc(today())} (KST)</div>
      <div class="paper" lang="ko" dir="ltr"><b>외국인 성명</b> ______________</div><div class="paper" lang="ko" dir="ltr"><b>기업명</b> ______________</div></div>
      <p class="small">${esc(t('listGuide'))}</p>${rateNote}
      ${warning?`<p class="banner" role="note">${warning}</p>`:''}
      ${sales?salesGuidance():''}
      ${skilled&&apply==='wc'?`<p class="banner" role="note">${esc(t('listShort'))}</p>`:''}
      <div class="row noprint list-jumps">${jump('listNeed','list-documents')}${jump('listOther','list-cautions')}</div>`;
    if (!skilled) {
      const o=occupation, w=Core.wageReq(o,BASE), p=o.prot||{};
      if (who !== 'c') {
        h += `<h3>A. ${esc(t('workerReq'))}</h3>`;
        if (o.qual.type === 'none') h += ci('학력·경력 요건 없음(이력서 등 전문성 확인 자료 준비)');
        else if (o.qual.type === 'special') h += ci('별도 요건 충족', readClauses(o.qual.text));
        else { h += ci('일반 요건 중 하나 충족', C.generalQual.map(esc).join(' / ') + (o.qual.text ? ' / ' + esc(o.qual.text) : '')); h += ci('(해당 시) 특별요건 — 국내 대학 졸업, 세계 우수대학, 세계 500대 기업 경력, GNI 1.5배·3배 소득 등'); }
        h += ci('제시 연봉이 임금요건 이상', esc(p.wage || w.text));
        h += ci('입국금지·사증발급 규제 대상이 아니며, 범칙금 1회 500만원·3년 내 700만원 이상 납부 이력 없음');
        if (apply === 'change') h += ci('현재 체류자격이 변경 제한 자격(B·C계열, D-3, E-8, E-9, E-10, G-1)이 아님');
        if (apply === 'extend') h += ci('고용계약이 유효하고 전년도 소득이 임금요건 이상');
        if (apply === 'wc') h += ci(permit ? '사전 허가 대상 직종: 휴·폐업·경영악화·계약 만료 등 허가 사유 확인' : '15일 이내 신고(계약기간 중 이직은 원 근무처 동의서)');
      }
      if (who !== 'f') {
        h += `<h3>B. ${esc(t('employerReq'))}</h3><h4>B-1. ${esc(t('basicChecks'))}</h4>` + ci('세금(국세·지방세·관세) 체납 없음') + ci('불법고용 등 사증발급인정서 발급 제한 대상 아님') + '<h4 lang="ko" dir="ltr">B-2. 고용허용 인원(비율)</h4>';
        if (p.apply) h += ci('국민 근로자 5명 이상(고용보험 3개월 이상 + 최저임금 이상), 개업 3개월 경과') + ci('허용 인원 이내', esc(p.limit || '원칙: 국민고용인원의 20% 이내 (E-7-4·E-9·E-10·H-2·F계열 제외하고 계산)'));
        else h += ci('국민고용 보호 비적용 직종(고용비율·업체규모 제한 없음)', p.limit ? esc(p.limit) : '');
        h += '<h4 lang="ko" dir="ltr">B-3. 직종별 업체요건</h4>' + (p.company ? ci('업체요건 충족', esc(p.company)) : ci('별도 업체요건 없음'));
        if (o.rec.required) h += ci(o.rec.required === true ? '고용추천서(필수)' : '고용추천서(해당 시 필수)', esc(o.rec.org));
        if (p.text) h += ci('참고', esc(p.text));
        h += '<h4 lang="ko" dir="ltr">B-4. 임금요건</h4>' + ci('연봉(급여총액) 기준 충족', esc(p.wage || w.text)) + ci('고용계약서에 1일·월 근무시간, 급여총액 명시(시급·월급 모두 최저임금 이상)');
      }
      h+=checklistDocuments({skilled,apply,who,occupation,permit});
      h+=`<h3 id="list-cautions" tabindex="-1">D. ${esc(t('listOther'))}</h3><ul class="list small" lang="ko" dir="ltr">${C.docsNote.map((n) => `<li>${esc(n)}</li>`).join('')}${(o.notes || []).map((n) => `<li>${esc(n)}</li>`).join('')}<li>1회 체류기간 상한 ${esc(o.visa)}${sales && !askMode?'':`, 근무처 변경·추가는 ${permit ? '사전 허가' : '15일 이내 신고'} 대상입니다.`}</li><li>수수료: ${feeOf(apply, permit)}</li></ul>`;
    } else {
      h+=skilledChecks(apply,who);
      h+=checklistDocuments({skilled,apply,who,occupation,permit});
      h+=skilledCautions(apply);
    }
    h += '<div class="sign paper" lang="ko" dir="ltr"><span>확인자(외국인): ______________ (서명)</span><span>확인자(기업): ______________ (서명)</span></div><div class="foot" lang="ko" dir="ltr">이 체크리스트는 신청 준비를 돕기 위한 안내 자료입니다. 출입국·외국인관서는 심사를 위해 서류를 더하거나 뺄 수 있으며, 허가 여부는 심사로 결정됩니다. 문의: 외국인종합안내센터 ☎1345 · www.hikorea.go.kr</div></div>';
    $('#cl-out').innerHTML = h;
    const checklist=$('#cl-out .cl');
    if (checklist) {
      checklistLinks(checklist,status,apply,task,permit);
      const bar=document.createElement('div');bar.className='row noprint e7-cl-progress';
      const counts=document.createElement('output');counts.dir='ltr';
      const progress=document.createElement('progress');
      progress.setAttribute('aria-label',t('checkTitle'));
      const boxes=$$('input[type=checkbox]',checklist);
      function sync() {
        progress.max=boxes.length||1;
        progress.value=boxes.filter(el=>el.checked).length;
        counts.textContent=progress.value+' / '+boxes.length;
      }
      bar.append(progress,counts);
      if(window.VisableJourneyText && window.VisableDocuments) {
        const help=document.createElement('button');
        help.type='button';help.dataset.library='';help.className='btn sec sm';help.textContent=window.VisableJourneyText().docs;
        bar.append(help);
      }
      checklist.before(bar);
      checklist.addEventListener('change',sync);
      sync();
      window.VisableJobList?.mount({
        list:checklist,bar,occupation:skilled?'skilled':PICK.check.code,
        code:status,apply:askMode?(permit?'wcpermit':'wcreport'):apply,who,edition:DATA._provenance.snapshot_sha256,sync,
        retry:t('retry'),failed:t('loadError')
      });
    }
  }

  /* ---------------- FAQ·정보 ---------------- */
  // Search topics are aids for finding questions in the pinned pilot edition.
  // They are never used as answers or inputs to the eligibility calculator.
  const faqName = category => category==='기업'?t('listCompany'):category==='E-7 공통'?t('faqGeneral'):category;
  function renderHelp() {
    const I = DATA.INFO, C = DATA.COMMON;
    const cats = [...new Set(DATA.FAQ.map((f) => f.cat))];
    const names = codes => codes.map(c => {
      const o=occBy(c);
      const job=o || DATA.E74.jobs.find(row=>row.code===c);
      const title=c==='2842'?'해외 영업원 중 해외 온라인상품 판매원':job?.name;
      const href=o?'#occ?code='+encodeURIComponent(c):'#e74';
      return title?`<li><a href="${href}">${esc(title)} (${esc(c)})</a></li>`:'';
    }).join('');
    const always=C.recRequiredCodes.filter(code=>occBy(code)?.rec.required===true);
    const conditional=DATA.ALL_OCC.filter(row=>row.rec.required==='partial');
    const salesScope=`<p lang="ko" dir="ltr">해외 영업원 중 해외 온라인상품 판매원은 근무처 변경·추가 사전 허가 대상입니다.
      <a href="manual.html?lang=${document.documentElement.lang}#c-E-7.s.work">체류 매뉴얼 · 근무처의 변경·추가</a></p>`;
    const fid = nid('faq');
    const table=items=>`<div class="tbl-wrap"><table>${items.map(a=>`<tr><th scope="row">${esc(a[0])}</th><td>${esc(a[1])}</td></tr>`).join('')}</table></div>`;
    const topic=(name,content,extra='')=>`<details class="faq-reference" data-section="${name}">
      <summary>${esc(t(name))}${extra}</summary><div lang="ko" dir="ltr">${content}</div>
    </details>`;
    const P=DATA._provenance;
    $('#p-help').innerHTML = `<div class="faq-columns">
    <section class="faq-main" aria-labelledby="h-help">
      <h2 id="h-help">${esc(t('helpTitle'))}</h2>
      <label class="sr" for="${fid}">${esc(t('faqPh'))}</label>
      <input type="search" dir="auto" id="${fid}" data-faq maxlength="160" autocomplete="off"
        aria-controls="faq-list" placeholder="${esc(t('faqPh'))}">
      <div class="row faq-tabs">${['', ...cats].map(c=>`<button type="button" class="btn sm ${c === STATE.faqCat ? '' : 'sec'}"
        data-act="faqcat" data-c="${esc(c)}" aria-pressed="${c===STATE.faqCat}">${withCodes(c?faqName(c):t('all'))}</button>`).join('')}</div>
      ${LANG==='ko'?'':`<p class="fine faq-origin">${esc(t('faqKorean'))}</p>`}
      <div class="faq-count" role="status" aria-atomic="true"></div>
      <div id="faq-list">${DATA.FAQ.map((f,i)=>`<details class="qa" data-question="${i}">
        <summary><span>${LANG==='ko'?esc(f.q):withCodes(t('faq'+i))}</span></summary>
        <div lang="ko" dir="ltr">
          ${LANG==='ko'?'':`<h4>${esc(f.q)}</h4>`}<p>${esc(f.a)}</p>
        </div>
        ${i===14?salesScope:''}
        <div class="faq-meta"><span>${withCodes(faqName(f.cat))}</span>
          <a href="${esc(P.url)}" target="_blank" rel="noopener noreferrer">${esc(t('pilot'))} · <bdi>${esc(P.retrieved_at)}</bdi></a>
        </div>
      </details>`).join('')}</div>
      <button type="button" class="btn sec" data-act="faqmore" aria-controls="faq-list" hidden>${esc(t('faqMore'))}</button>
      <button type="button" class="btn sec" data-act="faqclear" hidden>${esc(t('faqClear'))}</button>
    </section>
    <section class="faq-topics" aria-labelledby="faq-reading">
      <h2 id="faq-reading">${esc(t('faqTopics'))}</h2>
      ${topic('process',I.procedure.map((s,i)=>`<div class="step"><div class="n">${i+1}</div><div><b>${esc(s.t)}</b><span>${esc(s.d)}</span></div></div>`).join(''))}
      ${topic('faqRates',table(I.amounts)+`<p class="fine" lang="${document.documentElement.lang}" dir="auto">${esc(t('rateReference'))}</p>
        <p class="fine">GNI는 한국은행 발표 금액이며 적용 시점에 따라 달라질 수 있습니다. 화면 아래 ‘기준금액 직접 수정’에서 바꾸면 이 기기의 계산에 반영됩니다.</p>`,' · '+esc(BASE.year))}
      ${topic('faqFees',table(I.fees)+`<ul class="list">${I.feeNotes.map(n=>`<li>${esc(n)}</li>`).join('')}</ul>`)}
      ${topic('faqNames',`<dl>${I.terms.map(x=>`<dt>${esc(x[0])}</dt><dd>${esc(x[1])}</dd>`).join('')}</dl>`)}
      ${topic('faqMistakes',`<ul class="list">${I.mistakes.map(m=>`<li>${esc(m)}</li>`).join('')}</ul>`)}
      ${topic('faqWork',`<p>시범 길잡이의 사전 허가 대상 직종입니다. 숙련기능인력(E-7-4)도 포함됩니다.
        신고 대상인 경우 시범 길잡이는 변경한 날부터 15일 이내 신고로 안내합니다.</p>
        ${salesScope}<ul class="faq-jobs">${names(C.wcPermitCodes)}</ul>`)}
      ${topic('faqRec',`<h3>고용추천 필수 직종</h3><ul class="faq-jobs">${names(always)}</ul>
        <h3>해당 조건일 때 확인할 직종</h3><p><span class="muted">그 밖에 국내복귀기업 전문인력, 선박관리전문가, 여행업체·관광레저사업체 관리자, 금융전문가(학위 없는 경력 5년), 공연기획자, 국제중·외고 등 교사 등은 해당 경우에 필수</span></p>
        <ul class="faq-jobs">${conditional.map(o=>`<li><a href="#occ?code=${encodeURIComponent(o.code)}">${esc(o.name)} (${esc(o.code)})</a><br>${esc(o.rec.org)}</li>`).join('')}</ul>`)}
      ${topic('faqLinks',`<dl>${I.links.map(([name,value])=>`<dt>${esc(name)}</dt><dd>${contact(value)}</dd>`).join('')}</dl>`)}
      <div class="faq-reading-links">
        <a href="${sourceLink()}">${esc(t('manual'))} · <bdi>E-7</bdi></a>
        <a href="manual.html?lang=${document.documentElement.lang}#c-E-7.s">${esc(t('stayManual'))} · <bdi>E-7</bdi></a>
        <a href="tel:1345">1345</a>
      </div>
    </section></div>`;
    faqList();
  }
  function contact(value) {
    if(value.startsWith('☎ 1345'))return `<a href="tel:1345">${esc(value)}</a>`;
    const sites=['www.hikorea.go.kr','www.visa.go.kr','www.socinet.go.kr','www.kiiptest.org','www.topik.go.kr','www.isi.go.kr','www.kuksiwon.or.kr'];
    return sites.includes(value)?`<a href="https://${value}/" target="_blank" rel="noopener noreferrer">${esc(value)}</a>`:esc(value);
  }
  let shownQuestions=6;
  function faqList(more=false) {
    const q=compact($('[data-faq]').value);
    const result=$('.faq-count');
    // Local and previously loaded topic labels remain searchable. Do not
    // rebuild the details elements: toggles, keyboard focus and answers
    // belong to the source question, not its rank in this filtered view.
    const entries=$$('#faq-list [data-question]');
    const pool=entries.filter(el=>{
      const i=Number(el.dataset.question), f=DATA.FAQ[i];
      if(STATE.faqCat && STATE.faqCat!==f.cat)return false;
      if(!q || [f.q,f.a,f.cat,faqName(f.cat)].some(v=>compact(v).includes(q)))return true;
      for(const lang of indexed){
        if(compact(dictionary.present(lang).labels['faq'+i]).includes(q))return true;
      }
      return false;
    });
    const open=pool.reduce((limit,el,i)=>el.open?Math.max(i+1,limit):limit,0);
    if(more)shownQuestions=Math.max(shownQuestions,open)+6;
    const visible=new Set(pool.slice(0,Math.max(shownQuestions,open)));
    const firstNew=more?pool.find(el=>el.hidden):null;
    for(const el of entries)el.hidden=!visible.has(el);
    $('[data-act=faqmore]').hidden=visible.size===pool.length;
    $('[data-act=faqclear]').hidden=pool.length!==0;
    result.textContent=pool.length?`${visible.size} / ${pool.length}`:t('faqNone');
    result.dir=pool.length?'ltr':'auto';
    result.classList.toggle('faq-none',!pool.length);
    firstNew?.querySelector('summary')?.focus();
  }

  /* ---------------- settings & banners ---------------- */
  function renderSettings() {
    const B = BASE;
    $('#settingsBody').innerHTML = `<p class="fine">${esc(t('rateStored'))}</p><form id="st-form" novalidate><div class="grid2">
      ${num('gniPrev', t('rateGni'), { step: 0.1, value: B.gniPrev })}${num('wageE71', 'E-7-1 · '+t('rateWage'), { value: B.wageE71 })}${num('wageE72', 'E-7-2 · E-7-3 · '+t('rateWage'), { value: B.wageE72 })}${num('wageE74', 'E-7-4 · '+t('rateWage'), { value: B.wageE74 })}${num('wageE74Agri', 'E-7-4 · '+t('rateAgri'), { value: B.wageE74Agri })}${num('minWageHour', t('rateHourly'), { value: B.minWageHour })}
      </div><div class="row" style="margin-top:8px"><button type="submit" class="btn sm">${esc(t('save'))}</button><button type="button" class="btn sm sec" data-act="reset-base">${esc(t('reset'))}</button></div><p id="st-msg" class="fine" role="status"></p></form>`;
    for(const field of $$('#st-form input[type=number]'))displayWon(field);
  }
  function renderBanners() {
    renderedDay=today();
    const b = [];
    if (!CODES) b.push(`<div class="banner">${esc(t('comparisonMissing'))}
      <a href="${sourceLink()}">${esc(t('manual'))} · E-7</a></div>`);
    const y = Core.staleYear(BASE, today());
    if (y) b.push(`<div class="banner">${esc(t('staleYear', { y: BASE.year }))}</div>`);
    if (OVERRIDDEN) b.push(`<div class="banner">${esc(t('overridden'))} <button type="button" class="btn sm sec" data-act="reset-base">${esc(t('reset'))}</button></div>`);
    if (LANG !== 'ko') b.push(`<details class="banner info"><summary>${esc(t('koreanRules'))}</summary>
      <div>${esc(t('koOnly'))} <a href="tel:1345">1345</a></div></details>`);
    $('#banners').innerHTML = b.join('');
    const P = DATA._provenance;
    $('#sourceLine').lang='ko';
    $('#sourceLine').dir='ltr';
    $('#sourceLine').innerHTML = `원 자료: ${esc(P.authority)} 「${esc(P.title)}」(<a href="${esc(P.url)}" target="_blank" rel="noopener noreferrer">원문</a>, ${esc(P.retrieved_at)} 확인). 원문 기준: ${esc(P.stated_basis.replace(/^이 길잡이는 /, ''))}. Visable은 원문의 계산 오류 등을 고쳐 반영했어요(<a href="data/e7-guide/README.md">수정 내역</a>).`;
  }

  /* ---------------- routing ---------------- */
  const RENDER = { occ: renderOcc, foreigner: renderForeigner, company: renderCompany, e74: renderE74, calc: renderCalc, check: renderCheck, help: renderHelp };
  const rendered = {};
  const menu=$('#tabs'), toggle=$('#task-toggle');
  const small=matchMedia('(max-width: 959px)');
  function expandTasks(open) {
    menu.classList.toggle('is-open',open);
    toggle.setAttribute('aria-expanded',String(open));
  }
  toggle.addEventListener('click',()=>expandTasks(!menu.classList.contains('is-open')));
  menu.addEventListener('keydown',e=>{
    if(e.key==='Escape' && menu.classList.contains('is-open')){
      e.preventDefault();
      expandTasks(false);
      toggle.focus();
    }
  });
  menu.addEventListener('click',e=>{
    const link=e.target.closest('[data-tab]');
    if(!link)return;
    expandTasks(false);
    if(location.hash===link.hash && BASE)route(true);
  });
  document.addEventListener('focusin',e=>{
    if(menu.classList.contains('is-open') && !menu.contains(e.target))expandTasks(false);
  });
  small.addEventListener?.('change',()=>expandTasks(false));
  function show(tab, focus) {
    if (!TABS.includes(tab)) tab = 'occ';
    if (!rendered[tab]) { RENDER[tab](); rendered[tab] = true; }
    TABS.forEach((k) => { $('#p-' + k).hidden = k !== tab; });
    $$('#tabs a').forEach((a) => { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    expandTasks(false);
    if (focus) { const h = tab==='occ'&&PICK.occ?$('#occ-detail-title'):$('#h-' + tab); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } window.scrollTo({ top: Math.max(0, $('.tabs-bar').offsetTop) }); }
  }
  let openSkilledList=false;
  const applies={e7:'cert',e74:'change'};
  function resumeList(guide){
    const form=$('#cl-form');
    const skilled=guide.occupation==='skilled';
    if(guide.missing||(!skilled&&occBy(guide.occupation)?.group!==guide.code)){
      const message=document.createElement('p');
      message.className='banner';message.setAttribute('role','alert');
      const lang=document.documentElement.lang;
      message.textContent=t('pickFirst');
      $('#cl-out').prepend(message);
      window.VisableJobList?.forget();
      window.VisableJobList?.captions(lang).then(copy=>{
        if(!message.isConnected)return;
        message.textContent=copy.changed+' ';
        const link=document.createElement('a');
        link.textContent=copy.stay;link.href='prepare.html?lang='+encodeURIComponent(lang)+'#my-checklists';
        message.append(link);
      }).catch(()=>{});
      return;
    }
    const type=skilled?'e74':'e7';
    form.elements.type.value=type;
    form.elements.apply.value=applies[type]=guide.apply;
    form.elements.who.value=guide.who;
    form.elements.workMode.value=guide.kind==='permit'?'online':guide.kind==='report'?'general':'unknown';
    if(skilled)buildCL();else setPick('check',guide.occupation);
  }
  function route(focus) {
    const [tab, qs] = (location.hash.slice(1) || 'occ').split('?');
    show(tab, focus);
    const code = new URLSearchParams(qs || '').get('code') ||
      (tab==='occ'?history.state?.e7Occupation:null);
    if(tab==='check'){
      const guide=openSkilledList?{occupation:'skilled',apply:'change',who:'both'}:window.VisableJobList?.resume();
      openSkilledList=false;
      if(guide){resumeList(guide);return;}
      if(code&&occBy(code)){
        const form=$('#cl-form');
        if(form.elements.type.value!=='e7'){
          form.elements.type.value='e7';form.elements.apply.value=applies.e7;
          if(PICK.check?.code===code)buildCL();
        }
      }
    }
    if(tab==='occ' && PICK.occ && !occBy(code))setPick('occ',null);
    const key = { occ: 'occ', foreigner: 'foreigner', company: 'company', check: 'check', calc: 'calc' }[tab];
    if (code && key && occBy(code) && (!PICK[key] || PICK[key].code !== code)) setPick(key, code);
  }
  const calculate={
    'f-form':runForeigner,
    'c-form':runCompany,
    'k-form':runE74,
    'kc-form':()=>runE74C('#kc-form','#kc-result'),
    'calc-k-form':()=>runE74C('#calc-k-form','#calc-k-result'),
    'calc-o-form':runCalcO
  };
  const resultFor=id=>document.getElementById(id.replace(/-form$/,'-result'));
  let refreshing=false;
  function saveFields(root,include=()=>true){
    const key=el=>[el.form?.id,el.name,el.type,
      /^(radio|checkbox)$/.test(el.type)?el.value:''].join('|');
    const controls=root=>$$('input[name]:not([type=hidden]),select[name],textarea[name]',root);
    const entries=new Map(controls(root).filter(include).map(el=>[key(el),{
      value:el.value,checked:el.checked,invalid:el.hasAttribute('aria-invalid')
    }]));
    return ()=>{
      const invalid=[];
      for(const el of controls(root)){
        const field=entries.get(key(el));
        if(!field)continue;
        if(el.type==='checkbox'||el.type==='radio')el.checked=field.checked;
        else el.value=field.value;
        if(field.invalid)invalid.push(el);
      }
      for(const el of invalid)indicateIssue(el,numberIssue(el));
      for(const input of $$('input[type=number]',root))displayWon(input);
    };
  }
  // Snapshot only in memory for this synchronous re-render. Identical field
  // names in different calculator forms must never overwrite each other.
  function refreshPage(tab,ratesChanged){
    const page=$('#p-'+tab);
    const restore=saveFields(page);
    const searches=$$('[data-q]',page).map(el=>[el.dataset.q,el.value,el.closest('[data-picker]').dataset.groupFilter]);
    const wording=el=>($('[data-source-label]',el.parentElement)||el.parentElement).textContent;
    const checked=$$('.cl .ci input',page).map(el=>el.checked && wording(el));
    const faq=$('[data-faq]',page)?.value;
    const open=$$('details',page).map(el=>el.open);
    const results=$$('form',page).filter(form=>calculate[form.id]).map(form=>{
      const old=resultFor(form.id);
      return [form.id,!!old?.children.length,old?.textContent && old.dataset.message];
    });
    RENDER[tab]();
    restore();
    for(const [key,q,g] of searches){
      const el=$('[data-q="'+key+'"]',page);
      if(el){el.value=q;filterList(key,q,g);}
    }
    if(tab==='check'){
      buildCL();
      $$('.cl .ci input',page).forEach((el,index)=>{
        // Never mark a requirement that has changed under a new threshold.
        el.checked=Boolean(checked[index]) && (!ratesChanged||checked[index]===wording(el));
      });
      $('.cl',page)?.dispatchEvent(new Event('change'));
    }
    if(tab==='foreigner')syncWorkerFields();
    if(tab==='calc')quickCalc();
    if(tab==='calc'||tab==='e74')syncSkilledPage(page);
    if(tab==='calc'||tab==='company')syncOccupationFields($(tab==='calc'?'#calc-o-form':'#c-form'));

    for(const [id,submitted,message] of results){
      if(submitted && !ratesChanged)calculate[id]();
      else if(submitted||message)invalidate(resultFor(id),ratesChanged?'changedRates':message);
    }
    $$('details',page).forEach((el,i)=>{if(i<open.length)el.open=open[i];});
    if(tab==='help'){$('[data-faq]',page).value=faq||'';faqList();}
    if(tab==='e74')for(const input of $$('[data-skill-find]',page))skillFind(input);
  }
  function refreshGuide(ratesChanged=false) {
    refreshing=true;
    try{
      const restore=!ratesChanged && saveFields($('#settingsBody'));
      const notice=$('#st-msg')?.dataset.message;
      renderBanners();
      renderSettings();
      if(restore){
        restore();
        if(notice)settingsMessage(notice);
      }
      for(const tab of TABS)if(rendered[tab])refreshPage(tab,ratesChanged);
      // A bookmark may name an occupation the user has since changed.
      show(location.hash.slice(1).split('?')[0],false);
    } finally {refreshing=false;}
  }
  function invalidate(box,key){
    box.dataset.message=key;
    box.textContent=t(key);
  }
  function settingsMessage(key){
    const target=$('#st-msg');
    if(key)target.dataset.message=key;
    else delete target.dataset.message;
    target.textContent=key?t(key):'';
  }
  function updateThresholds(reset,trigger){
    const settings=$('#settings');
    let saved=null;
    if(!reset){
      const fields=collect($('#st-form'));
      const values=Object.fromEntries(thresholdKeys.map(k=>[k,fields[k]]));
      values.wageE73=values.wageE72;
      saved={basis:DATA._provenance.snapshot_sha256,values};
    }
    const success=reset?storage.del(LS_BASE):storage.set(LS_BASE,JSON.stringify(saved));
    if(!success){
      settingsMessage('saveFailed');
      if(!settings.contains(trigger)){
        const message=document.createElement('div');
        message.className='banner';
        message.role='alert';
        message.dataset.thresholdError='';
        message.textContent=t('saveFailed');
        $('[data-threshold-error]')?.remove();
        $('#banners').prepend(message);
      }
      return;
    }
    const next=Core.resolveBase(DATA,saved);
    const changed=Object.keys(next.base).some(k=>next.base[k]!==BASE[k]);
    BASE=next.base;
    OVERRIDDEN=next.overridden;
    const fromFooter=settings.contains(trigger);
    if(changed)refreshGuide(true);
    else{renderBanners();renderSettings();}
    settingsMessage(reset?'defaultSaved':'saved');
    const focus=fromFooter?$('#st-msg'):$('#tabs [aria-current=page]');
    focus.setAttribute('tabindex','-1');
    focus.focus({preventScroll:true});
    focus.scrollIntoView({block:'nearest'});
    if(!fromFooter)focus.removeAttribute('tabindex');
  }
  document.addEventListener('keydown',e=>{
    if(!e.target.dataset.q || e.isComposing || e.keyCode===229 || !['Enter','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    const root=e.target.closest('[data-picker]');
    $('[data-act="pick"],.olist a',root)?.focus();
  });
  /* ---------------- events ---------------- */
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    const act = el.dataset.act;
    if (act === 'pick') {
      if (el.dataset.key === 'occ') openOccupation(el.dataset.code);
      else setPick(el.dataset.key, el.dataset.code);
    }
    else if (act === 'unpick') {
      if(el.dataset.key === 'occ') changeOccupation();
      else setPick(el.dataset.key, null);
    }
    else if (act === 'example') {
      const picker=el.closest('[data-picker]');
      $('[data-q]',picker).value=el.dataset.word;
      filterList(el.dataset.key,el.dataset.word,'');
      const first=$('[data-act="pick"]',picker) || $('[data-q]',picker);
      first.focus({preventScroll:true});
      first.scrollIntoView({block:'nearest'});
    }
    else if (act === 'group') {
      const root=el.closest('[data-picker]');
      filterList(el.dataset.key, $('[data-q]',root).value, root.dataset.groupFilter===el.dataset.g?'':el.dataset.g);
    }
    else if (act === 'use') { e.preventDefault(); const to = el.dataset.to; location.hash = `${to}?code=${encodeURIComponent(el.dataset.code)}`; }
    else if (act === 'skill-clear') {
      const input=$('[data-skill-find]',el.closest('.skill-panel'));
      input.value='';
      skillFind(input);
      input.focus();
    }
    else if (act === 'seg') {
      const g=el.dataset.group, v=el.dataset.v;
      if(g==='e74'&&v==='i'&&!openedRules){
        $('[data-seg-e74="i"]').innerHTML=e74Info();
        openedRules=true;
      }
      STATE[g] = v;
      $$(`[data-seg-${g}]`).forEach((d) => { d.hidden = d.getAttribute(`data-seg-${g}`) !== v; }); $$(`[data-group="${g}"]`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
    }
    else if (act === 'list-conversion') {
      const choice=$('#cl-form [name=apply][value=change]');
      choice.click();
      choice.focus({preventScroll:true});
      choice.scrollIntoView({block:'nearest'});
    }
    else if (act === 'list-section') {
      const anchor=document.getElementById(el.dataset.target);
      if(anchor) {anchor.focus({preventScroll:true});anchor.scrollIntoView({block:'start'});}
    }
    else if (act === 'print') { if (!$('#cl-out .cl')) return; window.print(); }
    else if(act==='cl-e74'){
      e.preventDefault();openSkilledList=true;
      if(location.hash==='#check')route(true);else location.hash='check';
    }
    else if(act==='faqmore')faqList(true);
    else if(act==='faqcat' || act==='faqclear'){
      shownQuestions=6;
      STATE.faqCat=el.dataset.c || '';
      if(act==='faqclear'){
        const input=$('[data-faq]');
        input.value='';input.focus();
      }
      for(const b of $$('[data-act="faqcat"]')){
        const on=b.dataset.c===STATE.faqCat;
        b.setAttribute('aria-pressed',String(on));
        b.classList.toggle('sec',!on);
      }
      faqList();
    }
    else if (act === 'reset-base') updateThresholds(true,el);
  });
  document.addEventListener('submit',e=>{
    const form=e.target;
    if(!calculate[form.id] && form.id!=='st-form')return;
    e.preventDefault();
    if(!validNumbers(form)){
      resultFor(form.id)?.replaceChildren();
      return;
    }
    if(!hasResponse(form)){
      const box=resultFor(form.id);
      invalidate(box,'enterAnswer');
      box.setAttribute('tabindex','-1');
      box.focus();
      return;
    }
    if(form.id==='st-form')updateThresholds(false,form);
    else calculate[form.id]();
  });
  document.addEventListener('input', (e) => {
    const el=e.target;
    const id=el.form?.id;
    const old=calculate[id] && resultFor(id);
    if(old?.children.length)invalidate(old,'edited');
    else if(old?.dataset.message==='enterAnswer'){old.replaceChildren();delete old.dataset.message;}
    if(el.form && (el.type==='radio'||el.type==='checkbox')){
      for(const field of $$('input[type=number][aria-invalid]',el.form))indicateIssue(field,numberIssue(field));
    }
    if((id==='c-form'||id==='calc-o-form')&&['sp','s_small','salesKind'].includes(el.name))syncOccupationFields(el.form);
    if(id==='k-form'&&el.checked&&el.name==='bonus'&&['tenure3','tenure5'].includes(el.value)){
      for(const option of $$('[name=bonus][value^=tenure]',el.form))if(el!==option)option.checked=false;
    }
    if(el.form?.classList.contains('skilled-form')&&['ind','bonus','korean'].includes(el.name))syncSkilled(el.form);
    if(id==='st-form')settingsMessage('');
    if(el.type==='number')displayWon(el);
    if(id==='f-form' && ['status','special'].includes(el.name))syncWorkerFields();
    if(el.type==='number' && el.hasAttribute('aria-invalid'))indicateIssue(el,numberIssue(el));
    if(el.dataset.skillFind!=null)skillFind(el);
    else if (el.dataset.q) filterList(el.dataset.q, el.value);
    else if(el.closest('.quick-calculator'))quickCalc(el.name);
    else if (el.dataset.faq != null) { shownQuestions=6;faqList(); }
  });
  document.addEventListener('change',event=>{
    const target=event.target, form=target.closest('#cl-form');
    if(!form||target.type!=='radio')return;
    const type=form.elements.type.value;
    if(target.name==='type')form.elements.apply.value=applies[type];
    if(target.name==='apply')applies[type]=target.value;
    window.VisableJobList?.forget();
    buildCL();
  });
  // Paper has no disclosure controls. Print the source exceptions and then
  // restore just the sections which were closed when the dialog opened.
  window.addEventListener('beforeprint',()=>{
    for(const panel of $$('#cl-out .skill-panel:not([open])')){
      panel.dataset.printOpened='';
      panel.open=true;
    }
  });
  window.addEventListener('afterprint',()=>{
    for(const panel of $$('#cl-out [data-print-opened]')){
      delete panel.dataset.printOpened;
      panel.open=false;
    }
  });
  // Embedded task links may change the route while the two files are in flight.
  window.addEventListener('hashchange', () => { if (DATA && BASE) route(true); });
  window.addEventListener('popstate',e=>{
    if(!DATA || !BASE || location.hash!=='#occ')return;
    if(e.state?.e7List || e.state?.e7Occupation)route(true);
  });

  /* ---------------- boot ---------------- */
  // Both files are shipped unchanged. Compare the entire snapshot, since
  // stale data can otherwise claim the right provenance while using different
  // wages or comparison rows. Re-pin only after the source audit is updated.
  const guideIntegrity = 'sha256-4nhkbStE1ANUrridoLrrI60W5YdpoI4ood8MAwG/0zU=';
  const codeIntegrity = 'sha256-c5xghW9R72OMS++XJZkoD4M/uHeOVcLtSud4wr8oJws=';
  async function readEdition(url, integrity, limit) {
    const controller = window.AbortController ? new AbortController() : null;
    let timer;
    try {
      const request = fetch(url, {
        integrity, cache: 'no-cache', credentials: 'omit', mode: 'same-origin',
        referrerPolicy: 'no-referrer', signal: controller?.signal
      }).then(async response => {
        if (!response.ok) throw new Error();
        return response.json();
      });
      const timeout = new Promise((resolve,reject) => {
        timer = setTimeout(() => { controller?.abort(); reject(new Error()); }, limit);
      });
      return await Promise.race([request, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
  function validGuide(data) {
    const source = data?._provenance;
    return source?.status === 'secondary_source' &&
      source.url === 'https://www.immigration.go.kr/sites/immigration/file/e7guide.html' &&
      source.snapshot_sha256 === 'deb4c5a1775235640c5d692a913d9e89e691147e8b72b2239fe8f0952b89de2e' &&
      Array.isArray(data.ALL_OCC) && data.ALL_OCC.length === 91 &&
      new Set(data.ALL_OCC.map(o=>o.code)).size === 91 &&
      ['gniPrev','wageE71','wageE72','wageE73','wageE74','wageE74Agri','minWageHour','minWageMonth','year']
        .every(k=>Number.isFinite(data.BASE?.[k]) && data.BASE[k]>0) &&
      data.COMMON && data.E74 && data.E7S && data.FAQ && data.INFO;
  }
  function validComparison(data, comparison) {
    return comparison?.guide_sha256 === data._provenance.snapshot_sha256 &&
      comparison.manual?.date === '2026-10-19' && data.ALL_OCC.every(o=>{
        const row = comparison.codes?.[o.code];
        return ['match','name differs'].includes(row?.status) ||
          (row?.status === 'code differs' && Array.isArray(row.manual_codes) && row.manual_codes.length>0);
      });
  }
  function showLoadFailure() {
    // No partial rendering, guessed thresholds or technical exception text.
    DATA = BASE = CODES = null;
    $('#boot').hidden = false;
    $('#boot').innerHTML = `<div class="verdict bad" role="alert">
      <b>${esc(t('loadError'))}</b>
      <button type="button" class="btn sec" id="retryGuide">${esc(t('retry'))}</button>
      <span><a href="https://www.immigration.go.kr/sites/immigration/file/e7guide.html" target="_blank" rel="noopener noreferrer">${esc(t('footerTitle'))}</a> · <a href="tel:1345">1345</a></span>
    </div>`;
    $('#banners').replaceChildren();
    $('#settings').hidden = true;
    TABS.forEach(tab=>{ $('#p-'+tab).hidden = true; });
    $('#retryGuide').addEventListener('click', () => location.reload());
  }
  let languageVersion = 0;
  function preferredLanguage() {
    const requested = new URLSearchParams(location.search).get('lang');
    for (const choice of [requested,storage.get('paradiso:language'),storage.get(LS_LANG),navigator.language]){
      if(!choice)continue;
      if(/^zh-(?:tw|hant|hk|mo)/i.test(choice))return 'zh-TW';
      const code=choice.split('-')[0].toLowerCase();
      if(dictionary.supports(code))return code;
    }
    return 'ko';
  }
  async function useLanguage(code,explicit){
    if (!dictionary.supports(code)) return;
    const language=$('#language'),note=$('#languageNote');
    const version=++languageVersion;
    language.value=code;
    note.hidden=true;
    note.replaceChildren();
    if (!dictionary.present(code)) {
      language.setAttribute('aria-busy','true');
      await dictionary.load(code);
    }
    if(version!==languageVersion)return;
    language.removeAttribute('aria-busy');
    if(!dictionary.present(code)){
      const [message,again]=dictionary.fallback(code);
      note.lang=code;
      note.dir='auto';
      const retry=document.createElement('button');
      retry.type='button';
      retry.className='btn sm sec';
      retry.textContent=again;
      retry.onclick=()=>{language.focus();useLanguage(code,explicit);};
      note.append(message,' ',retry);
      note.hidden=false;
      language.value=LANG;
      return;
    }
    LANG=code;
    indexLanguage(LANG);
    applyStaticI18n();
    if (explicit) {
      storage.set(LS_LANG,LANG);
      storage.set('paradiso:language',document.documentElement.lang);
      const url=new URL(location.href);
      url.searchParams.set('lang',document.documentElement.lang);
      try {history.replaceState(history.state,'',url);} catch { /* local-file preview */ }
    }
    if (DATA && BASE) refreshGuide();
    else if ($('#retryGuide')) showLoadFailure();
  }
  async function boot() {
    if (!dictionary) { $('#language').disabled = true; showLoadFailure(); return; }
    indexLanguage('en');
    const languageReady=useLanguage(preferredLanguage(), false);
    $('#language').addEventListener('change', event=>useLanguage(event.target.value,true));
    const themeBtn = $('#e7Theme');
    if (themeBtn) {
      const sync = () => {
        const dark=document.body.dataset.theme==='dark';
        themeBtn.setAttribute('aria-pressed',String(dark));
        $('meta[name=theme-color]').content=dark?'#0E1116':'#F3F2EE';
      };
      sync();
      themeBtn.addEventListener('click', () => {
        const dark = document.body.getAttribute('data-theme') !== 'dark';
        document.body.setAttribute('data-theme', dark ? 'dark' : 'light');
        storage.set('paradiso:brightness', dark ? 'dark' : 'light'); sync();
      });
    }
    if (!Core) throw new Error('core missing');
    const [guide, comparison] = await Promise.all([
      readEdition(DATA_URL, guideIntegrity, 20000),
      readEdition(CODE_URL, codeIntegrity, 8000).catch(() => null),
      languageReady
    ]);
    if (!validGuide(guide)) throw new Error();
    CODES = validComparison(guide, comparison) ? comparison : null;
    DATA = guide;
    let saved0 = null; try { saved0 = JSON.parse(storage.get(LS_BASE) || 'null'); } catch (e) { saved0 = null; }
    const r = Core.resolveBase(DATA, saved0); BASE = r.base; OVERRIDDEN = r.overridden;
    $('#boot').hidden = true;
    renderBanners(); renderSettings(); route(false);
    if (location.hash && location.hash.length > 1) requestAnimationFrame(() => window.scrollTo({ top: Math.max(0, $('.tabs-bar').offsetTop) }));
  }
  function checkEditionDate(){
    if(renderedDay && !document.hidden && today()!==renderedDay)refreshGuide();
  }
  document.addEventListener('visibilitychange',checkEditionDate);
  window.addEventListener('pageshow',checkEditionDate);
  window.addEventListener('focus',checkEditionDate);
  boot().catch(showLoadFailure);
})();
