import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {handler} from '../../api/express-fax.mjs';
const require=createRequire(import.meta.url);
const X=require('../../assets/js/express-core.js');
const E=require('../../assets/js/form-engine.js');
const forms=JSON.parse(readFileSync('data/form_definitions.json')).forms;
const sample='P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C36UTO7408122F1204159ZE184226B<<<<<10';
const pass=X.passport(sample);
assert.equal(pass.given,'ANNA MARIA');assert.equal(pass.dob,'1974-08-12');
assert.deepEqual(X.passport(sample.replace('902C','912C')),{});
assert.equal(X.passport(sample.replace('UTO740','UT0740')).nationality,'');
assert.equal(X.passport(sample.replace('MARIA<<<','MARIA<<K')).given,undefined);
assert.equal(X.front('900101-1000000').arc_no,undefined);
const draft={...X.front('920101-5000000'),...pass,address:'제주시 예시길 3'};
assert.equal(draft.arc_no,'920101-5000000');
for(const [id,procedure,field] of [['F01','sojourn_extension','korean_address'],['F04','extension','residence_korea']]){
  const model={...E.initialValues(forms[id]),...X.prefill(id,procedure,draft)};
  assert.equal(model[field],draft.address);
  assert.ok(E.overlayValues(forms[id],model));
  assert.equal(X.prefill(id,id==='F01'?'address_change':'move_report',draft)[field],undefined);
}
assert.equal(X.prefill('F06','',draft).p_name,undefined);
assert.equal(X.prefill('F06','',draft).r_name,'ERIKSSON ANNA MARIA');
assert.equal(X.prefill('F06','',draft).r_addr,undefined);
const qr='https://print-cess.vercel.app/s/'+'A'.repeat(22)+'#t='+'B'.repeat(43)+'&fp='+'C'.repeat(43);
assert.ok(X.printer(qr));assert.equal(X.printer(qr.replace('vercel.app','example.org')),null);
assert.equal(X.printer(qr+'&redirect=1'),null);
const env={VERCEL_ENV:'production',
 POPBILL_LINK_ID:'fake',POPBILL_SECRET:'fake',POPBILL_CORP:'0000000000',POPBILL_SENDER:'0000000000',
 POPBILL_USER:'fake',FAX_REDIS_URL:'https://fake.upstash.io',FAX_REDIS_TOKEN:'fake',FAX_NOTICE_KO:'test',FAX_NOTICE_EN:'test'};
let used=false,sent=0,job,state=1,result=0;
const db=async(e,cmd)=>{
  if(cmd[0]==='GET')return cmd[1].startsWith('job:')?job:used?null:'1';
  if(cmd[0]==='EVAL'){if(used)return 0;used=true;job=cmd.at(-1);return 1}
  throw Error();
};
const fake=async()=>({send:async(bytes,id)=>{assert.equal(job,id);assert.equal(bytes.toString(),'%PDF-test');sent++},status:async()=>[{state,result}]});
const api=handler(env,db,fake,async()=>{});
async function call(run,action='send',origin='https://visable-mu.vercel.app',body='%PDF-test'){
  const res={setHeader(){},status(n){this.n=n;return this},json(v){return v.state}};
  return run({method:'POST',headers:{origin,'content-type':'application/octet-stream','x-express-ticket':'f'.repeat(24),
    'x-express-action':action,'x-express-confirm':'yes'},body:Buffer.from(body)},res);
}
assert.equal(await call(handler({})),'not_configured');
assert.equal(await call(handler({...env,VERCEL_ENV:'preview'},db,fake,async()=>{})),'not_configured');
assert.equal(await call(api,'send','https://example.org'),'denied');
assert.equal(await call(api,'send',undefined,'not pdf'),'invalid');
assert.equal(await call(api,'status'),'unknown');
assert.deepEqual((await Promise.all([call(api),call(api)])).sort(),['pending','used']);
assert.equal(sent,1);assert.equal(await call(api),'denied');
assert.equal(await call(api,'status'),'pending');state=3;result=100;
assert.equal(await call(api,'status'),'delivered');result=200;
assert.equal(await call(api,'status'),'failed');
console.log('PASS: synthetic TD3, card, three forms, printer QR and simulated fax lifecycle');

const localEnv={VERCEL_ENV:'production',FAX_RELAY_ORIGIN:'https://fax.example.org',FAX_RELAY_SECRET:'x'.repeat(32),FAX_NOTICE_KO:'notice',FAX_NOTICE_EN:'notice'};
let count=0;
const relayApi=handler(localEnv,null,null,async()=>{},async(_,action,key,body)=>{
  if(action==='ready')return 'available';
  assert.match(key,/^[a-f0-9]{64}$/);
  if(action==='verify')return count?'used':'valid';
  if(action==='status')return count?'delivered':'unknown';
  assert.equal(action,'send');assert.equal(body.toString(),'%PDF-fake');count++;return 'pending';
});
async function local(method,action,confirm='yes'){
  const req={method,headers:{origin:'https://visable-mu.vercel.app','x-express-ticket':'a'.repeat(12),'x-express-confirm':confirm,'x-express-action':action,'content-type':'application/octet-stream'},body:Buffer.from('%PDF-fake')};
  const res={setHeader(){},status(){return this},json(v){return v}};
  return relayApi(req,res);
}
assert.equal((await local('GET')).provider,'hylafax');
assert.equal((await local('POST','send','no')).state,'invalid');
assert.equal((await local('POST','status')).state,'unknown');
assert.equal((await local('POST','send')).state,'pending');
assert.equal((await local('POST','send')).state,'used');
assert.equal((await local('POST','status')).state,'delivered');
assert.equal(count,1);

const {checkPDF,reservation}=await import('../../api/express-fax.mjs');
const {PDFDocument,PDFName}=await import('pdf-lib');
for(const id of ['F01','F04','F06']){
  const doc=await PDFDocument.load(readFileSync('assets/forms/pdf/'+id+'.pdf'));
  doc.getPage(0).drawText('SPECIMEN');
  await checkPDF(await doc.save());
  doc.catalog.set(PDFName.of('OpenAction'),doc.getPage(0).ref);
  await assert.rejects(checkPDF(await doc.save()));
  doc.catalog.delete(PDFName.of('OpenAction'));
  doc.addPage();
  await assert.rejects(checkPDF(await doc.save()));
}
const arbitrary=await PDFDocument.create();
arbitrary.addPage([595,841]).drawText('Not an application');
await assert.rejects(checkPDF(await arbitrary.save()));
const pinned=await PDFDocument.load(readFileSync('assets/forms/pdf/F01.pdf'));
const pixel=await pinned.embedPng('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lTQAAAAASUVORK5CYII=');
pinned.getPage(0).drawImage(pixel);
await assert.rejects(checkPDF(await pinned.save()));

const limits=reservation(env,'key','id',Date.parse('2026-12-31T15:00:00Z'));
assert.deepEqual(limits.slice(5,11),['fax:2027-01-01T00:00','fax:2027-01-01','fax:2027-01',1,10,100]);
assert.throws(()=>reservation({FAX_DAY_LIMIT:'NaN'},'key','id'));
const blocked=handler(env,async(_,cmd)=>cmd[0]==='GET'?'1':-1,fake,async()=>{});
assert.equal(await call(blocked),'limited');
assert.equal(sent,1);

// Run through the installed SDK, intercepting before network/authentication.
const popbill=require('popbill');
popbill.config({LinkID:'test',SecretKey:'test',IsTest:true});
let outbound;
popbill.FaxService()._executeAction=options=>{
  outbound=JSON.parse(options.Data);
  assert.equal(options.BinaryFiles[0].fileData.toString(),'%PDF-test');
  options.success({receiptNum:'test'});
};
const sdk=handler(env,async()=>1,undefined,async()=>{});
const req={method:'POST',query:{to:'0000000000'},headers:{origin:'https://visable-mu.vercel.app',
  'x-express-ticket':'a'.repeat(24),'x-express-confirm':'yes','x-express-action':'send',
  'x-express-recipient':'0000000000','content-type':'application/octet-stream'},body:Buffer.from('%PDF-test')};
const res={setHeader(){},status(){return this},json(v){return v.state}};
assert.equal(await sdk(req,res),'pending');
assert.equal(outbound.rcvs.length,1);
assert.equal(outbound.rcvs[0].rcv,'0647415497');
assert.ok(req.body.every(x=>x===0));
req.body=Buffer.from('%PDF-test');
req.headers.origin='https://example.org';
assert.equal(await sdk(req,res),'denied');
assert.ok(req.body.every(x=>x===0));
console.log('PASS: pinned templates, extra page/image, quotas, SDK destination, buffer cleanup');
