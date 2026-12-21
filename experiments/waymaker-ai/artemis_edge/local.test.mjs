import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {inspect,wav} from './web/local.mjs'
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
