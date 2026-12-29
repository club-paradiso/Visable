import {inspect,wav,benchmark,deviceReadings,environmentFields,evaluateReport,validateReport} from './local.mjs'
const $ = id=>document.getElementById(id)
const mode=$('mode'), lang=$('lang'), sample=$('sample'), go=$('go'), player=$('player')
const profile=await (await fetch('/profile.json')).json()
const prompts={local:'기기에서 분류',hybrid:'예문으로 Core 확인',server:'녹음 시작'}
const scope={
  local:'기기에서만 문장을 분류합니다. 사용법은 ‘도움말’을 입력하세요.',
  hybrid:'선택한 예문의 번호와 언어만 Core 연결 장치에 보냅니다.',
  server:'아래 문장만 읽으세요. 최대 15초 후 녹음이 개인망 Voice 서버로 전송됩니다.'
}
const label={extension:'연장',change:'변경',documents:'서류',complex:'복합 질문',unknown:'분류 불가'}
const show = s=>{$('result').textContent=s}
let epoch=0, stream, recorder, context, controller, timer, clip, proof, url, expiry
function clearAudio(){
  player.pause(); player.removeAttribute('src'); player.load(); player.hidden=true
  if(url) URL.revokeObjectURL(url)
  url=null
}
function stopMic(){
  clearTimeout(timer)
  stream?.getTracks().forEach(t=>t.stop())
  if(context)context.close().catch(()=>{})
  stream=recorder=context=null
}
function reset(){
  ++epoch
  controller?.abort(); stopMic(); clearAudio(); clearTimeout(expiry)
  proof=clip=null; $('confirm').hidden=true
  go.disabled=false; go.textContent=prompts[mode.value]
  $('scope').textContent=scope[mode.value]
  $('keybox').hidden=mode.value==='local'
  $('text').readOnly=mode.value!=='local'
  $('text').value=profile[lang.value][sample.value]
  show('')
}
for(const el of [lang,sample,mode]) el.onchange=reset
mode.onchange=()=>{$('key').value='';reset()}
$('reset').onclick=$('no').onclick=reset
function leave(){reset();$('key').value=''}
window.addEventListener('pagehide',leave)
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()})
function fail(id){
  if(id!==epoch)return
  reset();show('연결 또는 녹음 실패 · 답변 보류. 키와 네트워크, 마이크 권한을 확인하세요.')
}
async function submit(id){
  go.disabled=true
  $('confirm').hidden=true
  const voice=mode.value==='server', start=performance.now()
  const ac=new AbortController()
  controller=ac
  const timeout=setTimeout(()=>ac.abort(),58000)
  show('처리 중…')
  try{
    const headers={'Content-Type':voice?'audio/wav':'application/json',Authorization:'Bearer '+$('key').value}
    if(proof)headers['X-Confirm']=proof
    const response=await fetch(voice?'/turn/'+lang.value:'/ask',{
      method:'POST',headers,credentials:'omit',cache:'no-store',redirect:'error',signal:ac.signal,
      body:voice?clip:JSON.stringify({lang:lang.value,id:sample.value})
    })
    if(!response.ok)throw Error()
    const payload=voice?await response.blob():await response.json()
    if(id!==epoch)return
    const elapsed=Math.round(performance.now()-start)+' ms · 요청부터 수신 완료'
    if(!voice){
      show([payload.disclosure,payload.answer,payload.citations?.join(', '),payload.as_of,elapsed].filter(Boolean).join('\n'))
    }else{
      proof=response.headers.get('X-Confirm')
      if(!proof)clip=null
      $('confirm').hidden=!proof
      if(proof)expiry=setTimeout(reset,85000)
      url=URL.createObjectURL(payload);player.src=url;player.hidden=false
      player.play().catch(()=>{})
      show(elapsed)
    }
    go.disabled=!!proof;go.textContent=prompts[mode.value]
  }catch{fail(id)}finally{clearTimeout(timeout)}
}
$('yes').onclick=()=>{
  if(!proof||$('confirm').hidden)return
  clearTimeout(expiry);clearAudio();submit(epoch)
}
async function record(id){
  const audio=new AudioContext()
  context=audio
  await audio.resume()
  if(id!==epoch)return
  await audio.audioWorklet.addModule('/pcm.js')
  if(id!==epoch)return
  const mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}})
  if(id!==epoch){mic.getTracks().forEach(t=>t.stop());return}
  stream=mic
  const source=audio.createMediaStreamSource(mic)
  const node=new AudioWorkletNode(audio,'edge-pcm',{channelCount:1,channelCountMode:'explicit'})
  const parts=[],rate=audio.sampleRate
  node.port.onmessage=e=>{if(id===epoch && stream===mic)parts.push(e.data)}
  source.connect(node).connect(audio.destination)
  recorder=async()=>{
    if(id!==epoch || !recorder)return
    go.disabled=true
    node.port.close();source.disconnect();node.disconnect();stopMic()
    try{
      const frames=parts.reduce((n,p)=>n+p.length,0)
      if(frames<rate*0.15)throw Error()
      const render=new OfflineAudioContext(1,Math.min(120000,Math.ceil(frames*8000/rate)),8000)
      const pcm=render.createBuffer(1,frames,rate)
      let offset=0
      for(const part of parts){pcm.copyToChannel(part,0,offset);offset+=part.length}
      const input=render.createBufferSource()
      input.buffer=pcm;input.connect(render.destination);input.start()
      const decoded=await render.startRendering()
      if(id!==epoch)return
      clip=wav(decoded.getChannelData(0))
      await submit(id)
    }catch{fail(id)}
  }
  timer=setTimeout(recorder,15000)
  go.disabled=false;go.textContent='끝내고 전송';show('녹음 중 · 중단하면 폐기합니다.')
}
go.onclick=async()=>{
  if(recorder)return recorder()
  const id=++epoch
  clearAudio()
  const l=lang.value, text=$('text').value
  if(mode.value==='local'){
    const {intent,codes,language}=inspect(text)
    if(intent==='private'){$('text').value='';return show('개인정보 패턴 감지 · 입력 폐기')}
    if(intent==='help')return show(profile[l].help)
    return show([language,label[intent],...codes].join(' · ')+'\n'+profile[l].hold)
  }
  if(!/^[a-zA-Z0-9]{32,128}$/.test($('key').value))return show('연구 단말 키를 확인하세요.')
  go.disabled=true
  if(mode.value==='hybrid'){
    const check=inspect(text)
    if(check.language!==l || check.intent!==sample.value || text!==profile[l][sample.value])return fail(id)
    return submit(id)
  }
  try{await record(id)}catch{fail(id)}
}
let report
$('device').onchange=()=>{
  $('readings').reset()
  $('environment').reset()
  report=null
  $('metrics').textContent=''
  $('export').disabled=true
}
$('bench').onclick=()=>{
  report=benchmark(profile,$('device').value)
  report.offlineAtRun = !navigator.onLine
  report.cacheControlled = Boolean(navigator.serviceWorker?.controller)
  const {pass,total,code_errors,batch_ms}=report
  const format=ms=>ms===0?'시계 분해능 미만':ms+' ms'
  $('metrics').textContent=pass+' / '+total+' · 코드 오류 '+code_errors+'건 · 12문장 처리 시간 중앙값 '+format(batch_ms.p50)+' · 95백분위 '+format(batch_ms.p95)
  $('export').disabled=false
}
$('export').onclick=()=>{
  if(!report)return
  try {
    report.manualReadings=deviceReadings(Object.fromEntries(new FormData($('readings'))))
    report.environment=environmentFields(Object.fromEntries(new FormData($('environment'))))
    report.verdict=evaluateReport(report)
    if(!validateReport(report).ok)throw new RangeError('invalid report')
  } catch {
    $('metrics').textContent='실측값과 실행 환경의 단위와 범위를 확인하세요.'
    return
  }
  const link=document.createElement('a')
  const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  link.href=url
  link.download='artemis-edge-rules.json'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
// A native lab link preselects a fixture. It cannot supply credentials or submit.
function selectExample(){
  const handoff=/^#extension-(ko|en|vi)$/.exec(location.hash)
  if(!handoff)return
  mode.value='hybrid';lang.value=handoff[1];sample.value='extension'
  history.replaceState(null,'','/')
  leave()
}
window.addEventListener('hashchange',selectExample)
selectExample()
reset();$('bench').disabled=false
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('/sw.js').then(()=>navigator.serviceWorker.ready)
    .then(()=>{$('cache').textContent='오프라인 준비됨'}).catch(()=>{})
}
