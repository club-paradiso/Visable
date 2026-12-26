/* Public, hash-pinned summaries only. Never apply this checker to model prose. */
(() => {
  'use strict';
  const m=window.ArtemisManual, cat=window.ArtemisCatalog, search=window.ArtemisSearch;
  const {create,claim,validate}=window.ArtemisResponse;
  const law={id:'rule_72_6',locator:'출입국관리법 시행규칙 제72조제6호',
    url:'https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1031815779'};
  function fee(p,common,pages,candidates){
    const f=cat.extensionFee;
    if(!p.fee||p.code!=='F-6'||p.task!=='extend'||common.key!=='common'||common.src!=='s'
      ||f.id!=='extension_f6'||f.file!==cat.editions.s.file||!candidates.some(r=>r.page===f.page))
      throw Error('fee scope');
    const row=pages[f.page-1], table=row.text.replace(/\s/g,'');
    // The amount comes from the reviewed regulation. The flattened table
    // may veto it, but can never supply a new amount.
    const matches=[...table.matchAll(/체류기간연장허가6만원.{0,50}결혼이민\(F-6\)(\d+)만원/g)];
    if(matches.length!==1||Number(matches[0][1])*10000!==f.amount)throw Error('fee mismatch');
    return [search.source(row,p,common.title,[matches[0][0]]),law];
  }
  // Only for the deterministic reader. Bind each claim to the selected leaf,
  // its full reader row and physical pages, then replay the allowed rewrite
  // from that leaf. A plausible sentence with a real but swapped ID must fail.
  function procedure(p,result,response,pages,chapter,plan){
    validate(response);
    const coach=window.ArtemisCounsel;
    const data=plan||coach.plan(p,chapter,result,pages);
    const {group}=coach.locate(data.tree,response.path);
    const questions={permission:[[1,3]],remaining:[[1,2],[3,4]]};
    const ranges=group.items?(questions[group.field]||[]):group.ranges;
    if(response.mode!=='summary'||response.status!==(group.items?'clarify':'answer'))throw Error('procedure');
    for(const s of response.sources){
      const row=data.rows[s.line];
      if(!row||!ranges.some(([a,b])=>a<=s.line&&s.line<b)||row.text!==s.quote||/~~|<삭제>/.test(s.quote)||s.quote!==result.lines[s.line])
        throw Error('wrong clause');
      const proof=row.proofs.find(x=>x.page===s.page);
      if(!proof||!proof.anchors.length||!proof.anchors.every(a=>m.compact(pages[s.page-1].text).includes(a)))
        throw Error('wrong page');
      const original=search.source(pages[s.page-1],p,result.heading,proof.anchors);
      if(s.id!==original.id+'@'+p.code+'.'+p.task+'.'+s.line||s.sha256!==original.sha256||
        s.url!==original.url||s.documentId!==original.documentId||s.review!=='search_only')throw Error('identity');
    }
    for(const part of [response.conclusion,...response.conditions,...response.actions,...response.exceptions].filter(Boolean)){
      if(!part.evidenceIds.length||/\d[\d,]*\s*만?원|허가가 보장|지시를 무시|ignore previous/i.test(part.text))
        throw Error('unsupported claim');
    }
    const expected=coach.consult(p,chapter,result,pages,data);
    if(JSON.stringify(response)!==JSON.stringify(expected))throw Error('changed guidance');
    return response;
  }
  function manual(p,result,bank,pages,chapter){
    if(!result)return null;
    const item=m.answer(p,bank,pages);
    if(p.location&&item&&!m.locationSupported(p.code,p.task))return null;
    if(!item){
      if(chapter&&!p.rawSection&&window.ArtemisCounsel){
        const coach=window.ArtemisCounsel;
        const data=coach.plan(p,chapter,result,pages);
        const advice=coach.consult(p,chapter,result,pages,data);
        if(advice)return procedure(p,result,advice,pages,chapter,data);
        if(p.path||p.focus||p.needs)return null;
      }
      if(p.code!==result.parent || p.code==='common' || p.location || p.focus&&result.hit<0)return null;
      // An excerpt is only a pointer. Never promote table numbers to claims.
      const exact=new Set(m.locate(result.preview,pages));
      const sources=result.candidates.filter(s=>exact.has(s.page));
      return validate(create('excerpt','excerpt',{sources}));
    }
    const sources=item.refs.map(r=>search.source(pages[r.page-1],p,result.heading,r.anchors));
    const mapping=cat.claimLinks[item.key];
    const sentences=item.text.split(/(?<=\.)\s+/);
    if(sources.length>1 && mapping?.length!==sentences.length)throw Error('claim mapping');
    const response=create('answer','summary',{sources});
    // Attach citations before bringing the requested detail to the front.
    const claims=sentences.map((text,i)=>claim(text,(mapping?.[i]||[0]).map(j=>sources[j].id)));
    response.conclusion=claims.splice(m.requestedClaim(p,claims),1)[0];
    claims.forEach(part=>{
      const {text}=part;
      // An omission and the exclusions that qualify it must stay together
      // even when the quick view folds the document examples.
      if(/예외|특례|제외|제한|다만|별도|달라|다릅니다|생략/.test(text))response.exceptions.push(part);
      else if(/경우|라면|있다면|때는|하면|한하며|한합니다/.test(text))response.conditions.push(part);
      else response.actions.push(part);
    });
    return validate(response);
  }
  window.ArtemisVerify={manual,fee,procedure};
})();
