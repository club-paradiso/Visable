const rules = [
  ['extension', /연장|extend|extension|gia hạn/i],
  ['change', /변경|change|chuyển/i],
  ['documents', /서류|documents?|giấy tờ/i],
  ['help', /^(도움말|help|trợ giúp)$/i]
]
export function inspect(input) {
  const text = input.normalize('NFKC').trim()
  if (/[@]|https?:|여권\s*번호|passport\s*(number|no)|số hộ chiếu|\p{Nd}(?:[\s.()+-]*\p{Nd}){6}|[a-z]\d{3}[a-z]\d{4}/iu.test(text)) {
    return {intent:'private', codes:[], language:'?'}
  }
  const language = /[가-힣]/.test(text) ? 'ko' :
    /[đăâêôơưà-ÿạ-ỹ]/i.test(text) ? 'vi' : /[a-z]{2}/i.test(text) ? 'en' : '?'
  const codes = [...new Set([...text.toUpperCase().matchAll(/(?:^|[^A-Z0-9-])([A-Z]-\d{1,2}(?:-\d{1,2})?)(?![A-Z0-9-])/g)].map(m=>m[1]))]
  const complex = codes.length > 1 || /난민|소송|불복|refugee|appeal|tị nạn|khiếu nại/i.test(text)
  return {language, codes, intent:complex ? 'complex' : rules.find(([,r])=>r.test(text))?.[0] || 'unknown'}
}

export function wav(samples) {
  const n = Math.min(120000, samples.length)
  const buffer = new ArrayBuffer(44 + 2*n), v = new DataView(buffer)
  const put = (offset,s) => [...s].forEach((c,i)=>v.setUint8(offset+i,c.charCodeAt(0)))
  put(0,'RIFF'); v.setUint32(4,36+2*n,true); put(8,'WAVEfmt ')
  v.setUint32(16,16,true); v.setUint16(20,1,true); v.setUint16(22,1,true)
  v.setUint32(24,8000,true); v.setUint32(28,16000,true); v.setUint16(32,2,true)
  v.setUint16(34,16,true); put(36,'data'); v.setUint32(40,2*n,true)
  for (let i=0;i<n;i++) v.setInt16(44+i*2,Math.max(-32768,Math.min(32767,samples[i]*32768)),true)
  return new Blob([buffer],{type:'audio/wav'})
}

// Time batches to tolerate coarse browser clocks. Fixed samples only.
export function benchmark(profile, device='unknown', clock=()=>performance.now()) {
  const expected={extension:'D-2',change:'F-4',documents:'E-7',complex:'D-2,F-4'}
  const durations=[]
  let pass=0, codeErrors=0
  for(let i=0;i<100;i++){
    const start=clock()
    for(const lang of ['ko','en','vi'])for(const [intent,codes] of Object.entries(expected)){
      const result=inspect(profile[lang][intent])
      if(result.codes.join(',')!==codes)codeErrors++
      else if(result.language===lang && result.intent===intent)pass++
    }
    durations.push(clock()-start)
  }
  durations.sort((a,b)=>a-b)
  return {
    schema:'artemis-edge-rules/1',device_reported:['iphone12','simulator','other'].includes(device)?device:'unknown',
    total:1200,pass,code_errors:codeErrors,batch_size:12,
    batch_ms:{p50:Number(durations[49].toFixed(3)),p95:Number(durations[94].toFixed(3))}
  }
}

// Copy only bounded readings from the native harness. Never include prompts,
// microphone data, server addresses, device identifiers or a free-text log.
export function deviceReadings(fields) {
  const limits = {peakMiB:8192,coldStartMs:600000,firstTokenMs:600000,tokensPerSecond:10000,
    asrMs:600000,batteryDrop:100,thermalPeak:3,correctOutOf12:12}
  const result = {}
  for (const [name,max] of Object.entries(limits)) {
    const raw=fields[name]
    if(raw === '' || raw === undefined){result[name]=null;continue}
    if(!/^\d{1,6}(?:\.\d{1,3})?$/.test(raw) || Number(raw)>max ||
       (['thermalPeak','correctOutOf12'].includes(name) && !Number.isInteger(Number(raw)))) {
      throw new RangeError('Invalid reading')
    }
    result[name]=Number(raw)
  }
  return result
}
