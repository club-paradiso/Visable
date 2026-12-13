// @ts-check
/* The personal calendar complements preparation v1. Never migrate a task,
   autofill a status from a search, or copy a reminder memo into the profile. */
/** @typedef {{id:string,kind:'appointment'|'prepare'|'history',date:string,code:string,alarm:number}} StayEvent */
/** @typedef {{schema:1,id:string,current:string,target:string,expiry:string,alarm:number,events:StayEvent[]}} StayPlan */
var VisableStayStore = (() => {
  'use strict';
  const device='visable.my-stay.v1', tab=device+'.tab';
  const offsets=Object.freeze([0,1,3,7,14,30,60,90]);
  const validCode=VisablePrep.code, validDate=validCalendarDay;
  const uid=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
  /** @param {unknown} x */
  const ident=x=>typeof x==='string' && /^[a-f0-9]{24}$/.test(x);
  /** @param {unknown} x @returns {x is StayEvent} */
  function event(x) {
    return prepObject(x) && Object.keys(x).length===5 && ident(x.id)
      && typeof x.date==='string' && validDate(x.date)
      && typeof x.alarm==='number' && offsets.includes(x.alarm)
      && (x.kind==='history' ? !!x.code && validCode(x.code) && !x.alarm :
        (x.kind==='appointment'||x.kind==='prepare') && x.code==='');
  }
  /** @param {unknown} x @returns {x is StayPlan} */
  function valid(x) {
    if (!prepObject(x) || Object.keys(x).length!==7 || x.schema!==1 || !ident(x.id)
      || !(x.current==='unknown'||validCode(x.current)) || !validCode(x.target)
      || typeof x.expiry!=='string' || (x.expiry!=='' && !validDate(x.expiry))
      || typeof x.alarm!=='number'||!offsets.includes(x.alarm)
      || !Array.isArray(x.events) || x.events.length>120 || !x.events.every(event)) return false;
    return new Set(x.events.map(e=>e.id)).size===x.events.length;
  }
  /** @returns {StayPlan} */
  const empty=()=>({schema:1,id:uid(),current:'',target:'',expiry:'',alarm:7,events:[]});
  /** @param {StayPlan} plan */
  const populated=plan=>!!(plan.current||plan.target||plan.expiry||plan.events.length);
  /** @type {StayPlan} */
  let plan=empty();
  let persistent=false, loaded=false, problem='', base='', sessionBase='';
  /** Read only at first use. Unknown versions and malformed data are preserved. */
  function init() {
    if (loaded) return;
    loaded=true;
    try { base=localStorage.getItem(device)||''; }
    catch { problem='device'; }
    try {
      sessionBase=sessionStorage.getItem(tab)||'';
      const raw=sessionBase||base;
      if (!raw) return;
      const data=JSON.parse(raw);
      if (!valid(data)) throw Error('shape');
      plan=data;
      persistent=!sessionBase;
      if (base && sessionBase) problem='conflict';
    } catch { problem='conflict'; }
  }
  function view() {
    init();
    return {plan:copyPreparation(plan),persistent,problem,populated:populated(plan)};
  }
  /** Commit only after validating the entire snapshot. On a change of
   * storage, write the destination first and roll back on removal failure.
   * @param {StayPlan} next @param {boolean} keep */
  function write(next,keep) {
    init();
    if (!valid(next)) {problem='invalid';return false;}
    if (problem==='conflict') return false;
    const raw=populated(next)?JSON.stringify(next):'';
    try {
      if ((sessionStorage.getItem(tab)||'')!==sessionBase ||
          ((keep||persistent) && (localStorage.getItem(device)||'')!==base)) {
        problem='conflict';return false;
      }
      const dest=keep?localStorage:sessionStorage,key=keep?device:tab;
      const original=keep?base:sessionBase;
      if (raw) dest.setItem(key,raw); else dest.removeItem(key);
      if (persistent!==keep) {
        try {
          if (persistent) localStorage.removeItem(device);
          else if (sessionBase) sessionStorage.removeItem(tab);
        } catch {
          if (original) dest.setItem(key,original);else dest.removeItem(key);
          throw Error('move');
        }
      }
      if (persistent||keep) base=keep?raw:'';
      sessionBase=keep?'':raw;
    } catch {problem='storage';return false;}
    plan=copyPreparation(next);
    persistent=!!raw&&keep;
    problem='';
    return true;
  }
  /** Explicit local clear only. Refuse to delete another tab's changes. */
  function erase() {
    init();
    return write(empty(),false);
  }
  function dates() {
    const tasks=VisablePrep.calendarTasks();
    /** @type {{type:string,date:string}[]} */
    let reminders=[];
    try {
      const items=JSON.parse(localStorage.getItem('paradisoReminders')||'[]');
      if (Array.isArray(items)) reminders=items.filter(x=>x && ['visa','arc','appointment'].includes(x.type)
        && typeof x.date==='string' && validDate(x.date)).map(x=>({type:x.type,date:x.date}));
    } catch { /* separate legacy tool may be unavailable */ }
    return {tasks,reminders};
  }
  return Object.freeze({view,write,erase,uid,dates,valid,offsets,device});
})();
