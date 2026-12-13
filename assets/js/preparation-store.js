// @ts-check
/** @typedef {'extension'|'registration'|'address'} PrepProcedure */
/** @typedef {{revision:string,checked:boolean,applies:'yes'|'no'|'unknown'}} ChecklistState */
/** @typedef {{id:string, revision:string, kind:'required'|'recommended'|'conditional', label:string, condition:string, sourceId:string}} PrepRequirement */
/** @typedef {{id:string,title:string,version:string,location:string,href:string,issued?:string,effective?:string,checked?:string}} PrepEvidenceRef */
/** @typedef {'card_reissue'|'status_change'|'naturalization'} PrepGuide */
/** @typedef {PrepProcedure|PrepGuide} PrepWork */
/** @typedef {{id:string,procedure:PrepWork,current:string,target:string,stage:'active'|'archived'|'completed',confirmed:boolean,version:string,items:Record<string,ChecklistState>,date:string,kind:'visa'|'appointment'|'prepare'}} PrepTask */
/** @typedef {{task:PrepTask,persistent:boolean}} PrepRecord */
/** @param {unknown} x @returns {x is Record<string,unknown>} */
function prepObject(x) {return !!x && typeof x==='object' && !Array.isArray(x);}
// Both workspaces contain validated JSON records only. Older WebKit may
// lack structuredClone. Never give a renderer the mutable stored object.
/** @template T @param {T} x @returns {T} */
function copyPreparation(x) {
  if (x===undefined) return x;
  return typeof structuredClone==='function'?structuredClone(x):JSON.parse(JSON.stringify(x));
}
var VisablePrep = (() => {
  const disk='visable.preparation.v1', tab=disk+'.tab';
  // Derived from the coverage manifest. Exclude non-status programme/group keys.
  const codes = 'A-1 A-2 A-3 B-1 B-2 C-1 C-3 C-4 D-1 D-2 D-3 D-4 D-5 D-6 D-7 D-8 D-9 D-10 E-1 E-2 E-3 E-4 E-5 E-6 E-7 E-8 E-9 E-10 F-1 F-2 F-3 F-5 F-6 G-1 H-1 F-4 H-2 A-3-99 B-1-1 B-1-2 B-2-1 B-2-2 C-3-1 C-3-2 C-3-3 C-3-4 C-3-5 C-3-6 C-3-7 C-3-8 C-3-9 C-3-10 C-3-11 C-3-91 C-4-1 C-4-2 C-4-3 C-4-4 C-4-5 D-1-00 D-10-1 D-10-2 D-10-3 D-10-T D-2-1 D-2-2 D-2-3 D-2-4 D-2-5 D-2-6 D-2-7 D-2-8 D-3-1 D-3-11 D-3-12 D-3-13 D-4-1 D-4-2 D-4-3 D-4-5 D-4-6 D-4-7 D-4-2K D-7-1 D-7-2 D-7-91 D-7-92 D-8-1 D-8-2 D-8-3 D-8-4 D-8-4S D-8-91 D-9-1 D-9-2 D-9-3 D-9-4 D-9-5 E-10-1 E-10-2 E-10-3 E-2-1 E-2-2 E-2-91 E-6-1 E-6-2 E-6-3 E-7-1 E-7-2 E-7-3 E-7-4 E-7-M E-7-S E-7-T E-7-Y E-7-4R E-7-91 E-7-S1 E-7-S2 E-7-91FTA E-8-1 E-8-2 E-8-3 E-8-4 E-8-5 E-8-6 E-8-7 E-8-8 E-8-99 E-9-1 E-9-2 E-9-3 E-9-4 E-9-5 E-9-9 E-9-R E-9-10 E-9-JS F-1-1 F-1-3 F-1-4 F-1-5 F-1-6 F-1-9 F-1-D F-1-11 F-1-12 F-1-13 F-1-15 F-1-16 F-1-21 F-1-22 F-1-23 F-1-24 F-1-28 F-1-51 F-1-52 F-1-72 F-2-1 F-2-2 F-2-3 F-2-4 F-2-5 F-2-6 F-2-7 F-2-8 F-2-R F-2-T F-2-10 F-2-12 F-2-13 F-2-16 F-2-71 F-2-7S F-2-81 F-2-99 F-2-T1 F-3-1 F-3-2 F-3-3 F-3-10 F-3-17 F-3-18 F-3-19 F-3-1R F-3-20 F-3-2R F-3-3R F-4-R F-4-11 F-4-12 F-4-13 F-4-14 F-4-15 F-4-16 F-4-17 F-4-18 F-4-19 F-4-20 F-4-21 F-4-25 F-4-30 F-4-41 F-4-42 F-5-1 F-5-2 F-5-3 F-5-4 F-5-5 F-5-6 F-5-7 F-5-8 F-5-9 F-5-T F-5-10 F-5-11 F-5-12 F-5-13 F-5-14 F-5-15 F-5-16 F-5-17 F-5-18 F-5-19 F-5-20 F-5-21 F-5-22 F-5-23 F-5-24 F-5-25 F-5-26 F-5-27 F-5-28 F-5-29 F-5-6R F-5-S1 F-5-S2 F-5-T1 F-6-1 F-6-2 F-6-3 G-1-1 G-1-2 G-1-3 G-1-4 G-1-5 G-1-6 G-1-7 G-1-8 G-1-9 G-1-10 G-1-11 G-1-12 G-1-13 G-1-14 G-1-19 G-1-99 H-2-7'.split(' ');
  /** @param {unknown} s @returns {s is PrepProcedure} */
  function standard(s){return s==='extension'||s==='registration'||s==='address';}
  /** @param {unknown} s @returns {s is PrepGuide} */
  function guide(s){return s==='card_reissue'||s==='status_change'||s==='naturalization';}
  /** @param {unknown} s @returns {s is PrepWork} */
  function procedure(s){return standard(s)||guide(s);}
  /** @param {unknown} s @returns {s is string} */
  function code(s){return typeof s==='string' && (!s || codes.includes(s));}
  /** @param {unknown} v @returns {v is ChecklistState} */
  function check(v){
    return prepObject(v) && Object.keys(v).length===3 && typeof v.checked==='boolean'
      && typeof v.revision==='string' && /^[a-f0-9]{12}$/.test(v.revision)
      && (v.applies==='yes'||v.applies==='no'||v.applies==='unknown');
  }
  /** @param {unknown} x @returns {x is PrepTask} */
  function valid(x){
    if (!prepObject(x) || Object.keys(x).length!==10 || typeof x.id!=='string'|| !/^[0-9a-f]{24}$/.test(x.id)
      || !procedure(x.procedure)|| !code(x.current)|| !code(x.target)
      || ((x.procedure==='naturalization'||x.procedure==='card_reissue') && (x.current||x.target))
      || (x.stage!=='active'&&x.stage!=='completed'&&x.stage!=='archived')
      || typeof x.confirmed!=='boolean'||typeof x.version!=='string'|| !/^[\d. /-]{0,40}$/.test(x.version)
      || (x.kind!=='visa'&&x.kind!=='appointment'&&x.kind!=='prepare')
      || typeof x.date!=='string'|| (x.date && !validDay(x.date)))return false;
    return prepObject(x.items) && Object.keys(x.items).length<=100 &&
      Object.entries(x.items).every(([id,v])=>/^[a-z][a-z0-9_.-]{1,79}$/i.test(id)&&check(v));
  }
  /** @param {string} iso */
  function validDay(iso) {
    const d=new Date(iso+'T00:00:00Z');
    return /^\d{4}-\d{2}-\d{2}$/.test(iso)&&iso>='0001-01-01'&&iso<='9999-12-30'&&Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===iso;
  }
  /** @type {Map<string, PrepRecord>} */
  const records=new Map();
  // Explicit "I don't know" is tab-only, even for saved tasks. Keep the
  // persisted v1 record readable by older clients and never place a sentinel
  // in the code field (other screens rely on it being a real code or blank).
  /** @type {Set<string>} */
  const unknown = new Set();
  /** @param {string} current @param {string} [id] */
  function statusKind(current, id=''){
    return current ? (current.split('-').length>2?'exact':'parent') : unknown.has(id)?'unknown':'unset';
  }
  let active='',error='',base='',tabBase='',loaded=false;
  /** @param {boolean} permanent */
  function read(permanent){
    try {
      const raw=permanent?localStorage.getItem(disk):sessionStorage.getItem(tab);
      if(permanent)base=raw||'';else tabBase=raw||'';
      if(!raw)return;
      /** @type {unknown} */
      const obj=JSON.parse(raw);
      // Original v1 readers require every item in tasks to have one of
      // three procedures. Keep later guides in an optional sibling array.
      if(!prepObject(obj)||obj.schema!==1||!Array.isArray(obj.tasks)
        ||!obj.tasks.every(t=>valid(t)&&standard(t.procedure)))throw Error();
      const guides=obj.guides===undefined?[]:obj.guides;
      if(!Array.isArray(guides)||!guides.every(t=>valid(t)&&guide(t.procedure)))throw Error();
      const all=obj.tasks.concat(guides);
      if(new Set(all.map(t=>t.id)).size!==all.length)throw Error();
      for(const task of all) if(!records.has(task.id))records.set(task.id,{task,persistent:permanent});
      if(!permanent){
        if(typeof obj.active==='string')active=obj.active;
        if(Array.isArray(obj.unknown))for(const id of obj.unknown){
          if(typeof id==='string'&&records.get(id)?.task.current==='')unknown.add(id);
        }
      }
    } catch { error=permanent?'storage':'session'; if(permanent)base='invalid';else tabBase='invalid'; }
  }
  function init(){
    if(!loaded){loaded=true;read(true);read(false);}
    if(!records.has(active))active=Array.from(records.values()).find(r=>r.task.stage==='active')?.task.id||records.keys().next().value||'';
  }
  function summary(){
    init();
    return Array.from(records.values(),({task:{id,procedure,current,target,stage}})=>({id,procedure,current,target,stage}))
      .sort((a,b)=>Number(b.id===active)-Number(a.id===active));
  }
  // Read a fresh projection for the dashboard without changing active task
  // or exposing document checks to the other service entry points.
  function calendarTasks(){
    init();
    return Array.from(records.values(),({task:{id,procedure,date,kind,stage,current}})=>({
      id,procedure,date,kind,stage,...(kind==='visa'&&/^F-5(?:-|$)/.test(current)?{cardDate:true}:{})
    }));
  }
  /** @param {boolean} permanent @param {string} raw */
  function write(permanent,raw){
    try {
      const area=permanent?localStorage:sessionStorage;
      const key=permanent?disk:tab;
      const expected=permanent?base:tabBase;
      if(expected==='invalid' || (area.getItem(key)||'')!==expected){
        error=permanent?'conflict':'session';return false;
      }
      if(raw!==expected){
        if(raw)area.setItem(key,raw);else area.removeItem(key);
      }
      if(permanent)base=raw;else tabBase=raw;
      return true;
    }catch{error=permanent?'storage':'session';return false;}
  }
  /** @param {boolean} permanent */
  function persist(permanent){
    const tasks=Array.from(records.values()).filter(r=>r.persistent===permanent).map(r=>r.task);
    if(!tasks.every(valid)){error='invalid';return false;}
    const selection=permanent?{}:{active,unknown:[...unknown]};
    const guides=tasks.filter(t=>guide(t.procedure));
    const group=guides.length?{tasks:tasks.filter(t=>standard(t.procedure)),guides}:{tasks};
    const raw=tasks.length||(!permanent&&active)?JSON.stringify({schema:1,...group,...selection}):'';
    return write(permanent,raw);
  }
  function saveTab(){
    if(!persist(false))return false;
    if(error==='session')error='';
    return true;
  }
  // A move must not discard the old copy until the new destination accepted
  // it. If removing the old copy fails, undo only our own new snapshot.
  /** @param {boolean} keep */
  function move(keep){
    const before=keep?base:tabBase;
    if(!persist(keep))return false;
    if(persist(!keep)){error='';return true;}
    write(keep,before);
    return false;
  }
  /** @param {PrepTask} task @param {boolean} [persistent] @param {boolean} [unsure] */
  function put(task,persistent,unsure){
    init();
    if(!valid(task)){error='invalid';return false;}
    const previous=records.get(task.id),wasActive=active,wasUnsure=unknown.has(task.id);
    const keep=persistent??previous?.persistent??false;
    if(task.current||unsure===false)unknown.delete(task.id);
    else if(unsure===true)unknown.add(task.id);
    records.set(task.id,{task:copyPreparation(task),persistent:keep});
    active=task.id;
    if(previous&&previous.persistent!==keep){
      if(move(keep))return true;
    }else if(!keep||persist(true)){
      // A tab-only task can still be used in memory when storage is
      // unavailable. The session error remains visible until a write works.
      if(keep)error='';
      saveTab();
      return true;
    }
    active=wasActive;
    if(previous)records.set(task.id,previous);else records.delete(task.id);
    if(wasUnsure)unknown.add(task.id);else unknown.delete(task.id);
    return false;
  }
  /** @param {PrepWork} procedure @param {string} current @param {string} target @param {boolean} [unsure] */
  function add(procedure,current='',target='',unsure=false){
    const id=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
    return put({id,procedure,current,target,stage:'active',confirmed:false,version:'',items:{},date:'',kind:'prepare'},false,unsure);
  }
  /** @param {string} id */
  function select(id){init();if(records.has(id)){active=id;saveTab();}}
  function get(){init();return copyPreparation(records.get(active));}
  function remove(){
    init();
    const current=records.get(active),id=active,wasUnsure=unknown.has(id);
    if(!current)return false;
    records.delete(id);unknown.delete(id);init();
    if(current.persistent?persist(true):saveTab()){
      if(current.persistent){error='';saveTab();}
      return true;
    }
    records.set(id,current);
    if(wasUnsure)unknown.add(id);
    active=id;
    return false;
  }
  function erase(){
    init();
    const before=tabBase;
    if(!write(false,''))return false;
    if(!write(true,'')){write(false,before);return false;}
    records.clear();unknown.clear();active='';error='';return true;
  }
  /** @param {PrepTask} task @param {PrepRequirement[]} requirements */
  function review(task,requirements){
    return requirements.map(r=>{
      const prev=task.items[r.id];
      const changed=!!task.version&&(!prev||prev.revision!==r.revision);
      const state=prev&&!changed?prev:{checked:false,revision:r.revision,applies:r.kind==='conditional'?'unknown':'yes'};
      return {r,state,changed};
    });
  }
  /** Build progress from today's evidence without selecting the task or
   * rewriting any saved checks. Withdrawn items and an edition change
   * also require review, even if every remaining revision still matches.
   * @param {string} id @param {{version:string,requirements:PrepRequirement[]}} info */
  function assess(id,info){
    init();
    const task=records.get(id)?.task;
    if(!task)return null;
    const rows=review(task,info.requirements);
    const changes=rows.filter(row=>row.changed);
    const stale=task.confirmed&&(task.version!==info.version||!!changes.length||
      Object.keys(task.items).some(key=>!rows.some(row=>row.r.id===key)));
    const applicable=rows.filter(row=>row.state.applies==='yes');
    return {rows,changes,stale,canEdit:task.confirmed&&!stale,
      pending:rows.filter(row=>row.state.applies==='unknown').length,
      count:applicable.length,done:applicable.filter(row=>row.state.checked).length};
  }
  function reload(){if(error==="session")return;records.clear();unknown.clear();active="";loaded=false;error="";init();}
  return Object.freeze({reload,assess,calendarTasks,codes:Object.freeze(codes),procedure,guide,code,statusKind,summary,add,get,select,put,remove,erase,review,error:()=>error});
})();
