/* Designer fixtures. Synthetic only, never used as a generation fallback. */
(() => {
  'use strict';
  if(location.hash!=='#states')return;
  const {create,claim}=window.ArtemisResponse;
  const {render,progress}=window.ArtemisRender;
  const main=document.querySelector('main');
  main.id='states';
  main.replaceChildren();
  function add(tag,text){
    const el=document.createElement(tag);
    el.textContent=text;
    main.append(el);
    return el;
  }
  add('h1','Artemis · 화면 상태 예시');
  add('p','모든 내용은 가상 예시입니다. 모델을 호출하지 않습니다.');
  const back=add('a','질문 화면으로 돌아가기');
  back.href='artemis.html';
  document.querySelector('.actions').hidden=true;
  for(const phase of ['searching','generating','verifying'])progress(add('article',''),phase);
  const sources=[{id:'S',locator:'가상 안내문 S',quote:'방문인은 평일에 본관에서 접수합니다. 휴관일은 제외합니다.'}];
  const part=text=>claim(text,['S']);
  const responses=['generated','summary','replay','fictional'].map(mode=>create('answer',mode,{
    sources,conclusion:part('본관에서 접수합니다.'),conditions:[part('방문인에게 적용됩니다.')],
    actions:[part('평일에 방문하세요.')],exceptions:[part('휴관일에는 접수하지 않습니다.')]
  }));
  responses.push(create('clarify','excerpt',{followUp:{question:'어느 절차인가요?',
    options:[{label:'체류기간 연장',value:'extend'},{label:'사증 신청',value:'consul'}]}}),
    create('excerpt','excerpt',{sources,conclusion:part(sources[0].quote)}),
    create('hold','excerpt',{reason:'empty',conclusion:claim('일치하는 원문이 없어요.')}),
    create('hold','generated',{reason:'source_conflict',conclusion:claim('자료가 서로 달라 담당 기관의 확인이 필요합니다.')}),
    create('error','generated',{reason:'disconnected',conclusion:claim('연결이 끊겼어요. 다시 연결한 뒤 시도해 주세요.')}));
  const names={generated:'실제 생성',summary:'기존 요약',replay:'기록 재생',fictional:'가상 예시',excerpt:'원문 안내'};
  for(const r of responses){
    const article=add('article','');
    const selection=document.createElement('output');
    render(article,r,{label:'예시 · '+names[r.mode]+' · '+r.status,choose:value=>{
      selection.textContent=r.followUp.options.find(o=>o.value===value).label+' 선택';
    }});
    article.append(selection);
    const details=document.createElement('details'),summary=document.createElement('summary');
    summary.textContent='응답 JSON';
    const pre=document.createElement('pre');
    pre.textContent=JSON.stringify(r,null,2);
    details.append(summary,pre);
    article.append(details);
  }
})();
