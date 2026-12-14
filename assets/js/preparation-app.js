/* Older bookmarks can contain catalogue IDs. Private transitions instead
   consume a validated tab handoff. No question or attachment enters this app. */
(() => {
'use strict';
const store=window.VisablePrep, I=window.VisableI18n, evidence=window.VisableEvidence;
const $=id=>document.getElementById(id);
const guides=window.PrepGuideCopy && window.PrepGuides;
const labels=locale=>({...PrepCopy[locale],...window.PrepGuideCopy?.[locale]});
let lang=I.getLocale(), t=labels(lang), dual=false, adding=false;
function guidance(task,locale=lang){
  return store.guide(task.procedure)?guides?.get(task.procedure,locale):
    evidence?.get(task.procedure,task.current,locale);
}
const usesCodes=procedure=>!['card_reissue','naturalization'].includes(procedure);
const text=(ko,en)=>lang==='ko'?ko:(window.PrepMessages?.[lang]?.[en]||en);
try{dual=lang!=="ko"&&sessionStorage.getItem("visable.civic.bilingual")==="1";}catch{}
const handoff=window.VisablePreparationTransfer?.take();
const params=handoff?.params || new URLSearchParams(location.search);
if(handoff?.missing)adding=true;
let entry=params.get('procedure');
const fromSearch=history.state?.fromSearch===true || (params.get('from')==='search'&&!!document.referrer&&new URL(document.referrer).origin===location.origin);
let legacyScenario=params.get('scenario')||'';
function el(parent,tag,copy,cls){
  const n=document.createElement(tag);
  if(copy)n.textContent=copy;
  if(cls)n.className=cls;
  parent.append(n);
  return n;
}
function btn(parent,label,action,cls='',id=''){
  const b=el(parent,'button',label,cls);b.type='button';b.onclick=action;
  if(id)b.id=id;
  return b;
}
function link(parent,label,href,cls=''){
  const a=el(parent,'a',label,cls);a.href=href;
  if(href.startsWith('immigration-checklists.html?')&&href.includes('&code=')){
    if(window.VisablePreparationTransfer)VisablePreparationTransfer.bind(a);
    else a.href=href.split('&code=')[0];
  }
  if(/^#[a-z]+$/.test(href))a.onclick=e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();history.replaceState(history.state,'',href);go(href.slice(1),true);
  };
  return a;
}
function select(parent,label,choices,value,id,onchange){
  const l=el(parent,'label',label), s=el(l,'select');
  s.id=id;s.setAttribute('aria-label',label);
  for(const [v,label] of choices)s.add(new Option(label,v));
  s.value=value;s.onchange=()=>onchange(s.value);return s;
}
// One status field for tasks, the optional profile and manually dated history.
// Keep existing selections editable even if the catalogue cannot be loaded.
function codeField(parent,label,role,value,id,onchange){
  const picker=window.PrepCodePicker, copy=PrepScope.copy(lang);
  const choices=[['',copy.unset]];
  if(role==='current')choices.push(['unknown',copy.unknown]);
  if(picker)choices.push(...picker.options(role,value,lang));
  else if(value && store.code(value))choices.push([value,value]);
  const item=select(parent,label,choices,value,id,onchange);
  item.dir='auto';
  if(picker)picker.attach(item,role,lang);
  else {
    const warning=el(parent,'small',text('자료를 불러오지 못했어요. 연결 후 다시 시도하세요.','Guidance unavailable. Reconnect and retry.'),'warning');
    warning.setAttribute('role','status');
  }
  return item;
}
function disclosure(parent,label,cls=''){
  const d=el(parent,'details','',cls);el(d,'summary',label);return d;
}
function alertError(){
  const errors={
    invalid:text('업무를 저장할 수 없습니다. 자격과 날짜를 확인하세요.','Check the status and date before saving.'),
    session:text('탭 저장이 차단됐어요. 이 화면을 떠나면 변경사항이 사라질 수 있어요. 저장 공간을 확인하고 다시 시도하세요.','Tab storage failed. Changes may be lost on leaving. Check space and retry.'),
    storage:text('기기 저장을 확인할 수 없어요. 저장 권한과 여유 공간을 확인하세요. 기존 자료는 덮어쓰지 않았어요.','Device storage failed. Check permissions and space. Existing data was not overwritten.'),
    conflict:text('다른 탭이 수정했거나 읽을 수 없는 자료가 있어요. 새로고침 전에 준비 목록을 인쇄하세요.','Conflicting or unreadable data. Print before reloading.')
  };
  $('notice').textContent=errors[store.error()]||'';
}
function go(id,scroll=false){
  const n=$(id);if(!n)return;
  for(let d=n.parentElement;d;d=d.parentElement)if(d.tagName==='DETAILS')d.open=true;
  n.focus({preventScroll:true});if(scroll)n.scrollIntoView({block:'start'});
}
// Date edits are not part of a task until Apply succeeds. Keep a page-only
// draft by task ID across language switches, checklist updates and tab changes.
const dateDrafts=new Map();
function save(task,focus,{scroll=false,persistent,unsure,applyDate=false}={}){
  if(!store.put(task,persistent,unsure)){render();$('notice').tabIndex=-1;go('notice',true);return;}
  if(applyDate)dateDrafts.delete(task.id);
  render();go(focus,scroll);
}
function openTask(p,current='',target=''){
  if(!store.add(p,current,target)){alertError();return;}
  legacyScenario='';adding=false;render();go('work',true);
}
function drawTools(){
  const tools=$('tools');tools.replaceChildren();
  if(fromSearch)btn(tools,t.search,()=>history.back(),'quiet back-search');
  if(lang!=='ko'){
    const b=btn(tools,'+ 한국어',()=>{dual=!dual;try{sessionStorage.setItem("visable.civic.bilingual",dual?"1":"0");}catch{}render();go('dual');},'','dual');b.setAttribute('aria-pressed',String(dual));
  }
  const size=btn(tools,'A+',()=>{size.setAttribute('aria-pressed',String(document.body.classList.toggle('larger')));});
  size.setAttribute('aria-label','A+ · '+text('큰 글자','Large text'));size.setAttribute('aria-pressed',String(document.body.classList.contains('larger')));
  select(tools,t.language,I.getAvailableLocales().map(l=>[l.code,l.local]),lang,'language',async v=>{
    lang=await I.setLocale(v);t=labels(lang);dual=false;
    history.replaceState(history.state,'','prepare.html?lang='+lang+location.hash);
    render();window.VisableOffline?.mount($('offline'),lang);go('language');
  }).parentElement.className='lang';
  $('skip').textContent=text('본문 바로가기','Skip to task');
  document.title=t.my+' · Visable';
}
function currentLabel(task){
  if(!usesCodes(task.procedure))return '';
  return task.current||PrepScope.copy(lang)[store.statusKind(task.current,task.id)];
}
// Reference checklists remain separate from source-verified task requirements.
// A resume link passes only a scenario ID using the existing tab transfer.
function drawSavedLists(side){
  const progress=window.VisableChecklistProgress, copy=window.VisableChecklistText?.(lang);
  const lists=progress?.list()||[];
  if(!lists.length||!copy||!window.VisablePreparationTransfer)return false;
  const group=disclosure(side,copy.lists+' ('+lists.length+')','saved-lists');
  group.id='my-checklists';group.tabIndex=-1;
  group.open=lists.length<=3||location.hash==='#my-checklists';
  el(group,'p',copy.notice,'sub');
  for(const {id,procedure,code,done,total,persistent,guide} of lists){
    const row=el(group,'div','','saved-list');
    let a, summary, identifier;
    if(guide){
      const purpose=guide.kind==='permit'?copy.jobWorkPermit:guide.kind==='report'?copy.jobWorkReport:
        {cert:copy.jobCert,change:copy.change,extend:copy.extension,wc:copy.jobWork}[guide.apply];
      const audience={both:copy.jobBoth,f:copy.jobWorker,c:copy.jobCompany}[guide.who];
      identifier=guide.occupation==='skilled'?code:code+' · '+guide.occupation;
      summary=[identifier,purpose,audience].join(' · ');
      a=link(row,purpose+' · '+audience,'e7-guide.html?lang='+encodeURIComponent(lang)+'#check');
      VisablePreparationTransfer.bindGuide?.(a,id);
    }else{
      identifier=summary=code+' · '+id;
      a=link(row,procedure==='change'?t.status_change:t[procedure],
        'immigration-checklists.html?'+new URLSearchParams({procedure,scenario:id,lang}));
      VisablePreparationTransfer.bind(a);
    }
    const description=el(a,'small');
    el(description,'bdi',identifier).dir='ltr';
    el(description,'span',(guide?copy.jobDocs:copy.label)+' '+done+' / '+total+' · '+(persistent?copy.device:copy.tab));
    const clear=btn(row,copy.remove,()=>{
      const before=progress.read(id);
      if(!before.record||before.persistent!==persistent||before.record.marks.length!==done||
          before.record.total!==total||before.record.code!==code){
        $('notice').textContent=copy.changed;return;
      }
      if(!confirm(copy.clear+' '+summary))return;
      const next=progress.erase(before);
      if(next.error){$('notice').textContent=copy.changed;return;}
      sidebar();$('notice').textContent='';
      go($('my-checklists')?'my-checklists':'work',true);
    },'quiet');
    clear.setAttribute('aria-label',copy.remove+' · '+summary);
  }
  return true;
}
function sidebar(){
  const side=$('tasks');side.replaceChildren();
  const head=el(side,'div','','line');el(head,'h2',t.my);
  const list=store.summary(), current=store.get()?.task;
  head.hidden=!list.length;
  if(list.length)btn(head,adding?t.cancel:'+ '+t.add,()=>{adding=!adding;render();go(adding?'pick-address':'work',true);},'','new');
  const nav=el(side,'nav');nav.setAttribute('aria-label',t.my);
  for(const stage of ['active','completed','archived']){
    const tasks=list.filter(q=>q.stage===stage);if(!tasks.length)continue;
    const group=stage==='active'?nav:disclosure(nav,t[stage]+' ('+tasks.length+')');
    for(const q of tasks){
      const b=btn(group,t[q.procedure],()=>{store.select(q.id);legacyScenario='';adding=false;render();go('work',true);},'task');
      if(current?.id===q.id&&!adding){b.setAttribute('aria-current','true');if(group!==nav)group.open=true;}
      el(b,'small',[currentLabel(q),q.target?'→ '+q.target:'',t[q.stage]].filter(Boolean).join(' · ')).dir='auto';
      const info=q.stage==='active'&&guidance(q);
      if(info){
        const progress=store.assess(q.id,info);
        const details=[];
        if(!progress.canEdit)details.push(progress.stale?t.unknown+' · '+t.confirm:t.confirm);
        else if(!progress.rows.length)details.push(t.unknown+' · '+t.sources);
        else {
          if(progress.count)details.push((info.personal?t.steps:t.checklist)+' '+progress.done+' / '+progress.count);
          if(progress.pending)details.push(t.unknown+' '+progress.pending);
          if(!details.length)details.push(t.no);
        }
        el(b,'small',details.join(' · '),'task-progress');
      }
    }
  }
  nav.hidden=!list.length;
  const hasLists=drawSavedLists(side);
  side.classList.toggle('is-empty',!list.length&&!hasLists);
  const privacy=$('privacy');privacy.replaceChildren();
  el(privacy,'p',text('공용 기기에서는 작업 후 준비 정보를 지워 주세요. 서식 입력값과 첨부자료는 복원되지 않습니다.','Clear preparation data on shared devices. Form entries and files cannot be restored.'));
  btn(privacy,text('준비 정보 모두 삭제','Clear preparation data'),()=>{
    if(confirm(text('이 탭과 이 기기에 저장한 모든 준비 업무를 삭제할까요? 별도 알림과 기존 체크리스트는 그대로 남아요.','Delete all tasks in this tab and on this device? Separate reminders and older checklists are kept.'))){
      if(store.erase())dateDrafts.clear();render();go('work',true);
    }
  },'quiet');
}
function empty(root){
  if(handoff?.missing)el(root,'p',t.unknown+' · '+PrepScope.copy(lang).hint,'warning').setAttribute('role','alert');
  el(root,'h1',text('어떤 일을 준비하세요?','What are you preparing for?'));
  el(root,'p',text('업무별로 서류와 일정을 따로 관리합니다. 우선 이 탭에서 시작하세요.','Keep separate documents and dates for each task. Start in this tab.'));
  const choices=['address','extension','registration'];
  if(guides)choices.push('card_reissue','status_change','naturalization');
  for(const p of choices){
    const b=btn(root,t[p],()=>openTask(p),'pick','pick-'+p);
    el(b,'span','','prep-chevron').setAttribute('aria-hidden','true');
  }
  link(root,text('다른 업무의 체크리스트 찾기','Browse other checklists'),'immigration-checklists.html?lang='+lang);
}
function manage(root,task,persistent){
  const d=disclosure(root,t.manage,'manage');
  el(d,'p',text('저장 항목은 업무 종류, 자격 코드, 단계, 항목별 확인 상태와 판본, 직접 입력한 일정입니다. 서식 내용과 첨부자료는 제외합니다.','Only the procedure, status codes, stage, checklist states, edition and dates are saved. No files or form contents.'));
  const bar=el(d,'div','','line');
  btn(bar,persistent?text('이 탭에서만 사용','Keep only in this tab'):t.save,()=>save(task,'storage',{persistent:!persistent}),'primary','storage');
  for(const [k,label] of [['active',t.resume],['completed',t.complete],['archived',t.archive]]){
    if(k!==task.stage)btn(bar,label,()=>save({...task,stage:k},'work',{scroll:true}));
  }
  btn(bar,t.remove,()=>{if(confirm(t.remove+'?')){if(store.remove())dateDrafts.delete(task.id);render();go('work',true);}},'quiet');
}
function section(parent,id,n,title){
  const s=el(parent,'section');s.id=id;s.tabIndex=-1;
  const h=el(s,'h2');el(h,'span',n,'number');h.append(title);return s;
}
function situate(root,task,info,{changes,stale,canEdit:reviewed}){
  const sectionEl=section(root,'conditions','01',t.confirm);
  const controls=usesCodes(task.procedure)?el(sectionEl,'div','','line codes'):null;
  const planning=task.procedure==='status_change';
  const compareCodes=document.createElement('div');
  compareCodes.className='line codes';
  const copy=PrepScope.copy(lang);
  const kind=store.statusKind(task.current,task.id);
  if(controls)for(const k of ['current','target']){
    const previous=k==='current'&&kind==='unknown'?'unknown':task[k];
    // Comparing a future status is optional. Address guidance has no code prerequisite.
    const optional=k==='target'&&!planning||task.procedure==='address'&&!task.current&&kind==='unset';
    const s=codeField(optional?compareCodes:controls,t[k],k,previous,k,value=>{
      const currentChanged=planning?previous!==value:k==='current'&&task.current!==(value==='unknown'?'':value);
      if(currentChanged&&Object.keys(task.items).length&&!confirm(planning?t.changeReset:text('현재 자격을 바꾸면 이 업무의 항목을 다시 확인해야 합니다. 계속할까요?','Changing the current status resets this checklist. Continue?'))){s.value=previous;return;}
      save({...task,[k]:value==='unknown'?'':value,confirmed:!planning&&k==='target'&&task.confirmed,...(currentChanged?{items:{},version:''}:{})},k,{unsure:k==='current'?value==='unknown':undefined});
    });
  }
  if(task.procedure==='extension'&&PrepScope.permanent(task.current)){
    PrepScope.cardNotice(sectionEl,lang);
    link(sectionEl,t.sources,'#sources');
    return;
  }
  if(!store.guide(task.procedure)&&task.procedure!=='address'&&(kind!=='exact'||!info.supported)){
    const note=el(sectionEl,'aside','','scope-note');
    el(note,'p',copy.scope);
    el(note,'p',copy.hint);
    el(note,'p',copy.ask);
    const help=link(note,'1345','tel:1345');
    help.setAttribute('aria-label','1345');
    link(note,'Hi Korea','https://www.hikorea.go.kr/').target='_blank';
    note.lastElementChild.rel='noopener noreferrer';
    link(note,copy.next,'#schedule');
  }
  const lines=el(sectionEl,'div','','conditions');
  if(!info.personal){lines.lang=text('ko','en');lines.dir='ltr';}
  for(const c of info.conditions)el(lines,'p',c);
  if(dual&&lang!=='ko')for(const c of guidance(task,'ko').conditions)el(lines,'p',c,'sub').lang='ko';
  const bar=el(sectionEl,'div','','line');
  if(stale){
    const detail=changes.length?changes.map(x=>x.r.label).join(', '):[task.version,info.version].filter(Boolean).join(' → ');
    el(sectionEl,'p',[text('자료 변경 또는 새 항목으로 재확인 필요','New or changed items to review'),detail].filter(Boolean).join(' · '),'warning');
  }
  btn(bar,reviewed?text('조건 다시 검토','Review again'):text('안내를 읽었어요','I reviewed the guidance'),()=>{
    const items=Object.fromEntries(store.review(task,info.requirements).map(({r,state})=>[r.id,state]));
    save({...task,items,confirmed:!reviewed,version:info.version},reviewed?'conditions':'checklist',{scroll:true});
  },reviewed?'quiet':'primary','review');
  link(bar,t.sources,'#sources');
  if(store.guide(task.procedure))return;
  const d=disclosure(sectionEl,t.compare,'screen');
  d.append(compareCodes);
  const host=el(d,'div','','compare');host.tabIndex=0;host.setAttribute('role','region');host.setAttribute('aria-label',t.compare);
  d.ontoggle=()=>{if(d.open&&!host.children.length)evidence.compare(host,task.current,lang,task.target);};
  evidence.resume?.(host);
}
// Import only the exact legacy scenario chosen by the user. An old label
// cannot establish applicability, nor can it override a revision warning.
function migration(parent,task,rows){
  if(!legacyScenario||!/^([er])-\d{4}$/.test(legacyScenario)||!['extension','registration'].includes(task.procedure))return;
  const identity=legacyScenario;
  const box=el(parent,'div','','screen');
  const action=btn(box,text('기존 목록에서 같은 항목 확인','Check matching items in the older list'),async()=>{
    action.disabled=true;
    try{
      const res=await fetch('data/immigration-checklists/'+task.procedure+'-202609.json',{credentials:'omit',referrerPolicy:'no-referrer'});
      if(!res.ok)throw Error();
      const data=await res.json(), progress=window.VisableChecklistProgress;
      const saved=progress?.read(identity);
      const record=data.items.find(x=>x.id===identity&&x.status_code===task.current);
      if(!record||data.procedure!==task.procedure||!saved||saved.error||(!saved.record&&!saved.legacy.length))throw Error();
      const matches=rows.filter(({r,state})=>r.kind==='required'&&!state.checked&&progress.has(saved,record,r.labelKo));
      if(!box.isConnected)return;
      const status=el(box,'p',record.scenario+' · 2026-09 · '+(matches.map(x=>x.r.label).join(', ')||text('새로 가져올 일치 항목 없음','No new matches')));
      status.setAttribute('role','status');
      if(matches.length)btn(box,text('표시된 항목만 가져오기','Import these items only'),()=>{
        const fresh=progress.read(identity);
        if(fresh.error||fresh.tab!==saved.tab||fresh.device!==saved.device||fresh.old!==saved.old){
          status.textContent=VisableChecklistText(lang).changed;return;
        }
        const items={...task.items};
        for(const {r,state} of matches)items[r.id]={...state,checked:true};
        legacyScenario='';save({...task,items},'checklist',{scroll:true});
      });
    }catch{action.disabled=false;action.textContent=text('목록을 읽지 못했어요. 다시 시도','Could not read checklist. Retry');}
  });
}
// A different source edition or a merely similar label must never supply a
// check. Re-read immediately before copying only the listed matches.
function packetImport(parent,task,rows){
  const bridge=window.VisablePacketProgress;
  const matches=bridge?.matches(task,rows)||[];
  if(!matches.length)return;
  const box=el(parent,'div','','screen packet-import');
  const list=el(box,'p','Waymaker · '+task.current+' · '+task.version+' · '+matches.map(x=>x.r.label).join(', '));
  list.setAttribute('role','status');
  const action=btn(box,text('표시된 항목만 가져오기','Import these items only'),()=>{
    const fresh=bridge.matches(task,rows);
    if(fresh.length!==matches.length||fresh.some((x,i)=>x.r.id!==matches[i].r.id)){
      action.disabled=true;list.textContent=VisableChecklistText(lang).changed;return;
    }
    const items={...task.items};
    for(const {r,state} of matches)items[r.id]={...state,checked:true};
    save({...task,items},'checklist',{scroll:true});
  });
}
function checklist(root,task,{rows,done,pending,count,canEdit},personal){
  const s=section(root,'checklist','02',personal?t.steps:t.checklist);
  if(!rows.length){
    el(s,'p',text('이 조건의 확인된 항목이 없습니다. 자격을 확인하거나 전체 체크리스트에서 상황을 찾아보세요.','No verified list for this selection. Check your status or browse all scenarios.'));
    link(s,text('전체 체크리스트','All checklists'),'immigration-checklists.html?lang='+lang+(task.procedure==='address'?'':'&procedure='+task.procedure+'&code='+task.current));return;
  }
  if(!canEdit)link(s,text('먼저 위의 조건을 읽고 확인하세요.','Review the conditions first.'),'#conditions');
  if(canEdit){migration(s,task,rows);packetImport(s,task,rows);}
  if(canEdit){
    const stat=el(s,'div','','stat');stat.setAttribute('aria-live','polite');
    if(count)el(stat,'strong',done+' / '+count);
    const totals=personal?t.steps:count?text('해당 항목 준비','applicable items ready'):pending?'':t.no;
    el(stat,'span',[totals,personal?'':t.unknown+' '+pending].filter(Boolean).join(' · '));
    if(count){
      const meter=el(stat,'progress');meter.max=count;meter.value=done;meter.setAttribute('aria-label',personal?t.steps:t.checklist);
    }
  }
  for(const {r,state,changed} of rows){
    const row=el(s,'div','','item'),label=el(row,'label');
    const box=el(label,'input');box.type='checkbox';box.id='check-'+r.id;
    box.checked=state.checked;box.disabled=!canEdit||state.applies!=='yes';
    const copy=el(label,'span',r.label);
    if(!personal){copy.lang=text('ko','en');copy.dir='ltr';}
    if(dual&&lang!=='ko')el(copy,'small',r.labelKo).lang='ko';
    if(r.condition)el(copy,'small',r.condition);
    if(personal)row.classList.add('personal-step');
    const apply=(patch,id)=>save({...task,items:{...task.items,[r.id]:{...state,...patch}}},id);
    box.onchange=()=>apply({checked:box.checked},box.id);
    if(r.kind==='conditional'){
      row.classList.add('conditional');      const id='applies-'+r.id;
      const pick=select(row,r.label,['unknown','yes','no'].map(k=>[k,t[k]]),state.applies,id,applies=>apply({applies,checked:false},id));
      pick.disabled=!canEdit;
      pick.parentElement.className='applies';
      el(row,'small',t[state.applies],'paper');
    }else if(!personal)el(row,'small',r.kind==='required'?text('기본','Listed'):text('권장','Suggested'));
    const ref=window.VisableDocuments?.id(r.id.split('.').pop(),{
      status:task.current, procedure:task.procedure, label:r.labelKo
    });
    if(ref && window.VisableJourneyText) {
      row.classList.add('has-guide');
      const help=btn(row,window.VisableJourneyText(lang).docs,()=>window.VisableDocuments.open(ref,help,{
        task:t[task.procedure], procedure:task.procedure, language:lang==='ko'?'ko':'en',
        item:r.label, condition:r.condition, applies:r.kind==='conditional'?t[state.applies]:''
      }),'vs-doc-open');
      help.setAttribute('aria-label',r.label+' · '+help.textContent);
    }
    if(changed)el(row,'strong',t.unknown,'warning');
  }
  el(s,'p',personal?t.personal:text('표시는 준비 상태만 나타냅니다. 접수 가능 여부와 허가 결과는 관할 기관이 판단합니다.','Checks record preparation only. The office determines acceptance and approval.'),'sub');
}
function documents(root,task,personal){
  const s=section(root,'documents','03',personal?t.related:t.documents);
  const journey=window.VisableJourneyText(lang);
  if(task.procedure==='extension'&&PrepScope.permanent(task.current)){
    link(s,t.documents,'form-helper.html?from=prepare&lang='+lang,'formlink');
    return;
  }
  if(personal){
    if(task.procedure==='naturalization'){
      link(s,t.checkNationality,'new-home.html?lang='+lang,'formlink');
      link(s,t.checkDocs,'nationality-interview-hub.html?lang='+lang+'#flow','formlink');
      link(s,t.checkTest,'nationality-interview-hub.html?lang='+lang+'#kiip','formlink');
      link(s,journey.interview,'nationality-interview-hub.html?lang='+lang+'#interview','formlink');
    }else{
      const target=window.PrepCodePicker?.usable(task.target,'target')?task.target:'';
      if(target&&window.PrepCodePicker.usable(task.current,'current'))btn(s,StayCopy[lang].path,()=>{
        if(!VisableStay.openPath(task,lang))el(s,'p',StayCopy[lang].problem).setAttribute('role','alert');
      },'primary','change-path');
      else link(s,StayCopy[lang].path,'index.html?lang='+lang+'#eligibility-path','formlink');
      link(s,t.changeList,'immigration-checklists.html?lang='+lang+'&procedure=change'+(target?'&code='+target:''),'formlink');
      link(s,text('통합신청서 (제34호)','Integrated application (Form 34)'),'form-helper.html?from=prepare&lang='+lang+'&procedure=status_change','formlink');
    }
    if(window.VisableDocuments)btn(s,journey.docs,()=>VisableDocuments.open(),'quiet');
    return;
  }
  el(s,'p',text('사진·PDF에서 주소를 읽거나 직접 입력할 수 있어요. 나가기 전에 작성한 PDF를 내려받으세요.','Read an address from a photo or PDF, or enter it manually. Download the completed PDF before leaving.'));
  const f4=/^F-4(?:-|$)/.test(task.current);
  const form=(name,query)=>{
    const a=link(s,name,'form-helper.html?from=prepare&lang='+lang+'&'+query,'formlink');
    a.onclick=event=>{
      if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey)
        history.replaceState({...history.state,prepForm:query},'');
    };
    if(history.state?.prepForm===query){
      history.replaceState({...history.state,prepForm:null},'');
      requestAnimationFrame(()=>a.focus({preventScroll:true}));
    }
  };
  if(task.procedure==='address'){
    if(f4)form(text('거소이전신고 · 국내거소신고서','Report a change of domestic residence'),'form=F04&type=move_report');
    else{
      form(text('출입국관서 · 통합신청서 (제34호)','Immigration office · Form 34'),'form=F01&type=address_change');
      form(text('주민센터 · 체류지 변경신고서 (제34호의4)','Community centre · Form 34-4'),'procedure=residence_report');
    }
  }else if(f4&&task.procedure==='registration')form(text('거소신고 관련 서식 확인','Check domestic residence forms'),'form=F04&type=overseas_reg');
  else form(f4?text('국내거소신고서','Domestic residence form'):text('통합신청서 (제34호)','Integrated application (Form 34)'),f4?'form=F04&type=extension':'procedure='+task.procedure);
}
function dates(root,task){
  const s=section(root,'schedule','04',t.schedule);
  // Saved kind IDs predate the UI keys. Use the same labels for the picker,
  // printed summary, ICS subject and calendar disclosure.
  const card=PrepScope.permanent(task.current)?PrepScope.cardText(lang):null;
  const labels={prepare:t.prepare,visa:card?card.cardDate:t.expiry,appointment:t.visit};
  if(card)el(s,'p',card.checkCardDate,'sub');
  const cal=VisableCalendar.create(k=>labels[k],(k,f)=>({reminderCalendarDesc:t.my,reminderBefore7:text('7일 전','7 days before'),reminderBefore1:text('1일 전','1 day before')})[k]||f);
  const row=el(s,'form','','line screen');
  const draft=dateDrafts.get(task.id)||task;
  const kind=select(row,t.schedule,Object.entries(labels),draft.kind,'kind',remember);
  const date=el(el(row,'label',text('직접 입력한 날짜','Your date')),'input');
  date.type='date';date.id='date';date.value=draft.date;date.required=true;date.max='9999-12-30';date.min='0001-01-01';
  row.autocomplete='off';
  row.onsubmit=e=>{
    e.preventDefault();
    if(VisableCalendar.valid(date.value))save({...task,date:date.value,kind:kind.value},'date',{applyDate:true});
  };
  btn(row,t.apply,null,'','apply-date').type='submit';
  const undo=btn(row,t.cancel,()=>{
    kind.value=task.kind;date.value=task.date;remember();date.focus();
  },'quiet','undo-date');
  const pending=el(row,'small');
  pending.id='pending-date';pending.setAttribute('role','status');
  function remember(){
    const dirty=kind.value!==task.kind||date.value!==task.date;
    if(dirty)dateDrafts.set(task.id,{kind:kind.value,date:date.value});
    else dateDrafts.delete(task.id);
    undo.hidden=!dirty;
    const message=dirty?text('아직 적용되지 않은 일정입니다.','Date changes have not been applied.'):'';
    if(pending.textContent!==message)pending.textContent=message;
  }
  date.oninput=remember;date.onchange=remember;
  remember();
  if(task.date){
    const item={id:task.id,type:task.kind,date:task.date};
    el(s,'strong',labels[task.kind]+' · '+task.date+' · '+cal.ddayLabel(cal.daysUntil(task.date)),'date');
    const bar=el(s,'div','','line screen');
    btn(bar,text('캘린더 파일 (.ics)','Calendar file (.ics)'),()=>cal.downloadIcs(item));
    btn(bar,text('날짜 삭제','Clear date'),()=>save({...task,date:''},'date',{applyDate:true}));
    const d=disclosure(s,'Google Calendar','screen');
    el(d,'p',text('Google로 보낼 내용','To be sent to Google')+' · '+[labels[task.kind],task.date,t.my].join(' / '));
    const a=link(d,text('Google에서 열기','Open in Google'),'#');
    a.onclick=e=>{e.preventDefault();location.assign(cal.googleCalUrl(item));};
  }
  el(s,'p',text('직접 입력한 일정입니다. 법정 기한은 계산하지 않습니다. 알림은 휴대폰이나 캘린더에서 설정하세요.','Your date only. Statutory deadlines are not calculated. Set alerts in your calendar.'),'sub');
}
function sources(root,info){
  const s=section(root,'sources','05',t.sources);
  for(const source of info.sources){
    const a=link(s,[source.title,source.location,source.version].filter(Boolean).join(' · '),source.href,'formlink');
    a.dir='auto';if(source.href.startsWith('https://')){a.target='_blank';a.rel='noopener noreferrer';}
    if(source.reviewedAt)el(s,'small',text('자료 검토일 ','Reviewed ')+source.reviewedAt);
    if(source.effective)el(s,'small',text('시행일 ','Effective ')+source.effective);
  }
  const actions=el(root,'div','','line actions screen');
  link(actions,text('관할 찾기','Find office'),'index.html#prepare-office');
  link(actions,text('방문예약 안내','Booking guide'),'index.html#prepare-visit');
  link(actions,'Waymaker','ai.html?from=prepare&lang='+lang);
  btn(actions,t.print,()=>window.print(),'primary','print');
}
function selectStayTask(id,section){
  store.select(id);adding=false;legacyScenario='';
  render();go(section,true);
}
function startFromPlan(procedure,plan){
  const unknown=plan.current==='unknown',current=unknown?'':plan.current;
  const found=store.summary().find(task=>task.stage==='active' && task.procedure===procedure &&
    task.current===current && task.target===plan.target &&
    (store.statusKind(current,task.id)==='unknown')===unknown);
  if(found)return selectStayTask(found.id,'work');
  if(!store.add(procedure,current,plan.target,unknown)){alertError();return;}
  adding=false;legacyScenario='';render();go('work',true);
}
function render(){
  drawTools();sidebar();alertError();
  window.VisableStay?.mount({root:$('stay'),lang,t,el,btn,link,select,codeField,text,render,open:startFromPlan,choose:selectStayTask});
  const root=$('work');root.replaceChildren();
  const record=store.get();if(!record||adding)return empty(root);
  const {task,persistent}=record;
  const meta=el(root,'div','','line meta');
  el(meta,'span',t[task.stage]+' · '+(persistent?text('기기에 저장됨','Saved on device'):text('이 탭에서만','This tab only')));
  manage(meta,task,persistent);
  el(root,'h1',t[task.procedure]||t.my);
  if(usesCodes(task.procedure)){
    el(root,'p',[t.current+' '+currentLabel(task),task.target&&t.target+' '+task.target].filter(Boolean).join(' · '),'paper');
    for(const code of new Set([task.current,task.target])){
      const note=window.PrepCodePicker?.caution(code,lang);
      if(note)el(root,'p',code+' · '+note,'paper');
    }
  }
  const info=guidance(task);
  if(info&&!info.personal&&lang!=='ko'&&lang!=='en')el(root,'p','English guidance · '+labels('ko')[task.procedure],'sub').lang='en';
  if(!info){el(root,'p',text('자료를 불러오지 못했어요. 연결 후 다시 시도하세요.','Guidance unavailable. Reconnect and retry.'));btn(root,text('다시 시도','Retry'),()=>location.reload());return;}
  const progress=store.assess(task.id,info);
  const next=!progress.canEdit?'conditions':!progress.rows.length?'sources':
    progress.pending||progress.done<progress.count?'checklist':!task.date?'schedule':'documents';
  const steps=el(root,'nav','','steps screen');
  steps.setAttribute('aria-label',t[task.procedure]);
  for(const key of ['conditions','checklist','documents','schedule','sources']){
    const name=info.personal?({checklist:'steps',documents:'related'}[key]||key):key;
    const a=link(steps,t[name==='conditions'?'confirm':name],'#'+key);if(key===next)a.setAttribute('aria-current','step');
  }
  situate(root,task,info,progress);checklist(root,task,progress,info.personal);documents(root,task,info.personal);dates(root,task);sources(root,info);
}
try{if(localStorage.getItem('paradiso:brightness')==='dark')document.body.dataset.theme='dark';}catch{}
if(store.procedure(entry)){
  const read=k=>store.code(params.get(k))?params.get(k):'';
  const current=usesCodes(entry)?read('current'):'',target=usesCodes(entry)?read('target'):'';
  const unsure=usesCodes(entry)&&!current&&params.get('status')==='unknown';
  const matching=store.summary().find(q=>q.stage==='active'&&q.procedure===entry&&q.current===current&&q.target===target&&
    (store.statusKind(q.current,q.id)==='unknown')===unsure);
  if(matching)store.select(matching.id);else store.add(entry,current,target,unsure);
  history.replaceState({fromSearch},'','prepare.html?lang='+lang+location.hash);
}
render();

window.VisableOffline?.mount($('offline'),lang);
if(location.hash==='#stay-appointment') {
  // Only open a blank, user-editable date. This does not book a visit.
  history.replaceState(history.state,'',location.pathname+location.search+'#stay-schedule');
  go('stay-kind',true);
} else if(location.hash)go(location.hash.slice(1),true);
function connection(){
  $('announce').textContent=navigator.onLine?'':text('오프라인 · 최신 자료 확인과 외부 조회는 연결 후 이용하세요.','Offline. Reconnect to verify sources and access external services.');
}
addEventListener('offline',connection);addEventListener('online',connection);connection();
addEventListener('pageshow',event=>{if(event.persisted)sidebar();});
addEventListener('storage',e=>{
  if(e.key===null||e.key?.startsWith(window.VisableChecklistProgress?.prefix||'visable.checklists.progress.v2.'))sidebar();
  if(e.key==='visable.preparation.v1'||e.key==='visable.my-stay.v1'||e.key==='paradisoReminders')$('notice').textContent=text('다른 탭에서 저장 자료가 변경되었어요. 다시 열어 확인하세요.','Saved tasks changed in another tab. Reopen to refresh.');});
})();
