const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
function memory() {
  const map = new Map();
  return {
    getItem:key=>map.get(key)??null, setItem:(key,value)=>map.set(key,String(value)), removeItem:key=>map.delete(key),
    key:i=>Array.from(map.keys())[i],get length(){return map.size;}
  };
}
const base='D-2|s|5|0';
const edition='2026-12-04';
const labels=['항목 A','항목 B'];
function setup(localStorage=memory(),sessionStorage=memory()) {
  const window={localStorage,sessionStorage};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../../assets/js/manual-reader-state.js'),'utf8'),{window});
  const api=window.VisableManualState;
  const open=(version=edition,lines=labels)=>api.checklist(base,version,lines);
  return {localStorage,sessionStorage,api,open};
}
test('reading a manual never opts into device storage',()=>{
  const {open,localStorage,sessionStorage}=setup();
  const list=open();
  assert.equal(localStorage.length+sessionStorage.length,0);
  assert.equal(list.update([1]),true);
  assert.deepEqual([...open().initial],[1]);
  assert.equal(localStorage.length,0);
  assert.equal(list.update([1],true),true);
  assert.equal(sessionStorage.length,0);
  assert.equal(open().device,true);
  assert.deepEqual([...setup(localStorage).open().initial],[1]);
  assert.equal(list.update([1],false),true);
  assert.equal(localStorage.length,0);
  assert.deepEqual([...open().initial],[1]);
});
test('different editions, text and order cannot reuse checkbox indices',()=>{
  const {open,localStorage}=setup();
  const list=open();
  assert.ok(list.update([0],true));
  for (const instance of [open('2027-01-07'),open(edition,labels.slice().reverse()),open(edition,['항목 A','항목 C'])]){
    assert.equal(instance.device,false);
    assert.equal(instance.initial.length,0);
  }
  assert.deepEqual([...open(edition,['  항목 A','항목  B']).initial],[0]);
  assert.equal(localStorage.length,1);
});
test('a stale tab and corrupt data cannot overwrite device marks',()=>{
  const {open,localStorage}=setup();
  const a=open(),b=open();
  a.update([0],true);
  assert.equal(b.update([1],true),false);
  assert.deepEqual([...open().initial],[0]);
  const key=localStorage.key(0);
  for (const value of ['{','false','["bad"]','[2]','[0,0]','[null]','["0"]']){
    localStorage.setItem(key,value);
    assert.equal(open().initial.length,0);
    assert.equal(open().update([0],true),false);
    assert.equal(localStorage.getItem(key),value);
  }
  localStorage.setItem(key,'[]');
  assert.ok(open().update([0],true));
  assert.equal(open().update([1,1],true),false);
});
test('blocked storage cannot be mistaken for persisted changes',()=>{
  const {open,api}=setup(null,null);
  assert.equal(open().update([0]),false);
  assert.equal(open().update([0],true),false);
  assert.equal(open().device,false);
  assert.equal(api.clearChecks(),false);
});
test('legacy offsets are neither imported nor removed until explicit, narrowly scoped erasure',()=>{
  const {open,api,localStorage,sessionStorage}=setup();
  const key='visable:manual-reader:ck:'+base;
  localStorage.setItem(key,'[1]');
  localStorage.setItem('visable:manual-reader:fs','18');
  localStorage.setItem('visable.my-stay.v1','{}');
  assert.equal(open().previous,true);
  assert.deepEqual([...open().initial],[]);
  assert.equal(localStorage.getItem(key),'[1]');
  open().update([0],true);
  open('2026-11-01').update([1]);
  assert.ok(api.choose('extend'));
  assert.equal(api.clearChecks(),true);
  assert.equal(localStorage.length,2);
  assert.equal(localStorage.getItem(key),null);
  assert.equal(sessionStorage.length,1);
  assert.equal(api.task(),'extend');
});
