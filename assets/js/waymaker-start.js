/* Local question builder. It edits the draft, never submits a question or
   fabricates an answer. Keep existing guides and domain-specific starts intact. */
(function () {
  'use strict';
  const copy={
    ko:'새 대화|지금 대화와 입력 중인 내용을 지우고 새로 시작할까요?|외국인등록증을 잃어버렸어요|결혼 후 절차를 알고 싶어요|입력 중인 질문을 바꿀까요?|새 답변 보기',
    en:'New chat|Clear this chat and draft to start again?|I lost my residence card|What steps follow marriage?|Replace your current draft?|Read new answer',
    'zh-CN':'新对话|清除此对话和草稿，重新开始吗？|我的外国人登录证丢了|结婚后要办什么手续？|替换正在输入的问题吗？|查看新回复',
    'zh-TW':'新對話|要清除此對話和草稿並重新開始嗎？|我的外國人登錄證遺失了|結婚後要辦什麼手續？|取代目前的草稿嗎？|查看新回覆',
    ja:'新しい会話|会話と下書きを消してやり直しますか？|外国人登録証をなくしました|結婚後の手続きは？|入力中の質問を置き換えますか？|新しい回答を見る',
    vi:'Trò chuyện mới|Xóa cuộc trò chuyện và bản nháp để bắt đầu lại?|Tôi mất thẻ cư trú|Kết hôn xong cần làm gì?|Thay nội dung đang nhập?|Xem câu trả lời mới',
    id:'Obrolan baru|Hapus obrolan dan draf untuk memulai lagi?|Kartu izin tinggal saya hilang|Bagaimana prosedur setelah menikah?|Ganti draf pertanyaan?|Lihat jawaban baru',
    tl:'Bagong usapan|Burahin ang usapan at draft para magsimula muli?|Nawala ang residence card ko|Ano ang kailangan pagkatapos ikasal?|Palitan ang tanong mo?|Tingnan ang bagong sagot',
    ru:'Новый чат|Удалить эту беседу и черновик и начать заново?|Я потерял карту резидента|Что делать после брака?|Заменить набранный текст?|Новый ответ',
    ar:'محادثة جديدة|هل تريد مسح المحادثة والمسودة والبدء من جديد؟|فقدت بطاقة الإقامة|ما الإجراءات بعد الزواج؟|هل تريد استبدال مسودة السؤال؟|عرض الرد الجديد',
    fr:'Nouvelle discussion|Effacer la discussion et le brouillon pour recommencer ?|J’ai perdu ma carte de séjour|Que faire après le mariage ?|Remplacer le brouillon ?|Lire la nouvelle réponse',
    es:'Nueva conversación|¿Borrar la conversación y el borrador para empezar de nuevo?|Perdí mi tarjeta de residencia|¿Qué hago tras casarme?|¿Reemplazar el borrador?|Ver nueva respuesta',
    de:'Neuer Chat|Unterhaltung und Entwurf löschen und neu beginnen?|Aufenthaltskarte verloren|Was folgt nach der Heirat?|Entwurf ersetzen?|Neue Antwort lesen',
    tr:'Yeni sohbet|Sohbet ve taslak silinip yeniden başlansın mı?|İkamet kartımı kaybettim|Evlilikten sonra ne yapmalıyım?|Taslak değiştirilsin mi?|Yeni yanıtı gör',
    uk:'Нова розмова|Видалити розмову й чернетку та почати знову?|Я загубив картку резидента|Що робити після одруження?|Замінити чернетку?|Нова відповідь'
  };
  const strings=()=> (Object.hasOwn(copy,document.documentElement.lang)?copy[document.documentElement.lang]:copy.en).split('|');
  const input=document.getElementById('aiQ');
  const history=document.getElementById('chatHistory');
  let lastDraft='', userScrolled=false, latest=null;
  let selected = null;
  input.addEventListener('input',()=>{if(input.value!==lastDraft) selected=null;});
  function fill(text,goal,branch) {
    if (input.disabled || !text) return;
    if (input.value.trim() && input.value!==lastDraft && !confirm(strings()[4])) return;
    selected=goal?{goal,branch}:null;
    lastDraft=text;
    input.value=text;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.focus();
  }
  function node(tag,parent,value) {
    const item=document.createElement(tag);
    if (value) item.textContent=value;
    parent.append(item);return item;
  }
  function choice(parent,text,fn,key) {
    const b=node('button',parent,text);
    b.type='button';b.onclick=fn;
    if (key) b.dataset.wmChoice=key;
    return b;
  }
  // The preview lives only while a draft is open. It never calls sendAi,
  // updates the conversation or hands the question text to another page.
  let resetLocal = () => {};
  function localHelp(parent, lang) {
    const options = window.WaymakerOptions;
    if (!options || !window.VisableHasIdentifier) return;
    const panel = node('details',parent);
    panel.id='wmLocal';
    panel.hidden=true;
    panel.lang=lang;
    panel.dir=lang==='ar'?'rtl':'ltr';
    const toggle=node('summary',panel,options.copy(lang).beforeSend);
    const results=node('div',panel);
    const eligible = () => {
      const value=input.value.trim();
      return value && value.length<=MAX_CHARS && !input.disabled &&
        !document.body.classList.contains('wm-conversing') &&
        !window.VisableHasIdentifier(value);
    };
    resetLocal = () => {
      panel.open=false;
      panel.hidden=true;
      results.replaceChildren();
    };
    function sync(event) {
      resetLocal();
      if (!event?.isComposing && eligible()) panel.hidden=false;
    }
    panel.addEventListener('toggle',()=>{
      results.replaceChildren();
      if (!panel.open || !eligible()) return;
      options.show(results,input.value.trim(),lang,'local');
      if (!results.firstElementChild) {
        resetLocal();
        return;
      }
      // Only a deliberate expansion scrolls. Stay on the summary so the
      // next Tab or screen-reader swipe reaches the first local option.
      panel.scrollIntoView({block:'nearest',behavior:'instant'});
    });
    panel.addEventListener('keydown',event=>{
      if (event.key==='Escape' && panel.open) {
        event.preventDefault();
        panel.open=false;
        toggle.focus();
      }
    });
    input.addEventListener('input',sync);
    input.addEventListener('compositionend',sync);
    window.addEventListener('pageshow',sync);
    sync();
  }
  function setup() {
    const lang=document.documentElement.lang;
    const words=strings(),tr=key=>window.VisableEasyText(lang,key);
    const action=document.getElementById('wmNewChat');
    action.hidden=false;action.title=words[0];action.setAttribute('aria-label',words[0]);
    action.querySelector('span').textContent=words[0];
    action.onclick=()=>{
      if (input.disabled) return;
      if ((input.value.trim() || document.body.classList.contains('wm-conversing')) && !confirm(words[1])) return;
      const url=new URL('ai.html',location.href);
      const selected=document.getElementById('wmAnswerLanguage')?.value||getChosenLang();
      if (Object.hasOwn(copy,selected)) url.searchParams.set('lang',selected);
      input.value='';
      location.replace(url.href);
    };
    const read=document.getElementById('wmReadLatest');
    read.textContent=words[5];
    read.onclick=()=>{
      const answer=latest;
      userScrolled=false;read.hidden=true;
      if (answer?.isConnected) {
        answer.tabIndex=-1;
        answer.focus({preventScroll:true});
        scrollConversationToEnd(answer);
      }
    };
    // Keep local navigation inside the workspace, including a trip to legal
    // sources. A second tap of the active brand must not throw away a draft.
    const current=document.querySelector('[data-vs-service-nav] [data-destination="ai.html"]');
    current?.addEventListener('click',event=>{
      if (event.ctrlKey||event.metaKey||document.body.classList.contains('wm-active')) return;
      event.preventDefault();
      document.querySelector('[data-workspace-route="chat"]')?.click();
      input.focus();
    });
    function pauseFollowing() {
      if (!document.querySelector('#wmCancel[hidden]')) userScrolled=true;
    }
    for (const type of ['wheel','touchmove']) window.addEventListener(type,pauseFollowing,{passive:true});
    window.addEventListener('keydown',event=>{
      if (['PageUp','PageDown','Home','End'].includes(event.key)) pauseFollowing();
    });
    const vv=window.visualViewport;
    const editor=input.closest('.wm-composer');
    const issue=document.getElementById('wmComposerIssue');
    let frame=0;
    let changed=false;
    function adjust(event) {
      if (!vv || vv.scale!==1) return;
      if (event?.type==='input' && !event.isComposing) changed=true;
      if (document.activeElement!==input || innerWidth>=1024) {
        if (vv.height>=400 || innerWidth>=1024) input.style.removeProperty('max-height');
        return;
      }
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        if (document.activeElement!==input || vv.scale!==1) return;
        const high=vv.offsetTop+8,low=vv.offsetTop+vv.height-12;
        // Reserve room for the buttons and the live warning. Estimate the
        // non-input height from the actual rows, including long translations.
        function bounds() {
          const box=editor.getBoundingClientRect();
          const bottom=issue?.textContent ? Math.max(box.bottom,issue.getBoundingClientRect().bottom) : box.bottom;
          return {top:box.top,bottom,height:bottom-box.top};
        }
        let box=bounds();
        const pinned=input.scrollTop+input.clientHeight>=input.scrollHeight-1;
        const cap=Math.floor(low-high-box.height+input.getBoundingClientRect().height);
        const max=cap<140?Math.max(52,cap)+'px':'';
        if (input.style.maxHeight!==max) {
          input.style.maxHeight=max;
          box=bounds();
        }
        // A shorter field can clip a pasted last line even when the caret
        // is at the end. Preserve a reader's scroll and any other selection.
        if ((changed || pinned) && input.selectionStart===input.value.length)
          input.scrollTop=input.scrollHeight;
        changed=false;
        const rect=box.height<=low-high ? box : input.getBoundingClientRect();
        if (rect.bottom>low || rect.top<high) {
          const delta=rect.bottom>low?rect.bottom-low:rect.top-high;
          window.scrollBy({top:delta,behavior:'instant'});
        }
      });
    }
    vv?.addEventListener('resize',adjust,{passive:true});
    input.addEventListener('focus',adjust);
    input.addEventListener('input',adjust);
    if (window.ResizeObserver) {
      // A translated counter or a late font can push Send onto another row
      // after the field has already been fitted to the visual viewport.
      const resize = new ResizeObserver(adjust);
      if (issue) resize.observe(issue);
      resize.observe(editor);
    }
    if (AI_SCENARIO || AI_DOMAIN || !window.VisableEasyText || !window.VisableJourneyText ||
        document.body.classList.contains('wm-guide-active') || location.search.includes('handoff=')) return;
    const welcome=document.getElementById('welcomeMessage');
    const bubble=welcome.querySelector('.msg-bubble');
    const examples=bubble.querySelector('.ai-welcome-chips');
    const starts=document.createElement('div');
    starts.className='wm-shortcuts';
    document.querySelector('.chat-input-area').after(starts);
    const note=document.getElementById('wmLanguageNote');
    document.querySelector('.chat-input-area').append(note);
    localHelp(starts,lang);
    const section=node('div',starts);
    section.className='wm-situations';
    section.setAttribute('role','group');section.setAttribute('aria-label',tr('goal'));
    const menu=window.VisableJourneyText(lang);
    function show(items,question) {
      section.replaceChildren();
      if (question) {
        const heading=node('h2',section,question);
        heading.tabIndex=-1;
        heading.focus({preventScroll:true});
      }
      const list=node('div',section);list.className='wm-choices';
      for (const key of items) {
        const title=key==='lost'?words[2]:key==='marriage'?words[3]:key==='more'?menu.more:tr(key);
        choice(list,title,()=>{
          if (key==='more') return show(['job','papers','lost','marriage','unknown','unsure'],tr('goal'));
          const steps={stay:['same','change'],work:['here','abroad'],job:['switch','add'],papers:['form','list']};
          if (Object.hasOwn(steps,key)) return ask(key,steps[key]);
          if (key==='move') fill(tr('askMove'),key);
          else if (key==='unknown') fill(tr('unknown')+'. '+tr('askCode'),key);
          else fill(title+'. '+tr('ask'),key);
        },key);
      }
      if (question) choice(section,tr('back'),initial,'back');
    }
    function ask(key,steps) {
      section.replaceChildren();
      const heading=node('h2',section,tr(key+'Q'));
      const list=node('div',section);list.className='wm-choices';
      for (const id of [...steps,'unsure']) choice(list,tr(id),()=>{
        const parts=[tr(key),tr(id),tr('ask')];
        fill(parts.join('\n'),key,id);
      },id);
      choice(section,tr('back'),initial,'back');
      heading.tabIndex=-1;heading.focus({preventScroll:true});
    }
    function initial() {
      show(['stay','work','move','more']);
      if (document.activeElement===document.body && document.body.classList.contains('wm-has-choices')) {
        section.querySelector('button')?.focus({preventScroll:true});
      }
    }
    initial();
    document.body.classList.add('wm-has-choices');
    if (examples) {
      const d=node('details',starts);d.className='wm-examples';
      node('summary',d,window.WaymakerUI?.ui(lang).welcomeAria || tr('examples'));
      d.append(examples);
    }
    welcome.classList.add('wm-simple');
    document.getElementById('aiBrandTagline').textContent=tr('goal');
    const p=bubble.querySelector('p');
    if (p && window.WaymakerWorkspace?.privacyNotice) {
      p.textContent=WaymakerWorkspace.privacyNotice(lang);
      p.id='wmPrivacy';
      input.setAttribute('aria-describedby','wmPrivacy charCount wmComposerIssue');
    }
    input.placeholder=tr('stay');
    updateCharCounter();
    const title=document.querySelector('label[for=aiQ]');
    if (title) title.textContent=tr('goal');
  }
  window.WaymakerStart=Object.freeze({
    fill,
    selection(text) {return selected && text===lastDraft ? {...selected}:null;},
    reading:()=>userScrolled,
    beforeSend() {
      resetLocal();
      // A subsequent send replaces the editable draft. Older failures must
      // no longer claim the same question is waiting to be sent.
      for(const el of document.querySelectorAll('.wm-edit-draft,.wm-kept-draft'))el.remove();
      userScrolled=false;latest=null;
      document.getElementById('wmReadLatest').hidden=true;
    },
    canFollow(target) {
      if (!userScrolled) return true;
      latest=target;
      document.getElementById('wmReadLatest').hidden=false;
      return false;
    }
  });
  document.addEventListener('DOMContentLoaded',setup);
})();
