import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inspect,wav,benchmark} from './web/local.mjs'
const profile=JSON.parse(readFileSync(new URL('./web/profile.json',import.meta.url)))
for (const [language,items] of Object.entries(profile)) {
  test(language+' profile',()=>{
    for(const [intent,codes] of Object.entries({extension:['D-2'],change:['F-4'],documents:['E-7'],complex:['D-2','F-4']})){
      assert.deepEqual(inspect(items[intent]),{language,codes,intent})
    }
  })
}
test('withhold identifier-like input before classification',()=>{
  for(const x of ['０１０-１２３４-５６７８','số hộ chiếu','passport number','t@example.invalid','M123A4567','여권 번호']){
    assert.deepEqual(inspect('D-2 '+x),{intent:'private',codes:[],language:'?'})
  }
})
test('no guessing spoken numbers or truncating subtypes',()=>{
  assert.deepEqual(inspect('D two, F-4-xyz, D-2-1234').codes,[])
  assert.deepEqual(inspect('Ｄ-２-１ 연장').codes,['D-2-1'])
  assert.equal(inspect('help').intent,'help')
  assert.equal(inspect('help D-2').intent,'unknown')
})
test('15 seconds PCM16 maximum', async()=>{
  const blob=wav(Float32Array.of(-2,2,...new Array(12000).fill(0)))
  const view=new DataView(await blob.arrayBuffer())
  assert.equal(view.getUint32(24,true),8000)
  assert.equal(view.getInt16(44,true),-32768)
  assert.equal(view.getInt16(46,true),32767)
  assert.equal(wav(new Float32Array(150000)).size,240044)
})
test('benchmark counts exact code drift and exports aggregates only',()=>{
  let n=0
  const clock=()=>++n
  assert.deepEqual(benchmark(profile,'iphone12',clock),{
    schema:'artemis-edge-rules/1',device_reported:'iphone12',
    total:1200,pass:1200,code_errors:0,batch_size:12,batch_ms:{p50:1,p95:1}
  })
  const edited=JSON.parse(JSON.stringify(profile))
  edited.en.extension=edited.en.extension.replace('D-2','D-4')
  const result=benchmark(edited,'user@example.invalid',clock)
  assert.equal(result.pass,1100)
  assert.equal(result.code_errors,100)
  assert.equal(result.device_reported,'unknown')
  assert.ok(!JSON.stringify(result).includes('D-4'))
})

import {deviceReadings} from './web/local.mjs'
test('manual readings cannot contain a prompt and do not invent absent metrics',()=>{
  const r=deviceReadings({batteryDrop:'0',asrMs:'71.5',other:'secret'})
  assert.equal(r.batteryDrop,0)
  assert.equal(r.asrMs,71.5)
  assert.equal(r.firstTokenMs,null)
  assert.ok(!JSON.stringify(r).includes('secret'))
  for (const entry of [{thermalPeak:'4'},{peakMiB:'010-1234-5678'},{correctOutOf12:'12.5'}]) {
    assert.throws(()=>deviceReadings(entry),RangeError)
  }
})

import {environmentFields,evaluateReport,validateReport} from './web/local.mjs'
test('environment fields are bounded and absent stays unmeasured',()=>{
  const env=environmentFields({iosVersion:'26.1',freeStorageMiB:'40960',batteryHealthPercent:'91',network:'offline',engine:'safari'})
  assert.deepEqual(env,{charging:'unknown',lowPowerMode:'unknown',network:'offline',engine:'safari',
    iosVersion:'26.1',freeStorageMiB:40960,batteryHealthPercent:91})
  assert.equal(environmentFields({}).iosVersion,null)
  for (const entry of [{iosVersion:'26.1; rm'},{batteryHealthPercent:'101'},{network:'lte'},{freeStorageMiB:'-1'}]) {
    assert.throws(()=>environmentFields(entry),RangeError)
  }
})
test('export validator and criteria never call missing readings a pass',()=>{
  let n=0
  const report=benchmark(profile,'iphone12',()=>++n)
  report.manualReadings=deviceReadings({})
  report.environment=environmentFields({})
  report.verdict=evaluateReport(report)
  assert.equal(report.verdict.overall,'incomplete')
  assert.deepEqual(validateReport(report),{ok:true,problems:[]})
  const full={...report,
    manualReadings:deviceReadings({peakMiB:'100',coldStartMs:'1',firstTokenMs:'1',tokensPerSecond:'1',
      asrMs:'1',batteryDrop:'1',thermalPeak:'1',correctOutOf12:'12'}),
    environment:environmentFields({iosVersion:'26.1',freeStorageMiB:'1',batteryHealthPercent:'90'})}
  full.verdict=evaluateReport(full)
  assert.equal(full.verdict.overall,'pass')
  assert.equal(validateReport(full).ok,true)
  assert.equal(validateReport({...full,prompt:'secret'}).ok,false)
  assert.equal(validateReport({...full,pass:1201}).ok,false)
  assert.equal(validateReport({...full,verdict:{...full.verdict,overall:'pass',rules:'fail'}}).ok,false)
  const drifted={...full,pass:1199,code_errors:1}
  drifted.verdict=evaluateReport(drifted)
  assert.equal(drifted.verdict.overall,'fail')
  assert.equal(validateReport(drifted).ok,true)
})

test('Unicode separators and incomplete device exports',()=>{
  for(const digits of ['010\u200b1234\u200b5678','010‑1234‑5678','٠١٠−١٢٣٤−٥٦٧٨'])
    assert.equal(inspect('D-2 '+digits).intent,'private')
  const base=benchmark(profile,'iphone12')
  assert.equal(validateReport({...base,code_errors:1}).ok,false)
  const sparse={...base,manualReadings:{correctOutOf12:12,thermalPeak:1},environment:{}}
  assert.equal(evaluateReport(sparse).overall,'incomplete')
  assert.equal(validateReport(sparse).ok,false)
})
