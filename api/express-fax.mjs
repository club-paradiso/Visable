import {createHash,createHmac,randomUUID} from 'node:crypto';
const recipient='0647415497';
const origin='https://visable-mu.vercel.app';
const digest=s=>createHash('sha256').update(s).digest('hex');
function relayEnabled(e){
  return e.VERCEL_ENV==='production' && e.FAX_NOTICE_KO && e.FAX_NOTICE_EN &&
    /^https:\/\/[a-z0-9.-]+(?::\d{1,5})?$/.test(e.FAX_RELAY_ORIGIN||'') &&
    (e.FAX_RELAY_SECRET||'').length>=32;
}
async function relay(env,action,key='',body=Buffer.alloc(0)){
  const stamp=String(Math.floor(Date.now()/1000));
  const signature=createHmac('sha256',env.FAX_RELAY_SECRET)
    .update([stamp,action,key,digest(body)].join('\n')).digest('hex');
  const r=await fetch(env.FAX_RELAY_ORIGIN+'/'+action,{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(action==='send'?18000:6000),
    headers:{'Content-Type':'application/octet-stream','X-Key':key,'X-Time':stamp,'X-Signature':signature},body
  });
  if(!r.ok)throw Error();
  return (await r.json()).state;
}
function enabled(e){
  return e.VERCEL_ENV==='production' && !!e.POPBILL_LINK_ID && !!e.POPBILL_SECRET &&
    /^\d{10}$/.test(e.POPBILL_CORP||'') && /^\d{8,11}$/.test(e.POPBILL_SENDER||'') &&
    !!e.POPBILL_USER && /^https:\/\/[a-z\d-]+\.upstash\.io$/.test(e.FAX_REDIS_URL||'') &&
    !!e.FAX_REDIS_TOKEN && !!e.FAX_NOTICE_KO && !!e.FAX_NOTICE_EN;
}
export async function redis(env,command){
  const response=await fetch(env.FAX_REDIS_URL,{method:'POST',headers:{
    Authorization:'Bearer '+env.FAX_REDIS_TOKEN,'Content-Type':'application/json'
  },body:JSON.stringify(command),signal:AbortSignal.timeout(5000),redirect:'error'});
  if(!response.ok)throw Error();
  const {result,error}=await response.json();
  if(error)throw Error();
  return result;
}
async function vendor(e){
  const {default:popbill}=await import('popbill');
  popbill.config({LinkID:e.POPBILL_LINK_ID,SecretKey:e.POPBILL_SECRET,IsTest:false,
    IPRestrictOnOff:true,UseStaticIP:false,UseLocalTimeYN:false,defaultErrorHandler:()=>{}});
  const service=popbill.FaxService();
  return {
    send:(pdf,id)=>new Promise((ok,fail)=>service.sendFaxBinary(e.POPBILL_CORP,e.POPBILL_SENDER,
      recipient,'',[{fileName:'form.pdf',fileData:pdf}],'','',false,'Visable',id,e.POPBILL_USER,ok,fail)),
    status:id=>new Promise((ok,fail)=>service.getFaxResultRN(e.POPBILL_CORP,id,e.POPBILL_USER,ok,fail))
  };
}
async function checkPDF(pdf){
  const {PDFDocument,PDFName}=await import('pdf-lib');
  const doc=await PDFDocument.load(pdf,{updateMetadata:false});
  if(doc.getPageCount()!==1 || doc.catalog.has(PDFName.of('OpenAction')) || doc.catalog.has(PDFName.of('Names')))throw Error();
  const page=doc.getPage(0);
  if(Math.abs(page.getWidth()-595)>15 || Math.abs(page.getHeight()-842)>15)throw Error();
}
export function handler(env,db=redis,provider=vendor,validate=checkPDF,forward=relay){
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    const reply=(status,state,extra={})=>res.status(status).json({state,...extra});
    const local=!!relayEnabled(env);
    // Never switch providers on an error, including incomplete relay configuration.
    if(!local && (env.FAX_RELAY_ORIGIN||env.FAX_RELAY_SECRET||!enabled(env)))return reply(503,'not_configured');
    if(req.method==='GET'){
      if(local && await forward(env,'ready').catch(()=>null)!=='available')return reply(503,'unavailable');
      return reply(200,'available',{provider:local?'hylafax':'popbill',ko:env.FAX_NOTICE_KO,en:env.FAX_NOTICE_EN});
    }
    if(req.method!=='POST'||req.headers.origin!==origin)return reply(403,'denied');
    const key=req.headers['x-express-ticket'];
    if(typeof key!=='string'||!(local?/^[a-f0-9]{12}$/:/^[a-f0-9]{24}$/).test(key))return reply(403,'denied');
    const token=digest(key), job='job:'+token;
    let pdf;
    try{
      if(req.headers['x-express-action']==='status'){
        if(local){
          const state=await forward(env,'status',token);
          return reply(200,['delivered','failed','pending'].includes(state)?state:'unknown');
        }
        const id=await db(env,['GET',job]);
        if(!id)return reply(404,'unknown');
        const rows=await (await provider(env)).status(id);
        const row=rows[0];
        if(!row||Number(row.state)!==3)return reply(200,'pending');
        return reply(200,Number(row.result)===100?'delivered':'failed');
      }
      if(req.headers['x-express-action']!=='send'||req.headers['x-express-confirm']!=='yes'||
        req.headers['content-type']!=='application/octet-stream')return reply(400,'invalid');
      if(local){
        const check=await forward(env,'verify',token);
        if(check==='used')return reply(409,'used');
        if(check!=='valid')return reply(403,'denied');
      }else if(!await db(env,['GET','ticket:'+token]))return reply(403,'denied');
      pdf=req.body;
      if(!Buffer.isBuffer(pdf)||pdf.length>4000000||pdf.subarray(0,5).toString()!=='%PDF-')return reply(400,'invalid');
      try{await validate(pdf)}catch{return reply(400,'invalid')}
      if(local){
        const state=await forward(env,'send',token,pdf);
        if(state==='pending')return reply(202,'pending');
        if(state==='used')return reply(409,'used');
        if(state==='denied')return reply(403,'denied');
        return reply(503,'unknown');
      }
      const id=randomUUID(), fax=await provider(env);
      const reserve="if redis.call('DEL',KEYS[1])==0 then return 0 end; redis.call('SET',KEYS[2],ARGV[1],'EX',900); return 1";
      if(await db(env,['EVAL',reserve,2,'ticket:'+token,job,id])!==1)return reply(409,'used');
      await fax.send(pdf,id);
      return reply(202,'pending');
    }catch{return reply(503,'unknown')}
    finally{if(Buffer.isBuffer(pdf))pdf.fill(0)}
  };
}
export default handler(process.env);
