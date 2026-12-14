/* Presentation for a status without a selected procedure. The resolver still
   owns eligibility, lifecycle, documents, warnings and every procedure choice.
   Only small UI enums and offsets enter history. Never persist the filter text. */
(function () {
  'use strict';
  const types = {
    ko:'세부 유형',en:'Subtypes','zh-CN':'细分类别','zh-TW':'細分類別',vi:'Loại chi tiết',id:'Subjenis',
    ja:'詳細区分',tl:'Mga uri',ru:'Подтипы',ar:'أنواع فرعية',fr:'Sous-types',es:'Subtipos',
    de:'Unterarten',tr:'Alt türler',uk:'Підтипи'
  };
  const locale = () => document.documentElement.lang;
  const localized = (item,key,lang) => item[key+'_'+lang] || item[key+'_ko'] || '';
  const replace = values => {
    try { history.replaceState({...history.state,...values},''); } catch { /* private browsing */ }
  };
  function el(parent,tag,text,cls) {
    const item=document.createElement(tag);
    if (text) item.textContent=text;
    if (cls) item.className=cls;
    parent.append(item);
    return item;
  }
  function button(parent,text,cls) {
    const b=el(parent,'button',text,cls);b.type='button';return b;
  }
  function link(parent,text,url) {
    const a=el(parent,'a',text,'sb-row');
    if (/^[a-z][a-z0-9-]*\.html(?:[?#]|$)/.test(url) && locale()!=='ko') {
      const destination=new URL(url,location.href);
      destination.searchParams.set('lang',locale());
      url=destination.pathname.split('/').pop()+destination.search+destination.hash;
    }
    a.href=url;
    return a;
  }
  // Limit free text to this tab's live document. A short key lets Back
  // restore a filter after reading a subtype, without writing it to history.
  const filters = new Map();
  document.addEventListener('paradiso:landing-reset',()=>filters.clear());
  function compact(term) {
    const value = /^zh-/.test(locale()) ? window.ParadisoZhT?.toSimplified(term) || term : term;
    return value.normalize('NFKC').toLowerCase().replace(/[\s_\-‐‑‒–—−]+/g,'');
  }
  // The procedure resolver also has choices for a parent, a scenario
  // (D-9#...) or a group (F-1~...). A subtype filter must describe only
  // the child codes actually on this screen. Never change resolver targets.
  function typeFilters(code, children, group) {
    const available = new Set(children.map(([child])=>child));
    const choices = [];
    const remaining = new Set(available);
    for (const option of group?.options || []) {
      const targets = option.targets.filter(id=>available.has(id));
      // The source option explicitly names both courses, but its procedure
      // target is D-4-1 alone. D-4-7 stays a separate clickable child.
      if (code==='D-4' && option.id==='language' && /D-4-7\b/.test(option.ko) &&
          available.has('D-4-7') && !targets.includes('D-4-7')) targets.push('D-4-7');
      if (!targets.length) continue;
      targets.forEach(id=>remaining.delete(id));
      choices.push({...option,targets});
    }
    if (choices.length < 2) return [];
    if (remaining.size) choices.push({id:'remaining',targets:[...remaining]});
    return choices;
  }

  function makeTypes(panel,code,children,bundle,lang,copy) {
    const group=bundle.families[code]?.dimensions?.[0];
    const choices=typeFilters(code,children,group);
    const labels=tx('statusTypeFilters');
    const language=locale();
    panel.lang=language;
    panel.dir=language==='ar'?'rtl':'ltr';
    const prompt=choices.length && (labels?.[code] || localized(group,'question',lang));
    const heading=el(panel,'h3',prompt || '\u2066'+code+'\u2069 · '+(types[language]||types.en));
    heading.lang=prompt&&!labels?.[code]?lang:language;
    heading.dir='auto';
    const hint=window.PrepScope?.copy(locale())?.hint;
    if (hint) {
      const p=el(panel,'p',hint+' ','sg-muted');
      p.dir='auto';p.lang=locale();
      link(p,'1345','tel:1345').className='sg-link';
    }
    const select=choices.length ? el(panel,'select') : null;
    if (select) {
      select.setAttribute('aria-label',prompt||copy.status);
      select.add(new Option(copy.all,''));
      for (const choice of choices) {
        const id=choice.targets[0];
        const item=bundle.codes[id];
        const one=choice.targets.length===1;
        const title=one ? window.localizedVisaNameFromPack?.(id,language) ||
          localized(item,'name',lang) : labels?.[code+'.'+choice.id];
        const value=title || (choice.id==='remaining' ? labels.other : choice[lang] || choice.ko);
        const suffix=one ? ' · \u2066'+id+'\u2069' : ' ('+choice.targets.length+')';
        select.add(new Option(value+suffix,choice.id));
      }
    }
    let input, feedback, reset;
    if (children.length>9 || (!select && children.length>4)) {
      const box=el(panel,'div','','sb-refine');
      box.lang=locale();box.dir=document.documentElement.dir||'ltr';
      el(box,'label',tx('statusTypeSearch')).htmlFor='sbTypeFilter';
      input=el(box,'input');
      input.type='search';input.id='sbTypeFilter';input.dir='auto';
      input.autocomplete='off';input.spellcheck=false;input.maxLength=64;
      input.setAttribute('aria-controls','sbTypeRows');
      input.setAttribute('autocorrect','off');
      input.placeholder=children[0][0];
      const stored=filters.get(history.state?.sgKey);
      if (stored?.code===code) input.value=stored.value;
      feedback=el(box,'span');
      feedback.setAttribute('role','status');
      reset=button(box,tx('medClearAria'),'sg-link');
      reset.onclick=()=>{
        input.value='';
        if(select) select.selectedIndex=0;
        apply(true);
        input.focus();
      };
      input.oninput=()=>apply(true);
    }
    const list=el(panel,'div');
    list.id='sbTypeRows';
    const rows=children.map(([child,item])=>{
      const title=window.localizedVisaNameFromPack?.(child,locale());
      const b=button(list,title||localized(item,'name',lang),'sb-row');
      b.lang=title?locale():item['name_'+lang]?lang:'ko';
      b.dir=b.lang==='ar'?'rtl':'ltr';
      b.dataset.sgAction='search';b.dataset.sgValue=child;
      el(b,'span',child,'sb-code').dir='ltr';
      return {b,terms:[child,item.name_ko,item.name_en,title].filter(Boolean).map(compact)};
    });
    function apply(remember) {
      const choice=choices.find(o=>o.id===select?.value);
      const text=input?.value||'';
      const token=compact(text);
      const parts=text.trim().split(/\s+/).map(compact).filter(Boolean);
      let count=0;
      for (const {b,terms} of rows) {
        const matches=!token || terms.some(t=>t.includes(token)) ||
          parts.every(word=>terms.some(t=>t.includes(word)));
        b.hidden=!matches || (!!choice && !choice.targets.includes(b.dataset.sgValue));
        if (!b.hidden) count++;
      }
      if (feedback) {
        feedback.textContent=(!choice && !text)?'':count?tx('statusTypeCount',{n:count}):tx('resultEmptyTitle');
        reset.hidden=!text && !choice;
      }
      if (remember) {
        const key=history.state?.sgKey;
        if (key) {
          filters.delete(key);
          if (text) filters.set(key,{code,value:text});
          if (filters.size>8) filters.delete(filters.keys().next().value);
        }
        if (select && select.selectedIndex!==history.state?.sgGroup) replace({sgGroup:select.selectedIndex});
      }
    }
    if (select) {
      const index=history.state?.sgGroup;
      if (Number.isInteger(index) && choices[index-1]) select.selectedIndex=index;
      select.onchange=()=>apply(true);
    }
    apply(false);
    const confirm=link(panel,'HiKorea ↗','https://www.hikorea.go.kr/');
    confirm.rel='noopener noreferrer';confirm.target='_blank';
  }
  function makeTools(panel,code,copy) {
    // Reuse trusted, localized titles and routes from the public catalogue.
    const tools=['immigration-checklists.html','form-helper.html','address-helper.html'];
    if (code==='E-7') tools.unshift('e7-guide.html');
    for (const path of tools) {
      const entry=document.querySelector('#csTools a[href^="'+path+'"]');
      const name=entry?.querySelector('strong')?.textContent;
      if (name) link(panel,name,entry.getAttribute('href'));
    }
    if (window.VisableDocuments) button(panel,copy.docs,'sb-row').dataset.library='';
    link(panel,'Waymaker','ai.html');
    link(panel,copy.all+' · '+copy.tool,'index.html#tools');
  }
  let readerEditions;
  function loadReaderEditions() {
    // Read only when the person actually chooses sources. The reader owns
    // these dates. A missing catalogue must never borrow a PDF's edition.
    if (!readerEditions) {
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),8000);
      readerEditions=fetch('data/manual-reader/catalog.json',{signal:controller.signal})
        .then(r=>{if (!r.ok) throw new Error('catalogue');return r.json();})
        .then(c=>{
          if (c.schema_version!==1 || !c.sources?.v || !c.sources?.s) throw new Error('catalogue');
          return c;
        }).catch(()=>{readerEditions=null;return null;}).finally(()=>clearTimeout(timer));
    }
    return readerEditions;
  }
  function makeSources(panel,status,code,bundle,lang,copy) {
    panel.lang=locale();panel.dir=document.documentElement.dir||'ltr';
    const links=window.VisableManualReaderRoute?.references?.(status,bundle)||[];
    const titles=tx('manualCardTitles');
    const readers=[];
    if(links.length) el(panel,'p',tx('refEditionNote'),'sb-editions');
    for (const item of links) {
      const {reader,tab,key,source,chapter,pdf}=item;
      const label=Array.isArray(titles) && titles[tab==='s'?0:1] || localized(source,'title',lang);
      const scope=chapter && localized(chapter,'title',lang) || key;
      const a=link(panel,label,reader);
      a.dataset.edition='reader';
      const meta=el(a,'small');
      const caption=el(meta,'bdi',/^[A-H]-/.test(key)?key:status);
      const date=el(meta,'span',' · HWP · '+tx('manualReviewNeededShort'));
      readers.push({tab,date,key,caption});
      if (pdf) {
        const book=link(panel,label+' · PDF ↗',pdf);
        book.dataset.edition='pdf';
        book.target='_blank';book.rel='noopener noreferrer';
        const detail=el(book,'small');
        el(detail,'bdi',scope).lang=lang;
        detail.append(' · ');
        el(detail,'bdi',source.date+' · PDF '+chapter.pdf_start+'–'+chapter.pdf_end);
        if (source.review_state==='needs_review') detail.append(' · '+tx('refReview'));
      }
    }
    if (!links.length) link(panel,copy.source,'manual.html');
    const faqFor=window.VisableDiscovery?.faqFor || ((s,parent)=>
      typeof VISA_DATA!=='undefined' && [s,parent].find(c=>c && VISA_DATA.some(v=>v.code===c && v.faq)));
    const exact=faqFor(status,code);
    if (exact) {
      const faq=button(panel,exact+' · FAQ','sb-row');
      faq.dataset.action='open-faq-modal';faq.dataset.vcode=exact;
      if (window.VisableDiscovery?.faqIntent(document.getElementById('q')?.value||'')) panel.prepend(faq);
      if (exact!==code && faqFor(code)) {
        const general=button(panel,code+' · FAQ','sb-row');
        general.dataset.action='open-faq-modal';general.dataset.vcode=code;
      }
    }
    link(panel,copy.legal,'ai.html#legalSourceSearchRoot');
    const confirm=link(panel,'HiKorea ↗','https://www.hikorea.go.kr/');
    confirm.rel='noopener noreferrer';confirm.target='_blank';
    return async function displayEditions() {
      if (!readers.length) return;
      const catalog=await loadReaderEditions();
      if (!panel.isConnected) return;
      for (const {date,tab,key,caption} of readers) {
        const item=catalog?.sources?.[tab];
        const heading=Array.isArray(catalog?.chapters)&&catalog.chapters.find(c=>c?.key===key)?.[tab]?.title;
        if (typeof heading==='string' && heading.length<=128 && (lang==='ko'||!/^[A-H]-/.test(key))) {
          caption.textContent=heading;
          caption.lang='ko';
        }
        if (item?.official_kind==='hwp' && /^\d{4}-\d{2}-\d{2}$/.test(item.date)) {
          date.textContent=' · HWP '+item.date+(item.approval_state==='approved'?'':' · '+tx('refReview'));
        } else date.textContent=' · '+tx('manualReviewNeededShort');
      }
    };
  }
  const conditionLabels = {
    CONDITIONAL:'statusConditional', EXCEPTION_ONLY:'statusException',
    GENERALLY_NOT_PERMITTED:'statusRestricted', SOURCE_ONLY:'statusOriginal'
  };
  function orient(host,question,model,code) {
    const language=locale();
    const direction=document.documentElement.dir||'ltr';
    const title=question.querySelector('#sgQuestionTitle');
    const hint=question.querySelector('.sg-muted:not(.sg-chip-legend)');
    const examples=tx('statusExamples');
    if (hint && !model.referenceOnly && model.status===code && examples?.[code]) {
      // One illustrative purpose per family, not an eligibility condition.
      // A subtype may serve a different purpose. Never repeat the family
      // example as the definition of that subtype.
      // Keep the separate warning that conditions and documents depend
      // on the procedure, even when the family has an everyday example.
      const purpose=el(question,'p',examples.example+' · '+examples[code],'sg-muted sb-purpose');
      purpose.lang=language;purpose.dir=direction;
      title.before(purpose);
    }
    if (language===model.lang) return;
    title.lang=language;title.dir=direction;
    title.textContent=tx('statusActionPrompt',{code:'\u2066'+model.status+'\u2069'});
    if (hint) {
      hint.lang=language;hint.dir=direction;
      hint.textContent=tx('statusActionHint');
    }
    const name=host.querySelector('.sg-interp-name');
    if (name && !model.scopeNotes?.length && typeof localizedVisaNameFromPack==='function') {
      const localName=localizedVisaNameFromPack(model.status, language);
      if (localName && localName!==model.statusName && localName!==model.statusNameEn) {
        name.textContent=localName;name.lang=language;name.dir=direction;
      }
    }
    const legend=question.querySelector('.sg-chip-legend');
    if (legend) {
      legend.lang=language;legend.dir=direction;legend.textContent=tx('statusOriginalDetail');
    }
    const label=window.VisableSearchChoices?.title;
    if (!label) return;
    for (const button of question.querySelectorAll('.sg-option[data-sg-value]')) {
      const local=label({status:model.status,procedure:button.dataset.sgValue});
      if (!local || button.firstChild?.nodeType!==Node.TEXT_NODE) continue;
      const key=model.step.options.find(o=>o.id===button.dataset.sgValue)?.state;
      const badge=button.querySelector('.sg-state');
      if (badge && Object.hasOwn(conditionLabels,key)) {
        badge.lang=language;badge.dir=direction;
        badge.textContent=tx(conditionLabels[key]);
      }
      const text=document.createElement('span');
      text.lang=language;text.dir=direction;text.textContent=local;
      button.firstChild.replaceWith(text);
      button.dir=direction;
    }
  }
  function mount(host,model,bundle) {
    const question=host.querySelector('.sg-question[data-sg-dim="__procedure"]');
    if (!question || !model.status || !window.VisableJourneyText) return;
    const status=model.status, code=bundle.codes[status]?.parent || status;
    const copy=window.VisableJourneyText();
    const children=Object.entries(bundle.codes).filter(([,item])=>
      item.kind==='substatus' && item.parent===code && item.lifecycle==='active');
    const container=document.createElement('section');
    container.className='sb';
    question.before(container);
    const nav=el(container,'div','','sb-filter');
    nav.setAttribute('role','group');nav.setAttribute('aria-label',status+' · '+copy.search);
    nav.lang=locale();nav.dir=document.documentElement.dir||'ltr';
    const panels=new Map();
    function activate(name,remember) {
      for (const [key,{tab,section}] of panels) {
        section.hidden=key!==name;
        tab.setAttribute('aria-pressed',String(key===name));
      }
      if (name==='source') displayEditions();
      if (remember) replace({sgPanel:name,sgY:0,sgRow:null});
    }
    function panel(key,label,section) {
      const tab=button(nav,label);
      if (!section) section=el(container,'section','','sb-list');
      else container.append(section);
      tab.id='sb-tab-'+key;
      section.id='sb-panel-'+key;
      tab.setAttribute('aria-controls',section.id);
      section.setAttribute('aria-labelledby',tab.id);
      tab.onclick=()=>activate(key,true);
      panels.set(key,{tab,section});
      return section;
    }
    panel('guide',copy.guide,question);
    const grid=question.querySelector('.sg-options-grid');
    orient(host,question,model,code);
    if (model.referenceOnly) {
      // Historical rule text stays available. Offer the recorded successor
      // or the parent guide, without assigning a replacement status.
      const title=question.querySelector('#sgQuestionTitle');
      title.textContent=status+' · '+copy.guide;
      title.lang=locale();
      title.dir=document.documentElement.dir||'ltr';
      const hint=question.querySelector('.sg-muted');
      if (hint) {
        hint.textContent=tx('scopeReference');
        hint.lang=locale();hint.dir=title.dir;
      }
      const next=model.temporal?.superseded_by || code;
      if (next!==status && bundle.codes[next]?.lifecycle==='active') {
        const alt=button(question,next+' · '+localized(bundle.codes[next],'name',model.lang),'sg-link');
        alt.dataset.sgAction='search';alt.dataset.sgValue=next;
        grid.before(alt);
      }
    }
    const primary=['extension','status_change','registration','visa_issuance','status_grant','part_time_work','workplace_change'];
    const rows=[...grid.children];
    const first=primary.map(id=>rows.find(row=>row.dataset.sgValue===id)).filter(Boolean).slice(0,6);
    const more=rows.filter(row=>!first.includes(row));
    grid.replaceChildren(...first);
    const legend=question.querySelector('.sg-chip-legend');
    if (more.length>1 && first.length>=3) {
      const details=el(grid,'details','','sb-more');
      const summary=el(details,'summary',copy.more+' · '+more.length);
      summary.lang=locale();summary.dir=document.documentElement.dir||'ltr';
      details.open=history.state?.sgMore===true;
      details.append(...more);
      if (legend && !first.some(b=>b.querySelector('.sg-state-source_only'))) details.append(legend);
      details.ontoggle=()=>{if (details.isConnected) replace({sgMore:details.open});};
    } else grid.append(...more);
    if (children.length) makeTypes(panel('types',types[locale()]||types.en),code,children,bundle,model.lang,copy);
    makeTools(panel('tool',copy.tool),code,copy);
    const displayEditions=makeSources(panel('source',copy.source),status,code,bundle,model.lang,copy);
    // Wrap related choices together at their intrinsic width. This also
    // responds to text zoom without a resize listener or a locale list.
    if (panels.size===4) {
      const [guide,subtypes,tools,sources]=nav.children;
      el(nav,'div','','sb-pair').append(guide,subtypes);
      el(nav,'div','','sb-pair').append(tools,sources);
    }
    const query=document.getElementById('q')?.value||'';
    const desired=(window.VisableDiscovery?.faqIntent(query) || /faq|자주\s*묻는\s*질문/i.test(query))?'source':'guide';
    activate(panels.has(history.state?.sgPanel)?history.state.sgPanel:desired,false);
    container.addEventListener('click',e=>{
      const item=e.target.closest('[data-sg-action],.sb-row');
      if (!item) return;
      replace({sgY:Math.round(scrollY),sgRow:[...container.querySelectorAll('[data-sg-action],.sb-row')].indexOf(item)});
    },true);
    const previous=history.state;
    if (Number.isInteger(previous?.sgRow)) requestAnimationFrame(()=>{
      if (!container.isConnected || history.state?.sgKey!==previous.sgKey) return;
      const row=container.querySelectorAll('[data-sg-action],.sb-row')[previous.sgRow];
      if (row?.getClientRects().length) {
        row.focus({preventScroll:true});
        if (Number.isInteger(previous.sgY)) window.scrollTo({left:0,top:Math.max(0,previous.sgY),behavior:'instant'});
      }
    });
  }
  window.VisableStatusBrowser=Object.freeze({mount});
})();
