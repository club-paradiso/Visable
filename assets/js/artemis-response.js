/* Public contract. Only validated claims and application-owned locators cross this boundary. */
(() => {
  'use strict';
  const version='artemis.v1';
  const claim=(text,evidenceIds=[])=>({text,evidenceIds});
  function create(status,mode,fields={}){
    return {version,status,mode,conclusion:null,conditions:[],actions:[],exceptions:[],
      sources:[],followUp:null,reason:null,...fields};
  }
  function validate(r){
    if(r.version!==version||!['answer','clarify','excerpt','hold','error'].includes(r.status)
      ||!['generated','summary','excerpt','fictional','replay'].includes(r.mode))throw Error('contract');
    const ids=new Set(r.sources.map(s=>s.id));
    if(ids.size!==r.sources.length||r.sources.some(s=>!s.id||typeof s.locator!=='string'))throw Error('sources');
    if(r.status==='clarify' && (!r.followUp?.question||!Array.isArray(r.followUp.options)))throw Error('followUp');
    if(['hold','error'].includes(r.status)&&!r.reason)throw Error('reason');
    if(r.status==='answer'&&!r.conclusion)throw Error('conclusion');
    for(const c of [r.conclusion,...r.conditions,...r.actions,...r.exceptions].filter(Boolean)){
      if(c.items!==undefined&&(!Array.isArray(c.items)||r.mode!=='summary'||r.status!=='answer'||
        c.items.some(item=>typeof item!=='string'||!item.trim()||!c.text.includes(item))))throw Error('checklist');
      if(typeof c.text!=='string'||!c.text.trim()||!Array.isArray(c.evidenceIds)
        ||(r.status==='answer'&&!c.evidenceIds.length)||!c.evidenceIds.every(id=>ids.has(id)))throw Error('claim');
    }
    return r;
  }
  // The frozen notebook and replay contract has only answer and citations.
  function legacy(item,mode,sources){
    return validate(create('answer',mode,{conclusion:claim(item.answer,item.citations),sources}));
  }
  window.ArtemisResponse={version,claim,create,validate,legacy};
})();
