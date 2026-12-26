/* The selector chooses a workflow, not a claim about a deployed checkpoint.
 * Local turns never enter the network chat history, including on failure. */
(() => {
  'use strict';
  const byId=id=>document.getElementById(id);
  const input=byId('aiQ');
  const copy={
    ko:{
      title:'비자·체류, 무엇을 준비할까요?',
      quick:'기초 안내 · 매뉴얼로 확인해요. 질문은 전송하지 않아요.',
      deep:'추론형 · 조건과 예외를 비교해요. 기존 정밀 답변 서버를 사용합니다.',
      placeholder:'예) F-6 체류기간 연장 수수료가 얼마예요?',
      tools:'원문 검색 · 시연',local:'기기에서 확인',fresh:'새 질문을 입력해 주세요. 이전 질문은 전달되지 않았어요.',
      error:'빠른 답변을 불러오지 못했어요. 질문은 전송되지 않았습니다.',
      examples:[['D-2 연장 서류','D-2 연장 준비물'],['E-7 이직','E-7인데 직장을 옮기고 싶어요'],['F-6 연장 수수료','F-6 연장 수수료'],['D-10 연장','D-10 연장할 때 뭐 내요?']]
    },
    en:{
      title:'What do I need for my visa or stay?',
      quick:'Basics from Korean manuals. Your question stays on this device.',
      deep:'Reasoning · Compare conditions and exceptions using the existing Thorough service.',
      placeholder:'How much is the F-6 extension fee?',tools:'Manuals & demo',local:'On device',
      fresh:'Enter a new question. Your previous question was not transferred.',
      error:'Quick answers are unavailable. Your question was not sent.',
      examples:[['D-2 documents','D-2 extension documents'],['E-7 workplace','E-7 workplace change'],['F-6 fee','F-6 extension fee'],['D-10 extension','D-10 extension documents']]
    },
    vi:{
      title:'Cần chuẩn bị gì cho thị thực hoặc lưu trú?',
      quick:'Hướng dẫn cơ bản từ sổ tay tiếng Hàn. Câu hỏi ở lại trên thiết bị.',
      deep:'Suy luận · So sánh điều kiện và ngoại lệ qua dịch vụ phân tích hiện có.',
      placeholder:'Lệ phí gia hạn F-6 bao nhiêu?',tools:'Sổ tay và bản thử',local:'Trên thiết bị',
      fresh:'Nhập câu hỏi mới. Câu hỏi trước không được chuyển tiếp.',
      error:'Không tải được trả lời nhanh. Câu hỏi chưa được gửi.',
      examples:[['Hồ sơ D-2','Hồ sơ gia hạn D-2'],['Đổi việc E-7','Đổi nơi làm việc E-7'],['Lệ phí F-6','Lệ phí gia hạn F-6'],['Gia hạn D-10','Hồ sơ gia hạn D-10']]
    }
  };
  const local=()=>document.body.dataset.wmModel==='artemis';
  let previous=null;
  function refresh(mode,language,normalPlaceholder,normalStatus){
    const c=copy[language]||copy.en;
    const quick=mode==='fast';
    const changed=previous!==null&&previous!==mode;
    // Switching away cancels pending work and clears the isolated local draft.
    if(changed&&local())window.WaymakerArtemis?.reset();
    previous=mode;
    document.body.dataset.wmModel=quick?'artemis':'athena';
    const hint=byId('wmModeHint');
    hint.textContent=quick?c.quick:c.deep;
    byId('aiModeFastSub').textContent=c.quick;
    byId('aiModeBasicSub').textContent=c.deep;
    if(quick)byId('aiBrandTagline').textContent=c.title;
    document.querySelector('.wm-artemis-entry').textContent=c.tools;
    byId('systemStatus').textContent=quick?c.local:changed?c.fresh:normalStatus;
    input.placeholder=quick?c.placeholder:normalPlaceholder;
    input.autocomplete='off';
    input.spellcheck=!quick;
    if(quick){
      const chips=document.querySelector('#welcomeMessage .ai-welcome-chips');
      if(chips)chips.replaceChildren(...c.examples.map(([title,text])=>{
        const chip=document.createElement('button');
        chip.type='button';
        chip.className='ai-welcome-chip';
        chip.dataset.chipText=text;
        chip.textContent=title;
        return chip;
      }));
    }
    if(changed)input.focus({preventScroll:true});
  }
  async function send(language){
    try{
      if(!window.WaymakerArtemis)throw Error('unavailable');
      await window.WaymakerArtemis.send(language);
    }catch{
      if(local())byId('wmModeHint').textContent=(copy[language]||copy.en).error;
    }
  }
  window.WaymakerModels={refresh,send};
})();
