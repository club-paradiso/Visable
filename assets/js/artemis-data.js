/* No cross-request cache. Verify the entire edition on every new turn. */
(() => {
  'use strict';
  const catalog=window.ArtemisCatalog, offline=window.ArtemisArchive;
  const search=window.ArtemisSearch, verify=window.ArtemisVerify;
  const pdfs=new Map();
  // Only summaries that passed this reader may cross the optional model boundary.
  // Use weak keys so this does not retain earlier responses or raw questions.
  const verifiedSummaries=new WeakMap();
  function verifiedFor(intent,response){
    const stamp=verifiedSummaries.get(response);
    if(!stamp)return false;
    try{
      return stamp===JSON.stringify([intent,response]);
    }catch{return false;}
  }
  function localUrl(target){
    if(!offline || target.startsWith('https://'))return target;
    const [file,anchor]=target.split('#');
    if(pdfs.has(file))return pdfs.get(file)+'#'+anchor;
    return 'https://visable-mu.vercel.app/'+target;
  }
  async function read(path,expected) {
    const hash = expected || catalog.checks[path];
    if (!hash) throw Error('missing source');
    let bytes;
    if (offline) {
      const encoded = offline[path];
      if (!encoded) throw Error('missing chapter');
      const gz = Uint8Array.fromBase64 ? Uint8Array.fromBase64(encoded) : Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
      bytes = await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    } else {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), 10000);
      try {
        const res = await fetch(path,{cache:'no-store',mode:'same-origin',credentials:'same-origin',redirect:'error',signal:abort.signal});
        if (!res.ok) throw Error('source unavailable');
        bytes = await res.arrayBuffer();
      } finally { clearTimeout(timer); }
    }
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), x => x.toString(16).padStart(2,'0')).join('');
    if (digest !== hash) throw Error('edition changed');
    if(expected){
      if(offline&&!pdfs.has(path))pdfs.set(path,URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})));
      return;
    }
    return JSON.parse(new TextDecoder().decode(bytes));
  }
  async function corpus(side){
    const ed=catalog.editions[side];
    const [pages]=await Promise.all([read(ed.corpus),read(ed.file,ed.sha256)]);
    return search.checkRows(side,pages);
  }
  async function section(p,checking){
    const side=window.ArtemisManual.sideOf(p);
    const parent=p.code==='F-4'?'dongpo':p.code.split('-').slice(0,2).join('-');
    const path='data/manual-reader/chapters/'+side+'/'+parent+'.json';
    if(!catalog.checks[path])return null;
    await Promise.all(catalog.catalogs.map(readPath=>read(readPath)));
    // Overlap the independent reads only after validating all catalogs.
    const [chapter,pages,bank]=await Promise.all([
      read(path),corpus(side),read(p.fee?catalog.extensionFee.common:catalog.answers)
    ]);
    if(p.fee){
      const candidates=search.fees(p,pages,chapter);
      checking();
      const common=bank;
      return {sources:verify.fee(p,common,pages,candidates),title:common.title};
    }
    const result=search.search(p,chapter,pages);
    if(!result)return null;
    checking();
    const response=verify.manual(p,result,bank,pages,chapter);
    if(!response)return null;
    const answer=response.status==='answer'&&!response.path?bank[window.ArtemisManual.keyFor(p,bank)]:null;
    if(response.status==='answer' && response.mode==='summary')
      verifiedSummaries.set(response,JSON.stringify([p,response]));
    return {...result,response,answer,refs:[...new Set(response.sources.map(s=>s.page))]};
  }
  window.ArtemisData={read,corpus,section,localUrl,verifiedFor};
})();
