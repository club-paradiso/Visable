// Synthetic state only. Exercise the production cleanup and export paths in Node.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const formEngine = require('../../assets/js/form-engine.js');
const read = name => fs.readFileSync('assets/js/'+name+'.js','utf8');
const listeners = {}, revoked = [];
let camera = 0, docs = 0, confirmed = false, clicked = 0, complete;
const window = {
  addEventListener(name,fn){listeners[name]=fn}, confirm:()=>confirmed,
  VisableFormEngine:formEngine,
  VisableCardScan:{close(){camera++}}, VisableFormDocuments:{reset(){docs++}},
  VisableFormPDF:()=>new Promise(resolve=>complete=resolve)
};
function node(){
  const input={value:'sample',removeAttribute(){}}, canvas={width:60,height:80};
  return {input,canvas,hidden:true,getContext(){return {}},remove(){},setAttribute(){},focus(){},
    click(){clicked++},appendChild(){},replaceChildren(){this.empty=true},
    querySelectorAll(q){return q==='canvas'?[canvas]:[input]}};
}
const document={readyState:'loading',addEventListener(){},createElement:node,body:node(),getElementById:()=>null};
const context={window,document,location:{search:''},URLSearchParams,AbortController,Blob,setTimeout,clearTimeout,
  URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:u=>revoked.push(u)}};
vm.runInNewContext(read('form-helper-app').replace('  window.VisableFormHelper = app;',`
  go = function(){};
  window.test = {app,els,finishSession};
`),context);
const {app,els,finishSession}=window.test, st=app.state;
app.data.defs = { forms: { F01: {
  schema: 'synthetic',
  steps: [{ id: 'details' }],
  fields: [{ key: 'surname', step: 'details', type: 'text', map: 'surname', label: 'Surname' }]
} } };
app.data.schemas = { forms: { synthetic: {
  pdf: 'synthetic.pdf',
  overlay: { surname: { x: 10, y: 10, maxWidth: 100 } }
} } };
function startSyntheticForm(record) {
  st.formId = 'F01';
  st.values = { F01: record };
  st.measure = (text, size) => text.length * size;
}
for(const name of 'home explain edit review preview sheet exportDialog resetDialog finishStatus'.split(' ')) els[name]=node();
async function check(){
  const record={surname:'sample'};
  startSyntheticForm(record);
  st.values.F04 = { addr: 'sample' };
  st.query = 'sample';
  st.ops.push({text:'sample'}); st.validation.push('sample'); st.issues.push('sample');
  finishSession();
  assert.equal(record.surname,'sample'); assert.equal(docs,0);
  const task=app.exportPdf();
  assert.equal(typeof complete, 'function');
  assert.equal(st.ops[0].text, 'sample');
  confirmed=true; finishSession();
  const bytes=new Uint8Array([1,2,3]); complete(bytes); await task;
  assert.equal(clicked,0); assert.ok(bytes.every(n=>!n));
  assert.equal(camera,1);assert.equal(docs,1);
  assert.equal(Object.keys(st.values).length,0);assert.equal(record.surname,undefined);
  assert.equal(st.ops.length+st.validation.length+st.issues.length,0);
  assert.equal(st.screen,'home');assert.equal(st.query,'');assert.equal(st.formId,null);
  for(const panel of [els.edit,els.review,els.preview,els.sheet]){
    assert.ok(panel.empty);assert.equal(panel.input.value,'');assert.equal(panel.canvas.width,0);
  }
  startSyntheticForm({ surname: 'sample' });
  complete = undefined;
  const normal=app.exportPdf();
  assert.equal(typeof complete, 'function');
  bytes.fill(2);complete(bytes);await normal;
  assert.equal(clicked,1);assert.ok(bytes.every(n=>!n));assert.ok(app.lastExport);
  listeners.pagehide();listeners.pagehide();
  assert.deepEqual(revoked,['blob:test']);assert.equal(app.lastExport,undefined);
  const files=[{file:{},draft:'sample',drafts:new Map([[1,'sample']]),results:new Map([[1,'sample']])},{file:{}}];
  const original=files[0];
  const docsCode=read('form-documents');
  assert.doesNotMatch(docsCode,/sessions\.set/);
  const cleanup=docsCode.slice(docsCode.indexOf('      function teardown()'),docsCode.indexOf('      function filename('));
  const ui=node();ui.close=()=>{};
  vm.runInNewContext(cleanup+'; active=teardown;teardown();teardown()',{
    files,unlocked:new WeakMap(),cancel(){},release(){},manifestUrl:null,dialog:ui,open:{},
    blank:()=>({draft:''}),value:ui,choices:ui,results:ui});
  assert.equal(files.length,0);assert.equal(original.file,null);
  assert.equal(original.draft,'');assert.equal(original.drafts.size+original.results.size,0);
  console.log('PASS: cancel, all forms, close attachments, early/late PDF, pagehide twice');
}
check().catch(error=>{console.error(error);process.exitCode=1});
