/* A descriptive lookup only. Never use these matches to add a requirement,
   infer an alternative or change a procedure's checklist. */
(function () {
  'use strict';
  const refs = new Map(Object.entries({
    app_form_34:'app_form', app_form:'app_form', passport:'passport', passport_and_copy:'passport',
    arc:'id', photo:'photo', residence_proof:'address', residence_move_proof:'address',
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
      const description = /^doc_.*fee/.test(item.id) ? '' : item.description;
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
  function render(id,filter='',fromList=false) {
    modal.replaceChildren();
    const t=text();
    const doc=known.get(id);
    const header=node(modal,'header');
    if (doc) button(header,'← '+t.back,()=>render('',filter,true));
    const heading=node(header,'h2',t.docs);heading.id='libraryTitle';
    button(header,t.close,()=>modal.close());
    node(modal,'p',t.scope,'dl-note');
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
    if (doc.description) node(modal,'p',doc.description).lang='ko';
    if (doc.detail) {
      const record=doc.detail;
      const panel=node(modal,'article');
      panel.lang=ko()?'ko':'en';panel.dir='ltr';
      node(panel,'h3',ko()?record.titleKo:record.titleEn);
      if (window.ParadisoDocumentHelp) {
        node(panel,'div').innerHTML=window.ParadisoDocumentHelp.renderPanel(record,panel.lang);
      } else {
        for (const key of ['summary','warning','disclaimer']) node(panel,'p',record[key+(ko()?'Ko':'En')]);
        for (const source of record.sourceRefs || []) {
          if (!/^https:\/\//.test(source.url)) continue;
          const a=link(panel,[ko()?source.labelKo:source.labelEn,source.checkedAt].filter(Boolean).join(' · '),source.url);
          a.target='_blank';a.rel='noopener noreferrer';
        }
      }
    }
    const links=node(modal,'div','','dl-links');
    link(links,t.source,'manual.html');
    if (['doc_app_form','doc_address_change'].includes(doc.id)) link(links,ko()?'서식 작성':'Forms','form-helper.html');
    link(links,'HiKorea','https://www.hikorea.go.kr/');
    if (fromList) titleEl.focus();
  }
  async function open(id,trigger) {
    if (!modal) {
      modal=node(document.body,'dialog','','vs-library');
      modal.setAttribute('aria-labelledby','libraryTitle');
      // A populated search input consumes Escape in Chromium. One keystroke
      // should dismiss the sheet unless an IME is composing.
      modal.addEventListener('keydown',event=>{
        if (event.key==='Escape' && !event.isComposing && event.keyCode!==229) {
          event.preventDefault();event.stopPropagation();modal.close();
        }
      });
      modal.addEventListener('close',()=>{modal.replaceChildren();if(origin?.isConnected)origin.focus({preventScroll:true});});
    }
    origin=trigger||document.activeElement;
    modal.replaceChildren();
    const label=node(modal,'h2',text().docs+' …');label.id='libraryTitle';
    button(modal,text().close,()=>modal.close());
    if (!modal.open) modal.showModal();
    try {
      await load();
      if (!modal.open) return;
      render(id);
      (modal.querySelector('h3')||modal.querySelector('input')).focus({preventScroll:true});
    } catch {
      if (modal.open) button(modal,text().retry,()=>open(id,origin));
    }
  }
  document.addEventListener('click',event=>{
    const b=event.target.closest('[data-library]');
    if (b) {event.preventDefault();open(b.dataset.library,b);}
  });
  window.VisableDocuments = Object.freeze({load,help,master,matches,open,title,id:ref=>refs.has(ref)?'doc_'+refs.get(ref):''});
})();
