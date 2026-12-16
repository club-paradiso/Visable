/* Local, single-field capture. Never serialize a full frame or infer identity. */
(function () {
  'use strict';
  const fields = {
    F01: ['korean_address','surname','given','nationality','arc_no'],
    F04: ['residence_korea','surname','given','korean_name','nationality','arc_no'],
    F06: ['r_name','r_nat','r_reg','r_addr','p_name']
  };
  const supported = new Set(Object.values(fields).flat());
  const address = new Set(['korean_address','residence_korea','r_addr']);
  function candidate(key, raw, confidence) {
    const value = raw.normalize('NFKC').trim().replace(/[ \t]+/g,' ');
    if (!supported.has(key) || !value || /[\r\n]/.test(value) || !Number.isFinite(confidence) || confidence < 45) return '';
    if (key === 'p_name' || key === 'korean_name') {
      // Never extract substrings from a line containing a number or other fields.
      if (!/^[가-힣 ]+(?:\s*\([\u3400-\u9fff ]+\))?$/.test(value)) return '';
      const name = value.split('(')[0].replace(/ /g,'');
      return /^[가-힣]{2,10}$/.test(name) && !/주민등록|성명|운전면허|대한민국|발급일/.test(name) ? name : '';
    }
    if (key === 'arc_no' || key === 'r_reg') {
      const digits = value.replace(/[ -]/g,'');
      return /^\d{6}[5-8]\d{6}$/.test(digits) ? digits.slice(0,6)+'-'+digits.slice(6) : '';
    }
    if (!address.has(key)) {
      return /^[a-zA-Z][a-zA-Z '-]{0,39}$/.test(value) ? value.toUpperCase() : '';
    }
    if (value.length > 90 || /\d{10}/.test(value.replace(/\D/g,'')) || /@|여권|등록번호|전화|성명/.test(value)) return '';
    if (!/[가-힣](?:로|길|리|동|가|번지)\s*\d|[가-힣]\s+\d+\s*번지/.test(value)) return '';
    return window.JusoOCRCore.extractCandidates([{text:value,confidence}],1)[0]?.text || '';
  }
  const ko = ['등록증에서 읽기','등록증 뒷면의 현재 주소 한 줄만 화면에 맞춰 주세요. 이전 주소와 날짜는 제외하세요.',
    '이 칸에 해당하는 부분만 맞춰 주세요. 성과 이름은 여권 표기와 대조하세요.',
    '촬영이 허용된 곳에서만 사용하세요. 이 기기에서만 읽으며 사진을 저장하지 않아요. 저장한 PDF는 기기에 남아요.',
    '카메라 켜기','이 부분 읽기','읽는 중…','인식하지 못했어요. 다시 시도하거나 닫고 직접 입력하세요.',
    '원본과 대조하고 잘못된 글자를 수정하세요.','확인 후 이 칸에 반영','닫기','다시 촬영','현재 값이 바뀝니다.'];
  const en = ['Read from residence card','Frame only the current address line on the back. Exclude dates and old addresses.',
    'Frame only this field. Check the spelling and order of names against your passport.',
    'Use only where cameras are allowed. Scans stay on this device. No photo is saved. Downloaded PDFs remain on your device.',
    'Start camera','Read this line','Reading…','Unable to read. Retry or close and enter manually.',
    'Compare with the original and correct any errors.','Confirm and apply','Close','Retry','This replaces the current value.'];
  let dismiss = () => {};
  function mount(container, key, label, lang, control, formId='F01', procedure) {
    if (!fields[formId]?.includes(key) || (formId==='F04' && key==='residence_korea' && procedure==='move_report')) return;
    if (!supported.has(key) || !navigator.mediaDevices?.getUserMedia || !window.HTMLDialogElement?.prototype.showModal) return;
    const korean = lang === 'ko';
    const t = (korean ? ko : en).slice();
    const provider = key === 'p_name';
    if (provider) {
      t[0] = korean ? '한국 신분증에서 이름 읽기' : 'Read name from Korean ID';
      t[2] = korean ? '제공자 본인 또는 허락을 받은 경우에만 사용하세요. 주민등록번호와 사진을 가리고 한글 성명만 맞춰 주세요.' :
        'Only with the provider’s permission. Cover the ID number and photo. Frame only the Korean name.';
    } else if (key === 'r_addr') {
      t[1] = korean ? '실제 제공하는 숙소 주소와 같은 경우에만 주소 한 줄을 읽으세요.' :
        'Read one address line only if it matches the accommodation provided.';
    } else if (formId === 'F04') {
      t[0] = korean ? '거소신고증에서 읽기' : 'Read from residence report card';
    }
    const el = (tag,text='') => Object.assign(document.createElement(tag), {textContent:text});
    function button(i,fn) {
      return Object.assign(el('button',t[i]), {type:'button',className:'fh-btn',onclick:fn});
    }
    const open = button(0,start);
    open.setAttribute('aria-label',t[0]+' · '+label);
    open.setAttribute('aria-haspopup','dialog');
    container.append(open);
    function start() {
      dismiss();
      const d = el('dialog'), title = el('h2',label), hint = el('p',t[address.has(key)?1:2]);
      d.className = 'fh-card-reader';
      d.lang = lang === 'ko' ? 'ko' : 'en';
      d.dir = 'ltr';
      d.setAttribute('aria-label',label);
      d.style.cssText = 'box-sizing:border-box;width:min(94vw,32rem);max-height:90dvh;padding:1.2rem;border:0;border-radius:16px;overflow:auto';
      const video = el('video'), status = el('p'), input = el('input');
      const nation = provider && document.getElementById('f_p_nat');
      const option = el('label'), citizen = el('input');
      citizen.type='checkbox';
      option.hidden=true;
      option.append(citizen, korean ? ' 제공자가 대한민국 국민임을 확인하고 국적도 대한민국으로 입력' :
        ' I confirm the provider is a Korean citizen. Fill nationality as Republic of Korea.');
      status.setAttribute('role','status');
      input.setAttribute('aria-label',label);
      input.autocomplete='off'; input.spellcheck=false; input.maxLength=control.maxLength>0?control.maxLength:90;
      input.style.cssText='box-sizing:border-box;width:100%;padding:.7rem;font-size:16px;margin-bottom:.75rem';
      video.width=600; video.height=100;
      video.playsInline=true; video.muted=true;
      video.style.cssText='width:100%;height:auto;aspect-ratio:6/1;object-fit:cover;background:#111;border-radius:6px';
      let stream, session, canvas, timer, disposed=false;
      function stop() {
        clearTimeout(timer);
        session?.abort();
        stream?.getTracks().forEach(track=>track.stop());
        stream=null; video.srcObject=null; video.hidden=true;
        if (canvas) canvas.width=canvas.height=0;
        canvas=null;
      }
      function close() {
        if (disposed) return;
        disposed=true; stop(); input.value='';
        document.removeEventListener('visibilitychange',hide);
        d.close(); d.remove(); dismiss=()=>{};
      }
      function hide() { if (document.hidden) close(); }
      function fail() {
        if (disposed) return;
        stop(); status.textContent=t[7]; read.hidden=true;
        camera.hidden=false; camera.textContent=t[11];
      }
      async function begin() {
        stop();
        session=new AbortController();
        const signal=session.signal;
        input.hidden=apply.hidden=camera.hidden=true;
        input.value=''; status.textContent=''; option.hidden=true; citizen.checked=false;
        timer=setTimeout(fail,60000);
        try {
          const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920}}});
          if (signal.aborted) { media.getTracks().forEach(x=>x.stop()); return; }
          stream=media; video.srcObject=media; video.hidden=false;
          await video.play();
          if (!signal.aborted) read.hidden=false;
        } catch { if (!signal.aborted) fail(); }
      }
      async function capture() {
        const signal=session.signal;
        read.hidden=true; status.textContent=t[6];
        try {
          const w=Math.min(video.videoWidth,video.videoHeight*6), h=Math.floor(w/6);
          if (h<1) throw Error();
          canvas=el('canvas'); canvas.width=w; canvas.height=h;
          canvas.getContext('2d').drawImage(video,(video.videoWidth-w)/2,(video.videoHeight-h)/2,w,h,0,0,w,h);
          stream.getTracks().forEach(x=>x.stop()); stream=null; video.srcObject=null; video.hidden=true;
          const {reader}=await import('./form-scan-batch.mjs');
          if (signal.aborted) return;
          const engine=reader(signal,(raw,score)=>[candidate(key,raw,score)]);
          const [result]=await engine.recognize(canvas,()=>{});
          if (signal.aborted) return;
          if (!result || result.length>input.maxLength) return fail();
          option.hidden = !nation || !!nation.value.trim();
          stop();
          status.textContent=t[8]+(control.value?' '+t[12]:'');
          input.value=result; input.hidden=apply.hidden=camera.hidden=false;
          camera.textContent=t[11]; input.focus();
        } catch { if (!signal.aborted) fail(); }
      }
      const camera=button(4,begin), read=button(5,capture), apply=button(9,()=>{
        if (!control.isConnected || disposed) return close();
        const value=candidate(key,input.value,100);
        if (!value) { status.textContent=t[7]; input.focus(); return; }
        control.value=value;
        control.dispatchEvent(new Event('input',{bubbles:true}));
        if (nation && nation.isConnected && !option.hidden && citizen.checked && !nation.value.trim()) {
          nation.value='대한민국';
          nation.dispatchEvent(new Event('input',{bubbles:true}));
        }
        close(); control.focus();
      });
      read.hidden=input.hidden=apply.hidden=true;
      d.append(title,hint,el('p',t[3]),video,status,input,apply,camera,read,button(10,close));
      if (nation) apply.before(option);
      video.hidden=true;
      d.oncancel=d.onclose=close;
      dismiss=close;
      document.addEventListener('visibilitychange',hide);
      document.body.append(d); d.showModal();
    }
  }
  window.VisableCardScan={mount,close:()=>dismiss()};
  window.addEventListener('pagehide',()=>dismiss());
})();
