import {createHash,createHmac,randomUUID} from 'node:crypto';
import {inflateSync} from 'node:zlib';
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
// The renderer appends a drawing stream to one of three official templates.
// Pin the original stream and allow only the single image already in F06.
const bases=new Set([
  '7a50fde96a29a44edd9bf10190ab8c2e31cca6d76b4f2d7587845f2b511a9e4f',
  'cbfce35f365eccdd26beb9fa2140dfd988d2dd7eb5a55e29cbbc90a486eef601',
  'd2d368ce3bad407f86890c54da15d907f2772f52a771d937e9a44163a459b6e2'
]);
export async function checkPDF(pdf){
  const {PDFDocument,PDFName,PDFDict}=await import('pdf-lib');
  const doc=await PDFDocument.load(pdf,{updateMetadata:false,throwOnInvalidObject:true});
  if(doc.getPageCount()!==1)throw Error();
  const page=doc.getPage(0), streams=page.node.Contents();
  if(page.getWidth()!==595||page.getHeight()!==841||page.getRotation().angle!==0||
     streams.size()!==4||!bases.has(digest(streams.lookup(1).contents)))throw Error();
  const read=i=>inflateSync(streams.lookup(i).contents,{maxOutputLength:512000}).toString('latin1').trim();
  if(read(0)!=='q'||read(2)!=='Q'||/\b(?:BI|Do|ID)\b/.test(read(3)))throw Error();
  if(page.node.Annots()?.size())throw Error();
  const blocked=['OpenAction','AA','Names','AcroForm','JS','EF','EmbeddedFiles','AF'].map(k=>PDFName.of(k));
  for(const [,obj] of doc.context.enumerateIndirectObjects()){
    const dict=obj instanceof PDFDict?obj:obj.dict;
    if(!dict)continue;
    if(blocked.some(k=>dict.has(k))||String(dict.get(PDFName.of('Type')))==='/EmbeddedFile')throw Error();
    if(String(dict.get(PDFName.of('Subtype')))==='/Image'&&
       digest(obj.contents)!=='ef6ca941a11fa1a402ac1100eef50182d9079cb0b30d044e00c82db42790d553')throw Error();
  }
}

// One atomic claim per attempt, even if the provider subsequently times out.
// Fixed windows use Korea time. No applicant identifiers in quota keys.
const reserve=`
  if redis.call('EXISTS',KEYS[1])==0 then return 0 end
  for i=3,5 do
    if tonumber(redis.call('GET',KEYS[i]) or '0') >= tonumber(ARGV[i-2]) then return -1 end
  end
  redis.call('DEL',KEYS[1])
  for i=3,5 do
    if redis.call('INCR',KEYS[i])==1 then redis.call('EXPIRE',KEYS[i],ARGV[i+1]) end
  end
  redis.call('SET',KEYS[2],ARGV[7],'EX',900)
  return 1`;
export function reservation(env,token,id,now=Date.now()){
  const date=new Date(now+9*3600000).toISOString();
  const limits=[env.FAX_DAY_LIMIT??10,env.FAX_MONTH_LIMIT??100].map(Number);
  if(!limits.every(v=>Number.isSafeInteger(v)&&v>=0))throw Error();
  return ['EVAL',reserve,5,'ticket:'+token,'job:'+token,
    ...[16,10,7].map(n=>'fax:'+date.slice(0,n)),1,...limits,120,172800,2764800,id];
}

export function handler(env,db=redis,provider=vendor,validate=checkPDF,forward=relay){
  return async(req,res)=>{
    res.setHeader('Cache-Control','private, no-store');
    const reply=(status,state,extra={})=>res.status(status).json({state,...extra});
    try{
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
      if(req.headers['x-express-action']==='status'){
        if(local){
          const state=await forward(env,'status',token);
          return reply(200,['delivered','failed','pending'].includes(state)?state:'unknown');
        }
        const id=await db(env,['GET',job]);
        if(!id)return reply(404,'unknown');
        const rows=await (await provider(env)).status(id);
        if(!Array.isArray(rows)||rows.length!==1)return reply(200,'unknown');
        const row=rows[0];
        if(row?.receiveNum&&row.receiveNum.replace(/-/g,'')!==recipient)return reply(200,'unknown');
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
      const pdf=req.body;
      if(!Buffer.isBuffer(pdf)||pdf.length>4000000||pdf.subarray(0,5).toString()!=='%PDF-')return reply(400,'invalid');
      try{await validate(pdf)}catch{return reply(400,'invalid')}
      if(local){
        const state=await forward(env,'send',token,pdf);
        if(state==='limited')return reply(429,'limited');
        if(state==='pending')return reply(202,'pending');
        if(state==='used')return reply(409,'used');
        if(state==='denied')return reply(403,'denied');
        return reply(503,'unknown');
      }
      const id=randomUUID(), fax=await provider(env);
      const claim=await db(env,reservation(env,token,id));
      if(claim===-1)return reply(429,'limited');
      if(claim!==1)return reply(409,'used');
      await fax.send(pdf,id);
      return reply(202,'pending');
    }catch{return reply(503,'unknown')}
    finally{if(Buffer.isBuffer(req.body))req.body.fill(0)}
  };
}
export default handler(process.env);
