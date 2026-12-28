// Shared by the form and the same-origin extractor. No model or identity lookup.
(function(root) {
  'use strict';
  const aliases = {
    '디투':'D-2','디이':'D-2','디포':'D-4','디사':'D-4','디텐':'D-10',
    '이세븐':'E-7','이칠':'E-7','이나인':'E-9','씨쓰리':'C-3','에프포':'F-4','에프식스':'F-6'
  };
  const days = {하루:1,이틀:2,사흘:3,나흘:4,닷새:5,엿새:6,이레:7,여드레:8,아흐레:9,일주일:7,열흘:10,보름:15,스무날:20};
  const iso = d => d.toISOString().slice(0,10);
  const valid = s => /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && iso(new Date(s))===s;
  // Remove only labelled background dates. A bare date may be an event date.
  function withoutBirthDates(text) {
    return text.replace(/(?:생년월일|출생일)\s*[:：]?\s*\d{4}[-./년]\s*\d{1,2}[-./월]\s*\d{1,2}일?|(?<!\d)\d{2,4}\s*(?:[./-]\d{1,2}[./-]\d{1,2}|년(?:\s*\d{1,2}월\s*\d{1,2}일)?)\s*(?:출생|생(?!활|계|각))/g,' ');
  }
  const englishNumbers = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
  function translatedPeriods(text) {
    return text.replace(/\b([a-z]+)\s+(days?|weeks?)\b/gi,(match,word,unit,index)=>{
      if (/\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand)[ -]+$/i.test(text.slice(0,index)))return match;
      const n=englishNumbers.indexOf(word.toLowerCase());
      return n>0 ? n+' '+unit : match;
    }).replace(/(?<![零〇一二两三四五六七八九十百千])([一二两三四五六七八九十])\s*(天|周|星期)/g,
      (_,word,unit)=>('〇一二三四五六七八九十'.indexOf(word==='两'?'二':word))+(unit==='天'?'일':'주'));
  }
  function durationWords(text) {
    return text
      .replace(/(?:(?<![가-힣])|(?<=된지|난지|만료후))(?:하루|이틀|사흘|나흘|닷새|엿새|이레|여드레|아흐레|열흘|보름|스무날|일주일)(?!에|마다|치|씩)/g,w=>days[w]+'일')
      .replace(/(?<![열물른흔쉰순일])((?:열)?(?:한|두|세|네)|석|넉|다섯|여섯|일곱|여덟|아홉|열)\s*(개월|달|주)(?!일?에|마다|씩|민|소|말|택|변)(?:일|간)?/g,
        (_,w,u)=>({한:1,두:2,세:3,석:3,네:4,넉:4,다섯:5,여섯:6,일곱:7,여덟:8,아홉:9,열:10,열한:11,열두:12,열세:13,열네:14})[w]+u);
  }
  // Keep the classifier's input intact. Only the duration parser ignores
  // time spent here before the event, care periods and recurring shifts.
  const backgroundPeriod = String.raw`(?<!\d)\d+\s*(?:년|개월|달|주|일)(?:\s*(?:하고\s*)?\d+\s*(?:년|개월|달|주|일)){0,2}(?:\s*반)?`;
  const sinceArrival = new RegExp(/(?:입국(?:한)?|거주한|한국에?\s*(?:온|들어온|산)|이사한|입원한|입소한)\s*지\s*(?:약\s*)?/.source+backgroundPeriod,'g');
  const beforeCare = new RegExp(backgroundPeriod+/\s*(?:간|동안|째)?\s*(?=살았|살고|거주했|거주하|거주\s*중|합법적으로\s*체류|입원|입소|치료|요양|재학)/.source,'g');
  const afterCare = new RegExp(/(?:입원|입소|치료|요양|재학|국내\s*거주)\s*(?:기간)?\s*(?:이|은|:)?\s*/.source+backgroundPeriod,'g');
  function incidentPeriods(text) {
    return durationWords(withoutBirthDates(text)
      .replace(/(?<![A-Z0-9])[A-HM]\s*-?\s*\d{1,2}(?:\s*-\s*\d{1,2})?(?!\d)/gi,' ')
      .replace(/(\d+)\s+주/g,'$1주')
      .replace(/(?:\d+|[한두세네다섯여섯일곱여덟아홉열스물]{1,4})\s*(?:년|개월|달|일|주)(?:이|가)?\s*아니라\s*(?=\d+\s*(?:년|개월|달|일|주))/g,' ')
      .replace(/(?:매주|주당|일주일에|한\s*주에|(?<!\d)주)\s*[1-7]\s*일(?:씩)?/g,' ')
      .replace(/하루\s*(?:급여|수당|일당|시급|임금)|(?:하루에?|일주일에|한\s*달에)\s*\d+(?:\.\d+)?\s*시간/g,' '))
      .replace(/(?:서류|증명서|여권)\s*(?:발급|준비|처리)(?:에|이|은|하는\s*데)?\s*\d+\s*(?:일|주|달|개월)(?:이|가)?\s*(?:걸렸|소요)/g,' ')
      .replace(sinceArrival,' ').replace(beforeCare,' ').replace(afterCare,' ');
  }
  function relevantDurationText(text) {
    return incidentPeriods(text)
      .replace(/(\d+)\s*(개월|달)\s*반(?=$|[ .,!?]|이|입|을|쯤|정도|동안|째|지났|됐|초과)/g,'$1$2 15일')
      .replace(/\d+\s*(?:일|주|년)\s*반(?=$|[ .,!?]|이|입|을|쯤|정도|동안|째|지났|됐|초과)/g,'0일')
      .replace(/비자\s*만료\s*후\s*(\d+\s*일)(?=[^.!?\d]{0,18}[.!?,]\s*(?:허가된\s*)?체류기간(?:도|을|이)?\s*\1\s*(?:넘|초과|지났))/g,' ')
      .replace(/\d+\s*(?:년|개월|달|주|일)\s*전(?!\s*부터)/g,' ');
  }
  function duration(text) {
    const parts=[...relevantDurationText(text).matchAll(/(\d+)\s*(년|개월|달|주|일)/g)];
    const units={년:365,개월:30,달:30,주:7,일:1};
    let total=0, previous;
    for(const part of parts){
      const n=Number(part[1]), unit=units[part[2]];
      if(n===0 || (unit===365&&n>100))return null;
      // Only descending units joined directly or by 하고 are additive.
      if(previous && (unit>=units[previous[2]] || !['','하고'].includes(part.input.slice(previous.index+previous[0].length,part.index).trim())))return null;
      total+=n*unit;
      previous=part;
    }
    return total>0&&total<=36500?total:null;
  }
  // Keep the card, altered image and completed submission in one incident.
  // AI usage, ordinary photo correction or a planned filing alone is insufficient.
  function registrationImageSubmission(text) {
    for (const sentence of text.normalize('NFKC').split(/[.!?。！？;\n]/)) {
      const compact = sentence.replace(/\s/g, '');
      const alteration = compact.search(/(?:조작|변조|위조|위·변조|합성)(?:을|를)?(?:한|해|했|하였|하고|된|하여|함)|가짜(?:외국인)?등록증|포토샵(?:으로|을써서)?(?:바꾼|고친|수정한)/);
      if (alteration < 0 || !/외국인등록(?:증|카드|용|신청|할때|사진)|(?<!사업자)(?<!주민)등록증|외국인신분증/.test(compact) ||
          !/사진|이미지|사본|스캔본|캡처|캡쳐|복사본/.test(compact) ||
          /(?:안|못)(?:조작|변조|위조|합성|제출|냈)|(?:조작|변조|위조|합성|제출|낸|냈).{0,10}(?:않|아니|아닌|아닙|아님|적이?없|안했|못했|안한|못한)|(?:원본|원래사진|원래대로|그대로|무보정)(?:을|를|만)?(?:제출|냈)|(?:조작|변조|위조|합성)(?:법|방법|여부|의혹|의심|검사)|(?:했|하였|냈|올렸|내었)(?:으면|다면|을경우|을때|을시|어도|더라면|을까|는지|나요|다고(?:가정|하면|오해|의심|들었|하던데)|다는)|(?:친구|동료|지인|다른사람)(?:가|이)/.test(compact)) continue;
      const filing = compact.search(/(?:제출|접수|업로드|첨부|제시)(?:을|를)?(?:했|하였|함|해버렸|한뒤|한후|한적이있|한상태|하자)|(?:사진|이미지|사본|스캔본|캡처|캡쳐|복사본|해서|하고|하여|해)(?:을|를)?(?:냈|내서|보냈|올렸|내었다)/);
      if (filing > alteration)
        return /(?:^|[^a-z])ai(?![a-z])|인공지능|챗지피티|chatgpt/i.test(sentence) ? 'AI_EDITED' : 'EDITED';
    }
    return null;
  }
  function normalizeStatusAliases(text) {
    return text.replace(/(^|[^가-힣])(디투|디이|디포|디사|디텐|이세븐|이칠|이나인|씨쓰리|에프포|에프식스)(?=$|[\s,.!?-]|비자|인데|입니다|으로|로|고|학생|유학|체류)/g,
        (_,a,b)=>a+aliases[b]+' ');
  }
  function read(raw, reference) {
    let text=String(raw||'').normalize('NFKC').replace(/[‐‑–—−]/g,'-').replace(/\s+/g,' ').trim();
    const sensitive=/(?<!\d)(?:\d{6}[- ]?[1-8]\d{6}|01[016789][- ]?\d{3,4}[- ]?\d{4})(?!\d)|(?<![a-z0-9])[a-z](?:\d{8}|\d{3}[a-z]\d{4})(?!\d)|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i;
    if(sensitive.test(text))return {block:'연락처나 신분증 번호로 보이는 부분을 지우고 다시 시도해 주세요.'};
    // A completed image submission uses guidance, not a stay/work tariff.
    // Preserve line boundaries for the same detector used by the extractor.
    const submission = registrationImageSubmission(String(raw));
    if (submission) {
      const facts = normalizeStatusAliases(withoutBirthDates(text));
      return {text:facts, registrationImageSubmission:submission};
    }
    if(/고용주|사업주|사장(?:인데|입니다|으로)|대표이사|파견받|고용(?:한|했|하였|함|하고)|채용(?:했|한|함)|직원으로\s*썼|고용한\s*사람|i\s+hired\b/i.test(text) &&
       !/고용주가|사업주가|사장(?:님)?이|고용주에게/.test(text)){
      return {employer:true,block:'고용한 쪽과 일한 쪽은 적용 기준이 달라요. 아래에서 고용 관계를 먼저 확인해 주세요.'};
    }
    if(/(?:이사|주소|체류지).{0,20}(?:신고|변경|이전)|여권.{0,10}(?:재발급|변경|갱신).{0,10}신고/.test(text) &&
       !/초과체류|불법체류|근무처|알바|취업/.test(text))
      return {block:'주소·등록사항 신고 지연은 별도 과태료 검토가 필요해요. 신고 기한과 신고일을 준비해 1345에 문의하세요.'};
    text=normalizeStatusAliases(translatedPeriods(withoutBirthDates(text)))
      .replace(/알바비/g,'아르바이트 급여').replace(/아르바잇|아르바이트|파트타임|알바이트|알바/g,'알바')
      .replace(/허락\s*없이|허가\s*(?:안|못)\s*받(?:고|음|았|앗)|허가\s*없이|허가\s*업[시이]|노허가|무허가/g,' 허가 없이 ')
      .replace(/체류\s*(?:기간\s*)?만료\s*일|체류\s*기한(?=(?:은|이|:)?\s*\d{4})/g,'체류기간 만료일')
      .replace(/체류\s*기[간한]|체류\s*기일/g,'체류기간')
      .replace(/비자(?:가|는)?\s*(\d+\s*(?:일|주|개월))\s*(?:지남|지났|넘겼|초과)/g,'비자 만료 후 $1 ')
      .replace(/비자(?:가|는)?\s*만료\s*(?=\d+\s*(?:일|주|개월))/g,'비자 만료 후 ')
      .replace(/비자도\s*만료/g,'비자 만료')
      .replace(/(비자|체류기간)(?:가|이|는|은)?\s*(?:끝난\s*지|끝나고|지난\s*지|지나서|끝낫는데|끝났는데|만료된\s*지|만료댄지|만료됬는데|만료됐는데|지나고|지났는데)/g,'$1 만료 후 ')
      .replace(/(체류기간|비자)(?:이|가|은|는)?\s*(?:만료된|끝난|지난)\s*(?:뒤|후)/g,'$1 만료 후 ')
      .replace(/(?:오버\s*스테이|오바스테이|불체중|불체(?:한\s*지|된\s*지|중인\s*지)?\s*(?=\d+\s*(?:일|주|개월|년|달)|보름|한달|일주일|열흘|이틀)|\boverstayed\b|\boverstay\b|逾期居留|非法滞留)/gi,' 초과체류 ')
      .replace(/\b(?:without (?:a )?(?:work )?(?:permit|permission|authorization)|no work permit)\b|未经许可/gi,' 허가 없이 ')
      .replace(/\b(?:worked|working|part[- ]time job)\b|打工/gi,' 일했 ')
      .replace(/(\d+)\s*(?:days?\b|天|일간)/gi,'$1일 ')
      .replace(/(\d+)\s*(?:weeks?\b|周|주일|주간)/gi,'$1주 ')
      .replace(/(?<![열물른흔쉰순일])(한|두|세|네)\s*주(?:일|간)?(?=째|동안|일했|알바|지났|정도|[ .,!?]|$)/g,(_,w)=>' '+({한:1,두:2,세:3,네:4})[w]+'주 ')
      .replace(/(하루|이틀|사흘|나흘|닷새|엿새|일주일|열흘|보름|스무날)(?=째|동안|간|정도|지났|넘|됐|됬|했|일했|알바|더|전|됨)/g,w=>' '+days[w]+'일 ')
      .replace(/(?:이주|삼주|사주)(?=동안|간\s*알바|째\s*근무)/g,w=>({이주:'2주',삼주:'3주',사주:'4주'})[w]+' ')
      // "2주 전에 일했다" says when, not how long. Ask for a duration.
      .replace(/(?:\d+\s*(?:일|주|개월|달|년)|일주일|한달|두달|석달)\s*전(?!\s*부터)/g,' 이전 ')
      .replace(/(\d+)\s*일\s*(?:전부터|째|동안)/g,'$1일 ')
      .replace(/\s+/g,' ').trim();
    if(/(?:여권|passport).{0,8}(?:만료|expired)/i.test(text)&&!/체류기간|초과체류/.test(text))
      return {block:'여권 만료일로는 초과체류를 판단할 수 없어요. 허가된 체류기간의 마지막 날을 확인해 주세요.'};
    // Check denial of the current event separately from a disputed count
    // in a prior-history sentence. Keep the original for extraction.
    const priorDenial=/^\s*(?:과거|예전|이전|지난번)에?\s*(?:\d+|[한두세])\s*(?:회|번)\s*위반한\s*(?:건|것은)\s*(?:아니에요|아닙니다|아님)\s*$/;
    const incident=text.split(/[.!?]/).filter(sentence=>!priorDenial.test(sentence)).join('.')
      .replace(/첫\s*(?:번째\s*)?위반(?:은|이)?\s*아니고(?=\s*(?:이전|과거|예전|지난번))/g,' ');
    const currentEvent=/체류기간|초과체류|불법체류|허가 없이|무허가/.test(incident)?incident:text;
    if(/(?:위반|초과체류|불법체류|무허가|허가 없이).{0,9}(?:아니|아닌|아닙|않았)|아직.{0,6}(?:일하지|근무하지|시작하지)|(?:만료|끝나)기\s*전/.test(currentEvent)&&!/하지 않았지만/.test(text))
      return {block:'위반이 있었다고 단정하기 어려워요. 실제로 있었던 일과 기간만 따로 적어 주세요.'};
    // Exclude plans and time remaining from an otherwise completed incident.
    // Split at sentence/clause boundaries only, retaining dates and decimals.
    const plannedWork=/(?:알바|근무|취업|(?<![가-힣\d])일)(?:를|을)?\s*(?:할\s*(?:생각|예정|계획|경우)|하려고\s*(?:해요|합니다|하는데))/;
    const remaining=/(?:체류기간|비자)(?:이|가|는|은)?\s*(?:만료(?:일)?까지\s*)?(?:아직\s*)?\d+\s*(?:일|주|년|달|개월)(?:이|가|이나|이나\s*더|정도)?\s*(?:남|지나면|넘으면|초과하면|지난다면|넘긴다면)/;
    const pending = clause => plannedWork.test(clause) || remaining.test(durationWords(clause));
    if (pending(text)) {
      const completed = text.split(/(?<=[가-힣][.,!?])|(?<=[했됐았었](?:고|지만|는데))|(?=앞으로)/)
        .filter(clause=>!pending(clause)).join(' ');
      if (!/체류기간|초과체류|불법체류|비자\s*만료|일했|일한|(?:알바|취업|근무)(?:를|을)?\s*(?:했|한|중)/.test(completed))
        return {block:plannedWork.test(text)
          ? '아직 시작하지 않은 일은 계산할 수 없어요. 실제로 일한 적이 있다면 그 기간을 적어 주세요.'
          : '이미 체류기간을 넘긴 경우에만 계산할 수 있어요. 체류기간의 마지막 날을 확인해 주세요.'};
      // The status may be stated only in the omitted clause.
      const status = text.match(/(?<![A-Z0-9])[A-HM]\s*-?\s*\d{1,2}(?:\s*-\s*\d{1,2})?(?!\d)/gi) || [];
      text=(status.length===1 && !completed.includes(status[0]) ? status[0]+' ' : '')+completed.trim();
    }
    const shorthand=/(?:^|[^a-z0-9])[A-HM]\s*-?\s*\d{1,2}(?:-\d{1,2})?\s*(?:인데|인데요|가|로)?\s*만료(?:된\s*지|\s*후|되고|됐)/i.test(text);
    if(shorthand&&!/체류기간|초과체류/.test(text))text+=' 초과체류';
    const stay=/체류기간|체류만료일|초과체류|불법체류|비자\s*만료/.test(text);
    if(!stay && /(?:그냥|그저)?\s*(?:벌금|범칙금|과태료)\s*(?:얼마|계산|문의)?\??$/.test(text) && !/취업|알바|일했|근무|고용|회사|사업장|허가|기간|만료|체류/.test(text))
      return {block:'무슨 일이 있었나요? 아래 예시 중 하나를 누른 뒤 상황과 기간만 바꿔 보세요.'};
    const end=/(?:체류기간|비자)(?:이|가|은|는)?\s*(?:아직\s*)?(?:안\s*(?:지나|지났|끝)|남|만료되지\s*않)|(?:알바|일|근무)(?:를|은|는)?\s*(?:안\s*했|하지\s*않|한\s*적.{0,3}없)|(?:만료|초과|알바|취업|근무|일)(?:가|이)?\s*(?:하면|되면|됐다면|한다면|할\s*예정|할\s*계획|해도|할\s*수)|\b(?:if i|did not|never|plan to|haven't|didn't)\b/i;
    if(end.test(text)&&!/(?:안\s*지났|남았).{0,25}허가 없이.{0,18}(?:일했|알바했)/.test(text))
      return {block:'이미 일어난 일만 계산할 수 있어요. 앞으로 할 일이나 하지 않은 일은 빼고, 실제로 있었던 일과 기간을 적어 주세요.'};
    // A visit to apply does not establish that an application was filed.
    const filingText=text.replace(/신청(?:을\s*)?하러\s*(?:방문했|왔|찾아왔)/g,' ')
      .replace(/신청(?:을|은)?\s*(?:안|못)\s*했(?:어요|습니다)(?=[.!]|$)/g,' ');
    if(stay&&/(?:연장|변경).{0,14}(?:신청|접수|심사).{0,10}(?:중|대기|기다리|결과|했|완료)/.test(filingText))
      return {block:'연장·변경 신청의 접수일과 처리 결과를 먼저 확인하세요. 심사 중인 기간을 자동으로 초과체류에 넣지 않아요.'};
    // Weekly hours need no day-count conversion. Keep the work facts and
    // ask about authorization and the overall period in the normal flow.
    text=text.replace(/(?:주당|매주|일주일에|한\s*주에|하루에|매일|(?<!\d)주)\s*(\d+(?:\.\d+)?)\s*시간/g,' $1시간 ');
    const periodText=relevantDurationText(text);
    if(/(?:주당|매주|일주일에|주\s*\d+\s*일|하루에)/.test(text)&&!/부터.+까지/.test(text)
        && !duration(text))
      return {block:'근무 빈도와 전체 기간을 구분해 주세요. 예를 들어 “주 3일” 대신 처음 일한 날과 마지막 날을 적어 주세요.'};
    if(/(?:^|[^\d])\d{1,2}\s*월\s*\d{1,2}\s*일/.test(text)&&!/\d{4}\s*년/.test(text))
      return {block:'날짜가 며칠간의 일인지 구분할 수 있도록 연도를 함께 적어 주세요. 예) 2026년 4월 1일부터 4월 3일까지'};
    if(!stay && /허가(?:를)?\s*(?:받았|받고|있음|받음|취득)/.test(text) && !/변경|옮|추가|다른|허가 없이|초과/.test(text))
      return {block:'허가받은 범위 안에서 한 일을 무허가로 계산할 수 없어요. 허가와 달랐던 업무나 장소가 있다면 구체적으로 적어 주세요.'};
    const dates=[...text.matchAll(/(\d{4})\s*(?:년|[./-])\s*(\d{1,2})\s*(?:월|[./-])\s*(\d{1,2})\s*일?/g)];
    const stamps=dates.map(m=>m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'));
    if(stamps.some(d=>!valid(d))||dates.length>2||stamps[1]<stamps[0]||stamps.some(d=>valid(reference)&&d>reference))
      return {block:'날짜와 순서를 확인하세요. 분석 기준일까지의 한 기간만 연·월·일로 적어 주세요.'};
    if(/(?:\d+\s*(?:일|주|달|개월)\s*[-~∼〜]\s*\d+|\d+\s*[-~∼〜]\s*\d+\s*(?:일|주|달|개월))/.test(text)&&!dates.length)
      return {block:'기간에 따라 금액이 달라져요. 한 가지 기간을 적거나, 기간을 빼고 다음 화면에서 답해 주세요.'};
    let expiry;
    if(!dates.length && /(?:^|[^\d])(?:[1-9]\s*년|(?:12|24|36|60|84)\s*개월)(?:\s*동안|\s*째|\s*정도|[ .,!]|$)/.test(periodText))
      return {block:'1년 단위에 가까우면 하루 차이로 금액이 달라질 수 있어요. 시작일과 마지막 날을 연·월·일로 적어 주세요.'};
    if(!dates.length && valid(reference) && !/\d+\s*(?:일|주|개월|달|년)/.test(periodText) &&
       /(?:체류기간(?:이|은)?\s*어제|어제\s*체류기간(?:이|은)?)\s*(?:만료됐|만료되었|끝났)[^.!?]{0,12}오늘까지\s*(?:머물|체류|있)/.test(text))
      expiry={start:reference,end:reference};
    if(stay&&dates.length){
      const first=dates[0], left=text.slice(0,first.index), right=text.slice(first.index+first[0].length);
      if(/(?:만료일|만료\s*날짜|체류기한)(?:은|이|:)?\s*$/.test(left)||/^(?:에|로|이|가)?\s*(?:체류기간이?\s*)?만료/.test(right)){
        const stop=stamps[1]||(/오늘|지금까지|현재까지/.test(text)?reference:null);
        if(!stop||!valid(stop)||stop<=stamps[0])return {block:'체류 만료일 다음 날부터 계산해요. 만료일과 그 이후의 마지막 체류일을 적어 주세요. 아직 체류 중이면 “오늘까지”라고 적으세요.'};
        expiry={start:iso(new Date(Date.parse(stamps[0])+86400000)),end:stop};
        text+=' 초과체류';
      }
    }
    return {text,expiry,visaOnly:(shorthand||/비자\s*만료/.test(text))&&!/체류기간|체류만료일/.test(text)};
  }
  function period(s) {
    const v=String(s).trim().normalize('NFKC').replace(/\s/g,'');
    const numeric=durationWords(v);
    if(/^(?:\d+(?:주|일))+$/.test(numeric))return duration(numeric);
    if(/^[한두세네]주(?:일)?$/.test(v))return ' 한두세네'.indexOf(v[0])*7;
    const m=v.match(/^(\d{1,5})(주(?:일)?|일|days?|weeks?)?$/i);
    const n=m?Number(m[1])*(/주|week/i.test(m[2])?7:1):0;
    return n>0&&n<=36500?n:null;
  }
  function hasHalfMonth(text) {
    return /\d+\s*(?:개월|달)\s*반/.test(incidentPeriods(text));
  }
  const api={read,registrationImageSubmission,valid,period,withoutBirthDates,duration,hasHalfMonth};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.VisableIntake=api;
})(globalThis);
