const rules = [
  ['extension', /연장|extend|extension|gia hạn/i],
  ['change', /변경|change|chuyển/i],
  ['documents', /서류|documents?|giấy tờ/i],
  ['help', /^(도움말|help|trợ giúp)$/i]
]
export function inspect(input) {
  const text = input.normalize('NFKC').trim()
  if (/[@]|https?:|여권\s*번호|passport\s*(number|no)|số hộ chiếu|\p{Nd}(?:[\s.()+\p{Pd}\p{Cf}−]*\p{Nd}){6}|[a-z]\d{3}[a-z]\d{4}/iu.test(text)) {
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

// Environment recorded before a device run (SETUP.md): OS version, free
// storage and battery health first, plus the conditions that change how a
// reading may be read. Bounded enums/numbers only; absent stays null and is
// never presented as a measurement.
export function environmentFields(fields) {
  const enums = {charging:['yes','no','unknown'],lowPowerMode:['yes','no','unknown'],
    network:['offline','wifi','other','unknown'],engine:['safari','chromium','webkit','other','unknown']}
  const result = {}
  for (const [name,allowed] of Object.entries(enums)) {
    const raw = fields[name]
    if (raw === '' || raw === undefined) { result[name]='unknown'; continue }
    if (!allowed.includes(raw)) throw new RangeError('Invalid environment field')
    result[name]=raw
  }
  const version = fields.iosVersion
  if (version === '' || version === undefined) result.iosVersion=null
  else if (!/^\d{1,2}(?:\.\d{1,2}){0,2}$/.test(version)) throw new RangeError('Invalid environment field')
  else result.iosVersion=version
  for (const [name,max] of Object.entries({freeStorageMiB:1048576,batteryHealthPercent:100})) {
    const raw = fields[name]
    if (raw === '' || raw === undefined) { result[name]=null; continue }
    if (!/^\d{1,7}$/.test(raw) || Number(raw)>max) throw new RangeError('Invalid environment field')
    result[name]=Number(raw)
  }
  return result
}

const READING_LIMITS = {peakMiB:8192,coldStartMs:600000,firstTokenMs:600000,tokensPerSecond:10000,
  asrMs:600000,batteryDrop:100,thermalPeak:3,correctOutOf12:12}

// Lab pass criteria over entered values only. A missing reading is
// 'incomplete', never a pass and never a measurement. thermalPeak uses the
// RESULTS.md stop rule (do not start another repeat at 2 or above).
export function evaluateReport(report) {
  const rules = report.pass===report.total && report.code_errors===0 ? 'pass' : 'fail'
  const readings = report.manualReadings
  let readingVerdict = 'incomplete'
  if (readings && Object.keys(READING_LIMITS).every(k=>Number.isFinite(readings[k]))) {
    readingVerdict = readings.correctOutOf12===12 && readings.thermalPeak<=1 ? 'pass' : 'fail'
  }
  const env = report.environment
  const environment = report.device_reported!=='unknown' && env &&
    typeof env.iosVersion==='string' && Number.isFinite(env.freeStorageMiB) && Number.isFinite(env.batteryHealthPercent)
    ? 'pass' : 'incomplete'
  const parts = [rules,readingVerdict,environment]
  return {rules,readings:readingVerdict,environment,
    overall:parts.includes('fail') ? 'fail' : parts.every(v=>v==='pass') ? 'pass' : 'incomplete',
    scope:'entered_values_only'}
}

// Strict validator for an exported report file, so a saved JSON can be
// checked later without trusting whoever produced it. Unknown keys (a
// prompt, a key, a free-text log) are a failure, not ignored.
export function validateReport(report) {
  const problems = []
  const bad = name => problems.push(name)
  if (!report || typeof report!=='object' || Array.isArray(report)) return {ok:false,problems:['not_an_object']}
  const allowed = ['schema','device_reported','total','pass','code_errors','batch_size','batch_ms',
    'offlineAtRun','cacheControlled','manualReadings','environment','verdict']
  for (const key of Object.keys(report)) if (!allowed.includes(key)) bad('unknown_key:'+key)
  if (report.schema!=='artemis-edge-rules/1') bad('schema')
  if (!['iphone12','simulator','other','unknown'].includes(report.device_reported)) bad('device_reported')
  if (report.total!==1200 || report.batch_size!==12) bad('total')
  for (const name of ['pass','code_errors']) {
    if (!Number.isInteger(report[name]) || report[name]<0 || report[name]>1200) bad(name)
  }
  if (report.pass + report.code_errors > report.total) bad('inconsistent_counts')
  const ms = report.batch_ms
  if (!ms || typeof ms!=='object' || Object.keys(ms).some(k=>!['p50','p95'].includes(k)) ||
      ![ms.p50,ms.p95].every(v=>typeof v==='number' && Number.isFinite(v) && v>=0) || ms.p50>ms.p95) bad('batch_ms')
  for (const name of ['offlineAtRun','cacheControlled']) {
    if (name in report && typeof report[name]!=='boolean') bad(name)
  }
  if ('manualReadings' in report) {
    const r = report.manualReadings
    if (!r || typeof r!=='object' ||
        Object.keys(r).sort().join()!==Object.keys(READING_LIMITS).sort().join() ||
        Object.entries(READING_LIMITS).some(([name,max])=>r[name]!==null &&
          (typeof r[name]!=='number' || !Number.isFinite(r[name]) || r[name]<0 || r[name]>max ||
           (['thermalPeak','correctOutOf12'].includes(name) && !Number.isInteger(r[name]))))) bad('manualReadings')
  }
  if ('environment' in report) {
    try {
      const env = report.environment
      const rebuilt = environmentFields({charging:env?.charging,lowPowerMode:env?.lowPowerMode,
        network:env?.network,engine:env?.engine,
        iosVersion:env?.iosVersion ?? '',freeStorageMiB:env?.freeStorageMiB==null?'':String(env.freeStorageMiB),
        batteryHealthPercent:env?.batteryHealthPercent==null?'':String(env.batteryHealthPercent)})
      if (JSON.stringify(rebuilt)!==JSON.stringify(env)) bad('environment')
    } catch { bad('environment') }
  }
  if ('verdict' in report && !problems.length) {
    if (JSON.stringify(report.verdict)!==JSON.stringify(evaluateReport(report))) bad('verdict')
  }
  return {ok:problems.length===0,problems}
}
