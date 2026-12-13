/* A view of preparation v1, existing reminder dates and the optional plan.
   Drafts remain in this page and survive a language or task re-render. */
(function () {
  'use strict';
  const store=window.VisableStayStore;
  if (!store || !window.StayCopy || !window.VisableCalendar) return;
  const drafts=new Map();
  let panel='', expanded=false, first=true, status='';
  // Both the dashboard and the task workspace reuse the same single-use
  // bridge. Never carry dates, identifiers or checkmarks across pages.
  function openPath(plan,lang) {
    const current=plan.current==='unknown'?'':plan.current;
    const target=plan.target;
    if(!target||!VisablePrep.code(current)||!VisablePrep.code(target)||
      !window.PrepCodePicker?.usable(current,'current')||!window.PrepCodePicker.usable(target,'target'))return false;
    try {
      sessionStorage.setItem('visable.path.once',JSON.stringify({at:Date.now(),current,target}));
      location.assign('index.html?lang='+encodeURIComponent(lang)+'#stay-path');
      return true;
    } catch { return false; }
  }
  function mount(context) {
    const {root,lang,t,el,btn,link,select,codeField,text,render,open,choose}=context;
    const {plan,persistent,problem,populated}=store.view();
    const c=StayCopy[lang] || StayCopy.en;
    const copy=PrepScope.copy(lang), actions=VisableJourneyText(lang);
    const card = PrepScope.cardText(lang);
    const permanent = PrepScope.permanent(plan.current);
    const expiryKind = permanent ? 'card' : 'visa';
    const label={appointment:t.visit,prepare:t.prepare,visa:t.expiry,history:c.history,arc:'ARC',card:card.cardDate};
    const cal=VisableCalendar.create(k=>label[k],()=>c.title);
    const {tasks,reminders}=store.dates();
    const active=tasks.filter(x=>x.stage==='active');
    const dates=[
      ...plan.events.filter(x=>x.kind==='appointment'||x.kind==='prepare'),
      ...active.filter(x=>x.date).map(x=>({...x,kind:x.cardDate?'card':x.kind,task:true})),
      ...reminders.map(x=>({date:x.date,kind:x.type,legacy:true}))
    ];
    if (plan.expiry) dates.push({id:plan.id,date:plan.expiry,kind:expiryKind,alarm:plan.alarm,profile:true});
    dates.sort((a,b)=>a.date.localeCompare(b.date));
    const day=date=>cal.ddayLabel(cal.daysUntil(date));
    const picker=window.PrepCodePicker;
    const current=plan.current==='unknown'?copy.unknown:plan.current;
    const safeCurrent=picker?.usable(plan.current,'current')?plan.current:'';
    const safeTarget=picker?.usable(plan.target,'target')?plan.target:'';
    const outdated=Boolean((plan.current&&plan.current!=='unknown'&&!safeCurrent)||(plan.target&&!safeTarget));
    const storage=persistent?text('기기에 저장됨','Saved on device'):text('이 탭에서만','This tab only');
    root.replaceChildren();
    root.lang=lang;
    root.setAttribute('aria-label',c.title);
    if (first) {
      expanded=!tasks.length || ['#stay','#stay-schedule','#stay-history'].includes(location.hash);
      if (location.hash==='#stay-history') panel='history';
      if (location.hash==='#stay-schedule') panel='schedule';
      if (location.hash==='#stay-appointment') {
        expanded=true;
        panel='schedule';
        drafts.set('schedule',{date:'',code:'',kind:'appointment',alarm:7});
      }
      first=false;
    }
    function redraw(focus,scroll=false) {
      render();
      const target=document.getElementById(focus);
      if (target) {
        target.focus({preventScroll:true});
        if (scroll) target.scrollIntoView({block:'nearest'});
      }
    }
    function change(next) {
      panel=next;
      expanded=true;
      status='';
      redraw('stay-'+(next||'head'));
    }
    function commit(next,keep=persistent,focus='stay-head',keepDraft=false) {
      const ok=store.write(next,keep);
      if (ok) {
        if (!keepDraft) drafts.delete(panel);
        status='saved';
      }
      redraw(ok?focus:'stay-error',true);
      return ok;
    }
    function activityName(key) { return key==='visit'?c.visitRecord:t[key]; }
    function eventName(item) {
      return item.kind==='activity'?activityName(item.procedure):item.kind==='history'?item.code:label[item.kind];
    }
    function remove(row) {
      if (!confirm(c.remove+' · '+row.date+' · '+eventName(row)+'?')) return;
      const keepDraft=drafts.get(panel)?.id!==row.id;
      commit({...plan,events:plan.events.filter(x=>x.id!==row.id)},persistent,'stay-'+panel,keepDraft);
    }
    const head=btn(root,'',()=>{expanded=!expanded;redraw('stay-head');},'stay-head','stay-head');
    const heading=el(head,'span');
    el(heading,'strong',c.title);
    if (current) el(heading,'span',current).dir='auto';
    if (plan.expiry) {
      const expiry=el(head,'span','','stay-expiry');
      el(expiry,'small',label[expiryKind]+' · '+plan.expiry);
      el(expiry,'strong',day(plan.expiry)).dir='ltr';
    } else if (!expanded && active.length) el(head,'small',t.active+' · '+active.length);
    head.setAttribute('aria-expanded',String(expanded));head.setAttribute('aria-controls','stay-content');
    const box=el(root,'div');box.id='stay-content';box.hidden=!expanded;
    if (!expanded) return;
    const next=dates.find(x=>!x.profile && cal.daysUntil(x.date)>=0);
    if (next) {
      const upcoming=btn(box,'',()=>change('schedule'),'stay-next');
      el(upcoming,'span',label[next.kind]);el(upcoming,'bdi',next.date+' · '+day(next.date));
    }
    const nav=el(box,'div','','stay-nav');nav.setAttribute('role','group');nav.setAttribute('aria-label',c.title);
    for (const [id,name] of [['status',c.status],['schedule',t.schedule],['history',c.history],['storage',c.storage]]) {
      const b=btn(nav,name,()=>change(panel===id?'':id),'','stay-'+id);
      b.setAttribute('aria-expanded',String(panel===id));
      b.setAttribute('aria-controls','stay-panel');
    }
    const info=el(box,'div','','stay-info');
    el(info,'small',storage);
    if (!populated && !panel) el(info,'small',c.empty);
    if (permanent && plan.expiry) el(info,'small',card.checkCardDate);
    if (!panel&&picker) {
      for (const code of new Set([plan.current,plan.target])) {
        const message=picker.caution(code,lang);
        if(message)el(info,'small',code+' · '+message,'prep-code-note');
      }
    }
    if (permanent && !panel) PrepScope.cardNotice(box,lang);
    if (problem) {
      const error=el(box,'p',c.problem,'warning');error.id='stay-error';error.tabIndex=-1;error.setAttribute('role','alert');
    }
    const notice=el(box,'span',status?'✓ '+storage:'','stay-result');
    notice.setAttribute('role','status');
    const body=el(box,'div');body.id='stay-panel';body.hidden=!panel;
    if (!panel) return;
    body.setAttribute('role','region');body.setAttribute('aria-labelledby','stay-'+panel);
    const note=msg=>el(body,'p',msg,'sub');
    function row(title,detail) {
      const block=el(body,'div','','line stay-row');
      const item=el(block,'div');
      el(item,'strong',title).dir='auto';
      el(item,'small',detail).dir='auto';
      return block;
    }
    function exportDate(bar,x) {
      const name=text('캘린더 파일 (.ics)','Calendar file (.ics)');
      const b=btn(bar,name,()=>cal.downloadIcs({type:x.kind,id:x.id,date:x.date,alarm:x.alarm}),'quiet');
      b.setAttribute('aria-label',name+' · '+label[x.kind]+' '+x.date);
    }
    function schedule() {
      note(c.note);
      const list=dates.filter(x=>cal.daysUntil(x.date)>=0);
      const past=dates.filter(x=>cal.daysUntil(x.date)<0).reverse();
      for (const x of list.concat(past)) {
        const origin=x.legacy?c.old:x.task?t[x.procedure]:x.profile?c.status:'';
        const bar=row(label[x.kind]+(origin?' · '+origin:''),x.date+' · '+day(x.date));
        if (x.task) btn(bar,c.edit,()=>choose(x.id,'schedule'));
        else if (x.legacy) link(bar,c.edit,'index.html?lang='+lang+'#prepare-reminders');
        else {
          exportDate(bar,x);
          if (x.profile) btn(bar,c.edit,()=>change('status'));
          else editActions(bar,x);
        }
      }
      if (!dates.length) note(c.empty);
      eventForm(false);
      note(c.calendar);
      link(body,c.old,'index.html?lang='+lang+'#prepare-reminders','quiet');
    }
    let eventIndex=0;
    function editActions(bar,x) {
      const b=btn(bar,c.edit,()=>{
        drafts.set(panel,{...x});redraw('stay-event-date',true);
      });
      const description=bar.querySelector('strong');
      description.id='stay-entry-'+(++eventIndex);
      b.setAttribute('aria-label',c.edit+' · '+x.date);
      b.setAttribute('aria-describedby',description.id);
      const del=btn(bar,c.remove,()=>remove(x),'quiet');
      del.setAttribute('aria-label',c.remove+' · '+x.date);
      del.setAttribute('aria-describedby',description.id);
    }
    function fields(parent,draft) {
      const form=el(parent,'form','','stay-form');
      form.autocomplete='off';
      const save=(k,v)=>{draft[k]=v;drafts.set(panel,draft);};
      function code(key,title,required=false) {
        const item=codeField(form,title,key,draft[key],'stay-'+key,v=>save(key,v));
        item.required=required;return item;
      }
      function date(key,title,id,required) {
        const input=el(el(form,'label',title),'input');
        input.type='date';input.id=id;input.required=required;
        input.min='0001-01-01';input.max='9999-12-30';
        input.value=draft[key];
        input.oninput=()=>save(key,input.value);
        input.onchange=input.oninput;
        return input;
      }
      function alarm() {
        return select(form,c.alarm,store.offsets.map(n=>[String(n),n?'D−'+n:c.off]),
          String(draft.alarm),'stay-alarm',v=>save('alarm',Number(v)));
      }
      function submit(handler) {
        const bar=el(form,'div','','line');
        btn(bar,t.apply,null,'primary','stay-apply').type='submit';
        btn(bar,t.cancel,()=>{drafts.delete(panel);change('');},'quiet');
        form.onsubmit=event=>{
          event.preventDefault();
          handler();
        };
      }
      return {form,save,code,date,alarm,submit};
    }
    function eventForm(history) {
      const draft=drafts.get(panel) || {date:'',code:'',kind:history?'history':'prepare',alarm:history?0:7};
      const editing=plan.events.some(x=>x.id===draft.id);
      el(body,'h3',editing?c.edit:history?c.history:c.add);
      const f=fields(body,draft);
      if (history) {
        const types=[['history',actions.status],...store.activities.map(key=>[key,activityName(key)])];
        select(f.form,c.recordType,types,draft.kind==='activity'?draft.procedure:'history','stay-record-kind',key=>{
          f.save('kind',key==='history'?'history':'activity');
          f.save('procedure',key);
          redraw('stay-record-kind',true);
        });
        if (draft.kind==='history') f.code('code',actions.status,true);
      } else select(f.form,t.schedule,[['prepare',t.prepare],['appointment',t.visit]],draft.kind,'stay-kind',v=>f.save('kind',v));
      const date=f.date('date',text('직접 입력한 날짜','Your date'),'stay-event-date',true);
      if (history) date.max=cal.localDay();
      else f.alarm();
      f.submit(()=>{
        // Preserve a draft during edits but never persist an inactive field.
        const value={id:editing?draft.id:store.uid(),date:date.value,kind:draft.kind};
        const event=draft.kind==='activity'?{...value,procedure:draft.procedure,alarm:0}:
          {...value,code:draft.code||'',alarm:draft.alarm};
        const events=editing?plan.events.map(x=>x.id===draft.id?event:x):[...plan.events,event];
        commit({...plan,events},persistent,'stay-'+panel);
      });
    }
    function profile() {
      const draft=drafts.get('status') || {current:plan.current,target:plan.target,expiry:plan.expiry,alarm:plan.alarm};
      const f=fields(body,draft);
      const code=f.code('current',t.current);
      f.code('target',t.target);
      const date=f.date('expiry',t.expiry,'stay-expiry',false);
      const published=PrepScope.cardNotice(body,lang);
      published.id='stay-card-note';
      published.setAttribute('aria-live','polite');
      function syncCard() {
        const isCard=PrepScope.permanent(code.value);
        date.parentNode.firstChild.textContent=isCard?card.cardDate:t.expiry;
        published.hidden=!isCard;
        if (isCard) date.setAttribute('aria-describedby',published.id);
        else date.removeAttribute('aria-describedby');
      }
      syncCard();
      code.addEventListener('change',syncCard);
      f.alarm();
      f.submit(()=>commit({...plan,...draft,expiry:date.value},persistent,'stay-status'));
      note(copy.hint);
      note(c.note);
      if (plan.expiry) {
        const bar=row(label[expiryKind],plan.expiry+' · '+day(plan.expiry));
        exportDate(bar,{kind:expiryKind,date:plan.expiry,id:plan.id,alarm:plan.alarm});
        note(c.calendar);
      }
      if (plan.current || plan.target) {
        el(body,'h3',c.reuse);
        const bar=el(body,'div','','line');
        if(!outdated)el(bar,'bdi',[current,plan.target].filter(Boolean).join(' → '));
        else el(bar,'bdi',safeCurrent||copy.unknown);
        const tasks=permanent?['registration','address']:['extension','registration','address'];
        if(outdated)note(copy.hint);
        // Existing tasks remain accessible. Reuse only the status roles that
        // can still be supplied. A retired goal must never block address help.
        const reuse=outdated?{current:safeCurrent||'unknown',target:''}:plan;
        for (const k of tasks) btn(bar,t[k],()=>open(k,reuse));
        if (!outdated&&plan.target && plan.target!==plan.current) {
          btn(bar,c.path,()=>{if(!openPath(plan,lang))note(c.problem).setAttribute('role','alert');});
          if(window.PrepGuides && t.status_change)btn(bar,t.status_change,()=>open('status_change',plan));
        }
      }
      const bar=el(body,'div','','line');
      const ask=link(bar,'Waymaker','ai.html?lang='+lang+'&from=stay');
      ask.addEventListener('click',event=>{
        if (event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
        try {
          // Only reviewed codes. An unknown status is not a code. The
          // optional selection in Waymaker must still be explicitly checked.
          sessionStorage.setItem('visable.stay.once',JSON.stringify({
            current:safeCurrent,target:safeTarget,at:Date.now()
          }));
        } catch { /* Waymaker opens with no shared context. */ }
      });
      if (window.VisableDocuments) btn(bar,actions.docs,()=>VisableDocuments.open(),'quiet');
    }
    if (panel==='status') profile();
    else if (panel==='history') {
      note(c.recordNote);
      const items=plan.events.filter(x=>x.kind==='history'||x.kind==='activity')
        .sort((a,b)=>b.date.localeCompare(a.date));
      if (!items.length) note(c.empty);
      for (const x of items) editActions(row(eventName(x),x.date),x);
      eventForm(true);
    } else if (panel==='schedule') schedule();
    else if (panel==='storage') {
      note(c.scope);
      if (populated) {
        const bar=el(body,'div','','line');
        btn(bar,persistent?text('이 탭에서만 사용','Keep only in this tab'):t.save,
          ()=>commit(plan,!persistent,'stay-storage'),'primary','stay-persist');
        btn(bar,c.wipe,()=>{
          if (!confirm(c.wipe+'?')) return;
          if (store.erase()) {drafts.clear();change('');}
          else redraw('stay-error',true);
        },'quiet','stay-clear');
      }
    }
    if (panel!=='storage') note(c.scope);
  }
  window.VisableStay=Object.freeze({mount,openPath});
})();
