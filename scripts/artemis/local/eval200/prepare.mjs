import fs from 'node:fs';
import assert from 'node:assert/strict';
import path from 'node:path';
const dir=process.argv[2];
const rows=fs.readFileSync(new URL('cases.txt',import.meta.url),'utf8').trim().split('\n');
const questions=[],gold=[],seen=new Set();
const compact=x=>x.normalize('NFKC').toLowerCase().replace(/[^가-힣a-z0-9]/g,'').replaceAll('3만원','30000');
const pages={};
for(const [side,edition] of Object.entries({s:'stay_manual_2026_12_04_pdf',v:'visa_manual_2026_11_06_pdf'})){
  for(const p of JSON.parse(fs.readFileSync('data/manual-corpus/'+edition+'.json')))
    pages[side+p.page]=compact(p.text);
}
let label,code;
for(const line of rows){
 if(line.startsWith('# ')){[,label,code]=line.split(' ');continue}
 const [target,question]=line.split('|');
 assert.ok(question&&question.length<=180&&/^[A-M]$/.test(label));
 assert.ok(!seen.has(compact(question)),question);
 seen.add(compact(question));
 const n=questions.length+1;
 questions.push({n,question});
 if(label<'K'){
  const [page,anchor]=target.split(' ');
  assert.ok(pages[page].includes(compact(anchor)),[n,page,anchor].join(' '));
  gold.push({n,label,code,page,anchor});
 }else gold.push({n,label,reason:target});
}
assert.deepEqual(['A','K','L','M'].map((k,i)=>gold.filter(v=>i?v.label===k:v.page).length),[140,20,30,10]);
assert.equal(questions.length,200);
let seed=863917;
for(let i=199;i>0;i--){
 seed=(Math.imul(seed,1664525)+1013904223)>>>0;
 const j=seed%(i+1);[questions[i],questions[j]]=[questions[j],questions[i]];
}
for(const [filename,data] of Object.entries({questions,gold}))fs.writeFileSync(path.join(dir,filename+'.json'),JSON.stringify(data));
console.log('PRECHECK 200 unique questions, 140 page anchors verified. Gold excluded from model input.');
