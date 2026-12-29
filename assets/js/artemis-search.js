/* Page candidates are for navigation only. Keep complete sections, including
 * row boundaries and notes. No top-k or page text enters the model. */
(() => {
  'use strict';
  const m=window.ArtemisManual, cat=window.ArtemisCatalog;
  function linesOf(block){
    return block.h.replace(/<\/(?:div|li|tr|p|h\d)>|<br\s*\/?>/gi,'\n')
      .replace(/<\/t[dh]>/gi,'  ').replace(/<[^>]*>/g,'').replace(/&nbsp;/g,' ')
      .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/&quot;/g,'"')
      .split('\n').map(x=>x.trim()).filter(Boolean);
  }
  // Coordinates refer to the unchanged extracted page, not a reconstructed
  // table. Keep the line context of each hit and the adjacent page identities.
  function passages(text,anchors){
    const points=[];
    let plain='';
    for(let i=0;i<text.length;i++){
      const normalized=m.compact(text[i]);
      for(let j=0;j<normalized.length;j++)points.push(i);
      plain+=normalized;
    }
    const ranges=[];
    for(const anchor of anchors){
      const key=m.compact(anchor),offset=plain.indexOf(key);
      if(!key||offset<0)continue;
      const start=text.lastIndexOf('\n',points[offset]-1)+1;
      const newline=text.indexOf('\n',points[offset+key.length-1]);
      const end=newline===-1?text.length:newline;
      if(!ranges.some(r=>r.start===start&&r.end===end))ranges.push({start,end,quote:text.slice(start,end)});
    }
    return ranges;
  }
  function source(row,p,section,anchors=[]){
    const ed=cat.editions[m.sideOf(p)];
    if(row.source_id!==ed.id||row.source_file!==ed.file||row.page<1||row.page>ed.pages)
      throw Error('identity');
    return {id:ed.id+'#'+row.page,documentId:ed.id,edition:ed.date,sha256:ed.sha256,
      locator:ed.title+' · '+ed.date,page:row.page,section,code:p.code,procedure:p.task,
      stage:p.stage||null,effectiveFrom:ed.effectiveFrom,review:'search_only',
      hasImages:row.has_images,anchors,ranges:passages(row.text,anchors),
      previous:row.page>1?row.page-1:null,next:row.page<ed.pages?row.page+1:null,
      url:ed.file+'#page='+row.page};
  }
  function checkRows(side,pages){
    const ed=cat.editions[side];
    if(pages.length!==ed.pages || pages.some((row,i)=>row.source_id!==ed.id ||
       row.page!==i+1 || row.source_file!==ed.file || row.domain!==(side==='s'?'stay':'visa_issuance')))
      throw Error('corpus mismatch');
    return pages;
  }
  // Some chapters interleave several statuses and procedures in one
  // block. Prefer the actual procedure and a list continued at a page
  // break. This only changes the order of independently linked pages.
  function procedureScore(p,row,body,hits,pages){
    if(p.code==='F-4'){
      const labelled=/재외동포f4/.test(body);
      if(p.task==='reg'){
        if(labelled && body.includes('국내거소신고절차'))return 32;
        if(/거소신고.{0,30}제출서류/.test(body))return 12;
      }
      if(p.task==='consul' && /사증발급.{0,25}공통제출서류/.test(body))return labelled?32:12;
      if(p.task==='extend'){
        if(labelled && /체류기간연장허가/.test(body))return 28;
        const prev=pages[row.page-2];
        if(hits.has(prev) && /^신청서.{0,40}입증서류/.test(body)){
          const tail=m.compact(prev.text);
          if(tail.includes('재외동포f4') && /체류기간연장.{0,12}제출서류.{0,16}$/.test(tail))return 26;
        }
      }
    }
    if(p.task==='consul' && p.code.split('-').length===3 &&
       row.status_codes_detected?.includes(p.code) && /사증발급.{0,80}제출서류/.test(body))return 12;
    return 0;
  }
  // Link distinctive spans, never inferred chapter offsets. Repeated spans
  // alone cannot resolve a page. Rank only pages linked to the selected block.
  function rank(p,block,pages){
    const lines=linesOf(block), spans=new Set();
    for(const line of lines){
      const key=m.compact(line);
      if(key.length>=12)spans.add(key.slice(0,22));
      for(let i=12;i+16<=key.length;i+=16)spans.add(key.slice(i,i+16));
    }
    if(!spans.size)return [];
    const pattern=new RegExp([...spans].join('|'),'g'), owners=new Map();
    for(const row of pages){
      for(const key of m.compact(row.text).match(pattern)||[]){
        if(!owners.has(key))owners.set(key,row);
        else if(owners.get(key)!==row)owners.set(key,null);
      }
    }
    const hits=new Map();
    for(const [key,row] of owners){
      if(!row)continue;
      if(!hits.has(row))hits.set(row,[]);
      hits.get(row).push(key);
    }
    return [...hits].map(([row,keys])=>{
      const body=m.compact(row.text);
      const score=Math.min(keys.length,10)+procedureScore(p,row,body,hits,pages)
        + (p.focus&&body.includes(p.focus)?25:0)
        + (p.docs&&/제출서류|첨부서류|구비서류|신청서/.test(body)?8:0)
        + (p.location&&/소재지|관할|신청장소/.test(body)?10:0)
        + (p.stage==='first'&&/최초|입국후/.test(body)?6:0)
        + (p.stage==='regular'&&/연장허가|일반연장/.test(body)?6:0)
        + (/예외|다만|제외|특례|면제/.test(body)?2:0);
      return {...source(row,p,block.l,keys),score};
    }).sort((a,b)=>b.score-a.score||a.page-b.page);
  }
  function search(p,chapter,pages){
    const side=m.sideOf(p),parent=p.code==='F-4'?'dongpo':p.code.split('-').slice(0,2).join('-');
    checkRows(side,pages);
    if(chapter.key!==parent||chapter.src!==side)throw Error('wrong chapter');
    const match=m.choose(chapter,p);
    if(!match)return null;
    const {block,anchor}=match,lines=linesOf(block);
    if(!lines.length)return null;
    const hit=m.snippet(lines,p),preview=hit<0?[]:lines.slice(hit,hit+9);
    const candidates=rank(p,block,pages);
    // Identical short negatives recur in adjacent visa chapters. Require a
    // second unique phrase from a neighbouring block on the very same page.
    if(!candidates.length && lines.length<=3){
      const index=chapter.blocks.indexOf(block);
      const adjacent=[chapter.blocks[index-1],chapter.blocks[index+1]].filter(b=>b?.h);
      const repeated=lines.map(m.compact).filter(k=>k.length>=10);
      const matches=pages.filter(r=>repeated.some(k=>m.compact(r.text).includes(k)));
      const keys=new Set(adjacent.flatMap(b=>rank(p,b,pages).map(s=>s.page)));
      const confirmed=matches.filter(row=>keys.has(row.page));
      if(confirmed.length===1)candidates.push(source(confirmed[0],p,block.l,repeated));
    }
    return {parent,lines,hit,preview,candidates,heading:block.l||chapter.title,title:chapter.title,
      edition:cat.editions[side],url:'manual.html#c-'+parent+'.'+side+'.'+anchor};
  }
  function fees(p,pages,chapter){
    checkRows('s',pages);
    if(chapter.src!=='s'||chapter.key!==p.code)throw Error('fee scope');
    const matches=m.pageSearch(pages,p.code+' 연장 수수료').filter(hit=>!hit.contextPage);
    const section=m.choose(chapter,p);
    const local=section?rank(p,section.block,pages).filter(s=>/수수료|면제|감면/.test(pages[s.page-1].text)):[];
    return [...matches.map(r=>source(pages[r.page-1],p,'common',[r.snippet])),...local];
  }
  window.ArtemisSearch={search,source,fees,checkRows,linesOf};
})();
