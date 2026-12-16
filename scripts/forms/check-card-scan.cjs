// node scripts/forms/check-card-scan.cjs — synthetic camera and OCR, no network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const core = require('../../assets/js/address-ocr-core.js');
const source = fs.readFileSync('assets/js/form-card-scan.js','utf8');
assert.doesNotMatch(source,/fetch\(|XMLHttpRequest|sendBeacon|localStorage|sessionStorage|indexedDB|console\.|toDataURL/);
const html=fs.readFileSync('form-helper.html','utf8');
assert.match(html,/connect-src 'self' blob:/);
assert.doesNotMatch(html,/cdn\.jsdelivr/);
assert.match(html,/form-card-scan\.js/);
assert.match(fs.readFileSync('assets/js/form-helper-app.js','utf8'),/VisableCardScan\?\.mount/);
let crop, stopped=0, dialog, result, signal, canvas, events=0;
const handlers={};
const media={getTracks:()=>[{stop(){stopped++}}]};
const navigator={mediaDevices:{getUserMedia:async()=>media}};
function element(tag) {
  return {tag,style:{},children:[],value:'',videoWidth:1800,videoHeight:900,
    setAttribute(){},append(...nodes){this.children.push(...nodes)},focus(){},
    showModal(){dialog=this},close(){},remove(){},play:async()=>{},
    getContext(){return {drawImage:(_, ...args)=>{crop=args}}}};
}
const document={body:element('body'),createElement:element,
  addEventListener:(k,v)=>handlers[k]=v,removeEventListener:k=>delete handlers[k]};
const window={JusoOCRCore:core,HTMLDialogElement:class {showModal(){}},addEventListener:(k,v)=>handlers[k]=v};
const fake={reader(s,extract){signal=s;return {recognize(c){canvas=c;return extract(...result)}}}};
vm.runInNewContext(source.replace("import('./form-scan-batch.mjs')",'fake'),
  {document,window,navigator,AbortController,Event,setTimeout,clearTimeout,fake});
function create(key){
  const box=element('div'),field={value:'original',isConnected:true,focus(){},dispatchEvent(){events++}};
  window.VisableCardScan.mount(box,key,key,'en',field);
  return [box.children[0],field];
}
async function run(){
  assert.equal(create('new_address')[0],undefined);
  assert.equal(create('passport_no')[0],undefined);
  for (const [key,raw,expected,score=88] of [
    ['korean_address','제주특별자치도 제주시 가상로 12','제주특별자치도 제주시 가상로 12'],
    ['korean_address','제주시 가상로 12\n제주시 예시길 13',''],
    ['korean_address','제주시 예시길 3 000000-5000000',''],
    ['korean_address','제주시 예시길 3','',15],
    ['arc_no','000000 5000000','000000-5000000'],
    ['arc_no','000000-1000000',''],
    ['nationality','EXAMPLE','EXAMPLE'],['surname','sample','SAMPLE'],['given','A0','']
  ]) {
    const [open,field]=create(key);
    open.onclick(); const [, , ,video,,input,apply,start,read,close]=dialog.children;
    result=[raw,score]; const before=events; stopped=0;
    await start.onclick();await read.onclick();
    assert.deepEqual(crop,[0,300,1800,300,0,0,1800,300]);
    assert.equal(video.srcObject,null); assert.equal(stopped,1);
    assert.equal(canvas.width,0); assert.ok(signal.aborted);
    assert.equal(field.value,'original');assert.equal(input.value,expected);
    if (expected) { assert.equal(apply.hidden,false); apply.onclick(); assert.equal(field.value,expected); }
    else { assert.equal(apply.hidden,true); close.onclick(); }
    assert.equal(events,before+Number(Boolean(expected))); assert.equal(input.value,'');
  }
  for(const event of ['visibilitychange','pagehide']) {
    stopped=0; create('surname')[0].onclick(); await dialog.children[7].onclick();
    document.hidden=true; handlers[event](); document.hidden=false; assert.equal(stopped,1);
  }
  let resolve;
  navigator.mediaDevices.getUserMedia=()=>new Promise(done=>resolve=done);
  stopped=0; create('surname')[0].onclick(); const pending=dialog.children[7].onclick();
  dialog.children[9].onclick(); resolve(media); await pending;
  assert.equal(stopped,1);
  console.log('PASS: 9 OCR fixtures, field restrictions, crop, review, cleanup, late permission');
}
run().catch(e=>{console.error(e);process.exitCode=1});
