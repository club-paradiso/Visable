const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
function memory() {
  const map=new Map();
  return {
    getItem:k=>map.get(k)??null, setItem:(k,v)=>map.set(k,String(v)),
    removeItem:k=>map.delete(k), map
  };
}
function app(localStorage=memory(),sessionStorage=memory()) {
  const context=vm.createContext({crypto,structuredClone,localStorage,sessionStorage});
  context.window=context;
  for (const file of ['store','calendar','stay-store']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../../assets/js/preparation-'+file+'.js'),'utf8'),context);
  }
  return Object.assign(context,{store:context.VisableStayStore});
}
test('empty dashboard writes nothing. Only an explicit move to device survives a new session',()=>{
  const {store,sessionStorage,localStorage}=app();
  const plan=store.view().plan;
  assert.equal(localStorage.map.size+sessionStorage.map.size,0);
  plan.current='unknown';plan.expiry='2028-02-29';plan.target='E-7';
  assert.equal(store.write(plan,false),true);
  assert.equal(app(localStorage).store.view().populated,false);
  assert.deepEqual(app(localStorage,sessionStorage).store.view().plan,plan);
  assert.equal(store.write(plan,true),true);
  assert.equal(sessionStorage.map.size,0);
  assert.deepEqual(app(localStorage).store.view().plan,plan);
  assert.equal(store.write(plan,false),true);
  assert.equal(localStorage.map.size,0);
  assert.equal(store.erase(),true);
  assert.equal(sessionStorage.map.size,0);
});
test('invalid dates, surprise fields, non-codes, duplicate ids and invalid offsets cannot reach storage',()=>{
  const {store,sessionStorage}=app();
  const original=store.view().plan;
  const good={id:store.uid(),date:'2026-01-03',code:'',kind:'appointment',alarm:7};
  assert.equal(store.valid({...original,events:[good]}),true);
  for (const item of [{expiry:'2026-02-29'},{expiry:'2026-04-31'},{current:'<b>D2</b>'},
    {note:'extra'}, {events:[good,good]}, {events:[{...good,code:'D-2'}]},
    {events:[{...good,kind:'history',alarm:0}]}, {events:[{...good,memo:'x'}]}, {alarm:6}]) {
    assert.equal(store.write({...original,...item},false),false);
  }
  assert.equal(sessionStorage.map.size,0);
});
test('another tab changing a snapshot blocks both updates and stale deletion',()=>{
  const {store,localStorage}=app();
  const plan={...store.view().plan,current:'D-2'};
  assert.ok(store.write(plan,true));
  const other=app(localStorage).store;
  assert.equal(other.view().plan.current,'D-2');
  assert.ok(store.write({...plan,current:'D-2-2'},true));
  assert.equal(other.write(plan,true),false);
  assert.equal(other.erase(),false);
  assert.equal(app(localStorage).store.view().plan.current,'D-2-2');
});
test('unreadable data survives. Storage failures are reported, never presented as saved',()=>{
  const {store,localStorage}=app();
  localStorage.setItem(store.device,'{"schema":42}');
  assert.equal(store.view().problem,'conflict');
  assert.equal(store.write(store.view().plan,true),false);
  assert.equal(localStorage.getItem(store.device),'{"schema":42}');
  const x=app();
  const data={...x.store.view().plan,current:'F-6'};
  assert.ok(x.store.write(data,false));
  x.localStorage.setItem=()=>{throw Error('quota');};
  assert.equal(x.store.write(data,true),false);
  assert.equal(x.store.view().persistent,false);
  assert.equal(x.store.view().problem,'storage');
  assert.deepEqual(app(memory(),x.sessionStorage).store.view().plan,data);
});
test('read active and other task dates and legacy reminders without importing notes or changing selection',()=>{
  const {VisablePrep,store,localStorage}=app();
  VisablePrep.add('address');const first=VisablePrep.get().task;
  assert.ok(VisablePrep.put({...first,kind:'appointment',date:'2028-02-29'}));
  VisablePrep.add('extension','F-6');const active=VisablePrep.get().task.id;
  localStorage.setItem('paradisoReminders',JSON.stringify([{type:'visa',date:'2028-05-01',memo:'private'},
    {type:'unknown',date:'2027-01-01'},{type:'arc',date:'2027-02-29'}]));
  const result=store.dates();
  assert.equal(result.tasks[0].date,'2028-02-29');
  assert.equal(VisablePrep.get().task.id,active);
  assert.equal(result.reminders.length,1);
  assert.equal(JSON.stringify(result).includes('private'),false);
  assert.ok(!store.view().populated);
  assert.ok(store.erase());
  assert.equal(VisablePrep.summary().length,2);
  assert.equal(store.dates().reminders.length,1);
});
test('calendar exports are all-day, use a real exclusive end and only the requested alert',()=>{
  const {VisableCalendar}=app();
  const cal=VisableCalendar.create(k=>k,(k,f)=>f);
  const item={type:'prepare',id:'a',date:'2028-02-29'};
  const text=cal.buildIcs({...item,alarm:30});
  assert.ok(text.includes('DTEND;VALUE=DATE:20280301'));
  assert.match(text,/TRIGGER:-P30D/);
  assert.equal((text.match(/BEGIN:VALARM/g)||[]).length,1);
  assert.doesNotMatch(cal.buildIcs({...item,alarm:0}),/VALARM/);
  assert.equal(cal.buildIcs(item).match(/BEGIN:VALARM/g).length,2);
});
test('calendar output folds multilingual text, quotes content and never puts a memo into a provider URL',()=>{
  const cal=app().VisableCalendar.create(k=>k,(k,f)=>f);
  const item={id:'r_valid',date:'2028-02-29',type:'appointment',memo:'비공개😉'.repeat(12)+'\r\nBEGIN:OTHER,;\\'};
  const ics=cal.buildIcs(item);
  assert.ok(ics.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
  const unfolded=ics.replace(/\r\n /g,'');
  assert.equal(unfolded.split('\r\n').filter(l=>l.startsWith('BEGIN:OTHER')).length,0);
  assert.ok(unfolded.includes('비공개😉'.repeat(12)+'\\nBEGIN:OTHER\\,\\;\\\\'));
  assert.equal(new URL(cal.googleCalUrl(item)).searchParams.get('text'),'appointment');
  assert.throws(()=>cal.buildIcs({...item,id:'bad\nuid'}));
  assert.throws(()=>cal.buildIcs({...item,date:'2029-02-29'}));
  assert.throws(()=>cal.googleCalUrl({...item,date:'9999-12-31'}));
});

test('each manual activity is a dated category only, independent of all tasks and alerts',()=>{
  const {store,sessionStorage,localStorage}=app();
  const plan=store.view().plan;
  const old={id:store.uid(),date:'2012-04-23',kind:'history',code:'D-2',alarm:0};
  const visit={id:store.uid(),date:'2017-05-31',kind:'activity',procedure:'visit',alarm:0};
  assert.equal(store.write({...plan,events:[old]},false),true);
  const events=[old];
  for(const procedure of ['visit','extension','registration','address','status_change','card_reissue','naturalization']){
    events.push({...visit,id:store.uid(),procedure});
    assert.equal(store.write({...plan,events},false),true,procedure);
  }
  const before=sessionStorage.getItem(store.device+'.tab');
  for(const extra of [{code:'D-2'}, {memo:'extra'}, {ticket:'1'}, {approved:true}, {date:'2025-02-29'},
    {procedure:'history'}, {procedure:{}}, {procedure:['visit']}, {procedure:'__proto__'},
    {procedure:null}, {kind:'appointment'}, {alarm:1}, {alarm:'0'}]){
    assert.equal(store.write({...plan,events:[old,{...visit,...extra}]},false),false);
  }
  assert.equal(sessionStorage.getItem(store.device+'.tab'),before);
  assert.equal(localStorage.map.size,0);
  const reload=app(localStorage,sessionStorage).store;
  assert.deepEqual(reload.view().plan.events,events);
  assert.equal(reload.dates().tasks.length+reload.dates().reminders.length,0);
  assert.equal(reload.write(reload.view().plan,true),true);
  assert.deepEqual(app(localStorage).store.view().plan.events,events);
  assert.equal(sessionStorage.map.size,0);
});

test('the history view can name every record and explain local storage in each language',()=>{
  const context=vm.createContext({});
  for (const file of ['locale','guide-copy','stay-copy']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'../../assets/js/preparation-'+file+'.js'),'utf8'),context);
  }
  const {store}=app();
  const supported=JSON.parse(fs.readFileSync(path.join(__dirname,'../../data/i18n/manifest.json'),'utf8')).supportedLocales;
  for(const lang of [...supported,'zh-TW']){
    const labels={...context.PrepCopy[lang],...context.PrepGuideCopy[lang]};
    const c=context.StayCopy[lang];
    for(const key of ['recordType','recordNote','visitRecord','scope']) assert.ok(c[key]?.trim(),lang+' '+key);
    for(const key of store.activities) if(key!=='visit') assert.ok(labels[key]?.trim(),lang+' '+key);
  }
});

test('validation after a storage conflict cannot unlock an unknown or newer plan',()=>{
  const {store,localStorage}=app();
  const original='{"schema":42}';
  localStorage.setItem(store.device,original);
  const {plan,problem}=store.view();
  assert.equal(problem,'conflict');
  assert.equal(store.write({...plan,extra:true},true),false);
  assert.equal(store.write({...plan,current:'D-2'},true),false);
  assert.equal(store.erase(),false);
  assert.equal(localStorage.getItem(store.device),original);
});

test('future events must be scheduled, while a clock change leaves older entries readable',()=>{
  const {store,localStorage}=app();
  const plan=store.view().plan;
  const id=store.uid(), date='9999-12-20', alarm=0;
  for(const event of [{id,date,alarm,kind:'activity',procedure:'visit'},{id,date,alarm,kind:'history',code:'F-6'}]) {
    assert.equal(store.write({...plan,events:[event]},true),false);
    assert.equal(localStorage.map.size,0);
  }
  assert.equal(store.write({...plan,events:[{id,date,alarm,kind:'appointment',code:''}]},true),true);
  const old={...plan,events:[{id,date,alarm,kind:'history',code:'D-2'}]};
  localStorage.setItem(store.device,JSON.stringify(old));
  const other=app(localStorage).store;
  assert.equal(other.view().plan.events[0].code,'D-2');
  assert.equal(other.write({...old,current:'D-4'},true),true);
  assert.equal(other.write({...old,events:[{...old.events[0],code:'D-4'}]},true),false);
});
