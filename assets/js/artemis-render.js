/* Shared by the static site, the state gallery and the local notebook. */
(() => {
  'use strict';
  function element(tag,text,cls){
    const n=document.createElement(tag);
    n.textContent=text||'';
    if(cls)n.className=cls;
    return n;
  }
  function checklist(items,t){
    const details=element('details','','checklist');
    const summary=element('summary');
    const count=element('span');
    count.setAttribute('aria-live','polite');
    summary.append(t('준비 항목 체크하기','Check items','Đánh dấu giấy tờ'),count);
    details.append(summary,element('div',t(
      '이 문장에 나온 항목만 표시해요. 체크한 내용은 저장되지 않아요.',
      'Only items in this statement are listed. Checks are not saved.',
      'Chỉ liệt kê các mục trong câu trên. Lựa chọn không được lưu.'),'sub'));
    const update=()=>{count.textContent=details.querySelectorAll('input:checked').length+' / '+items.length;};
    for(const text of items){
      const label=element('label');
      const box=element('input');
      box.type='checkbox';
      box.autocomplete='off';
      box.onchange=update;
      label.append(box,element('span',text));
      details.append(label);
    }
    update();
    return details;
  }
  function jobList(parts,paragraph,t){
    const details=element('details','','jobs');
    const search=element('input');
    search.type='search';
    search.autocomplete='off';
    search.maxLength=60;
    search.setAttribute('aria-label',t('직종명 또는 코드','Occupation or code','Nghề hoặc mã'));
    search.placeholder=t('직종명 또는 코드 검색 (예: 조리사, 441)','Search in Korean or by code (441)','Tìm bằng tiếng Hàn hoặc mã (441)');
    const status=element('div','','sub');
    status.setAttribute('role','status');
    details.append(element('summary',t('사전 허가 직종 목록 확인','Check occupations requiring permission','Xem nghề cần xin phép trước')),search,status);
    // Keep bracketed occupations and qualifications together under their citation.
    const groups=parts.map(part=>{
      const p=paragraph(part);
      p.firstChild.remove();
      const tags=part.text.replace(/^(?:사전 허가대상)?\s*-\s*/,'').split(/,\s*(?![^\[]*\])/u).map(s=>element('span',s));
      p.prepend(...tags);
      details.append(p);
      return {p,tags};
    });
    const normalize=s=>s.toLowerCase().replace(/\s/g,'');
    search.oninput=()=>{
      const term=normalize(search.value);
      for(const {p,tags} of groups){
        for(const tag of tags)tag.hidden=!normalize(tag.textContent).includes(term);
        p.hidden=tags.every(tag=>tag.hidden);
      }
      status.textContent=groups.every(({p})=>p.hidden)?t(
        '일치하는 직종이 없어요. 검색 결과만으로 신고 대상이라고 판단하지 마세요.',
        'No match. This does not establish eligibility to report after the change.',
        'Không tìm thấy. Chưa thể kết luận bạn được khai báo sau khi thay đổi.'):'';
    };
    return details;
  }
  let sequence=0;
  function render(target,response,{label,choose,reader,localUrl=target=>target,lang='ko',brief=false}={}){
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
    const t=(ko,en,vi)=>({ko,en,vi})[lang]||ko;
    function paragraphFor(part,cls){
      const paragraph=element('p',part.text,cls);
      const seen=new Set();
      for(const id of part.evidenceIds){
        const s=r.sources.find(source=>source.id===id);
        if(s.url&&seen.has(s.url))continue;
        if(s.url)seen.add(s.url);
        if(!s.url){
          if(showNotes){
            const a=element('a',id,'citation');
            a.href='#'+prefix+r.sources.indexOf(s);
            // Fragment navigation does not resolve IDs in the Waymaker shadow root.
            a.addEventListener('click',event=>{
              const quote=target.querySelector('#'+prefix+r.sources.indexOf(s));
              if(!quote)return;
              event.preventDefault();
              quote.focus({preventScroll:true});
              quote.scrollIntoView({block:'nearest'});
            });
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
      return paragraph;
    }
    function show(container,part,cls){
      container.append(paragraphFor(part,cls));
      if(part.items)container.append(checklist(part.items,t));
    }
    function section(parts,title,cls){
      if(!parts.length)return;
      let container=target;
      const fold=brief&&cls==='action'&&parts.length>1&&
        !parts.some(p=>/필수|생략|면제|제외|원칙|가감|대체|특례|예외|한정|해야|이내|미만|초과|전까지/.test(p.text));
      if(fold){
        container=element('details','','more-actions');
        container.append(element('summary',title+' ('+parts.length+')'));
        target.append(container);
      }else target.append(element('h3',title,'section-title'+(cls==='exception'?' caution':'')));
      for(const [i,part] of parts.entries()){
        if(!fold&&i===4&&parts.length>5&&Array.isArray(r.path)&&cls!=='condition'){
          container=element('details','','more-actions');
          const more=cls==='exception'?t('다른 주의사항','More cautions','Lưu ý khác'):t('나머지 준비 항목과 절차','More steps and items','Các bước và giấy tờ khác');
          container.append(element('summary',more+' ('+(parts.length-i)+')'));
          target.append(container);
        }
        show(container,part,cls);
      }
    }
    if(r.conclusion)show(target,r.conclusion,r.conclusion.text.length<96?'conclusion':'');
    if(r.followUp)target.append(element('p',r.followUp.question,'follow-up'));
    if(r.status==='clarify'&&r.field==='permission'&&r.conditions.length){
      target.append(jobList(r.conditions,paragraphFor,t));
    }else section(r.conditions,t('적용 조건','Conditions','Điều kiện'),'condition');
    section(r.actions,r.mode==='generated'?t('함께 확인한 내용','Additional findings','Thông tin bổ sung'):t('준비 항목과 절차','What to prepare and do','Giấy tờ và thủ tục'),'action');
    section(r.exceptions,t('예외와 주의사항','Exceptions and cautions','Ngoại lệ và lưu ý'),'exception');
    if(r.followUp){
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
