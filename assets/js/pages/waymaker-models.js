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
      deep:'기본 답변은 Artemis, 비교와 예외 판단은 Athena가 맡아요.',
      auto:'자동 상담',manual:'매뉴얼',device:'기기 내 검색',fallback:'자료 안내 · 모델 답변 없음',
      private:'이름과 개인 식별 정보를 지운 뒤 다시 입력해 주세요. 전송하지 않았어요.',
      compare:'두 조건을 함께 비교해야 해 Athena로 전환했어요.',
      multiple:'여러 항목을 함께 확인해야 해 Athena로 전환했어요.',
      exception:'예외가 적용되는 조건을 확인하려고 Athena로 전환했어요.',
      risk:'허가 요건이나 법적 근거를 검토해야 해 Athena로 전환했어요.',
      placeholder:'예) F-6 체류기간 연장 수수료가 얼마예요?',
      tools:'원문 검색 · 시연',local:'기기에서 확인',fresh:'새 질문을 입력해 주세요. 이전 질문은 전달되지 않았어요.',
      error:'빠른 답변을 불러오지 못했어요. 질문은 전송되지 않았습니다.',
      examples:[['D-2 연장 서류','D-2 연장 준비물'],['E-7 이직','E-7인데 직장을 옮기고 싶어요'],['F-6 연장 수수료','F-6 연장 수수료'],['D-10 연장','D-10 연장할 때 뭐 내요?']]
    },
    en:{
      title:'What do I need for my visa or stay?',
      quick:'Basics from Korean manuals. Your question stays on this device.',
      deep:'Artemis answers by default. Athena handles comparisons and complex cases.',
      auto:'Auto',manual:'Manual',device:'On device',fallback:'Reference only · no model answer',
      private:'Remove personal identifiers and try again. Nothing was sent.',
      compare:'Athena compared the conditions.',multiple:'Athena checked multiple factors.',
      exception:'Athena checked the exceptions.',risk:'Athena reviewed the legal conditions.',
      placeholder:'How much is the F-6 extension fee?',tools:'Manuals & demo',local:'On device',
      fresh:'Enter a new question. Your previous question was not transferred.',
      error:'Quick answers are unavailable. Your question was not sent.',
      examples:[['D-2 documents','D-2 extension documents'],['E-7 workplace','E-7 workplace change'],['F-6 fee','F-6 extension fee'],['D-10 extension','D-10 extension documents']]
    },
    vi:{
      title:'Cần chuẩn bị gì cho thị thực hoặc lưu trú?',
      quick:'Hướng dẫn cơ bản từ sổ tay tiếng Hàn. Câu hỏi ở lại trên thiết bị.',
      deep:'Artemis trả lời mặc định. Athena xử lý so sánh và trường hợp phức tạp.',
      auto:'Tự động',manual:'Sổ tay',device:'Tại máy',fallback:'Chỉ có tài liệu · không có trả lời từ mô hình',
      private:'Hãy xóa thông tin cá nhân. Câu hỏi chưa được gửi.',
      compare:'Athena so sánh các điều kiện.',multiple:'Athena kiểm tra nhiều yếu tố.',
      exception:'Athena kiểm tra ngoại lệ.',risk:'Athena xem xét điều kiện pháp lý.',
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
    document.body.dataset.wmModel=quick?'artemis':'auto';
    const automatic=document.querySelector('[data-mode=auto]');
    if(automatic){
      automatic.querySelector('strong').textContent='Artemis';
      automatic.querySelector('.ai-mode-title').textContent=c.auto;
      const manual=document.querySelector('[data-mode=fast]');
      manual.querySelector('strong').textContent=c.manual;
      manual.querySelector('.ai-mode-title').textContent=c.device;
    }
    const hint=byId('wmModeHint');
    hint.textContent=quick?c.quick:c.deep;
    byId('aiModeFastSub').textContent=c.quick;
    byId('aiModeBasicSub').textContent=c.deep;
    if(quick)byId('aiBrandTagline').textContent=c.title;
    document.querySelector('.wm-artemis-entry').textContent=c.tools;
    byId('systemStatus').textContent=quick?c.local:changed?c.fresh:normalStatus;
    input.placeholder=quick||!document.body.classList.contains('wm-conversing')?c.placeholder:normalPlaceholder;
    input.autocomplete='off';
    input.spellcheck=!quick;
    const testing=document.documentElement.hasAttribute('data-waymaker-trial');
    if(testing){
      hint.textContent='가상 문서 전용 · 실제 CPU 추론 · 실제 신청에 사용하지 마세요.';
      byId('aiBrandTagline').textContent='가상 비자 Y-9-2로 두 모델을 시험해 보세요.';
      byId('systemStatus').textContent='가상 질문만 사용 · 질문 원문 비전송';
      input.placeholder='Y-9-2 연장 수수료와 처리 기간';
    }
    if(quick||testing){
      const chips=document.querySelector('#welcomeMessage .ai-welcome-chips');
      const samples=testing?['수수료','처리 기간','수수료와 처리 기간'].map(x=>[x,'Y-9-2 연장 '+x]):c.examples;
      if(chips)chips.replaceChildren(...samples.map(([title,text])=>{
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
  function safe(text,language){
    const check=window.ArtemisSession?.detect(text,true);
    if(check && check.error!=='private' && !/연락처|휴대폰|[a-z]\d{3}[a-z]\d{4}/i.test(text)){
      byId('wmModeHint').textContent=(copy[language]||copy.en).deep;
      return true;
    }
    byId('wmModeHint').textContent=(copy[language]||copy.en).private;
    input.focus();
    return false;
  }
  function label(result,language){
    const repaired=result.model_answer_repaired_by_deterministic_synthesis ||
      (result.structured_answer && result.structured_answer.short_answer_source!=='model_summary');
    if(!repaired && !result.deterministic_fallback_answer_used && !result.summary_generation_failed){
      if(result.answer_agent==='athena' && result.answer_mode==='basic')return 'Athena';
      if(result.answer_agent==='artemis' && result.answer_mode==='fast')return 'Artemis';
    }
    return (copy[language]||copy.en).fallback;
  }
  function reason(result,language){
    if(label(result,language)!=='Athena')return '';
    const c=copy[language]||copy.en;
    const why=result.answer_mode_escalation_reasons||[];
    if(why.includes('comparison'))return c.compare;
    if(why.includes('conditional_exception'))return c.exception;
    if(why.includes('multi_factor_question'))return c.multiple;
    return c.risk;
  }
  async function trial(){
    if(!document.documentElement.hasAttribute('data-waymaker-trial') ||
       location.hostname!=='127.0.0.1' || input.disabled)return;
    // The only data crossing the loopback boundary is a fixture number and topic.
    const match=input.value.trim().match(/^y-?9-([1-6])\s*(?:체류기간\s*)?연장\s*(수수료|처리\s*기간|수수료(?:와|랑|,| 및)\s*처리\s*기간)(?:이 궁금해요| 알려주세요| 알려 주세요|가 얼마인가요)?[.?!]?$/i);
    if(!match){
      byId('wmModeHint').textContent='가상 예시만 사용할 수 있어요. 예시 질문을 선택해 주세요.';
      return;
    }
    const topic=match[2]==='수수료'?'fee':match[2].startsWith('처리')?'processing_time':'both';
    byId('wmModeHint').textContent='가상 문서 전용 · 실제 CPU 추론 · 실제 신청에 사용하지 마세요.';
    return window.WaymakerArtemis.trial('Y-9-'+match[1]+' · '+match[2],async()=>{
      const response=await fetch('/trial',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({number:Number(match[1]),topic}),redirect:'error',credentials:'omit'});
      if(!response.ok)throw Error('unavailable');
      return response.json();
    });
  }
  window.WaymakerModels={refresh,send,safe,label,reason,trial};
})();
