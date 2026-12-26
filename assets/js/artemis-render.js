/* Shared by the static site, the state gallery and the local notebook. */
(() => {
  'use strict';
  function element(tag,text,cls){
    const n=document.createElement(tag);
    n.textContent=text||'';
    if(cls)n.className=cls;
    return n;
  }
  let sequence=0;
  function render(target,response,{label,choose,reader,localUrl=target=>target,lang='ko'}={}){
    const r=window.ArtemisResponse.validate(response);
    const prefix='artemis-'+(++sequence)+'-';
    const showNotes=['generated','replay','fictional'].includes(r.mode);
    target.className='reply '+({answer:'found',excerpt:'found',clarify:'ask'}[r.status]||'hold');
    target.dataset.mode=r.mode;
    target.dataset.status=r.status;
    const meta=element('div',label||r.mode,'meta');
    target.replaceChildren(meta);
    if(r.scope)target.append(element('strong',r.scope,'scope'));
    if(reader)meta.append(reader);
    const long=Array.isArray(r.path)&&r.actions.length>5;
    const extra=long?element('details','','more-actions'):null;
    if(long)extra.append(element('summary',({ko:'나머지 준비 항목과 절차',en:'More details in Korean',vi:'Chi tiết bằng tiếng Hàn'})[lang]));
    for(const part of [r.conclusion,...r.conditions,...r.actions,...r.exceptions].filter(Boolean)){
      const paragraph=element('p',part.text);
      const seen=new Set();
      for(const id of part.evidenceIds){
        const s=r.sources.find(source=>source.id===id);
        if(s.url&&seen.has(s.url))continue;
        if(s.url)seen.add(s.url);
        if(!s.url){
          if(showNotes){
            const a=element('a',id,'citation');
            a.href='#'+prefix+r.sources.indexOf(s);
            paragraph.append(' ',a);
          }
          continue;
        }
        const law=s.id==='rule_72_6';
        if(!(law && s.url==='https://www.law.go.kr/LSW/lsLinkCommonInfo.do?lsJoLnkSeq=1031815779')
           && !/^docs\/source-manuals\/[0-9-]+\/[a-z0-9_]+\.pdf#page=[1-9]\d*$/.test(s.url))
          throw Error('locator');
        const a=element('a',law?'§72(6)':(lang==='ko'?s.page+'쪽':(lang==='vi'?'tr. ':'p. ')+s.page),'citation');
        a.href=localUrl(s.url);
        a.rel='noopener noreferrer';
        a.target='_blank';
        a.setAttribute('aria-label',s.locator+' · '+a.textContent+' ↗');
        paragraph.append(' ',a);
      }
      if(long&&r.actions.indexOf(part)>=4){
        if(!extra.parentNode)target.append(extra);
        extra.append(paragraph);
      }else target.append(paragraph);
    }
    if(r.followUp){
      target.append(element('p',r.followUp.question));
      const row=element('div','','choices');
      for(const option of r.followUp.options){
        const b=element('button',option.label);
        b.type='button';
        b.onclick=()=>choose(option.value);
        row.append(b);
      }
      target.append(row);
    }
    if(showNotes&&r.sources.length){
      const box=element('section','','source');
      box.append(element('strong',r.sources.map(s=>s.id).join(' + ')));
      for(const [i,s] of r.sources.entries()){
        const quote=element('blockquote',s.locator+(s.quote?' · '+s.quote:''));
        quote.id=prefix+i;
        quote.tabIndex=-1;
        box.append(quote);
      }
      target.append(box);
    }
  }
  function progress(target,phase,lang='ko'){
    const copy={
      searching:['매뉴얼 검색 중…','Searching manuals…','Đang tìm sổ tay…'],
      generating:['답변 생성 중…','Generating…','Đang tạo câu trả lời…'],
      verifying:['근거 검증 중…','Verifying evidence…','Đang kiểm tra căn cứ…']
    };
    target.dataset.phase=phase;
    target.replaceChildren(element('div',copy[phase][['ko','en','vi'].indexOf(lang)],'meta'));
  }
  window.ArtemisRender={render,progress};
})();
