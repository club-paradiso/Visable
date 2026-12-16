// Pure local extraction. Never infer passport fields from unchecked numbers.
(function(root){
  const origin='https://print-cess.vercel.app';
  function printer(raw) {
    const match=/^https:\/\/(?:paradiso-print-cess-web|print-cess)\.vercel\.app\/s\/([A-Za-z0-9_-]{22})(#t=[A-Za-z0-9_-]{43}&fp=[A-Za-z0-9_-]{43}(?:&(?:hwpx|hwp|bundle)=1)*)$/.exec(raw);
    return match ? {id:match[1],url:origin+'/visable/'+match[1]+match[2]} : null;
  }
  function checked(s, digit) {
    return /^\d$/.test(digit) && [...s].reduce((sum,c,i)=>sum+(c==='<'?0:parseInt(c,36))*[7,3,1][i%3],0)%10===Number(digit);
  }
  function date(s,year) {
    const iso=year+'-'+s.slice(2,4)+'-'+s.slice(4);
    const d=new Date(iso+'T00:00:00Z');
    return Number.isFinite(+d)&&d.toISOString().slice(0,10)===iso?iso:'';
  }
  function passport(raw) {
    const lines=raw.toUpperCase().split(/\r?\n/).map(l=>l.replace(/\s/g,''));
    const i=lines.findIndex(l=>/^P[A-Z<][A-Z<]{42}$/.test(l));
    const a=lines[i], b=lines[i+1];
    if(i<0||!b||!/^[A-Z0-9<]{44}$/.test(b))return {};
    const pass=b.slice(0,9),dob=b.slice(13,19),expiry=b.slice(21,27);
    if(!checked(pass,b[9])||!checked(dob,b[19])||!checked(expiry,b[27])||
      !checked(b.slice(0,10)+b.slice(13,20)+b.slice(21,43),b[43])||
      !/^\d{6}$/.test(dob)||!/^\d{6}$/.test(expiry))return {};
    // Names and nationality aren't covered by the TD3 composite check.
    // Omit doubtful fields instead of guessing an O/0 or reading padding as a name.
    const names=a.slice(5).replace(/<+$/,'').split('<<');
    const [surname,given]=(names.length<=2?names:[]).map(n=>n.replace(/<+/g,' ').trim());
    const nationality=b.slice(10,13);
    const year=new Date().getFullYear();
    const out={surname,given,passport_no:pass.replace(/<+$/,''),nationality:/^[A-Z]{3}$/.test(nationality)?nationality:'',
      sex:/^[MF]$/.test(b[20])?b[20]:'',passport_expiry:date(expiry,year-70+((Number(expiry.slice(0,2))-(year-70)%100+100)%100))};
    // A two-digit birth year can be ambiguous. Never choose a century.
    if(+dob.slice(0,2)>year%100)out.dob=date(dob,1900+Number(dob.slice(0,2)));
    return out;
  }
  function front(raw) {
    const out={},m=raw.match(/(?:^|\D)(\d{6})[ -]?([5-8]\d{6})(?!\d)/);
    if(m){
      const dob=date(m[1],(Number(m[2][0])>=7?2000:1900)+Number(m[1].slice(0,2)));
      if(dob&&dob<=new Date().toISOString().slice(0,10)) {
        out.arc_no=m[1]+'-'+m[2];out.dob=dob;
      }
    }
    const name=raw.match(/(?:^|\n)\s*(?:Name|성명)\s*[:：]?\s*([A-Za-z '-]{2,76})(?=\r?\n|$)/i);
    if(name&&name[1].trim())out.r_name=name[1].trim().toUpperCase();
    const nat=raw.match(/(?:Nationality|국적)\s*[:：]?\s*([A-Za-z가-힣 ]{2,30})(?=\r?\n|$)/i);
    if(nat)out.nationality=nat[1].trim();
    return out;
  }
  function prefill(id,type,draft) {
    const v={};
    for(const k of ['surname','given','dob','sex','nationality','arc_no','passport_no','passport_expiry'])
      if(draft[k])v[k]=draft[k];
    if(id==='F06')return {r_name:[v.surname,v.given].filter(Boolean).join(' ')||draft.r_name||'',r_nat:v.nationality||'',r_reg:v.arc_no||''};
    v.app_type=type;
    if(type!=='address_change'&&type!=='move_report'&&draft.address)v[id==='F04'?'residence_korea':'korean_address']=draft.address;
    return v;
  }
  const api={origin,printer,front,passport,prefill};
  if(typeof module!=='undefined')module.exports=api;else root.ExpressCore=api;
})(globalThis);
