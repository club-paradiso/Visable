import assert from 'node:assert/strict';
import fs from 'node:fs';
import { runInNewContext } from 'node:vm';

const source=name=>fs.readFileSync('assets/js/'+name+'.js','utf8');
const runtime={structuredClone,crypto,window:{}};
for(const name of ['preparation-locale','preparation-calendar','preparation-store'])runInNewContext(source(name),runtime);
const {VisablePrep:store,PrepCopy,PrepMessages}=runtime;
const {VisableCalendar:calendar}=runtime.window;
const codes=JSON.parse(fs.readFileSync('data/status-coverage-202609.json')).records.map(r=>r.code).filter(c=>/^[A-Z]-[0-9]+(-[A-Z0-9]+)?$/.test(c));
assert.deepEqual([...store.codes],codes,'refresh the small categorical code list when coverage changes');
const langs=Object.keys(PrepCopy);
assert.deepEqual(langs.sort(),Object.keys(PrepMessages).sort());
const keys=[...source('preparation-app').matchAll(/text\('[^']*','([^']+)'\)/g)].map(m=>m[1]).filter(k=>k!=='en');
for(const lang of langs){
  for(const k of keys)assert.ok(PrepMessages[lang][k],lang+' missing '+k);
  for(const k of Object.keys(PrepCopy.en))assert.ok(PrepCopy[lang][k],lang+' missing '+k);
}
assert.equal(store.add('extension','D-2-1','E-7-1'),true);
assert.equal(store.error(),'session','denied storage retains an in-memory copy');
const {task}=store.get();
assert.equal(store.put({...task,question:'test'}),false);
assert.equal(store.put({...task,current:'D-2-xx'}),false);
assert.equal(store.put({...task,date:'2029-02-29'}),false);
assert.equal(store.put({...task,items:{one:{checked:true,applies:'yes',revision:'0123456789ab',raw:'no'}}}),false);
assert.equal(store.put(task,true),false);
assert.equal(store.get().persistent,false);
const c=calendar.create(()=> 'Example',(_k,x)=>x);
for(const [iso,end] of [['2028-02-29','20280301'],['2027-12-31','20280101'],['2027-03-14','20270315'],['2027-11-07','20271108']]){
  assert.equal(c.exclusiveEnd(iso),end);
  assert.equal(new URL(c.googleCalUrl({date:iso,type:'visa',id:'test'})).searchParams.get('dates').split('/')[1],end);
}
for(const tz of ['Asia/Seoul','America/New_York','Pacific/Auckland']){
  process.env.TZ=tz;
  assert.equal(c.daysUntil(c.localDay()),0);
  assert.equal(c.ddayLabel(c.daysUntil('2000-01-01')).slice(0,2),'D+');
}
console.log('Preparation checks passed', langs.length,'languages,',codes.length,'status codes, privacy, blocked storage and civil dates.');
