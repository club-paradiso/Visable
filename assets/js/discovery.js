/* Additional public destinations use a closed registry. Neither a typed string
   nor a suggestion-index field can supply a URL or a document HTML fragment. */
(function () {
  'use strict';
  if (!window.VisableJourneyText) return;
  const entries = [
    ['docs','prepare',null,'서류사전 서류설명 무슨서류 documents documentlibrary documentguide 서류뜻'],
    ['faq','help',null,'faq faqs 자주묻는질문 자주하는질문 질문모음 자주하는문의 常见问题 よくある質問 frequentlyaskedquestions'],
    ['stay','stay','prepare.html','내체류 내준비 나의일정 나의체류 내일정 mystay mycalendar mytasks'],
    ['legal','help','ai.html#legalSourceSearchRoot','법령 판례 법률 조문 출입국관리법 법령검색 판례검색 law laws cases precedent precedents legalresearch casesearch legal'],
    ['interview','stay','nationality-interview-hub.html#interview','면접 귀화면접 국적면접 면접준비 귀화시험 귀화연습 interview naturalizationinterview'],
    ['offices','help','agency-directory/index.html','대행기관목록 대행기관전체목록 대행기관csv agencydirectory'],
    ['next','stay','ai.html?nav=1','절차찾기 절차탐색 waymakernavigator navigator findprocedure']
  ];
  const normalize=value=>value.normalize('NFKC').toLowerCase().replace(/[\s·.,?()‐‑–—-]/g,'');
  const label=()=>({
    ...window.VisableJourneyText(),
    stay:document.querySelector('.vs-service-nav [data-destination="prepare.html"]')?.textContent || 'My Stay',
    faq:typeof tx==='function' ? tx('faqModalTitle') : 'FAQ'
  });
  function href(path) {
    const url = new URL(path, location.href);
    const lang = document.documentElement.lang;
    if (lang && lang !== 'ko') url.searchParams.set('lang',lang);
    return url.pathname + url.search + url.hash;
  }
  function find(value,partial=false) {
    const q=normalize(value);
    if (!q) return [];
    return entries.filter(([key,,,terms])=>{
      const aliases=[normalize(label()[key]),...terms.split(' ')];
      return aliases.some(x=>x===q || (partial && x.includes(q))) ||
        (key==='legal' && /(?:판례|법령|출입국관리법|조문|precedent)/i.test(q));
    });
  }
  const library=window.VisableDocuments;
  function row(parent,entry,doc) {
    const [id,,path]=entry;
    const el=document.createElement(path?'a':'button');
    if (path) el.href=href(path);
    else if (id==='faq') {el.type='button';el.dataset.action='open-faq-modal';}
    else {el.type='button';el.dataset.library=doc?.id||'';}
    if (doc) {
      el.lang=library.language(doc);
      if (el.lang==='zh-TW') el.dataset.s2t='off';
    }
    el.textContent=doc?library.title(doc):label()[id];
    el.dir='auto';
    parent.append(el);
    return el;
  }
  // Each destination is represented by its original working control. Changing
  // categories moves no copies into the tab order, and never reconstructs URLs.
  const groups = [
    ['forms','checklists','docs','address','reservation'],
    ['browse','short','pathways','next'],
    ['office','agencies','hospitals','offices'],
    ['e7guide','jobs'],
    ['newhome','interview'],
    ['reader','legal','enforcement','faq'],
    ['stay','reminders','waymaker']
  ];
  const titles = {
    ko:'서류와 신청|비자와 체류|내 주변 기관|취업과 직업|국적과 정착|법령과 자료|내 체류 관리|이 탭에서 최근 도구 기억',
    en:'Documents and applications|Visas and stay|Find an office|Work and occupations|Nationality and settlement|Law and references|Manage my stay|Remember recent tools in this tab',
    'zh-CN':'材料与申请|签证与居留|附近机构|就业与职业|国籍与定居|法律与资料|管理我的居留|在此标签页记住最近使用的工具',
    'zh-TW':'文件與申請|簽證與居留|附近機構|就業與職業|國籍與定居|法規與資料|管理我的居留|在此分頁記住最近使用的工具',
    ja:'書類と申請|ビザと在留|機関を探す|就職と職種|国籍と定住|法令と資料|在留管理|このタブで最近使ったツールを記憶する',
    vi:'Giấy tờ và đơn|Thị thực và lưu trú|Tìm cơ quan|Việc làm và nghề nghiệp|Quốc tịch và định cư|Luật và tài liệu|Quản lý lưu trú|Ghi nhớ công cụ gần đây trong thẻ này',
    id:'Dokumen dan permohonan|Visa dan izin tinggal|Cari kantor|Kerja dan profesi|Kewarganegaraan dan menetap|Hukum dan referensi|Kelola izin tinggal|Ingat alat terakhir di tab ini',
    tl:'Dokumento at aplikasyon|Visa at pananatili|Mga opisina|Trabaho|Pagkamamamayan at paninirahan|Batas at sanggunian|Aking pananatili|Tandaan ang mga ginamit na tool sa tab na ito',
    ru:'Документы и заявления|Визы и пребывание|Найти учреждение|Работа и профессии|Гражданство и адаптация|Законы и материалы|Моё пребывание|Запоминать недавние сервисы в этой вкладке',
    ar:'المستندات والطلبات|التأشيرات والإقامة|البحث عن مكتب|العمل والمهن|الجنسية والاستقرار|القوانين والمراجع|إدارة إقامتي|تذكّر الأدوات الأخيرة في علامة التبويب هذه',
    fr:'Documents et demandes|Visas et séjour|Trouver un service|Emploi et métiers|Nationalité et installation|Droit et références|Gérer mon séjour|Mémoriser les outils récents dans cet onglet',
    es:'Documentos y solicitudes|Visados y estancia|Buscar oficinas|Empleo y profesiones|Nacionalidad e integración|Leyes y fuentes|Gestionar mi estancia|Recordar herramientas recientes en esta pestaña',
    de:'Unterlagen und Anträge|Visa und Aufenthalt|Stellen finden|Arbeit und Berufe|Staatsangehörigkeit und Integration|Recht und Quellen|Aufenthalt verwalten|Zuletzt genutzte Dienste in diesem Tab merken',
    tr:'Belgeler ve başvuru|Vizeler ve ikamet|Kurum ara|İş ve meslekler|Vatandaşlık ve yerleşim|Yasa ve kaynaklar|İkametimi yönet|Bu sekmede son kullanılan araçları hatırla',
    uk:'Документи й заяви|Візи й перебування|Знайти установу|Робота й професії|Громадянство й адаптація|Закони й джерела|Моє перебування|Запам’ятати останні сервіси на цій вкладці'
  };
  function bind(directory) {
    const grid=directory.querySelector('.cs-service-grid');
    const names=(Object.hasOwn(titles,document.documentElement.lang)?titles[document.documentElement.lang]:titles.en).split('|');
    const native=[...grid.querySelectorAll('[data-service-group]')];
    const targets=new Map((window.VisableSearchSuggest?.TOOLS||[]).map(tool=>[tool.href||tool.target||tool.action,tool]));
    const controls=new Map();
    for (const tile of native) {
      const target=tile.getAttribute('href')?.split('?')[0] || tile.dataset.target || tile.dataset.action;
      const tool=targets.get(target);
      if (!tool) continue;
      tile.dataset.toolId=tool.id;
      controls.set(tool.id,tile);
      // Reuse the multilingual tool lexicon in directory filtering too.
      tile.dataset.searchKeywords+=' '+tool.terms.join(' ');
    }
    const links=entries.map(entry=>{
      const el=row(grid,entry);
      el.dataset.toolId=entry[0];
      el.className='vs-destination';
      controls.set(entry[0],el);
      return el;
    });
    const sections=groups.map((ids,i)=>{
      const section=document.createElement('section');
      const heading=document.createElement('h3');
      heading.textContent=names[i];
      section.append(heading);
      for (const id of ids) if (controls.has(id)) section.append(controls.get(id));
      grid.append(section);
      return section;
    });
    const pref=document.createElement('label');
    pref.className='vs-tool-pref';
    const opt=document.createElement('input');
    opt.type='checkbox';
    pref.append(opt,names[7]);
    directory.querySelector('.cs-tool-settings').before(pref);
    const quick=document.createElement('div');
    quick.className='vs-recent';
    const key='visable.tools.recent.tab';
    let ids=[];
    function restore() {
      try {
        const saved=JSON.parse(sessionStorage.getItem(key)||'null');
        opt.checked=Array.isArray(saved);
        ids=opt.checked?[...new Set(saved.filter(id=>controls.has(id)))].slice(0,3):[];
      } catch { opt.checked=false; ids=[]; }
    }
    function showRecent() {
      quick.replaceChildren();
      for (const id of ids) {
        const button=document.createElement('button');
        const original=controls.get(id);
        button.type='button';
        button.textContent=(original.querySelector('strong')||original).textContent;
        button.onclick=()=>{
          original.focus({preventScroll:true});
          original.click();
        };
        quick.append(button);
      }
    }
    function save() {
      try {
        if (opt.checked) sessionStorage.setItem(key,JSON.stringify(ids));
        else { sessionStorage.removeItem(key); ids=[]; }
      } catch { restore(); opt.disabled=true; }
      showRecent();
    }
    grid.before(quick);
    restore();
    showRecent();
    opt.onchange=save;
    grid.addEventListener('click',event=>{
      const id=event.target.closest('[data-tool-id]')?.dataset.toolId;
      if (!opt.checked || !controls.has(id)) return;
      ids=[id,...ids.filter(x=>x!==id)].slice(0,3);
      save();
    },true);
    return function filter(value,group) {
      const relevant=value.trim()?find(value,true):entries;
      const visible=links.filter((a,i)=>{
        a.hidden=!relevant.includes(entries[i]) || (group!=='all' && entries[i][1]!==group);
        return !a.hidden;
      });
      quick.hidden=!!value.trim() || group!=='all';
      for (const section of sections) {
        section.hidden=!section.querySelector('[data-tool-id]:not([hidden])');
        section.firstChild.hidden=!!value.trim();
      }
      return visible;
    };
  }
  // Never broaden an unrecognised code or make up a subtype-specific FAQ.
  function faqFor(status,parent) {
    if (typeof VISA_DATA==='undefined' || !Array.isArray(VISA_DATA)) return '';
    return [status,parent].find(code=>code && VISA_DATA.some(v=>v.code===code && v.faq)) || '';
  }
  function faqIntent(query) {
    const q=normalize(query);
    const terms=[normalize(label().faq),'faq','자주묻는질문','자주하는질문','frequentlyaskedquestions'];
    return terms.some(term=>q.includes(term) && /^[a-h]\d+[a-z0-9]*$/.test(q.replace(term,'')));
  }
  function taskPrompt(interp) {
    if (!interp || interp.codes?.length || interp.unknownCodes?.length || interp.procedure || interp.office) return '';
    const alternatives=interp.aliasQuestion?.candidates || [];
    if (alternatives.includes('F-6') && alternatives.includes('F-3')) return label().familyQuestion;
    const route=interp.route;
    if (route?.object==='card' && route.procedureCandidates?.includes('registration') &&
        route.procedureCandidates.includes('card_reissue')) return label().cardQuestion;
    return '';
  }
  // An exact display-name match offers a choice. Keep the interpreter's
  // code, evidence and status-role decisions independent from UI translations.
  function foldHeading(text,locale) {
    const lower=text.toLocaleLowerCase(locale).replace(/[’ʻʼ]/g,"'");
    const key=normalize(lower);
    return locale==='zh-CN'||locale==='zh-TW' ? window.ParadisoZhT?.toSimplified(key)||key : key;
  }
  function familyMatch(value,locale=document.documentElement.lang) {
    const labels=window.VisableStatusLabels;
    if (!labels || !locale || ['ko','en'].includes(locale)) return;
    const key=foldHeading(value,locale);
    if (key.length<2 || key.length>100 || /\d/.test(key)) return;
    let choice;
    for (const code of labels.codes) {
      const name=window.localizedVisaNameFromPack?.(code,locale);
      if (name && foldHeading(name,locale)===key) {
        if (choice) return; // ambiguous translations
        choice={code,label:code+' '+name};
      }
    }
    return choice;
  }
  // A translated heading can refer to more than one subtype. Offer all
  // current matches as explicit choices and never change the interpreter.
  // The map contains only published headings, not any user's search text.
  const byHeading=new WeakMap();
  function subtypeMatches(value, codes, lang=document.documentElement.lang) {
    if (!codes || !lang || lang==='ko' || lang==='en') return [];
    const pack=window.tx?.('statusSubtypes');
    if (!pack || typeof pack!=='object') return [];
    const key=foldHeading(value,lang);
    if (key.length<2 || key.length>160) return [];
    let stored=byHeading.get(pack);
    if (!stored || stored.lang!==lang) {
      const names=new Map();
      for (const code of Object.keys(pack)) {
        const label=window.localizedVisaNameFromPack?.(code,lang);
        if (!label) continue;
        const term=foldHeading(label,lang);
        if (!names.has(term)) names.set(term,[]);
        names.get(term).push({code,label:code+' '+label});
      }
      stored={lang,names};
      // An early input may precede the locale request.
      if (names.size) byHeading.set(pack,stored);
    }
    return (stored.names.get(key)||[]).filter(({code})=>{
      const info=codes[code];
      return info?.kind==='substatus' && info.lifecycle==='active' && codes[info.parent]?.lifecycle==='active';
    });
  }
  function suggest(value,items,interp) {
    const extra=find(value).filter(([id])=>id!=='stay' || !items.some(item=>item.tool==='prepare'))
      .map(([id])=>({kind:'destination',id,label:label()[id]}));
    // Short partial tool names (신청, for example) must keep a single,
    // unambiguous destination. A full document name still works on Enter.
    if (!items.some(item=>['status','substatus','status_procedure','tool'].includes(item.kind))) {
      for (const doc of library?.matches(value,3)||[]) {
        const label=library.title(doc);
        if (!items.some(x=>x.label===label)) extra.push({kind:'document',label,id:doc.id,labelLang:library.language(doc)});
      }
    }
    // A precise task (interview practice) outranks its broader service (New Home).
    if (!items.length || extra[0]?.id==='interview' || !items[0].tool && extra[0]?.kind==='destination') items.unshift(...extra);
    else items.push(...extra);
    const recognized=interp?.codes?.[0];
    if (recognized && interp.codes.length===1 && !interp.unknownCodes?.length &&
        !recognized.fromAlias && !recognized.fromUnknown && faqIntent(value)) {
      const code=faqFor(recognized.code,recognized.code.split('-').slice(0,2).join('-'));
      if (code) items.unshift({kind:'destination',id:'faq',match:'faq',code,label:code+' · '+label().faq});
    } else {
      const prompt=taskPrompt(interp);
      if (prompt) items.unshift({kind:'procedure',match:'clarify',label:prompt,query:value});
    }
  }
  function choose(item,trigger) {
    const entry=entries.find(([id])=>id===item.id);
    if (entry?.[0]==='faq') {
      trigger?.focus({preventScroll:true});
      window.openFaqModal(item.code);
    } else if (entry?.[2]) location.assign(href(entry[2]));
    else library?.open(item.kind==='document'?item.id:'',trigger);
  }
  function render(host,state,step,codes) {
    if (step.kind!=='no-status' || step.unknown || step.hint || state.editing) return;
    const q=state.query;
    const tools=find(q).filter(([id])=>id!=='stay' || !document.querySelector('#csToolMatch a[href^="prepare.html"]'));
    const spelling=window.VisableCivicSearch?.spelling?.(q);
    const choices=state.interp?.unknownCodes?.length ? [] : [familyMatch(q),...subtypeMatches(q,codes)].filter(Boolean);
    const slot=document.createElement('section');
    slot.className='vs-hits';
    slot.hidden=true;
    host.querySelector('#sgHeading').after(slot);
    function display() {
      if (!slot.isConnected) return;
      const docs=library?.matches(q)||[];
      const matchedTool=document.querySelector('#csToolMatch [data-cs-tool-match]');
      if (!tools.length && !docs.length && !spelling && !choices.length && !matchedTool) return;
      slot.lang=document.documentElement.lang;
      slot.dir=document.documentElement.dir||'ltr';
      const groups=[];
      function group(key,items,make) {
        if (!items.length) return;
        const section=document.createElement('section');
        const heading=document.createElement('h3');
        heading.textContent=label()[key];
        section.append(heading);
        for (const x of items) make(section,x);
        slot.append(section);
        groups.push({key,section});
      }
      function result(s,item) {
        const b=document.createElement('button');
        b.type='button';
        b.dataset.sgAction='search';
        b.dataset.sgValue=item.code || item.query;
        b.dir='auto';
        b.textContent=item.label;
        s.append(b);
      }
      group('status',choices,result);
      if (spelling) group('guide',[spelling],result);
      group('tool',tools,(s,e)=>row(s,e));
      group('docs',docs,(s,d)=>{
        const b=row(s,entries[0],d);
        if (d.en) {
          const sub=document.createElement('small');
          sub.textContent=document.documentElement.lang==='ko'?d.en:d.ko;
          sub.lang=document.documentElement.lang==='ko'?'en':'ko';
          sub.dir='auto';
          b.append(sub);
        }
      });
      slot.hidden=!groups.length;
      // Keep the fallback, direct search and official-source links available
      // without presenting an unsuccessful interpretation as the top result.
      const empty=host.querySelector('.sg-answer');
      if (empty && !state.interp?.unknownCodes?.length && !step.office && !state.interp?.userProgram &&
          !empty.querySelector('.sg-warn') && !empty.contains(document.activeElement)) {
        const disclosure=document.createElement('details');
        disclosure.className='sg-find-more';
        const summary=document.createElement('summary');
        summary.lang=slot.lang;
        summary.dir=slot.dir;
        summary.textContent=label().more+' · '+label().guide;
        disclosure.append(summary);
        empty.before(disclosure);
        const interp=host.querySelector('.sg-interp');
        if (interp) disclosure.append(interp);
        disclosure.append(empty);
      }
    }
    if (library) library.load().then(display,display); else display();
  }
  function specialized(value, tool) {
    return tool==='newhome' && find(value).some(([id])=>id==='interview');
  }
  window.VisableDiscovery=Object.freeze({bind,suggest,choose,render,familyMatch,subtypeMatches,faqIntent,faqFor,specialized});
})();
