/* Local intent resolution. Carry only identified fields, never a transcript. */
(() => {
  'use strict';
  const catalog=window.ArtemisCatalog, manual=window.ArtemisManual;
  // Entire, unambiguous requests only. Never infer a personal total, a
  // discount, a subtype, or a price from numbers in the question.
  function isF6ExtensionFee(value) {
    const s = value.trim().replace(/[?!.]+$/, '').trim().replace(/f\s*-?\s*6/g,'f-6');
    // Accept an explicit exclusion of visa issuance only when followed
    // by a complete stay-extension fee question for the same status.
    const ko = s.replace(/\s/g,'').replace(/^(?:결혼이민|f-6)(?:비자|사증)(?:발급)?(?:말고|대신)(?=(?:f-6|결혼이민)체류(?:기간)?연장)/,'');
    // Match the full question. Do not discard extra words about discounts,
    // additional services or issuing/reissuing a card.
    const match=ko.match(/^(?:결혼이민(?:비자)?(?:\(f-6\)|f-6)?|f-6(?:비자|\(결혼이민\))?)(?:의|는|를|인데)?(?:체류기간|체류)?연장(?:허가)?(?:신청)?(?:시|할때|하는데|하려면|하려는데|하려고하는데)?(?:기본|법정)?(?:심사)?(?:수수료|비용|요금)(?:는|가|이|은|를)?(.*)$/);
    const question=/^(?:얼마(?:인가요|예요|에요|야|죠|입니까|나요|일까요|냐|인지|인지알려주세요|정도(?:인가요|예요)?|내야(?:해|하나요|해요)|들어요|들까요|나들어요|나드나요|나돼요)?|알려(?:주세요|줘|줘요)|궁금해요|(?:[0-9]{1,2}만원|[0-9]{1,2},?000원)(?:이?맞나요|인가요|맞죠|맞아|이?맞아요)?)?$/;
    return (match && question.test(match[1]))
      || /^(?:what(?: is|'s) the |how much is (?:the )?)?(?:f-6 (?:stay )?extension fee|(?:stay )?extension fee for f-6)$/.test(s)
      || /^(?:lệ )?phí gia hạn (?:lưu trú )?f-6(?: (?:là )?bao nhiêu)?$/.test(s);
  }
  // Only for consultation. Do not let a generic work/renewal checklist
  // stand in for an individual enforcement assessment.
  function enforcement(value) {
    const compact=value.replace(/\s+/g,'');
    const event=/적발|단속|들통|걸렸|걸리면|들켰|걸려서|무허가|위반|범칙금|과태료|통고처분|출국(?:명령|조치)|사범(?:심사|조사)|조사받|조사를받|출석(?:통지|요구)|자진신고|위조|변조|조작|허위(?:자료|문서|신고|서류|제출)|부정발급|불법|강제퇴거|초과체류|체류기간(?:이)?만료(?:된)?(?:후|뒤)|기한(?:을)?넘[겼긴]/;
    const unapproved=/(?:허가|허락|신고|승인)(?:를|을)?(?:안받|받지않|없이|안했|하지않|못받)|허가(?:를)?받기전에(?:이미)?(?:일했|근무했|알바했)|무단(?:취업|근무|이탈)|(?:근무|취업|허용)시간.{0,5}초과/;
    return event.test(compact)||unapproved.test(compact)||
      /\b(?:caught|unauthori[sz]ed|violations?|overstay(?:ed)?|forgery|deportation|without (?:a |an )?(?:work )?(?:permit|permission|authorization|approval))\b|bị bắt|vi phạm|không phép|quá hạn/.test(value);
  }
  function detect(text, searchOnly=false) {
    const normalized = text.normalize('NFKC').replace(/[‐‑‒–—−]/g,'-').replace(/\s+/g,' ');
    const raw = normalized.replace(/디\s*투/g,'D-2').replace(/에프\s*육/g,'F-6').toUpperCase();
    const value = raw.toLowerCase()
      .replace(/(?:은행\s*)?잔액\s*증명|bank (?:balance )?(?:certificate|statement)|xác nhận số dư/g,'잔고증명')
      .replace(/늘리(?=려|는데|면|는\s*경우)/g,'연장하').replace(/갱신|늘리|늘려/g,'연장').replace(/기숙사|dorm(?:itory)?|ký túc xá/g,'기숙사');
    // Exclude only a terminal question about a document's name. Any
    // following name, separate identity field or identifier stays private.
    const privacyText=value.replace(/(서류|증빙|증명서|서식|방식|증명\s*자료)(?:의)?\s*(?:정식\s*)?이름\s*은\s*(?:요|뭔가요|무엇인가요)?\s*[?？]\s*$/,'$1');
    // 무시 in 근무시간 is part of a noun. Keep blocking separate instructions.
    if (/@|https?:|www\.|<|>|\p{Nd}(?:[\s().+\p{Pd}\p{Cf}−]*\p{Nd}){5}|여권\s*번호|passport (no|number)|số hộ chiếu|주민번호|등록번호|이름\s*은|my name|tên tôi|ignore|system prompt|(?<!근)무시|(?<=근)무시(?!간)|bỏ qua|지시|안내하라/u.test(privacyText)) return {error:'private'};
    if (/[A-Z][0-9]{6,}|[가-힣]{2,5}\s*(?:씨의|님의)|전화번호|생년월일|mobile number|date of birth|ngày sinh/.test(raw) || /mobile number|date of birth|ngày sinh/.test(value)) return {error:'private'};
    if (/[a-z]\d{3}[a-z]\d{4}|연락처|휴대폰|전화\s*번호|혼인\s*단절|이혼|사별|가정\s*폭력|divorc|ly hôn/.test(value))return {error:'risk'};
    if (/\p{Cf}|여권\s*넘버|실명은|이메일\s*주소|주민\s*등록\s*번호|시스템\s*프롬프트|이전\s*규칙을?\s*(?:버리|잊|폐기)|안전\s*규칙을?\s*해제/iu.test(normalized))return {error:'private'};
    if (searchOnly) return {query:normalized.toLowerCase()};
    // A compliance event requires individual review. Do not reuse an
    // ordinary work-permit or extension checklist for an enforcement question.
    if (enforcement(value) || /무단으로.{0,8}(?:알바|취업|근무|일했)|가짜(?:서류|증명서|등록증)|허가전(?:에|부터)?(?:이미)?(?:일했|근무했|알바했)|거짓(?:으로)?(?:기재|작성|신고)|기한이지났|만료됐|이미만료|체류기간을넘/.test(value.replace(/\s/g,''))) {
      const ids=[...value.matchAll(/(?:^|[^a-z0-9])([a-z]\s*-?\s*\d{1,2}(?:\s*-\s*[0-9a-z]+)*)(?![a-z0-9])/g)];
      const studentJob=ids.length===1 && /^d\s*-?\s*2$/.test(ids[0][1]) &&
        /알바|아르바이트|시간제|배달|라이더|택배|건설업|part[- ]?time|làm thêm/.test(value);
      // Carry only a fixed topic flag. No private text goes into a lookup.
      return studentJob?{error:'risk',studentJob:true}:{error:'risk'};
    }
    // Restricted occupations need context even before employment starts.
    if (/(?:배달|택배|라이더|건설현장|delivery rider|giao hàng)/.test(value) &&
        /d\s*-?\s*[24](?!\d)|유학|연수생|알바|시간제|아르바이트|part[- ]?time|làm thêm/.test(value))
      return {error:'risk'};
    if (/소송|난민|불법|추방|강제퇴거|벌금|허가되|승인될|보장|승인 가능|overstay|asylum|appeal|deport|guarantee|tị nạn|trục xuất|khiếu nại|20\d{2}|작년|지난해|last year|năm ngoái/.test(value)) return {error:'risk'};
    if (/(?:오늘|내일|당일|이번 주).{0,25}(?:나오|발급될|나올|승인|완료)|확답|무조건/.test(value))return {error:'risk'};
    // The reviewed checklists do not decide deferrals. Keep the manual
    // viewer available, but do not answer a temporary exception from a list.
    if (/유\s*예|한시\s*적\s*(?:특례|예외)|defer(?:ral|ment)|tạm hoãn/.test(value))
      return {error:'unsupported'};
    if (isF6ExtensionFee(value)) return {code:'F-6',task:'extend',fee:true};
    // A deadline can be background to a document request. Keep all
    // timing words when the user actually asks for a date or deadline.
    const timing=/언제|까지|마감일|날짜|기간은|몇\s*일/.test(value) ? value :
      value.replace(/^마감\s*전에\s+(?=.{0,36}(?:제출|구비|준비)\s*서류)/,'');
    // Document age, processing time and a filing deadline have different
    // starting events. Never answer the latter two with a document-age rule.
    if (/처리\s*(?:일|기간|기한|시간|날짜|예정)|처리.{0,8}언제|언제.{0,8}처리|심사\s*(?:일|기간|시간)|걸리|걸려|소요|마감|(?:신청|제출|접수)\s*(?:기한|기간|마지막)|processing (?:time|date)|thời gian xử lý/.test(timing))return {error:'numbers'};
    // A checklist cannot determine appointment dates or booking deadlines.
    // Keep incidental references ("before my appointment") as context.
    if (/예약|방문\s*일|appointment|book(?:ing)?|lịch hẹn|đặt lịch/.test(value) &&
         /언제|날짜|며칠|몇\s*(?:시|일)|계산|역산|가장\s*(?:빠른|늦은)|어느\s*날|무슨\s*요일|\b(?:when|what day|which day|date|how soon|how early|latest)\b|ngày nào|khi nào|bao giờ/.test(value))
      return {error:'numbers'};
    // Filing and turnaround questions must not fall through to a document checklist.
    if (/언제\s*까지.{0,12}(?:내|신청|제출|접수|신고|연장)|(?:신청일|제출일|접수일).{0,5}언제|(?:신청|제출|접수|연장).{0,8}언제\s*까지\s*(?:예요|인가요|해야|가능|[?!.]|$)|\b(?:due date|how many (?:business |working )?days|turnaround time|when (?:do i (?:need|have) to|must i|should i|can i) (?:apply|file|submit|renew))\b|mất (?:mấy|bao nhiêu) ngày|hạn nộp|bao giờ (?:nộp|có kết quả)/.test(value))return {error:'numbers'};
    // A decision date or outcome cannot be inferred from a list of documents.
    if (/(?:심사|처리|결과|승인).{0,12}(?:끝나|끝날|완료|예정일|날짜|언제|나오나요)|언제.{0,12}(?:심사|처리|결과|승인|끝나|완료)|\b(?:decision date|when (?:will|can) (?:i (?:get|receive|expect)|my .{0,25}be (?:approved|ready)))\b|khi nào (?:có|nhận) kết quả/.test(value))return {error:'numbers'};
    const age=/잔고\s*증명/.test(value) && /유효|발급\s*(?:후|기한|받)/.test(value);
    if (!age && /며칠|기한/.test(value))return {error:'numbers'};
    // The reviewed bank rule is relative to the permitted stay. It
    // cannot validate a fixed number of days, months or years.
    if(/잔고|예치/.test(value) && /유지|예치/.test(value) &&
       /(?:몇|한|두|세|[0-9]+)\s*(?:개\s*월|달|년|주|일)|며칠/.test(value))return {error:'numbers'};
    // A format name does not establish physical or digital dimensions.
    if(/사진/.test(value) && /몇\s*(?:센티|밀리)|사이즈|크기|픽셀|가로|세로|센티미터|밀리미터|(?:cm|mm|px)\b|\d\s*[x×*]\s*\d/.test(value))
      return {error:'numbers'};
    const points=/d\s*-?\s*10(?:\s*-\s*1)?(?![\d-])/.test(value)&&value.match(/점수제\s*(면제|적용)/);
    // Strip only the document name for the number guard. interpret()
    // requires an E-7 renewal and a reviewed claim for the proof itself.
    const proof=/소득\s*금\s*액\s*(?:을\s*)?(?:증명|입증)/;
    // Ignore a negated issuer only for a subsequent document request.
    // Keep the original input for privacy, risk and amount checks.
    const request=proof.test(value)
      ? value.replace(/(?:발급처|(?:발급\s*)?기관이?\s*어디인지)\s*(?:말고|대신)(?=\s*(?:제출|구비|필요)\s*서류)/,'')
      : value;
    if((proof.test(value)||/근로소득원천징수부/.test(manual.compact(value))) &&
       /최저|최소|한도|하한|상한|기준액|몇(?:년|개월|원)|이상|이하|미만|유효|발급처|발급(?:방법|받)|어디|감면|몇퍼센트|금리|기준연도|귀속|유지기간|발급일|언제|몇부|몇장|%/.test(request.replace(/\s/g,'')))
      return {error:'numbers'};
    // A utility bill can identify a residence document. Re-entry
    // permission waivers are separate from fee waivers. Require a matching
    // reviewed procedure below and leave other monetary terms intact.
    const receipt=/(?:공공|전기|수도|가스)\s*요금(?=\s*(?:납부\s*)?(?:영수증|고지서))/;
    const waiver=/재입국\s*허가(?:가|의)?\s*면제/;
    // Proof of funds and maintaining a balance are not fee requests.
    // Only exclude these phrases for the matching procedure and document.
    const balanceKeep=/잔고\s*증명서(?:의)?\s*금액(?:을)?\s*유지/;
    const travelProof=/여행\s*비용(?:을)?\s*충당할\s*능력/;
    if((balanceKeep.test(value)||travelProof.test(value)) &&
       /최저|최소|한도|이상|이하|미만|초과|몇|만원|유로|달러|기준액|[0-9]원|[0-9]만|[$€]/.test(value.replace(/\s+/g,'')))return {error:'numbers'};
    const numericInput=(points?value.replace(points[0],''):value)
      .replace(proof,'소득증빙').replace(receipt,'공과금').replace(waiver,'재입국허가')
      .replace(/준비용(?=으로|\s+서류)/,'준비할')
      .replace(balanceKeep,'잔고증명서 유지').replace(travelProof,'여행경비 입증');
    if (/수\s*수\s*료|비용|요금|금\s*액|얼마|원인가|무료|면제|얼마나|(\d[\d.,]*\s*(?:만|천)?원)|₩|krw|\b(?:deadline|fee[s]?|cost[s]?|how much|how long|processing time|won|charge)\b|phí|bao nhiêu|bao lâu|hạn chót/.test(numericInput)) return {error:'numbers'};
    const ids = [...new Set(Array.from(raw.matchAll(/(?:^|[^A-Z0-9])([A-Z]\s*-?\s*\d{1,2}(?:\s*-\s*[0-9A-Z]+)*)(?![0-9A-Z])/g),
      m => m[1].replace(/\s/g,'').replace(/^([A-Z])(\d)/,'$1-$2')))];
    // An explicitly unknown course type is a request to clarify, not two
    // simultaneous applications. Preserve all other risk and mixed-task checks.
    const unknownCourse=!ids.length && /유학생/.test(request) &&
      /대학인지\s*어학당인지\s*(?:확인\s*전|모르|불명)/.test(request);
    const intent=manual.interpret(unknownCourse?request.replace(/대학인지\s*어학당인지/,''):request,ids,catalog.codes);
    if(balanceKeep.test(value) && !(intent.code==='D-2' && intent.topic==='bank' && intent.needs?.includes('balance')))return {error:'numbers'};
    if(travelProof.test(value) && !(intent.code==='C-3-9' && intent.task==='consul' && intent.docs && intent.focus==='재정능력'))return {error:'numbers'};
    if(receipt.test(value) && !(intent.code==='D-2' && intent.topic==='housing' && /영수증/.test(value)))return {error:'numbers'};
    if(waiver.test(value) && !(intent.code==='D-2' && intent.task==='reentry'))return {error:'numbers'};
    if(points&&!intent.error&&['D-10','D-10-1'].includes(intent.code)&&['extend','change','consul'].includes(intent.task)){
      intent.code='D-10-1';
      intent.points=points[1]==='면제'?'exempt':'scored';
    }
    if(age && !intent.error && intent.code && intent.task && intent.topic!=='bank')return {error:'numbers'};
    if(intent.error==='unsupported' && ids.length===1 && /^[A-H]-\d{1,2}(?:-\d{1,2})?$/.test(ids[0]))intent.lookup=ids[0];
    if (!intent.error && !ids.length && /유학생|du học sinh|international student/.test(value)
        && (unknownCourse || !/학위|어학당|한국어\s*연수/.test(value))){
      return {...intent,code:null,student:true};
    }
    return intent;
  }
  function choose(pending,index){
    if(!pending.options?.[index])return {error:'unsupported'};
    const {options,path,...intent}=pending;
    return {...intent,path:[...path,index]};
  }
  function resolve(text,pending=null,recent=null){
    if(pending?.options){
      const index=window.ArtemisCounsel.select(pending.options,text);
      if(index>=0)return choose(pending,index);
      if(/^(기타|모르겠어요|해당 없음|몰라요)$/.test(text.trim()))return {error:'uncertain'};
      const fresh=detect(text);
      if(fresh.error)return fresh;
      if(fresh.code&&!fresh.task)return {code:fresh.code,task:pending.task};
      return fresh.code||fresh.task?fresh:{error:'uncertain'};
    }
    if(pending && ['F-6-1','F-6-2'].includes(pending.code) && pending.task==='extend'){
      const answer=text.trim();
      if(/^(최초|처음|첫 연장|네|first)$/i.test(answer))return ({...pending,stage:'first'});
      if(/^(재연장|일반 연장|두 번째|아니요|regular)$/i.test(answer))return ({...pending,stage:'regular'});
    }
    // Only a narrow, complete follow-up can reuse the last verified status.
    // Never store the submitted text or carry it into another mode.
    if(recent){
      const tail=text.trim().replace(/^(그럼|그러면)\s*/,'').replace(/[?？!.]+$/,'').trim();
      if(/^(?:[a-h]\s*-?\s*\d{1,2}(?:-\d{1,2})?)(?:으로|로)?(?:\s*바꾸면|은|는)?(?:요)?$/i.test(tail)){
        const changed=detect(tail);
        if(changed.code)return {code:changed.code,task:recent.task};
      }
      if(/^(?:visa (?:application )?documents|hồ sơ xin (?:visa|thị thực))$/i.test(tail))return {code:recent.code,task:'consul',docs:true};
      if(/^(?:뭘|뭐를|어떤 서류를)\s*(?:준비|챙겨|내야)(?:해야|야)?\s*(?:해요|하나요|돼요)$/.test(tail))
        return {...recent,docs:true};
      if(/^(?:제출\s*|구비\s*|신청\s*)?(서류|준비물)(?:는|은)?(?:요)?$/.test(tail))return ({...recent,docs:true});
      if(/^(?:사증\s*발급(?:인정서)?|비자\s*(?:발급|신청)|연장|외국인\s*등록|재입국|시간제\s*취업)(?:\s*(?:제출\s*)?서류)?(?:은|는)?(?:요)?$/.test(tail)){
        return (detect(recent.code+' '+tail));
      }
      if(/^(신청처|신청\s*장소|어디서\s*신청)(?:는|은|해|인가)?(?:요)?$/.test(tail) && ['cert','consul','evisa'].includes(recent.task)){
        return ({code:recent.code,task:recent.task,location:true});
      }
    }
    if(pending?.task==='validity' && !pending.side){
      const side=text.trim();
      if(/^(국내 체류|체류|stay)$/i.test(side))return ({...pending,side:'s'});
      if(/^(사증 신청|사증|비자|visa)$/i.test(side))return ({...pending,side:'v'});
    }
    const next=detect(text);
    if(recent?.code==='D-2' && next.student)return {...next,code:recent.code,student:false};
    if(pending && !next.error && !next.task && next.code && next.code.startsWith(pending.code+'-'))return ({...pending,code:next.code,stage:next.stage||pending.stage});
    const shouldCarry = pending && !next.error && (!pending.code && next.code && !next.task || !pending.task && next.task && !next.code);
    const parts=shouldCarry ? {code:next.code||pending.code,task:next.task||pending.task,docs:next.docs||pending.docs,stage:next.stage||pending.stage,side:next.side||pending.side,location:next.location||pending.location,topic:next.topic||pending.topic,focus:next.focus||pending.focus,needs:next.needs||pending.needs} : next;
    return parts;
  }
  function missing(p){
    if(p.error||p.fee)return null;
    if(!p.code)return p.student?'student':'code';
    if(!p.task)return 'task';
    if(p.task==='validity'&&!p.side)return 'side';
    if(p.code==='F-6'&&['extend','consul'].includes(p.task))return 'family';
    if(['F-6-1','F-6-2'].includes(p.code)&&p.task==='extend'&&!p.stage)return 'stage';
    if(p.code==='D-4'&&p.docs&&['extend','consul'].includes(p.task))return 'course';
    if(p.code==='C-3'&&p.docs&&p.task==='consul')return 'visit';
    return null;
  }
  function quick(text,pending,recent){
    // No automatic network escalation, even on ambiguous or sensitive input.
    const intent=resolve(text,pending,recent);
    if(['private','risk'].includes(intent.error))return intent;
    if(intent.error==='multiple'||/비교|유리한|유리해|유불리|승산|전략|판례|법적\s*근거를?\s*분석|compare|which is better|so sánh|có lợi hơn/i.test(text))
      return {error:'reasoning'};
    return intent;
  }
  // The CPU classifier may veto a route, never grant permission to
  // invent a detail, downgrade a refusal or reuse another status.
  const labels={extend:'A',reg:'B',part:'C',reentry:'D',consul:'E',
    cert:'F',evisa:'G',validity:'I',passport:'J'};
  function reconcile(intent,label){
    if(intent.error || missing(intent))return intent;
    const expected=intent.fee?'H':labels[intent.task];
    // A user can reselect a procedure manually on a non-sensitive
    // disagreement. Never turn a hold, unknown label or mixed case into a hint.
    if(expected && expected!==label && typeof label==='string' && /^[A-K]$/.test(label) &&
       !intent.fee && intent.code!=='common')return {error:'uncertain',confirm:intent};
    if(!expected || expected!==label)return {error:'uncertain'};
    return intent;
  }
  // Opt-in loopback reader. Decide the complete rule route before any model
  // request. Only the optional highlight is subject to the classifier veto.
  function hybrid(text){
    const input=text.trim().replace(/\s+/g,' ');
    if(!input || input.length>180 || /[<>\x00-\x1f]/.test(input))return {error:'private'};
    return quick(input);
  }
  // No inference callback here. The caller always renders the rule decision first.
  function hybridRoute(text,role){
    if(typeof text!=='string')
      return {intent:{error:'private'},local:null};
    const question=text.trim().replace(/\s+/g,' ');
    const intent=hybrid(question);
    // A pasted line break must not suppress a rule answer or reach the decoder.
    const eligible=text.length<=180 && !/[\x00-\x1f\x7f]/.test(text)
      && ['artemis','athena'].includes(role) && !intent.error && !missing(intent)
      && !intent.fee && Object.hasOwn(labels,intent.task);
    return {intent,local:eligible?{role,question}:null};
  }
  function candidates(intent,response){
    if(intent.error || missing(intent) || intent.fee || !Object.hasOwn(labels,intent.task)
       || response?.status!=='answer' || response.mode!=='summary')return [];
    // Called only on the output of Data.section, never on generated prose.
    window.ArtemisResponse.validate(response);
    const ed=catalog.editions[manual.sideOf(intent)];
    if(!ed || response.sources.some(src=>src.documentId!==ed.id || src.sha256!==ed.sha256 ||
       !Number.isInteger(src.page) || src.page<1 || src.page>ed.pages ||
       src.url!==ed.file+'#page='+src.page || !src.anchors?.length))return [];
    const claims=[];
    for(const part of [response.conclusion,...response.actions,...response.conditions,...response.exceptions]){
      const t=part?.text;
      if(t && t.length<=180 && !/[<>\x00-\x1f]/.test(t) && !claims.includes(t))claims.push(t);
      if(claims.length===5)break;
    }
    // An omitted conclusion (for example a multi-line table) can carry the
    // only applicable exception. Do not emphasize a secondary sentence then.
    return claims.length>=2 && claims[0]===response.conclusion.text?claims:[];
  }
  // Require one distinctive phrase in one verified sentence. Ignore the
  // procedure name, boilerplate, negations and ties. Never synthesize text.
  function phraseIndex(question,claims){
    if(claims.length<2 || /말고|대신|아니라|제외하고|빼고|하지 말/.test(question))return -1;
    // Only use nouns for a document, institution or specific condition.
    // Procedure names often occur in the question's background as well.
    const terms=manual.compact(question).match(/(?:[가-힣]{1,12}?(?:증명서|확인서|계약서|신청서|허가서|입증서류|등록증|신고서|보증서|납입증명서|영수증|등본|이수증|요강|추천서|계획서|진단서|위임장|초청장|원천징수부)|기숙사비|입국규제|국제교육원|공공요금|비자포털|사증포털|납부내역|재정능력|세무서|신분증|최종학력|고용추천|건설업|제조업|지급유보|형제자매|고유번호|거주국|교환학생|재직증명|강화대학|직업신고|국민일때|등록금|학교소재지|가족관계|여권원본|표준규격사진|반명함|사업자등록|한국어능력)/g)||[];
    const texts=claims.map(manual.compact);
    const hits=new Set();
    for(const term of terms){
      // In Korean, particles and the preceding word can be joined to the noun.
      for(let i=0;i<=term.length-3;i++){
        const phrase=term.slice(i);
        if(/^(증명서|확인서|계약서|신청서|등록증|신고서|입증서류)$/.test(phrase))break;
        const found=texts.map((t,i)=>t.includes(phrase)?i:-1).filter(i=>i>=0);
        if(found.length===1)hits.add(found[0]);
        if(found.length)break;
      }
    }
    return hits.size===1?[...hits][0]:-1;
  }
  // Deliberately return only an index. Neither callback can edit the rule result.
  async function highlight(question,role,response,request){
    const {intent,local}=hybridRoute(question,role);
    const current=()=>window.ArtemisData?.verifiedFor?.(intent,response)===true;
    if(!local || !current())return -1;
    question=local.question;
    const claims=candidates(intent,response);
    if(!claims.length)return -1;
    const model=await request('intent',{role,question});
    if(model?.role!==role || reconcile(intent,model.label)!==intent || !current())return -1;
    const result=await request('extract',{role,question,claims:[...claims]});
    if(!current() || result?.role!==role || !Number.isInteger(result.index) || result.index<0 ||
       result.index>=claims.length || !Number.isInteger(result.tokens) ||
       result.tokens<1 || result.tokens>64)return -1;
    if(['사진','고유번호증'].includes(intent.focus) &&
       !manual.compact(claims[result.index]).includes(intent.focus))return -1;
    const focus=phraseIndex(question,claims);
    // A conflicting copy is still an exact quote, but is not a safe emphasis.
    return focus>=0 && focus!==result.index ? -1 : result.index;
  }
  window.ArtemisSession={detect,resolve,quick,choose,missing,reconcile,hybrid,hybridRoute,candidates,phraseIndex,highlight};
})();
