(async function(){
'use strict';
if(window.top!==window.self) return;
const $=id=>document.getElementById(id), main=$('main'), E=window.VisableFormEngine, X=window.ExpressCore;
let en=!navigator.language.startsWith('ko'), page=0, session, stream, canvas, blob, url, form, values, draft={}, frames={}, active, ticket='', idle;
let forms, schemas, glyphs, expires=0;
const t=(ko,eng)=>en?eng:ko;
const local=o=>en?o.en||o.ko:o.ko;
const node=(tag,text='',parent=main)=>{const n=document.createElement(tag);n.textContent=text;parent.append(n);return n};
const button=(label,run,css='',root)=>Object.assign(node('button',label,root),{onclick:run,className:css,type:'button'});
const warn=msg=>{const n=node('p',msg);n.setAttribute('role','alert');return n};
function stop(){
  stream?.getTracks().forEach(k=>k.stop());stream=null;
  if(canvas)canvas.width=canvas.height=0;
  canvas=null;
}
function discard(){
  window.VisableCardScan?.close();session?.abort();stop();
  if(url)URL.revokeObjectURL(url);
  url=blob=null;
  main.querySelectorAll('input,textarea').forEach(i=>i.value='');
  main.replaceChildren();
}
function clear(){
  discard();clearTimeout(idle);
  form=values=active=null;draft={};frames={};ticket='';
  if(forms){
    show(0);
    node('p',t('입력 내용과 미리보기를 지웠어요. 저장한 파일과 다른 앱에 보낸 사본은 직접 삭제하세요.','Entries and preview cleared. Delete saved files and shared copies separately.')).setAttribute('role','status');
  }
}
function touch(){
  clearTimeout(idle);
  expires=page?Date.now()+600000:0;
  if(page)idle=setTimeout(clear,600000);
}
for(const event of ['pointerdown','keydown','input'])document.addEventListener(event,touch);
window.addEventListener('pagehide',()=>{clear();discard()});
window.addEventListener('pageshow',e=>{if(e.persisted&&forms)clear()});
document.addEventListener('visibilitychange',()=>{
  if(expires&&Date.now()>=expires)return clear();
  if(document.hidden&&(stream||canvas))show(page);
});
$('clear').onclick=()=>{if(confirm(t('모든 입력과 미리보기를 지울까요? 저장한 파일과 이미 보낸 작업은 남아요.','Clear this session? Saved files and submitted jobs are unaffected.')))clear()};
$('lang').onclick=()=>{en=!en;show(page)};
const titles=()=>[t('어떤 서류가 있나요?','Have your documents ready'),t('등록증 앞면','Residence card · Front'),t('등록증 뒷면','Residence card · Back'),t('여권 인적사항면','Passport · Photo page'),t('어떤 업무로 오셨나요?','What do you need?'),t('작성 내용을 확인하세요','Review your details'),t('출력 방법 선택','Choose how to print'),t('Print-cess 연결','Connect to Print-cess'),t('민원실 팩스','Office fax')];
function show(next,scanPrinter=false){
  discard();page=next;session=new AbortController();touch();
  $('lang').disabled=next>=7;
  $('lang').textContent=en?'한국어':'EN';$('clear').textContent=t('모두 지우기','Clear');
  document.documentElement.lang=en?'en':'ko';
  $('foot').textContent=t('민간 작성 도구 · 민원 접수 기능은 없습니다. 10분간 조작이 없으면 입력이 지워집니다.','Independent form tool · No submission. Entries clear after 10 minutes of inactivity.');
  if(next)Object.assign(node('progress'),{max:6,value:Math.min(6,next)});
  node('h1',titles()[next]);main.focus();
  if(!next){
    node('p',t('등록증 앞면과 뒷면, 여권을 차례로 읽고 업무를 선택하면 서식이 채워져요. 필요한 단계만 이용하세요.','Scan your residence card and passport, then choose a task. Every scan is optional.'));
    node('p',t('사진은 기기에서만 읽어요. 촬영이 허용된 곳에서 본인 서류만 사용하세요. 출력 서비스에는 확인 후 PDF만 전달합니다.','Scans stay on your device. Use your own documents where photography is allowed. Only a confirmed PDF goes to a print service.'));
    button(t('시작하기','Start'),()=>show(1),'primary');
    button(t('촬영 없이 업무 선택','Skip all scans'),()=>show(4));return;
  }
  if(next<=3)return scan(next);
  if(next===4)return tasks();
  if(next===5)return review();
  if(next===6)return output(session.signal);
  if(next===7)return printer(scanPrinter);
  if(next===8)return fax(session.signal);
}
const names={arc_no:['등록·거소번호','Registration no.'],dob:['생년월일','Date of birth'],surname:['성','Surname'],given:['이름','Given names'],nationality:['국적','Nationality'],passport_no:['여권번호','Passport no.'],passport_expiry:['여권 만료일','Passport expiry'],sex:['성별','Sex'],address:['현재 주소','Current address'],r_name:['등록증 성명','Name on card']};
function scan(n){
  const signal=session.signal;
  node('p',[null,t('등록번호와 성명이 보이게 맞추세요.','Frame the number and name.'),t('현재 주소 한 줄만 맞추세요. 이전 주소는 제외하세요.','Frame just the current address line.'),t('여권 사진면 맨 아래 영문·숫자 두 줄을 모두 맞추세요.','Frame both machine-readable lines at the bottom of the photo page.')][n]);
  const box=node('section'), ratio=[0,1.59,6,8][n];
  function results(data){
    if(signal.aborted)return;
    box.replaceChildren();
    const entries=Object.entries(data).filter(([k,v])=>names[k]&&v);
    if(!entries.length){node('p',t('읽지 못했어요. 다시 찍거나 다음 단계로 넘어가서 직접 입력하세요.','No reliable match. Retry or skip and enter manually.'),box);return}
    const accepted={};
    for(const [k,v] of entries){
      const label=node('label','',box);
      const check=node('input','',label);check.type='checkbox';
      check.checked=!draft[k]||draft[k]===v;
      label.append(t(...names[k])+' · '+v);
      if(!check.checked)node('small',t('이전 값과 달라요. 선택하면 바뀝니다.','Conflicts with previous value. Select to replace.'),label);
      accepted[k]=check;
    }
    node('p',t('원본과 같은 항목만 선택하세요. 나머지는 나중에 입력할 수 있어요.','Select only correct details. You can edit later.'),box);
    button(t('선택한 값 사용','Use selected details'),()=>{
      frames[n]=Object.fromEntries(entries.filter(([k])=>accepted[k].checked));
      draft=Object.assign({},...Object.values(frames));show(n+1);
    },'primary',box);
  }
  if(frames[n])results(frames[n]);
  button(t('카메라 열기','Open camera'),()=>camera(box,ratio,signal,async c=>{
    const {reader}=await import('./form-scan-batch.mjs');
    if(signal.aborted)return;
    const engine=reader(signal,(raw,score)=>{
      if(n===3)return X.passport(raw);
      if(n===1)return X.front(raw);
      const rows=window.JusoOCRCore.extractCandidates([{text:raw,confidence:score}],3);
      return rows.length===1&&!/\d{10}/.test(rows[0].text.replace(/\D/g,''))?{address:rows[0].text}:{};
    },n===2?'kor':'eng',n===3);
    try{
      let data=await engine.recognize(c,()=>{});
      // One capture, at most two smaller retries when TD3 checks fail.
      if(n===3&&c.width>=1200){
        for(const scale of [0.7,0.6]){
          if(signal.aborted||data.passport_no)break;
          const copy=document.createElement('canvas');
          try{
            copy.width=c.width*scale;copy.height=c.height*scale;
            copy.getContext('2d').drawImage(c,0,0,copy.width,copy.height);
            data=await engine.recognize(copy,()=>{});
          }finally{copy.width=copy.height=0}
        }
      }
      results(data);
    }finally{engine.close()}
  }),frames[n]?'':'primary');
  button(t('이 단계 건너뛰기','Skip this scan'),()=>{
    delete frames[n];draft=Object.assign({},...Object.values(frames));show(n+1);
  });
  button(t('이전','Back'),()=>show(n-1),'link');
}
async function camera(box,ratio,signal,read,onFailure){
  if(stream||canvas||box.dataset.busy)return;
  box.dataset.busy='1';box.replaceChildren();
  const video=node('video','',box);video.playsInline=true;video.muted=true;
  video.style.aspectRatio=String(ratio);
  const fail=()=>{if(!signal.aborted){stop();delete box.dataset.busy;box.replaceChildren();node('p',onFailure?.()||t('카메라 또는 인식에 실패했어요. 다시 시도하거나 직접 입력하세요.','Camera or scan unavailable. Retry or enter manually.'),box)}};
  try{
    const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920}},audio:false});
    if(signal.aborted||document.hidden){media.getTracks().forEach(k=>k.stop());return fail()}
    stream=media;video.srcObject=media;await video.play();
    if(signal.aborted)return;
    button(t('이 화면 읽기','Capture'),async()=>{
      try{
        const w=Math.floor(Math.min(video.videoWidth,video.videoHeight*ratio)),h=Math.floor(w/ratio);
        canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        canvas.getContext('2d').drawImage(video,(video.videoWidth-w)/2,(video.videoHeight-h)/2,w,h,0,0,w,h);
        stream.getTracks().forEach(k=>k.stop());stream=null;video.srcObject=null;box.replaceChildren();
        node('p',t('기기에서 읽고 있어요…','Reading on this device…'),box);
        await read(canvas);
      }catch{fail()}finally{if(!signal.aborted){stop();delete box.dataset.busy}}
    },'primary',box);
  }catch{fail()}
}
function tasks(){
  node('p',t('업무를 선택하면 해당 서식에 확인한 정보를 채웁니다.','Choose a service to fill its form.'));
  for(const id of ['F01','F04','F06']){
    const f=forms[id];
    const section=node('details');section.open=id==='F01';
    node('summary',local(f.short),section).style.cssText='font-weight:bold;padding:15px 0;cursor:pointer';
    const opts=f.fields.find(x=>x.key==='app_type')?.options||[{v:'',label:f.short}];
    for(const o of opts)button(local(o.label),()=>{
      form=f;active=id;
      values={...E.initialValues(f),...X.prefill(id,o.v,draft)};
      show(5);
    },'',section);
  }
  button(t('이전','Back'),()=>show(3),'link');
}
function review(){
  const task=form.fields.find(f=>f.key==='app_type')?.options.find(o=>o.v===values.app_type);
  node('p',local(form.short)+(task?' · '+local(task.label):''));
  if(draft.r_name&&active!=='F06')node('p',t('등록증 성명 · ','Card name · ')+draft.r_name+t(' — 여권과 대조해 성과 이름을 구분하세요.',' — Check name order against the passport.'));
  node('small',t('별표는 필수입니다. 생년월일과 만료일의 연도, 새 주소를 확인하세요.','* Required. Check years, name order and any new address.'));
  const f=node('form');f.autocomplete='off';
  const optional=document.createElement('details');node('summary',t('추가 항목','Additional fields'),optional);
  for(const field of E.visibleFields(form,values)){
    const k=field.key;
    if(k==='app_type'||k==='edition')continue;
    if(active==='F06'&&k==='p_reg'){
      node('small',t('제공자의 주민등록번호는 입력하지 마세요. 번호가 필요하면 출력한 뒤 직접 적으세요.','Keep the provider’s ID number off this device. If needed, enter it on paper after printing.'),f);
      continue;
    }
    if(field.type==='note'){node('p',local(field.label),f);continue}
    const required=E.isRequired(field,values);
    const host=required||values[k]||['arc_no','cell','r_reg','p_phone','r_phone','p_reg','passport_issue','tel'].includes(k)?f:optional;
    const group=node('div','',host),label=node('label',local(field.label)+(required?' *':''),group);
    const input=node(field.type==='choice'?'select':'input','',group);
    label.htmlFor=input.id='f_'+k;
    input.required=required;input.spellcheck=false;input.autocomplete='off';
    if(field.type==='choice'){
      node('option',t('선택','Choose'),input).value='';
      field.options.forEach(o=>node('option',local(o.label),input).value=o.v);
    }else{
      input.type=field.type==='date'?'date':field.type==='email'?'email':field.type==='phone'?'tel':'text';
      if(field.maxLen)input.maxLength=field.maxLen;
    }
    input.value=values[k]||'';
    input.oninput=()=>{values[k]=E.normalizeValue(field,input.value);ok.checked=false};
    if(field.type!=='choice')input.onblur=()=>{input.value=values[k]||''};
    if(field.type==='choice')input.onchange=()=>{values[k]=input.value;show(5)};
    if(field.help)node('small',local(field.help),group);
    if(k==='p_name')window.VisableCardScan?.mount(group,k,local(field.label),en?'en':'ko',input,'F06');
  }
  if(optional.children.length>1)f.append(optional);
  const msg=node('p','',f);msg.setAttribute('role','alert');
  const confirm=node('label','',f);const ok=node('input','',confirm);ok.type='checkbox';ok.required=true;
  confirm.append(t('원본과 비교해 내용을 확인했습니다.','I checked the entries against my documents.'));
  const submit=node('button',t('신청서 PDF 만들기','Create PDF'),f);submit.className='primary';submit.type='submit';
  f.addEventListener('submit',e=>{
    e.preventDefault();
    const issues=E.validate(form,values,en?'en':'ko').filter(i=>i.level==='error'||['arc','email','date'].includes(i.code));
    if(issues.length){
      const el=$('f_'+issues[0].key);optional.open=true;el?.focus();
      msg.textContent=t('표시된 항목을 확인하세요.','Check the highlighted entry.');return;
    }
    show(6);
  });
  button(t('업무 다시 선택','Choose another service'),()=>show(4),'link');
}
async function makePDF(signal){
  const face=await new FontFace('ExpressNanum','url(assets/forms/fonts/NanumGothic-Regular.ttf)').load();
  signal.throwIfAborted();document.fonts.add(face);
  const ctx=document.createElement('canvas').getContext('2d');
  const spec=schemas[E.editionOf(form,values)];
  const layout=E.layout(spec,E.overlayValues(form,values),(s,size)=>{
    ctx.font=size+'px ExpressNanum';return ctx.measureText(s).width;
  },glyphs);
  if(layout.issues.length){
    const map=E.overlayToField(form);
    const labels=layout.issues.map(i=>form.fields.find(x=>x.key===(map[i.key]||i.key))?.label).filter(Boolean).map(local);
    throw new RangeError([...new Set(labels)].join(', '));
  }
  const bytes=await window.VisableFormPDF({ops:layout.ops,pdf:spec.pdf,pageHeight:spec.pageHeight,ink:spec.ink},signal);
  try{signal.throwIfAborted();return new Blob([bytes],{type:'application/pdf'})}finally{bytes.fill(0)}
}
async function output(signal){
  const status=node('p',t('서식을 만드는 중…','Preparing your form…'));
  const actions=node('section');
  button(t('수정하기','Edit'),()=>show(5),'link');
  try{
    const rendered=await makePDF(signal);
    if(signal.aborted)return;
    blob=rendered;
    url=URL.createObjectURL(blob);
    status.textContent=t('프린터 옆 화면에 QR 코드가 보이면 Print-cess로 인쇄하세요.','Use Print-cess if the screen beside the printer shows a QR code.');
    if(ticket)node('p',t('이미 팩스를 요청했어요. 다시 출력하기 전에 민원실 팩스에서 전송 결과를 확인하세요.','Fax already requested. Check its status before printing another copy.'),actions).setAttribute('role','alert');
    const print=button('',()=>show(7,true),'primary',actions);
    node('span','Print-cess',print);
    print.append(t(' 출력 QR 읽기',' · Scan printer QR'));
    button(t('제주청 민원실 팩스로 보내기','Send to Jeju office fax'),()=>show(8),'',actions);
    const pdf=node('a',t('PDF 열기','Open PDF'),actions);pdf.href=url;pdf.target='_blank';pdf.rel='noopener';
    const download=node('a',t('PDF 저장','Save PDF'),actions);download.href=url;download.download='Visable-'+active+'.pdf';
    node('small',t('PDF를 열면 내용을 확인하거나 직접 인쇄할 수 있어요. 출력 후 서명하고 창구에 제출하세요.','Open the PDF to review or print it. Sign the printout and submit it at the counter.'),actions);
    button(t('작성 종료 및 모두 지우기','Finish and clear'),()=>$('clear').click(),'link',actions);
  }catch(e){
    if(!signal.aborted)status.textContent=e instanceof RangeError&&e.message?t('서식 칸에 맞지 않는 항목 · ','Check field length or characters · ')+e.message:t('PDF를 만들지 못했어요. 입력 내용과 연결을 확인하세요.','PDF failed. Check the fields and connection.');
  }
}
function printer(scanNow){
  const signal=session.signal;
  node('p',t('프린터 옆 Print-cess 화면의 QR을 읽으세요. 연결 후 PDF 전달을 직접 확인합니다.','Scan the QR on the Print-cess screen beside the printer. Confirm before sharing your PDF.'));
  const box=node('section');
  const start=button(t('출력 QR 읽기','Scan printer QR'),scan,'primary');
  const alternate=button(t('대신 팩스로 보내기','Use fax instead'),()=>show(8));
  const back=button(t('출력 방법으로 돌아가기','Back to output'),()=>show(6),'link');
  if(scanNow)scan();
  function scan(){
    start.hidden=true;
    camera(box,1,signal,connect,()=>{
      start.hidden=false;
      return t('QR 코드를 읽지 못했어요. 카메라 권한을 확인하거나 다른 출력 방법을 선택하세요.','Unable to scan. Check camera access or choose another output method.');
    });
  }
  async function connect(c){
    if(!window.jsQR)await new Promise((ok,fail)=>{
      const script=document.createElement('script');script.onload=ok;script.onerror=fail;
      const bundled=new URL('/assets/forms/ocr/jsQR.js',location.origin);
      script.src=bundled.href;
      if(['127.0.0.1','localhost','[::1]'].includes(location.hostname)){
        script.onerror=()=>{script.onerror=fail;script.src='/node_modules/jsqr/dist/jsQR.js'};
      }
      document.head.append(script);
    });
    signal.throwIfAborted();
    const img=c.getContext('2d').getImageData(0,0,c.width,c.height);
    let found;
    try{found=X.printer(window.jsQR(img.data,c.width,c.height)?.data||'')}finally{img.data.fill(0)}
    if(!found){start.hidden=false;box.replaceChildren();node('p',t('Print-cess 출력용 QR을 다시 확인하세요.','Check the Print-cess kiosk QR.'),box);return}
    box.replaceChildren();start.hidden=true;
    const info=node('p',t('프린터 연결 확인 중…','Checking printer…'),box);
    info.setAttribute('role','status');
    box.before(back);info.after(alternate);
    const frame=node('iframe','',box);frame.title='Print-cess';frame.referrerPolicy='no-referrer';
    let ready=false,sent=false,retry;
    const timer=setTimeout(()=>{
      if(ready)return;
      info.textContent=t('아직 연결되지 않았어요. 출력 QR을 다시 읽거나 팩스를 이용하세요.','Still waiting for a connection. Scan the printer QR again or use fax instead.');
      retry=button(t('출력 QR 다시 읽기','Rescan printer QR'),()=>show(7,true),'',box);
      alternate.before(retry);
    },18000);
    signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
    window.addEventListener('message',event=>{
      if(event.origin!==X.origin||event.source!==frame.contentWindow||event.data?.sessionId!==found.id)return;
      if(event.data.kind==='print.accepted.v1'&&sent){
        info.textContent=t('PDF를 넘겼습니다. 아래에서 미리보고 인쇄를 확인하세요.','PDF transferred. Review and confirm printing below.');return;
      }
      if(event.data.kind!=='print.ready.v1'||ready)return;
      ready=true;clearTimeout(timer);retry?.remove();
      info.textContent=t('연결됐습니다. 전달 후 아래에서 출력 여부를 확인하세요.','Connected. Review printing below after transfer.');
      const send=button(t('Print-cess에 PDF 전달','Send PDF to Print-cess'),async()=>{
        send.disabled=true;alternate.hidden=true;
        try{
          const pdf=await makePDF(signal);signal.throwIfAborted();
          sent=true;frame.contentWindow.postMessage({kind:'visable.pdf.v1',sessionId:found.id,file:new File([pdf],'Visable-'+active+'.pdf',{type:'application/pdf'})},X.origin);
        }catch{if(!signal.aborted){alternate.hidden=false;info.textContent=t('전달 실패','Transfer failed')}}
      },'primary',box);
      alternate.before(send);
    },{signal});
    frame.src=found.url;
  }
}
async function fax(signal){
  node('p',t('제주출입국·외국인청 민원인용 팩스','Jeju Immigration Office visitor fax'));
  const number=node('p','064-741-5497');number.style.fontSize='24px';number.style.fontWeight='700';
  const direct=node('section');
  node('h2',t('웹에서 바로 팩스 보내기','Send directly from this website'),direct);
  const status=node('p',t('팩스 이용 가능 여부 확인 중…','Checking fax service…'),direct);
  status.setAttribute('role','status');
  const box=node('section','',direct);
  const mobile=node('section');
  node('h2',t('휴대폰 팩스 앱으로 보내기','Send with a mobile fax app'),mobile);
  node('p',t('휴대폰에 설치한 팩스 앱을 이용해 PDF를 직접 보내세요. 앱의 전송 요금 및 개인정보 처리 조건을 확인하세요. 저장하거나 공유한 PDF는 Visable에서 삭제할 수 없으므로 수령 후 기기 및 앱에서 직접 삭제하세요. 팩스기 앞에서만 전송하고 바로 수령하세요.','Send your PDF using your installed fax app. Check the app’s costs and privacy terms. Visable cannot erase saved or shared PDFs; delete them from your device and fax app after collecting your printout. Stand beside the fax and collect your document promptly.'),mobile);
  const mobileStatus=node('p',t('PDF 준비 중…','Preparing PDF…'),mobile);
  mobileStatus.setAttribute('role','status');
  const confirmed=node('label','',mobile),accept=node('input','',confirmed);accept.type='checkbox';
  confirmed.append(t('외부 앱에 신청서 PDF를 전달하는 데 동의합니다. 앱에서 번호를 다시 확인하겠습니다.','I agree to share the PDF to an external app and will verify the fax number.'));
  let file;
  const sendApp=button(t('팩스 앱에 PDF 공유','Share PDF to fax app'),async()=>{
    if(!accept.checked||!file)return;
    try{
      await navigator.share({files:[file],title:'Visable'});
      if(!signal.aborted)mobileStatus.textContent=t('공유 창에서 선택한 앱을 확인하세요. 팩스 전송 완료 여부는 해당 앱에서 확인해야 합니다.','Check the app selected in the share sheet. Confirm fax delivery in that app.');
    }catch(e){
      if(!signal.aborted&&e.name!=='AbortError')mobileStatus.textContent=t('앱 공유에 실패했습니다. 아래에서 PDF를 저장해 앱에 첨부하세요.','Unable to share. Save the PDF below and attach it in your app.');
    }
  },'primary',mobile);
  sendApp.hidden=true;sendApp.disabled=true;
  accept.onchange=()=>{sendApp.disabled=!accept.checked||!file};
  const save=node('a',t('PDF 저장 후 팩스 앱에서 첨부','Save PDF to attach in fax app'),mobile);save.hidden=true;
  button(t('팩스번호 복사','Copy fax number'),async()=>{
    try{await navigator.clipboard.writeText('0647415497');if(!signal.aborted)mobileStatus.textContent=t('팩스번호를 복사했습니다.','Fax number copied.')}
    catch{if(!signal.aborted)mobileStatus.textContent=t('팩스번호 064-741-5497을 직접 입력하세요.','Enter 064-741-5497 manually.')}
  },'',mobile);
  signal.addEventListener('abort',()=>{file=null},{once:true});
  void (async()=>{
    try{
      const pdf=await makePDF(signal);signal.throwIfAborted();
      file=new File([pdf],'Visable-'+active+'.pdf',{type:'application/pdf'});
      blob=pdf;url=URL.createObjectURL(pdf);
      save.href=url;save.download=file.name;save.hidden=false;
      const shareable=typeof navigator.share==='function'&&typeof navigator.canShare==='function'&&navigator.canShare({files:[file]});
      sendApp.hidden=!shareable;sendApp.disabled=!accept.checked;
      mobileStatus.textContent=shareable?t('공유 메뉴에 팩스 앱이 없으면 PDF를 저장해 앱에서 직접 첨부하세요.','If your fax app is not in the share sheet, save the PDF and attach it in the app.'):t('PDF를 저장하고 팩스 앱에서 직접 첨부하세요.','Save the PDF and attach it in your fax app.');
    }catch{if(!signal.aborted)mobileStatus.textContent=t('PDF 준비에 실패했어요. 출력 방법으로 돌아가 확인하세요.','PDF preparation failed. Return to output and retry.')}
  })();
  button(t('출력 방법으로 돌아가기','Back to output'),()=>show(6),'link');
  const api='/api/express-fax';
  const timeout=ms=> {
    const controller=new AbortController();
    const cancel=()=>controller.abort();
    const timer=setTimeout(cancel,ms);
    signal.addEventListener('abort',cancel,{once:true});
    controller.signal.addEventListener('abort',()=>{
      clearTimeout(timer);signal.removeEventListener('abort',cancel);
    },{once:true});
    return controller.signal;
  };
  try{
    const r=await fetch(api,{signal:timeout(9000),cache:'no-store',redirect:'error'});
    const config=await r.json();signal.throwIfAborted();
    if(!ticket&&(!r.ok||config.state!=='available'))throw Error();
    const local=config.provider==='hylafax';
    status.textContent=ticket?t('이전에 요청한 팩스의 상태만 확인하세요. 다시 보내지 마세요.','Check the previous fax only. Do not resend.'):t(config.ko,config.en);
    if(!ticket)node('p',local?t('PDF가 Visable 서버와 현장 팩스 서버를 거칩니다. 전송 후 취소할 수 없어요. 팩스기 앞에서 바로 수령하세요.','Your PDF passes through Visable and the on-site fax server. Sending cannot be undone. Collect it at the fax machine immediately.'):t('PDF는 Visable 서버와 팝빌을 거칩니다. 팩스 앞에서 바로 수령하세요. 전송 후에는 취소할 수 없습니다.','The PDF passes through Visable and Popbill. Collect it immediately. Sending cannot be undone.'),box);
    const label=node('label',t('현장 일회용 코드','On-site single-use code'),box);
    const code=node('input','',label);code.autocomplete='off';code.spellcheck=false;code.autocapitalize='none';
    code.placeholder=local?'xxxx xxxx xxxx':'';
    if(ticket)label.hidden=true;
    const consent=node('label','',box),check=node('input','',consent);check.type='checkbox';
    consent.append(t('처리 안내와 수신처를 확인하고 PDF 전송에 동의합니다.','I have reviewed the notice and recipient and agree to send this PDF.'));
    const msg=node('p','',box);msg.setAttribute('role','status');
    async function request(action){
      const sending=action==='send';
      const headers={'X-Express-Action':action,'X-Express-Ticket':ticket};
      let body;
      try{
        if(sending){
          body=new Uint8Array(await file.arrayBuffer());
          signal.throwIfAborted();
          headers['Content-Type']='application/octet-stream';headers['X-Express-Confirm']='yes';
        }
        const response=await fetch(api,{method:'POST',headers,body,signal:timeout(sending?30000:12000),cache:'no-store',redirect:'error'});
        const {state}=await response.json();
        if(!response.ok&&(!sending||!['denied','invalid','not_configured','limited','used'].includes(state)))return 'unknown';
        return state;
      }finally{body?.fill(0)}
    }
    const send=button(t('팩스 전송 확인','Confirm fax'),async()=>{
      if(ticket||send.disabled)return;
      if(!file){msg.textContent=t('PDF 준비 상태를 확인하세요.','Check that your PDF is ready.');return}
      const entered=code.value.replace(/\s/g,'').toLowerCase();
      if(!check.checked||!(local?/^[a-f0-9]{12}$/:/^[a-f0-9]{24}$/).test(entered)){msg.textContent=t('코드와 동의를 확인하세요.','Check the code and consent.');return}
      ticket=entered;send.disabled=code.disabled=true;
      msg.textContent=t('처리 중…','Sending…');
      const state=await request('send').catch(()=>'unknown');
      if(signal.aborted)return;
      if(state==='limited'){
        ticket='';msg.textContent=t('발송 한도에 도달해 보내지 않았어요. 다른 출력 방법을 선택하세요.','Fax limit reached. Nothing sent. Choose another print option.');return;
      }
      if(['denied','invalid','not_configured'].includes(state)){
        ticket='';send.disabled=code.disabled=false;
        msg.textContent=t('이 요청을 접수하지 못했어요. 이전에 보냈다면 수신기를 먼저 확인하세요.','Request rejected. Check the machine before trying again if you sent a previous request.');return;
      }
      code.value='';label.hidden=consent.hidden=send.hidden=true;
      msg.textContent=state==='pending'?t('전송 대기 중입니다.','Queued.'):t('상태 미확인. 다시 보내지 마세요.','Unconfirmed. Do not resend.');
      poll.hidden=false;
      schedule();
    },'primary',box);
    let attempts=0,timer;
    function schedule(){
      if(attempts++<5)timer=setTimeout(()=>poll.click(),8000);
    }
    signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
    const poll=button(t('전송 상태 확인','Check delivery'),async()=>{
      clearTimeout(timer);poll.disabled=true;
      const state=await request('status').catch(()=>'unknown');
      if(signal.aborted)return;
      poll.disabled=false;
      if(state==='pending'){
        msg.textContent=t('전송 중입니다. 다시 보내지 마세요.','Still in progress. Do not resend.');
        schedule();
      }else if(state==='delivered'){
        msg.textContent=t('팩스 전송망에서 수신을 확인했어요. 기기에서 인쇄됐는지 확인하고 서류를 가져가세요. 민원 접수는 별도입니다.','The fax network reports delivery. Check the machine for your printout. This is not a filing.');
      }else if(state==='failed'){
        msg.textContent=t('전송에 실패했어요. 수신기와 출력물을 확인한 뒤 다른 출력 방법을 선택하세요.','Delivery failed. Check the machine before choosing another print option.');
      }else{
        msg.textContent=t('전송 결과를 확인할 수 없어요. 다시 보내지 말고 연결이 돌아오면 상태를 확인하세요.','Result unknown. Do not resend. Check delivery when reconnected.');
      }
    },'',box);
    poll.hidden=!ticket;send.hidden=consent.hidden=!!ticket;
  }catch{
    if(signal.aborted)return;
    status.textContent=ticket?t('이전 전송 결과를 확인할 수 없어요. 다시 보내지 말고 수신기를 확인하세요.','Previous delivery unknown. Check the machine. Do not resend.'):t('지금은 웹에서 팩스를 보낼 수 없어요. 아래 팩스 앱이나 다른 출력 방법을 이용하세요.','Direct fax is unavailable. Use a fax app below or another print option.');
    if(ticket)button(t('상태 다시 확인','Check again'),()=>show(8),'',box);
  }
}
try{
  $('lang').disabled=true;
  const [defs,data,charset]=await Promise.all(['data/form_definitions.json','data/form_schemas.json','assets/forms/fonts/NanumGothic-Regular.charset.json'].map(async p=>(await fetch(p)).json()));
  forms=defs.forms;schemas=data.forms;glyphs=E.makeGlyphChecker(charset);show(0);
}catch{main.replaceChildren();warn(t('준비에 실패했어요. 새로고침하세요.','Loading failed. Reload the page.'))}
})();
