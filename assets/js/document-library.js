/* A descriptive lookup only. Never use these matches to add a requirement,
   infer an alternative or change a procedure's checklist. */
(function () {
  'use strict';
  const refs = new Map(Object.entries({
    app_form_34:'app_form', app_form:'app_form', passport:'passport', passport_and_copy:'passport',
    arc:'id', arc_existing_original:'id', photo:'photo', photo_reissue:'photo', residence_proof:'address', residence_move_proof:'address',
    employment_contract:'emp_contract', family_relation_cert:'fam_rel', tb_cert:'tb',
    enrollment_cert:'enroll', student_enrollment_proof:'enroll', finance_proof:'finance',
    income_proof:'inc_proof', guarantor:'guarantee', residence_change_form:'address_change'
  }));
  const normalize = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[\s·(),.‐‑–—-]/g,'');
  let catalogue = [], request, masterRequest, helpRequest, modal, origin;
  const text = () => window.VisableJourneyText?.() || {docs:'Documents',search:'Search',back:'Back',close:'Close',retry:'Retry',more:'More',source:'Sources'};
  const ko = () => document.documentElement.lang === 'ko';
  const title = doc => ko() || !doc.en ? doc.ko : doc.en;
  const known = new Map();
  function index(master,help) {
    const groups = new Map();
    for (const item of master) {
      if (!item?.ko_name || !/^doc_[a-z0-9_]+$/.test(item.id)) continue;
      const key = normalize(item.ko_name);
      if (groups.has(key)) { known.set(item.id,groups.get(key)); continue; }
      const en = item.en_name === 'Required Supporting Document' ? '' : item.en_name;
      const detail = help.find(x=>x.docIds?.includes(item.id));
      const aliases = [item.ko_name,en];
      if (detail && detail.docIds[0] === item.id) aliases.push(detail.titleKo,detail.titleEn,...detail.aliasesKo,...detail.aliasesEn);
      // No unscoped fee amounts or generic instructions from older form records.
      const description = /^doc_.*fee/.test(item.id) || /필수|면제|개월|만원|\d+일 이내/.test(item.description) ? '' : item.description;
      const record = {id:item.id,ko:item.ko_name,en,description,detail,terms:aliases.filter(Boolean).map(normalize)};
      known.set(item.id,record);
      groups.set(key,record);
    }
    catalogue = [...groups.values()];
    return catalogue;
  }
  async function json(path,options) {
    const response = await fetch(path,options);
    if (!response.ok) throw Error('library');
    const data = await response.json();
    if (!Array.isArray(data)) throw Error('catalogue');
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
  function load() {
    if (!request) request = Promise.all([master(),help().catch(()=>[])])
      .then(([master,help])=>index(master,help)).catch(err=>{request=null;throw err;});
    return request;
  }
  function matches(value,limit=6) {
    const q = normalize(value);
    if (q.length < 2 || q.length > 90) return [];
    const hits = [];
    for (const doc of catalogue) {
      const rank = Math.max(...doc.terms.map(t=>t===q ? 3 : t.startsWith(q) ? 2 : t.includes(q) ? 1 : 0));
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
    const a=node(parent,'a',label);a.href=url;return a;
  }
  // Exact, unambiguous names only. Do not use fuzzy catalogue search to
  // choose a form or turn an alternative group into one required document.
  const byName = new Map([
    ['여권','passport'],['여권사본','passport_copy'],['여권원본','passport_org'],
    ['외국인등록증','id'],['통합신청서','app_form'],['통합신청서(신고서)','app_form'],
    ['신원보증서','guarantee'],['고용계약서','emp_contract'],['근로계약서','emp_contract'],
    ['체류지입증서류','address'],['거주숙소제공확인서','accom'],['재학증명서','enroll'],
    ['사증발급신청서','visa_application_form'],['사증발급신청서 (별지 제17호 서식)','visa_application_form'],['초청장','invitation'],
    ['표준규격사진 1매','standard_photo_one'],['사진 1매','photo'],['여권용 사진','photo'],
    ['재정입증서류','finance'],['재정능력 입증서류','finance'],['결핵진단서','tb'],['결핵진단서(해당자)','tb'],
    ['사진','photo'],['증명사진','photo'],['가족관계증명서','fam_rel'],
    ['혼인관계증명서','mar_rel'],['기본증명서','basic'],['소득금액증명원','inc_proof']
  ].map(([name,id])=>[normalize(name),'doc_'+id]));
  function reference(label,code) {
    const id=byName.get(normalize(label));
    return id==='doc_app_form' && /^F-4(?:-|$)/i.test(code||'')?'':id||'';
  }
  const forms = new Map([
    ['doc_app_form','F01'],['doc_unified_application_form_change','F01'],
    ['doc_guarantee','F07'],['doc_address_change','F08']
  ]);
  let schemas, guides;
  async function records(path) {
    const res=await fetch(path);
    if (!res.ok) throw Error('reference');
    const data=await res.json();
    if (!data || Array.isArray(data) || typeof data!=='object') throw Error('reference');
    return data;
  }
  function loadGuides() {
    if (typeof docGuideData!=='undefined' && docGuideData) return Promise.resolve(docGuideData);
    if (!guides) guides=records('data/doc_guide.json').catch(e=>{guides=null;throw e;});
    return guides;
  }
  function notes(panel,id,t) {
    if (/^doc_fee/.test(id)) return;
    const slot=node(panel,'div');
    loadGuides().then(data=>{
      const g=data[id];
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
    }).catch(()=>{
      if (!slot.isConnected) return;
      button(slot,t.notes+' · '+t.retry,()=>{slot.replaceChildren();notes(slot,id,t);});
    });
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
        if (!schema) {
          if (!schemas) schemas=records('data/form_schemas.json').catch(e=>{schemas=null;throw e;});
          schema=(await schemas).forms[id];
        }
        if (!details.isConnected) return;
        const meta=schema?.template;
        if (!meta || meta.verification!=='VERIFIED_CURRENT' || !meta.verifiedAgainst ||
            !Number.isInteger(meta.pages) || meta.pages<1 || meta.pages>5 ||
            schema.pdf!=='assets/forms/pdf/'+id+'.pdf') throw Error('edition');
        const name=ko()?schema.nameKo:schema.nameEn || schema.nameKo;
        node(content,'p',name);
        const checked=meta.verifiedAgainst;
        const info=node(content,'p',[checked.law,checked.annex,meta.revisionOnForm,checked.checkedOn].filter(Boolean).join(' · '));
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
          img.onerror=()=>{
            if (!img.isConnected) return;
            img.hidden=true;
            const retry=button(images,t.failed+' '+t.retry,()=>{
              retry.remove();img.hidden=false;img.src='assets/forms/preview/'+id+'-'+n+'.png';
            });
          };
          img.src='assets/forms/preview/'+id+'-'+n+'.png';
        }
        content.removeAttribute('aria-busy');
      } catch { fail(read); }
    }
    details.ontoggle=()=>{if (details.open && !started) read();};
  }
  function render(id,filter='',fromList=false,context=null) {
    modal.replaceChildren();
    const t=text();
    const doc=known.get(id);
    const header=node(modal,'header');
    if (doc) button(header,'← '+t.back,()=>render('',filter,true));
    const heading=node(header,'h2',t.docs);heading.id='libraryTitle';
    button(header,t.close,()=>modal.close());
    if(!doc||!context)node(modal,'p',t.scope,'dl-note');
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
        rows.slice(0,limit).forEach(row=>{
          const b=button(list,title(row),()=>render(row.id,input.value,true));
          b.dir='auto';
          if (row.en) node(b,'small',ko()?row.en:row.ko).lang=ko()?'en':'ko';
        });
        if (rows.length>limit) button(list,t.more,()=>{draw(limit+12);list.children[limit].focus();});
      }
      input.oninput=()=>draw();draw();
      if (fromList) input.focus();
      return;
    }
    const titleEl=node(modal,'h3',title(doc));titleEl.tabIndex=-1;titleEl.dir='auto';
    if (doc.en) node(modal,'p',ko()?doc.en:doc.ko).lang=ko()?'en':'ko';
    if (context) {
      // Apply the task rule only to the opened item. Following a dictionary
      // link never carries applicability to a different document.
      const rule=node(modal,'section','','dl-rule');
      node(rule,'strong',[context.task,context.applies].filter(Boolean).join(' · ')).dir='auto';
      const detail=node(rule,'p',[context.item,context.condition].filter(Boolean).join(' · '));
      detail.lang=context.language;detail.dir='ltr';
      node(modal,'p',t.scope,'dl-note');
    }
    if (doc.description) node(modal,'p',doc.description).lang='ko';
    notes(modal,doc.id,t);
    const form=forms.get(doc.id);
    if (form) preview(modal,form);
    const links=node(modal,'div','','dl-links');
    const lang=encodeURIComponent(document.documentElement.lang);
    if (form && !location.pathname.endsWith('/form-helper.html')) {
      const procedure=context?.procedure;
      const scoped=form==='F01'&&['registration','extension','card_reissue'].includes(procedure);
      const selection=scoped?'procedure='+procedure:'form='+form;
      link(links,t.fill,'form-helper.html?'+selection+'&lang='+lang+(context?'&from=prepare':''));
    }
    link(links,t.source,'manual.html?lang='+lang);
    link(links,'HiKorea','https://www.hikorea.go.kr/');
    if (doc.detail) {
      const record=doc.detail;
      const panel=node(modal,'article');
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
    if (fromList) titleEl.focus();
  }
  async function open(id,trigger,context=null) {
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
    origin=trigger||document.activeElement;
    modal.replaceChildren();
    const label=node(modal,'h2',text().docs+' …');label.id='libraryTitle';
    button(modal,text().close,()=>modal.close());
    if (!modal.open) {
      modal.showModal();
      // Inline document details belong to the checklist that opened them.
      if (!id) modal.dispatchEvent(new CustomEvent('visable:open', {detail:{opener:origin}}));
    }
    try {
      await load();
      if (!modal.open) return;
      render(id,'',false,context);
      (modal.querySelector('h3')||modal.querySelector('input')).focus({preventScroll:true});
    } catch {
      if (modal.open) button(modal,text().retry,()=>open(id,origin,context));
    }
  }
  document.addEventListener('click',event=>{
    const b=event.target.closest('[data-library]');
    if (b) {event.preventDefault();open(b.dataset.library,b);}
  });
  window.VisableDocuments = Object.freeze({load,help,master,matches,open,title,preview,reference,id:ref=>refs.has(ref)?'doc_'+refs.get(ref):''});
})();
