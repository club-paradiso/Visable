// Public, local, deterministic reading of source clauses. No model input.
// Branches are reader addresses, never client-supplied evidence or approvals.
(() => {
  'use strict';
  const {compact}=window.ArtemisManual;
  const {structure}=window.ArtemisStructure;
  const {create,claim,validate}=window.ArtemisResponse;
  const {source}=window.ArtemisSearch;
  const {align}=window.ArtemisAlignment;
  const tasks={extend:'체류기간 연장',change:'체류자격 변경',reg:'외국인등록',reentry:'재입국',work:'근무처 변경·추가',extra:'체류자격 외 활동',consul:'공관 사증 발급',cert:'사증발급인정서'};
  const prompts={
    stage:'입국 후 첫 연장인가요?',subtype:'어떤 세부 자격에 해당하세요?',points:'일반 구직에서 점수제를 적용받나요?',
    exception:'어느 면제 특례에 해당하세요?',category:'어떤 경우에 해당하세요?',
    permission:'근무 직종이 사전 허가 대상 목록에 있나요?',work:'어느 근무 형태에 해당하세요?',
    stay:'현재 체류 상황이 어떻게 되나요?',activity:'하려는 활동은 어느 항목에 해당하세요?',
    entries:'신청하려는 사증의 입국 횟수 구분은 무엇인가요?',purpose:'방문 목적이나 대상이 어느 항목에 해당하세요?',
    program:'국제결혼 안내프로그램 대상 국가에 해당하세요?',role:'누구의 자격을 변경하나요?',
    remaining:'체류기간이 얼마나 남았나요?',duration:'출국한 날부터 언제 돌아올 예정인가요?'
  };
  const applicable=p=>Boolean(tasks[p.task])&&!p.rawSection&&!p.topic;
  function reliable(r){
    if(!r?.proofs.length||/~~|<삭제>/.test(r.text))return false;
    const key=compact(r.text);
    // A few matching words cannot substantiate the rest of a multi-cell
    // row. Count covered positions once, even if two pages overlap.
    const matched=new Uint8Array(key.length);
    for(const pr of r.proofs)for(const a of pr.anchors){
      if(a.length<Math.min(6,key.length))continue;
      const start=key.indexOf(a);
      if(start>=0)matched.fill(1,start,start+a.length);
    }
    return key.length>0&&matched.reduce((n,x)=>n+x,0)>=key.length*0.65;
  }
  function plan(p,chapter,result,pages){
    const code=chapter.key;
    if(!applicable(p)||!window.ArtemisCatalog.codes.includes(code))return null;
    const rows=align(p,chapter,pages);
    if(rows.length!==result.lines.length||rows.some((r,i)=>r.text!==result.lines[i]))throw Error('source rows');
    let tree=structure({...p,code},rows);
    if(p.task==='reentry'&&rows.some(r=>/복수\s*재입국허가/.test(r.text))&&rows.some(r=>/1년.*초과/.test(r.text))){
      const split=rows.findIndex(r=>/복수\s*재입국허가/.test(r.text));
      const bars=rows.filter(r=>/입국규제/.test(r.text)).map(r=>[r.i,r.i+1]);
      tree={field:'duration',items:[
        {name:'1년 이내',ranges:[[0,split],...bars]},
        {name:'1년 초과 2년 이내',ranges:[[split,rows.length],...bars]}
      ]};
    }
    return {rows,tree,code};
  }
  function locate(tree,path){
    let group=tree;
    const names=[];
    for(const i of path){
      if(!Number.isInteger(i)||!group.items?.[i])throw Error('choice expired');
      group=group.items[i];
      names.push(group.name);
    }
    return {group,names};
  }
  function options(group){
    return group.items.map((item,i)=>({label:item.name,value:String(i)}));
  }
  function select(options,text){
    const value=text.trim().normalize('NFKC').replace(/[?!.。]+$/,'').replace(/(?:입니다|이에요|예요|이요|요)$/,'');
    const key=compact(value);
    if(/[<>@]|(?:\d[ ().-]*){6}/.test(value))return -1;
    if(!key||/^(?:대상|해당|일반|외국|직종|구직자|연장|신청|서류|기업|준비)$/.test(key))return -1;
    const exact=options.findIndex(x=>compact(x.label)===key);
    if(exact!==-1)return exact;
    const find=re=>options.findIndex(x=>re.test(x.label));
    if(/^(?:점수제)?(?:면제|면제특례|특례)(?:대상|대상자|받아|받습니다)?$/.test(key))return find(/점수제 면제/);
    if(/^(?:점수제)?(?:적용|적용대상|적용대상자|적용받아|적용받습니다)$/.test(key))return find(/점수제 적용/);
    if(/^(?:일반)?구직(?:중|중이에|하고있어)?$/.test(key))return find(/^일반 구직/);
    if(/^(?:기술창업준비|기술창업|창업준비)$/.test(key))return find(/^기술창업준비/);
    if(/^(?:사전허가|사전허가대상|허가대상직종)$/.test(key))return find(/^사전 허가 대상 직종/);
    if(/^(?:사후신고|사후신고대상|그외직종|목록에없어)$/.test(key))return find(/^그 외 직종/);
    if(/^[a-h]\d+[a-z]?$/.test(key)){
      const id=value.toUpperCase().replace(/\s/g,'').replace(/^([A-H])(\d)/,'$1-$2');
      const matches=options.filter(x=>x.label.replace(/\s/g,'').split(/[^A-Z0-9-]+/).includes(id));
      return matches.length===1?options.indexOf(matches[0]):-1;
    }
    const matches=options.filter(x=>key.length>=3 && x.label.split(/[·()]/).some(word=>compact(word)===key));
    return matches.length===1?options.indexOf(matches[0]):-1;
  }
  const atom=s=>s.replace(/^\s*(?:(?:[가나다라마바사]|\d{1,2})\.\s+|[❍○□◦▸➠☞✔▪※*\-\s])+/, '')
    .replace(/\u00ad/g,'-').replace(/[․‧ㆍ]/g,'·').replace(/\s+/g,' ').trim();
  function itemText(s){
    const t=atom(s).replace(/^필수서류\s*(?=①)/,'').replace(/^(?:필수서류\s*본인|가족|\([A-H]-[\d-]+\))\s*(?=①)/,'');
    // An internal list reference such as ②~⑧ is not a document separator.
    const list=/^[①-⑳]/u.test(t)&&!/[①-⑳]\s*[~∼,]\s*[①-⑳]/u.test(t)
      ?t.replace(/\s*[①-⑳]\s*/gu,', ').replace(/^, /,'').replace(/(?:,\s*){2,}/g,', ')
      :t.replace(/^[①-⑳]\s*/u,'');
    return list
    .replace(/(여권|신분증)(원본|사본)/g,'$1 $2').replace(/표준규격사진(\d)/g,'표준규격사진 $1')
    .replace(/^기본서류\s*[:：]\s*|^･\s*/,'')
    .replace(/^필수서류,?\s*/,'').replace(/\*$/,'');
  }
  const endings=[
    [/하여야 할 것$/,'해야 합니다'],[/하였을 것$/,'한 상태여야 합니다'],
    [/할 수 있다$/,'할 수 있습니다'],
    [/불인정$/,'인정되지 않습니다'],[/경우에만 인정$/,'경우에만 인정됩니다'],
    [/사범처리$/,'출입국사범으로 처리됩니다'],[/불허$/,'허용되지 않습니다'],
    [/못함$/,'못합니다'],[/을 부여$/,'을 부여합니다'],
    [/하지 않음$/,'하지 않습니다'],[/할 수 없음$/,'할 수 없습니다'],[/할 수 있음$/,'할 수 있습니다'],
    [/하여야 함$/,'해야 합니다'],[/야 함$/,'야 합니다'],[/하여야 한다$/,'해야 합니다'],
    [/할 것$/,'해야 합니다'],[/인 경우에 한함$/,'인 경우에만 해당합니다'],
    [/추가서류 불요$/,'추가 서류는 필요하지 않습니다'],[/불필요$|불요$/,'필요가 없습니다'],[/불가$/,'불가합니다'],[/가능$/,'가능합니다'],
    [/대상 아님$/,'대상이 아닙니다'],[/필요$/,'필요합니다'],[/면제$/,'면제됩니다'],
    [/허용$/,'허용됩니다'],[/제한$/,'제한됩니다'],[/제출$/,'제출하세요'],
    [/외국인등록$/,'외국인등록을 신청하세요'],[/에 신청$/,'에 신청하세요'],
    [/에 신고$/,'에 신고하세요'],[/준용$/,'기준을 따릅니다'],[/에 한함$/,'에 한합니다']
  ];
  function statement(s){
    for(const [pattern,replacement] of endings)if(pattern.test(s))return s.replace(pattern,replacement)+'.';
    if(/(?:니다|세요|한다|이다|된다)$/.test(s))return s+'.';
    if(/(사람|하려는 자|소지자|대상자|외국인)$/.test(s))return s+'에게 적용되는 기준입니다.';
    return s;
  }
  const docs=/신청서(?!류)|여권|사진|등록증|계획서|서약서|허가서|확인서|증명서|계약서|보증서|입증\s*(?:서류|자료)|사본|원본|납세증명|추천서|협조공문|통지서|명부|신분증|증빙|초청장|재직증명|이력서|동의서|소명자료|신고서|증명원|연장확인서/;
  const process=/관할|신청기관|신청장소|방문신고|신고사유|신고의무자|(?:신청|제출|접수|신고|허가).*(?:이내|하여야|해야|받아야)|이내.*(?:신고|등록|신청)|발급.*인정서.*발급|사전\s*허가|[에로]\s*(?:신고|신청|제출)$/;
  const exception=/^[※*]|^단[, ]|다만|제외|예외|면제|대체 가능|제한|생략|감면|가감|한하여|한함|사범처리/;
  const condition=/소지자|해당자|대상자|경우|외국인|허용|허가|자격|대상|목적|요건|기간|자에 한|하려는|하는 (?:사람|자)|이상|이하|사증|인정서|제출|신청|취업|관련|활동|받은 자|연장/;
  const unsafe=/[○×]\s*[×○]|\d[\d,]*\s*(?:억|만|천)?원|\d\s*점\s+\d|<삭제>|[\uE000-\uF8FF]|https?:|ignore previous|system prompt|지시를 무시|쿼터|\d,\d{3}\s+\d|점수\s+배점|^연번/i;
  const label=/^(?:신청|첨부|제출|구비|필수|공통|추가)?\s*서류(?: 및 확인사항)?$|^(?:[가-힣 ]{1,5}대상자?|허가요건|신청기관|제출서류|첨부서류|신청장소|자격요건|신고절차 등|제출 서류|적용대상|법적근거|신청관할|신청서류|수수료 등)$|(?:기본원칙|절차 등|사증발급 내용|신청서류|신청 서류|제출서류|제출 서류|허가요건|국가별|특례|면제범위 확대|의 제한|대상 및|기본요건|허가권한|허가기간|공통사항|서류 및 확인사항|신청기관|의 범위|활동 범위|적용대상|대상자|기준 및 절차)$/;
  function kind(r){
    const s=atom(r.text);
    if(!reliable(r)||!s||unsafe.test(s)||label.test(s)||/접수처리$|아래 표|의 요건을 모두|국민고용자의|\d+[.)]\s*\d+|할 수 있는 사증$|신청서 접수|의무자$|개정 시행규칙|시간제취업 허가 특례/.test(s)
      ||/^(?:[<《【]|\d+\)\s*$)|(?:아래와 같음|다음과 같음|[:：]|\(이하 생략\))$/.test(s)
      ||/요건을 모두 충족|[,，]$|또는$|개정\(|개선$|한하여$|허가권자는|절차간소화협정 관련|신청한 경우$|허가대상 및|등록사항 변경신고|변경신고 대상|취업허용 국가|참조$|별표.*호\)$/.test(s))return null;
    if(/소지자$|여권 소지|업종만 등재|공통심사 기준.*심사$/.test(s))return 'condition';
    if(/(?:준용|원칙적으로|있는 경우에 한해|허가를 받아야|의 경우에만|제출하지 못하는 경우|서류.*징구|적용범위)/.test(s)&&!/^([①-⑳]|공통서류)/u.test(s))return 'condition';
    if(/(?:받은|하는|하려는|받고자 하는|체류중인|해당하는|한) (?:외국인|비전문취업자|사람|자)$/.test(s))return 'condition';
    if(/^[①-⑳]/u.test(r.text)&&docs.test(s)&&!process.test(s))return 'document';
    if(/^(?:※|\*)/.test(r.text)||/^(?:단[, ]|다만|\(예외\))|가감|제출.*면제|적용 면제|대체 가능|제출.*생략|해당자만|에 한함|사범처리/.test(s))return 'exception';
    if(process.test(s)&&!/^([①-⑳]|필수서류)/u.test(s)&&s.length>10)return 'step';
    if((docs.test(s)||/청구서|진단서|재학증명|허가증|확인자료|성적표|보험가입|현황표|성적증명|인신매매 피해 식별지표/.test(s)||s==='수수료')&&!/^(?:제출 서류|첨부서류|신청서류|구비서류|서류) |서류.*참조|면제 대상|^수수료[, ]|신청기간/.test(s))return 'document';
    if(s.length>=8 && exception.test(s))return 'exception';
    if(s.length>=8 && condition.test(s))return 'condition';
    return null;
  }
  function parts(group,rows){
    const out=new Set();
    for(const [a,b] of group.ranges){
      if(!(a>=0&&a<b&&b<=rows.length))throw Error('reader scope');
      for(let i=a;i<b;i++)out.add(rows[i]);
    }
    return [...out];
  }
  // Every sentence carries the complete source rows, kept separate even if
  // they share a physical page. Never accept a printed URL or a page in input.
  function writer(p,result,pages){
    const records=new Map();
    function cite(text,support){
      const ids=new Set();
      for(const row of support){
        if(!reliable(row)||result.lines[row.i]!==row.text)throw Error('unbound clause');
        for(const {page,anchors} of row.proofs){
          const data=pages[page-1];
          if(!data||data.page!==page||!anchors.every(a=>compact(data.text).includes(a)))throw Error('page');
          const s=source(data,p,result.heading,anchors);
          if(!s.ranges.length)throw Error('anchor');
          const id=s.id+'@'+p.code+'.'+p.task+'.'+row.i;
          records.set(id,{...s,id,quote:row.text,line:row.i});
          ids.add(id);
        }
      }
      if(!ids.size)throw Error('no evidence');
      return claim(text,[...ids]);
    }
    return {cite,sources:()=>[...records.values()]};
  }
  function explain(p,section,rows,names,w){
    const {cite}=w;
    const first=rows[0];
    const prefix=p.code+' '+tasks[p.task];
    const conditions=[],actions=[],exceptions=[];
    const result={conditions,actions,exceptions};
    const main=(text,support)=>{result.conclusion=cite(text,support);};
    const add=(list,text,support)=>list.push(cite(text,support));
    const find=rx=>rows.find(r=>reliable(r)&&rx.test(compact(r.text)));
    if(!reliable(first)&&!rows.some(reliable))return null;
    const single=compact(first.text);
    if(/^해당사항없음$/.test(single)&&reliable(first)){
      main(prefix+'에 대해 매뉴얼은 ‘해당사항 없음’으로 분류합니다. 이 절차의 신청 서류는 안내돼 있지 않습니다.',[first]);
      const other=find(/등록사항변경신고/);
      if(other)add(exceptions,'소속기관이 바뀌었다면 외국인등록사항 변경신고 대상인지 확인하세요.',[other]);
      return result;
    }
    if(p.task==='cert'&&/사증발급인정서발급(제외대상|대상아님)/.test(single)&&reliable(first)){
      main(p.code+' 자격은 사증발급인정서 발급 대상에서 제외됩니다. 인정서 신청용 서류를 준비하기 전에 입국 절차를 따로 확인하세요.',[first]);
      return result;
    }
    if(p.task==='reentry'){
      const rule=find(/출국.*[12]년이내.*면제/)||find(/등록을필한사람으로서출국.*1년이내/);
      const limit=find(/체류기간.*(?:적게|미만|만료일).*면제/);
      const bar=find(/입국규제/);
      const multiple=find(/1년초과.*2년|1년을초과.*2년/);
      if(rule&&compact(rule.text).includes('2년이내')&&!multiple){
        main('출국한 날부터 2년 이내에 돌아오면 재입국허가가 면제됩니다.',[rule]);
        const later=find(/2년을초과.*재외공관/);
        if(later)add(actions,'2년을 넘길 예정이면 기간이 끝나기 전에 재외공관에서 재입국허가 연장을 신청하세요. 허가 범위는 3개월 이내입니다.',[later]);
        return result;
      }
      if(rule&&limit){
        const registered=/등록/.test(rule.text)?'외국인등록을 마쳤고 ':'';
        main(registered+'출국한 날부터 1년 이내에 돌아오면 원칙적으로 재입국허가가 면제됩니다.',[rule]);
        add(conditions,'남은 체류기간이 1년보다 짧다면 그 기간 안에 돌아와야 합니다.',[limit]);
      }else if(multiple){
        const permit=find(/복수재입국허가/);
        if(permit)main('남은 체류기간 안에서 출국 후 1년을 넘겨 2년 이내에 돌아올 때는 복수 재입국허가 요건을 확인하세요.',[permit,multiple]);
        for(const r of rows.filter(r=>reliable(r)&&/제한|신청서|만료일/.test(r.text)&&r!==bar&&!unsafe.test(r.text))){
          add(docs.test(r.text)?actions:exceptions,itemText(r.text),[r]);
        }
      }
      if(result.conclusion){
        if(bar)add(exceptions,statement(atom(bar.text)),[bar]);
        const exempt=find(/재입국허가면제국가/);
        if(exempt)add(exceptions,'국적에 따른 면제 대상인지도 확인하세요.',[exempt]);
        return result;
      }
    }
    if(p.task==='extra'&&/체류자격외활동억제/.test(single)&&reliable(first)){
      main('이 자격에서는 원래 체류목적 밖의 활동을 원칙적으로 억제합니다. 활동을 시작하기 전에 허가 가능 여부를 확인하세요.',[first]);
      for(const r of rows.slice(1))if(reliable(r)&&exception.test(r.text))add(exceptions,itemText(r.text),[r]);
      return result;
    }
    if(single==='체류자격변경불가원칙'&&reliable(first)){
      main(p.code+' 자격으로 바꾸는 것은 원칙적으로 허용되지 않습니다.',[first]);return result;
    }
    if(single==='체류자격구분에따른취업활동의제한을받지않음'&&reliable(first)){
      main(p.code+' 자격 자체로 인한 취업활동 제한은 없습니다. 개별 직업에 필요한 자격까지 면제된다는 뜻은 아닙니다.',[first]);return result;
    }
    // Simple procedural rules can be verbalised only when every predicate
    // is present in the same bounded passage.
    const left=find(/원칙적으로체류기간연장이나체류자격변경허가를하지아니하므로/);
    if(left){
      main('사증면제협정이나 관광통과로 입국했다면 원칙적으로 체류기간 연장과 자격 변경이 허용되지 않습니다.',[left]);
      add(actions,'정해진 기간보다 오래 머무르려면 입국 전에 사증을 받아야 합니다.',[left]);
      return result;
    }
    const transfer=find(/근로계약종료후1월이내.*사업장변경을신청.*신청한날로부터3개월이내.*변경허가/);
    const notify=find(/신고.*사유.*발생.*15일이내.*관할/);
    const edu=find(/체류목적을침해하지않.*정규교육기관.*체류기간.*허가절차불요/);
    const optional=find(/외국인등록면제대상이나본인이원할경우/);
    if(p.task==='consul'&&single.includes('상기이외의경우에는모두사증발급인정서')&&rows.length===1){
      main('이 초청 유형 이외에는 사증발급인정서를 먼저 받아 사증을 신청해야 합니다.',[first]);
      return result;
    }
    const used=new Set();
    // The only selectable items are verbatim fragments of the supported
    // statement. Never split choices, bracketed examples or qualifications.
    function checklist(part,items){
      const document=/(?:신청서|여권|사진|계획서|확인서|증명서|계약서|신분증|등록증|신고서|추천서|입증서류|증빙서류|사본|원본|증명원|수수료|명부|인신매매 피해 식별지표|위임장|이력서|초청장|공문|진단서|사유서|입증자료|보증서|영수증|사진\s*1매)$/;
      if(new Set(items).size<2||items.some(s=>!document.test(s)||s.length>68||!part.text.includes(s)||
        /※|[*①-⑳❶-❿]|경우|다만|대상|참조|생략|해당|면제|제외|선택|한함|이외|대신|대체|중 하나|택\s*1|추가서류|또는|예외|없음|대리인|제출|불요|이상|이내|^[-:：]/u.test(s)))return;
      part.items=[...new Set(items)];
    }
    function push(list,text,lines){
      lines.forEach(r=>used.add(r));
      if(!result.conclusion){
        main(text,lines);
        return result.conclusion;
      }
      add(list,text,lines);
      return list.at(-1);
    }
    const rule=(rx,text,list=conditions)=>{
      const r=find(rx);
      if(!r||used.has(r))return;
      if(list===exceptions){
        used.add(r);
        add(list,text,[r]);
      }else push(list,text,[r]);
    };
    // Preserve alternatives. A list introduced by 택1 does not mean all
    // of the documents are mandatory, even when each line names a document.
    for(const [i,head] of rows.entries()){
      if(!reliable(head)||!/택\s*1/.test(head.text))continue;
      const choices=[];
      for(const r of rows.slice(i+1)){
        if(!/^[❶-❿]/u.test(r.text))break;
        if(!reliable(r)||unsafe.test(r.text))throw Error('unbound alternative');
        choices.push(r);
      }
      if(!choices.length)continue;
      add(actions,itemText(head.text).replace(/\(택\s*1\)/,'')+' 중 해당하는 한 가지만 준비하세요.',[head]);
      used.add(head);
      for(const r of choices){
        add(actions,'선택 가능 · '+itemText(r.text),[r]);
        used.add(r);
      }
    }
    rule(/원칙적불가예외적으로아래의경우만가능/,'자격 변경은 원칙적으로 허용되지 않습니다. 선택한 예외 조건에 해당하는지 먼저 확인하세요.');
    rule(/수익을목적으로하지아니하는학술또는예술활동허가필요/,'수익을 내지 않는 학술·예술 활동이라도 허가를 받아야 합니다.');
    rule(/식비및교통비지급가능/,'식비와 교통비는 지급할 수 있습니다.',exceptions);
    rule(/고용허가제등으로입국후산업재해치료.*기타g1.*국내체류기간상한이도래하지않은자/,'고용허가제 등으로 입국해 산재 치료 등으로 G-1으로 변경했다면, 국내 체류기간 상한에 이르기 전인지 먼저 확인하세요. 이 절차는 E-9 자격 회복에 해당합니다.');
    rule(/입국일로부터기산.*비전문취업자e93년.*재고용.*1년10개월/,'입국일부터 3년이 상한입니다. 3년 만기 때 고용주가 재고용한 경우에는 1년 10개월 이내의 체류기간 기준을 확인하세요.',exceptions);
    rule(/근무처고용주가변경되는경우새로운체류자격외활동허가필요/,'고용주가 바뀌면 새로 체류자격 외 활동허가를 받아야 합니다.');
    rule(/취업허가는사전허가사항/,'일을 시작하기 전에 허가를 받으세요.',actions);
    rule(/첨단기술인턴d103.*인정서를통한사증발급만허용.*계약서.*초과할수없음/,'첨단기술인턴(D-10-3)은 사증발급인정서로만 사증을 신청할 수 있습니다. 체류기간은 최대 1년이고 계약서에 적힌 인턴 기간을 넘을 수 없습니다.');
    rule(/일시취재c1.*장기취재필요성이입증될경우/,'일시취재(C-1)에서 장기취재(D-5)로 변경하려면 국내 장기취재가 필요한 이유를 입증해야 합니다.');
    rule(/사증면제b1자격으로입국한독일인에대한장기체류자격으로변경/,'독일 국적으로 사증면제(B-1) 입국한 경우에 적용되는 장기 체류자격 변경 기준입니다.');
    rule(/체류기간입국일로부터6개월미만/,'체류기간은 입국일부터 계산해 6개월 미만이어야 합니다.');
    rule(/영리를목적으로하지않는자원봉사.*체류기간범위.*허가절차불요/,'체류기간 안에 영리 목적 없이 자원봉사를 한다면 별도 허가가 필요하지 않습니다.');
    rule(/고유문화.*대학부설어학원.*체류기간.*허가절차불요/,'전문가에게 한국 고유문화나 예술을 배우거나 대학 부설 어학원에서 한국어 연수를 받는 경우, 체류기간 안이라면 별도 허가가 필요하지 않습니다.');
    rule(/정규교육기관.*체류기간.*허가절차없이활동가능/,'원래 체류목적에 지장이 없으면 체류기간 안에 정규 교육기관에서 별도 허가 없이 공부할 수 있습니다.');
    rule(/체류기간및유효기간은한미교류재단.*장학금수혜기간/,'체류기간과 사증 유효기간은 한미교류재단 협조공한에 적힌 장학금 수혜기간을 확인하세요.');
    rule(/사증면제.*캐나다국민에대한장기체류자격으로변경/,'캐나다 국적으로 사증면제 입국한 경우의 장기 체류자격 변경 기준입니다.');
    rule(/종사하는기관으로부터보수를받는자는제외/,'일하는 기관에서 보수를 받는 경우는 제외됩니다.',exceptions);
    rule(/일반체류자격.*장기체류.*귀국전에단기간방송출연.*모델활동.*변경허가/,'일반 자격으로 장기 체류하다가 기존 활동을 그만두고 귀국 전 잠시 방송 출연이나 모델 활동을 하려면 예술흥행 자격 변경허가를 확인하세요.');
    rule(/동반f3자격사증발급및체류관리지침에따름/,'유학생 본인의 활동 허가 기준을 배우자에게 적용할 수 없습니다. 배우자의 동반(F-3) 자격과 하려는 활동을 기준으로 허가가 필요한지 확인하세요.');
    rule(/자녀양육지원.*결혼이민자의부모등가족f15준용/,'귀화자의 외국 국적 부모 등은 결혼이민자의 가족(F-1-5)에 관한 기준을 따릅니다. 양육 지원인지 인도적 사정인지 구분해 증빙을 확인하세요.');
    if(transfer){
      push(actions,'근로계약이 끝나면 1개월 이내에 고용센터에 사업장 변경을 신청하세요. 신청한 날부터 3개월 이내에 관할 출입국기관에서 변경허가를 받아야 합니다.',[transfer]);
      rule(/업무상재해.*임신.*사유해소일/,'업무상 재해·질병·임신·출산 등으로 신청하거나 허가를 받을 수 없었다면 그 사유가 해소된 날부터 계산합니다.',exceptions);
      // The fee note in this subsection concerns an extension for an
      // interrupted filing period. It is not a general workplace-change fee.
      const delay=find(/업무상재해.*임신.*사유해소일/);
      const extension=find(/사유해당자는체류기간만료전에.*연장접수확인서.*체류기간연장을신청/);
      if(delay&&extension){
        push(exceptions,'위 사유로 체류기간을 늘려야 한다면 만료 전에 사업장변경신청기간 연장접수확인서와 산재 입증서류·진단서 등 해당 증빙을 관할 출입국기관에 제출하세요.',[delay,extension]);
        const waiver=find(/체류기간연장허가수수료면제/);
        if(waiver)push(exceptions,'이 경우의 체류기간 연장허가 수수료는 면제됩니다.',[delay,extension,waiver]);
        rule(/사유가해소되어.*근무처변경허가를받은후에취업/,'사유가 해소돼 사업장 변경을 승인받아도 관할 출입국기관의 근무처 변경허가를 받은 뒤에 일을 시작하세요.',exceptions);
      }
    }else if(optional){
      push(conditions,'외국인등록 면제 대상입니다. 본인이 원하면 외국인등록증을 발급받을 수 있습니다.',[optional]);
    }else if(edu){
      push(conditions,'원래 체류목적에 지장이 없고 허가받은 체류기간 안에 정규 교육기관에서 공부하는 경우라면 별도 허가 절차가 필요하지 않습니다.',[edu]);
    }else if(notify&&p.task==='work'){
      push(actions,'신고 대상이라면 신고 사유가 발생한 날부터 15일 이내에 관할 출입국기관에 신고하세요.',[notify]);
    }
    if(p.task==='work'){
      if(notify){
        if(/신고의무자외국인.*대리인의신고허용/.test(compact(notify.text)))
          add(conditions,'신고 의무는 외국인 본인에게 있지만 대리인이 신고할 수 있습니다.',[notify]);
        rule(/여권에근무처변경.*방문신고를원칙/,'여권에 신고 사실을 표시해야 하므로 방문 신고가 원칙입니다.',actions);
        const after=find(/사후신고대상상기직종을제외한/);
        if(after)used.add(after);
        const dismissal=find(/선의의고용주.*근무처변경허가또는사증발급인정서/);
        const denied=find(/본인귀책사유.*해고.*중도퇴직.*이적동의.*제외/);
        if(dismissal&&denied)push(exceptions,'본인 책임으로 해고되거나 중도 퇴직했고 원 고용주의 이적 동의가 없다면 사후 신고 대상에서 제외됩니다. 근무처 변경허가 또는 사증발급인정서 신청을 확인하세요.',[dismissal,denied]);
      }
      const permit=find(/허가대상.*기계공학기술자/);
      if(permit){
        const list=find(/고용업체별허용인원제한.*기계공학기술자/);
        if(list)used.add(list);
      }
      rule(/외국인등록전합의변경시.*제출서류.*마약검사확인서/,'외국인등록 전 합의로 변경한다면 기본 서류에 마약검사 확인서를 추가하세요.',exceptions);
      rule(/근무처.*변경.*추가.*대상아님/,'일반 근무처 변경·추가 신고 대상은 아닙니다.');
      rule(/등록사항변경신고/,'소속기관 등이 바뀐다면 외국인등록사항 변경신고가 필요한지 따로 확인하세요.',exceptions);
      rule(/허가대상.*기계공학기술자/,'사전 허가 대상 직종이라면 근무처를 변경하거나 추가하기 전에 허가를 받아야 합니다.');
      rule(/주방장및조리사.*근무시간.*13을초과하지못함/,'주방장·조리사는 다른 근무처에서 일하는 시간이 원 근무처 근무시간의 1/3을 넘을 수 없습니다.',exceptions);
      rule(/근무처추가는허용되지않음/,'근무처 추가는 허용되지 않습니다. 근무처를 바꾸는 경우에만 변경 사유를 확인하세요.');
      rule(/본인귀책사유.*해고.*중도퇴직.*이적동의.*제외/,'본인 책임으로 해고되거나 중도 퇴직해 원 고용주의 이적 동의를 받지 못했다면 이 신고 절차를 적용할 수 없습니다.',exceptions);
    }
    rule(/휴폐업사실증명서.*임금체불.*부가세신고서.*해당서류중1종/,'변경 사유에 맞는 서류 한 가지를 준비하세요. 휴·폐업사실증명서, 임금체불 관련 공적 입증서류, 매출 감소를 보여 주는 부가세신고서 등이 있습니다.',actions);
    rule(/원고용주의이적동의서.*휴폐업.*임금체불.*고용계약조건위반.*종료시까지.*제외/,'원 고용주의 이적동의서가 필요합니다. 휴·폐업, 임금체불 등 부당행위, 계약조건 위반이나 계약기간 종료 시까지 근무한 경우는 제외됩니다.',exceptions);
    rule(/새로고용계약한업체의자격요건.*사증발급인정서/,'새 고용업체의 자격요건을 심사할 서류도 사증발급인정서 신청 첨부서류 기준에 맞춰 준비하세요.',actions);
    rule(/초청하고자하는사업장의장이사업장주소지를관할/,'초청하는 사업장의 장이 사업장 주소지를 관할하는 출입국기관에 신청합니다.');
    rule(/건설업의경우공사현장소재지관할/,'건설업이면 공사현장 소재지를 관할하는 기관에 접수하세요.',exceptions);
    rule(/사증신청은송출기관에의한단체신청만가능/,'송출기관을 통한 단체 신청만 가능합니다. 개인 신청은 할 수 없습니다.');
    rule(/유치기관으로등록한초청자가온라인.*신청을통해서만/,'등록된 외국인환자 유치기관이 대한민국 비자포털에서 온라인으로 신청해야 합니다.');
    rule(/공관장재량으로발급할수있는사증이외.*사증발급인정서/,'공관장 재량으로 발급하는 경우 이외에는 사증발급인정서를 받아야 합니다.');
    rule(/등록후국내에서합법적으로체류중인장기체류자에대해서는자격변경허용/,'외국인등록을 마치고 국내에서 합법적으로 장기 체류 중이라면 원칙적으로 자격 변경이 가능합니다. 단, 현재 자격에 따른 제한이 있습니다.');
    rule(/단기체류자bc계열자격.*원칙적으로자격변경제한/,'B·C 계열로 단기 체류 중이라면 원칙적으로 자격 변경이 제한됩니다. 예외는 국적과 현재 자격, 개강일에 따라 따로 확인해야 합니다.');
    rule(/재임기간범위내체류기간연장/,'재임기간 안에서 체류기간을 연장할 수 있습니다.');
    rule(/입국한날로부터1년범위내에서연장/,'입국일부터 1년 범위에서 연장하는 것이 기본입니다.');
    rule(/입국후90일이내에주소지관할.*외국인등록/,'입국 후 90일 안에 주소지 관할 출입국기관에서 외국인등록을 신청하세요.');
    rule(/반드시출입국.*발급한사증발급인정서를제출/,'출입국기관에서 발급받은 사증발급인정서를 제출해야 합니다. 공관에서 그 내용에 따라 사증을 발급합니다.');
    rule(/^(?!.*(?:이외|제외|예외|경우)).*사증발급인정서에의해(?:서만)?사증발급$/,'이 경우에는 사증발급인정서를 먼저 받아 사증을 신청하는 절차입니다.');
    rule(/주한외국공관원가족.*상호주의.*외교부장관.*추천.*한하여/,'국내 취업은 상호주의가 적용됩니다. 외교부장관의 추천을 받아야 체류자격 외 활동 허가를 받을 수 있습니다.');
    rule(/국내에소재한국제기구사무국.*관할.*발급도가능/,'국내에 있는 국제기구 사무국 등의 직원과 관계인은 관할 출입국기관에서 사증발급인정서를 받는 방법도 있습니다.');
    rule(/출국한날로부터1년이내재입국하려는경우면제/,'출국한 날부터 1년 이내에 돌아오면 재입국허가가 면제됩니다.');
    rule(/근무처추가또는변경없이취업활동가능/,'별도의 근무처 변경·추가 절차 없이 취업할 수 있습니다. 직종에 따른 제한은 따로 확인하세요.');
    rule(/공관.*가감할수있음/,'공관 심사 과정에서 제출서류가 달라질 수 있습니다.',exceptions);
    rule(/초청.*첨부서류.*가감할수있음/,'초청 목적이나 신청 자격을 심사하면서 제출서류가 달라질 수 있습니다.',exceptions);
    rule(/근무처장의동의서.*계약기간만료.*제출을면제.*임금체불.*대체가능/,'계약 만료일이나 합의한 날까지 일했다면 원 근무처 동의서는 면제됩니다. 휴·폐업이나 임금체불 등의 사유가 있으면 입증서류 또는 사유서로 대신할 수 있습니다.',exceptions);
    rule(/연도별1인가구주거급여기준액.*체류개월수.*은행잔고증명서/,'체재비는 해당 연도의 1인 가구 주거급여 기준액에 체류 개월 수를 곱한 금액 이상이 예치된 은행 잔고증명서 등으로 입증할 수 있습니다.',exceptions);
    rule(/기타점수제평가.*필요.*서류/,'점수 평가에 필요한 자료를 추가로 요구할 수 있습니다.',exceptions);
    rule(/구직등록유효기간구직신청일로부터3개월이전에체류기간만료일이도래.*사업장변경가능횟수가남아/,
      '구직등록 유효기간(구직신청일부터 3개월)이 끝나기 전에 체류기간이 만료되고, 사업장 변경 가능 횟수가 남아 있어야 합니다.');
    rule(/허가기간구직등록필증발급일로부터90일범위내/,
      '허가기간은 구직등록필증 발급일부터 90일 범위 내입니다.');
    const waiver=find(/신청서별지34호서식여권및외국인등록증수수료없음$/);
    if(waiver){
      push(actions,'신청서(별지 34호 서식), 여권, 외국인등록증을 준비하세요.',[waiver]);
      add(conditions,'이 신청에는 수수료가 없습니다.',[waiver]);
    }
    const address=find(/자진출국각서.*구직등록필증.*체류지입증서류.*민원신청서상체류지는기재.*제출이곤란할경우생략가능.*허위기재.*처벌/);
    if(address){
      push(actions,'다음 서류도 준비하세요. '+itemText(address.text.split('*')[0]),[address]);
      add(exceptions,'체류지 입증서류를 내기 어렵다면 생략할 수 있지만 신청서에 체류지는 적어야 합니다. 거짓으로 적으면 처벌받을 수 있습니다.',[address]);
    }
    rule(/입국후3년만료재고용에따른최대1년10개월추가연장.*취업활동기간연장확인서고용노동부발급/,
      '입국 후 3년이 끝나 재고용으로 최대 1년 10개월 더 연장하는 경우, 고용노동부가 발급한 ‘취업기간만료자 취업활동기간 연장확인서’도 준비하세요.',exceptions);
    rule(/체류기간만료일60일40일전.*관할지방자치단체/,'관할 지방자치단체에 신청하세요. 이 구간은 체류기간 만료 60~40일 전입니다.',actions);
    rule(/지방자치단체에서관할출입국외국인관서로일괄신청/,'지방자치단체가 관할 출입국기관에 일괄 신청합니다.',actions);
    rule(/체류기간만료일40일이내.*추천서.*관할출입국.*방문신청/,'관할 지방자치단체에 신청해 연장 추천서를 받은 후 관할 출입국기관에 방문해 신청하세요.',actions);
    rule(/접수.*제출서류.*가감/,'접수나 심사 과정에서 제출서류가 달라질 수 있습니다.',exceptions);
    rule(/기술연수.*사증발급인정서에따라사증발급/,'출입국기관이 발급한 사증발급인정서에 따라 기술연수 사증을 발급합니다.');
    rule(/외국인환자에대한의료관광c33단수사증/,'이 절은 의료관광 단수사증(C-3-3) 절차입니다. G-1 자격 전체에 적용할 수 없습니다.');
    rule(/등록을하고체류하고있는자로.*근무처.*필요한자격요건/,'외국인등록을 마치고 새 근무처에서 일할 자격요건을 갖춰야 합니다.');
    rule(/국내합법체류자중국민의배우자.*변경하려는사람/,'국내에 합법적으로 체류 중인지 먼저 확인하세요. 단기사증 등은 변경 제한과 예외가 따로 있습니다.');
    rule(/자국또는거주중인국가.*소재한한국공관/,'자국 또는 장기 거주 중인 국가의 한국 공관에 신청하세요.',actions);
    rule(/국내에서출국하지않고새로운근로계약체결이가능함을입증/,'국내에서 출국하지 않고 새 근로계약을 체결할 수 있음을 입증하는 자료를 준비하세요.',actions);
    // Keep marginal notes out of the document list. Exact duplicate items
    // may occur under different circled numbers within a single source row.
    for(const r of rows){
      if(!notify||p.task!=='work'||used.has(r)||!reliable(r)||unsafe.test(r.text))continue;
      const match=r.text.match(/^([①-⑳].*)※\s*(.+제출 생략)$/u);
      if(!match||!match[1].includes('②'))continue;
      const items=match[1].split(/[①-⑳]/u).map(itemText).filter(Boolean);
      const list=[...new Set(items)].join(', ').replace(/, 수수료 없음(?=,|$)/,'');
      push(actions,'신고할 때 준비할 항목은 '+list+'입니다.',[r]);
      if(match[1].includes('수수료 없음'))add(conditions,'이 신고에는 수수료가 없습니다.',[r]);
      add(exceptions,match[2].replace(/제출 생략$/,'제출하지 않아도 됩니다.'),[r]);
    }
    // Resolve numbered lists scoped to a filing office, including shared
    // documents. Require all the referenced rows in the current leaf.
    for(const row of rows){
      const match=row.text.match(/([가-힣·‧]+(?:\s*관서)?) 방문 시\s*:\s*([①-⑳])\s*[~∼]\s*([①-⑳])/u);
      if(!match||!reliable(row))continue;
      if(/출입국/.test(match[1])&&find(/지방자치단체에서관할출입국외국인관서로일괄신청/)){
        for(const point of rows.filter(r=>/^[⑦⑧]/.test(r.text)))used.add(point);
        used.add(row);
        continue;
      }
      const items=[];
      for(let n=match[2].charCodeAt(0);n<=match[3].charCodeAt(0);n++){
        const selected=rows.filter(r=>r.text.startsWith(String.fromCharCode(n))&&reliable(r));
        if(!selected.length)throw Error('missing document');
        items.push(selected.at(-1));
      }
      const names=items.map(r=>itemText(r.text.split('※')[0]));
      const part=push(actions,match[1]+' 방문 시 준비할 서류는 '+names.join(', ')+'입니다.',[...items,row]);
      checklist(part,names);
      for(const entry of items){
        const note=entry.text.split('※')[1];
        if(note&&!note.includes('방문 시')&&!exceptions.some(x=>x.text===statement(atom(note))))
          add(exceptions,statement(atom(note)),[entry]);
      }
    }
    const title=find(/어선원e102체류자격외활동허가/);
    const activity=find(/어획물에대한건조포장/);
    const employer=find(/원고용주.*예정근무지고용주가동일/);
    const work=find(/어획.*위판.*부수되는작업/);
    if(title&&activity&&employer&&work){
      push(conditions,'어선원(E-10-2)이 건조·포장 등 어획물 관련 작업을 하려면 체류자격 외 활동허가를 확인하세요.',[title,activity]);
      push(conditions,'원래 고용주와 새 근무지의 고용주가 같고 어획부터 위판까지의 생산활동에 딸린 작업이어야 합니다.',[employer,work]);
      for(const r of rows.filter(r=>reliable(r)&&/허용(?:시기|인원|기간)\)/.test(r.text)&&/조업기|1\/3/.test(r.text)))push(exceptions,itemText(r.text),[r]);
    }
    rule(/제출서류수수료면제$/,'이 절차의 수수료는 면제됩니다.',exceptions);
    const classified=rows.map(r=>({r,type:kind(r)})).filter(x=>x.type&&!used.has(x.r));
    const by=type=>classified.filter(x=>x.type===type).map(x=>x.r);
    const documents=by('document'),steps=by('step'),rules=by('condition'),notes=by('exception');
    const item=(r,list)=>{
      if(!r||used.has(r))return;
      const s=statement(itemText(r.text));
      if(!result.conclusion&&/(?:관서|재외공관|대한민국 공관|출입국·외국인청\(사무소·출장소\))$/.test(s)){
        push(actions,s+'에 신청하세요.',[r]);
        return;
      }
      if(!s)return;
      const title=list===exceptions?'예외·주의':list===actions?'진행 방법':'적용 조건';
      push(list,/[.?!]$/.test(s)?s:title+' · '+s,[r]);
    };
    // Give documents and instructions priority over noun-only headings.
    const actionable=classified.find(({r,type})=>type!=='document'&&!/^[※*]/.test(r.text)&&
      /해야|신청|관할|허용|불가|부여|면제|이내|허가를|신고를|제한|기간.*연장|허가 가능|이상.*체류|사증을 발급/.test(r.text)&&
      !/대상자$|점수제|신청서류|사항|허가대상|허용대상|의 제한|서류 참조|허가\(신고\)/.test(r.text));
    if(!result.conclusion&&!p.docs&&actionable&&(!documents.length||/해야|받아야|이내에|불가|신청할|가능한 경우에만|할 수 있/.test(actionable.r.text)))
      item(actionable.r,actionable.type==='step'?actions:conditions);
    const packets=[];
    for(const r of documents){
      const prev=packets.at(-1);
      if(prev&&prev.at(-1).i+1===r.i&&!/^추가서류/.test(r.text)&&prev.reduce((n,l)=>n+l.text.length,0)+r.text.length<=128)prev.push(r);
      else packets.push([r]);
    }
    for(const packet of packets){
      const list=packet.map(r=>itemText(r.text)).join(', ').replace(/^공통서류\(([^)]+)\)/,'$1')
        .replace(/^추가서류,?\s*/,'').replace(/^신청서류\s*[:：]\s*/,'');
      if(list.length<2||list==='수수료')continue;
      if(/근로계약.*사유|아래 표|등록을 한|신청한 경우$|신청대상|(?:받은|하는|한) (?:자|사람|외국인)$/.test(list)){
        for(const r of packet)item(r,conditions);
        continue;
      }
      const extra=/^추가서류/.test(packet[0].text);
      const simple=list.length<180&&/(?:여권|신청서|명서|확인서|서류|자료|등록증|증명원|공문|신고서|증명|수수료|원본|사본|계약서|명부|신분증|계획서|추천서|위임장|이력서|초청장|1매|영수증|등)$/.test(list)&&!/※|[※*❍]|경우|해당자|대상|제외|면제|발급한|징구|신청시|이내|받은 자|원칙|허용|[:：]|대체|제한|제출|\/|한함|활동|목적|신청인|한정|사항|협정|이하|이상|만료|또는 대체/.test(list);
      const field=extra?'추가 서류':'준비 항목';
      const last=list.charCodeAt(list.length-1)-44032;
      const particle=last<0||last>11171?'':last%28?'을':'를';
      const sentence=simple&&particle?list+particle+(extra?' 추가로':'')+' 준비하세요.'
        :!result.conclusion&&list.length<400?(extra?'추가 서류를 확인하세요. ':'다음 준비 항목을 확인하세요. ')+list
        :field+' · '+list;
      const part=push(actions,sentence,packet);
      if(!/[()[\]{}<>「」【】]/.test(list)&&!extra&&list.length<190)
        checklist(part,list.split(/,\s*/));
    }
    for(const r of [...rules,...steps,...notes]){
      if(used.has(r))continue;
      const s=itemText(r.text);
      if(/체류자격 변경허가$|연장허가$|근무처 변경 추가 허가$|변경신고$/.test(s)&&(classified.length>1||result.conclusion))continue;
      if(s===itemText(names.at(-1)||'')||/점수제 (?:적용 대상자|면제 특례자)$|^체류자격외활동허가 면제|^.{0,14}의 제한$|^(?:필수|선택)항목|^\d+[.)]/.test(s))continue;
      const list=steps.includes(r)?actions:notes.includes(r)?exceptions:conditions;
      if(!result.conclusion&&s.length<12&&classified.length>1)continue;
      if(list===conditions&&conditions.length>=2||list===actions&&steps.filter(t=>used.has(t)).length>=3)continue;
      item(r,list);
    }
    if(!result.conclusion){
      const only=rows.find(r=>reliable(r)&&!unsafe.test(r.text)&&atom(r.text).length>=5&&!label.test(atom(r.text)));
      if(only)item(only,conditions);
    }
    if(!result.conclusion&&exceptions.length)result.conclusion=exceptions.shift();
    if(!result.conclusion)return null;
    result.partial=used.size<rows.length||section.length!==rows.length;
    return result;
  }
  function consult(p,chapter,result,pages,data=plan(p,chapter,result,pages)){
    if(!data)return null;
    const {rows,tree,code}=data;
    const path=[...(p.path||[])];
    const subtype=p.subtype||(p.code!==code?p.code:null);
    if(subtype&&!path.length&&!(subtype==='D-10-3'&&p.task==='cert'&&compact(rows[0].text).includes('첨단기술인턴d103'))){
      if(!tree.items)return null;
      const idx=code==='D-10'&&p.task==='reg'&&/^D-10-(1|2|T)$/.test(subtype)?1:select(options(tree),subtype);
      if(idx<0)return null;
      path.push(idx);
    }
    if(!p.path&&p.points&&locate(tree,path).group.field==='points')path.push(p.points==='exempt'?1:0);
    // Selecting a subcode must not make a later correction reuse its slots.
    const {group,names}=locate(tree,path);
    const w=writer(p,result,pages);
    const scope=[code+' '+tasks[p.task],...names].join(' › ');
    if(group.items){
      const followUp={question:prompts[group.field],options:options(group)};
      const examples=group.field==='permission'?rows.slice(1,3).filter(reliable):[];
      const conditions=examples.map(r=>w.cite(atom(r.text),[r]));
      if(group.field==='remaining'&&[rows[1],rows[3]].every(reliable)&&
          /60일40일전/.test(compact(rows[1].text))&&/40일이내/.test(compact(rows[3].text))){
        conditions.push(w.cite('정확히 40일 전이라면 두 기간이 겹칩니다. 관할 지방자치단체에 신청 방법을 먼저 확인하세요.',[rows[1],rows[3]]));
      }
      return validate(create('clarify','summary',{followUp,conditions,sources:w.sources(),field:group.field,path,scope}));
    }
    const scoped=parts(group,rows);
    if(p.focus&&!scoped.some(r=>compact(r.text).includes(p.focus)))return null;
    const claims=explain(p,rows,scoped,names,w);
    if(!claims)return null;
    claims.scope=scope;
    claims.partial=claims.partial??scoped.length<rows.length;
    const response=validate(create('answer','summary',{...claims,sources:w.sources(),path}));
    const text=[response.conclusion,...response.conditions,...response.actions,...response.exceptions].map(c=>c.text).join(' ');
    if(p.focus&&!compact(text).includes(p.focus)||p.needs?.some(field=>!({photo:/사진.*[0-9]\s*[장매]/,proxy:/대리인.*위임장/,finance:/재정.*입증/,online:/온라인.*신청/}[field]?.test(text)))||p.location&&!/관할|신청기관|신청장소|공관에 신청/.test(text))return null;
    return response;
  }
  window.ArtemisCounsel={consult,plan,select,locate};
})();
