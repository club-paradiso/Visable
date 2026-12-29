// Align the reader's intact HWP rows to the same edition's physical PDF.
// These are chapter boundaries (inclusive), never answer pages. The visa PDF
// has overlapping D-1 / C-4 text layers, so their ranges overlap as well.
(() => {
  'use strict';
  const {compact,sideOf}=window.ArtemisManual;
  const {linesOf}=window.ArtemisSearch;
  const ranges={
    s:[14,18,21,24,25,26,27,29,32,35,56,83,103,106,109,116,131,144,167,175,186,196,201,206,213,325,327,337,342,366,427,432,483,507,523,527],
    v:[7,10,13,14,22,25,27,51,50,60,68,71,88,90,92,102,116,122,136,142,150,157,160,163,168,278,284,294,297,310,315,320,326,338,345,352]
  };
  const codes='A-1 A-2 A-3 B-1 B-2 C-1 C-3 C-4 D-1 D-2 D-3 D-4 D-5 D-6 D-7 D-8 D-9 D-10 E-1 E-2 E-3 E-4 E-5 E-6 E-7 E-8 E-9 E-10 F-1 F-2 F-3 F-5 F-6 G-1 H-1'.split(' ');
  const bounds=(side,code)=>{
    const i=codes.indexOf(code);
    if(i<0)throw Error('chapter');
    const first=ranges[side][i],end=ranges[side][i+1];
    if(side==='v' && code==='C-4')return [first,59];
    if(side==='v' && code==='D-1')return [first,51];
    return [first,end-1];
  };
  // Find ordered support across the whole chapter. A repeated short line
  // receives context from both neighbours, not the first match in the book.
  function align(p,chapter,pages){
    const side=sideOf(p),code=chapter.key;
    if(chapter.src!==side || (p.code!==code&&!p.code.startsWith(code+'-')))throw Error('scope');
    const [first,last]=bounds(side,code);
    const bodies=pages.slice(first-1,last).map(r=>compact(r.text));
    const grams=new Map(), width=6;
    for(const [j,body] of bodies.entries()){
      for(let i=0;i+width<=body.length;i++){
        const part=body.slice(i,i+width);
        if(!grams.has(part))grams.set(part,new Set());
        grams.get(part).add(j);
      }
    }
    let best=bodies.map(()=>0);
    const rows=[];
    for(const block of chapter.blocks){
      if(!block.h||block.t!=='sec')continue;
      for(const [i,text] of linesOf(block).entries()){
        const key=compact(text),hits=new Map();
        if(key.length>=width){
          for(let k=0;k+width<=key.length;k++){
            const token=key.slice(k,k+width);
            for(const page of grams.get(token)||[]){
              if(!hits.has(page))hits.set(page,[]);
              hits.get(page).push(k);
            }
          }
        }else if(key.length>=3){
          bodies.forEach((body,j)=>{if(body.includes(key))hits.set(j,[0]);});
        }
        // Dynamic programming with a prefix maximum enforces page order in O(rows * pages).
        const prev=[];
        let leader=0;
        best=best.map((score,j)=>{
          if(score>best[leader])leader=j;
          prev.push(leader);
          return best[leader]+Math.min(64,hits.get(j)?.length||0);
        });
        rows.push({block,i,text,key,hits,prev});
      }
    }
    let page=best.indexOf(Math.max(...best));
    const result=[];
    for(const row of rows.reverse()){
      const {block,key,text,i,hits,prev}=row;
      if(block.k===p.task){
        const proofs=[];
        for(const j of [page-1,page,page+1]){
          const pos=hits.get(j);
          if(!pos)continue;
          const anchors=[];
          for(const k of pos){
            if(anchors.length && k===anchors.at(-1)[1]-width+1&&bodies[j].includes(key.slice(anchors.at(-1)[0],k+width)))anchors.at(-1)[1]=k+width;
            else anchors.push([k,k+width]);
          }
          const spans=anchors.map(([a,b])=>key.slice(a,b)).filter(t=>bodies[j].includes(t));
          // A continuation must cover a new part of the row. Scattered
          // matches of a common suffix on the primary page (e.g. '사람은 제외')
          // must not mask a contiguous condition on the next page.
          if(j!==page){
            const primary=hits.get(page)||[];
            const boundary=j<page?0:key.length;
            const novel=anchors.some(([a,b])=>{
              const overlap=primary.filter(k=>k>=a&&k+width<=b).length;
              const nearEdge=Math.min(Math.abs(boundary-a),Math.abs(boundary-b))<=6;
              return b-a>=(nearEdge?9:16)&&b-a-width+1-overlap>=3;
            });
            if(!novel)continue;
          }
          if(spans.length)proofs.push({page:first+j,anchors:spans});
        }
        // In the reader a numbered footnote is inlined after its reference.
        // In the PDF it may be printed on a distant page of the same chapter.
        for(const note of text.matchAll(/\(주\s*:\s*(\d+)\)\s*([^\n]+)/g)){
          const key=compact(note[1]+note[2]);
          if(key.length<12)continue;
          const matches=bodies.flatMap((body,j)=>body.includes(key.slice(0,12))?[j]:[]);
          if(matches.length!==1)continue;
          const j=matches[0];
          let end=12;
          while(end<key.length&&bodies[j].includes(key.slice(0,end+1)))end++;
          const ref=proofs.find(x=>x.page===first+j);
          if(ref)ref.anchors.push(key.slice(0,end));
          else proofs.push({page:first+j,anchors:[key.slice(0,end)]});
        }
        result.push({i,text,proofs});
      }
      page=prev[page];
    }
    return result.reverse();
  }
  window.ArtemisAlignment={bounds,align};
})();
