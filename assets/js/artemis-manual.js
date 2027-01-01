/* Local retrieval only. The selected edition owns every returned page. */
(() => {
  'use strict';
  const compact = s => s.normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]/g,'');
  const sideOf = p => p.side || (['cert','consul','evisa'].includes(p.task)?'v':'s');
  const allowedSub = new Set(['C-3-9','D-4-1','F-6-1','F-6-2']);
  const codeAliases = [
    ['D-2',/유학생|유학\s*(?:비자|자격|사증)|학위과정|du học sinh|degree student|international student/],
    ['D-4-1',/한국어\s*연수|어학당|korean language training|học tiếng hàn/],
    ['F-6',/국민의\s*배우자|결혼\s*이민|결혼비자|marriage migrant|diện kết hôn/],
    ['F-4',/재외동포|overseas korean|kiều bào/],
    ['E-7',/특정활동/],['C-3-9',/일반관광/],['F-5',/영주자격|영주권/]
  ];
  function locationSupported(code,task){
    const routes={cert:['E-7','D-2','F-6'],consul:['D-2','D-4-1'],evisa:['D-2']};
    return Boolean(routes[task] && (!code || routes[task].includes(code)));
  }
  // When a user asks for a particular detail, a generic checklist or
  // office address is insufficient. Keep only these field identifiers.
  const detailFields={
    income:[/소득금액(?:을)?(?:입증|증명)|근로소득원천징수부/,/소득금액증명원|근로소득원천징수부/],
    balance:[/잔고.{0,16}유지|예치기간/,/잔고.*동안 유지/],
    enrollment:[/등록금(?:납입|납부)|재학.{0,7}(?:대신|대체)|(?:개별|단체|일괄|개인별|혼자|한꺼번에)(?:로|서|으로|이)?(?:접수|신청|처리)/,/재학 증명 대체서류/],
    studentContract:[/(?:근로|고용)계약/,/표준근로계약서/],
    familyProof:[/가족(?:관계)?(?:증빙|입증)|부모(?:님)?(?:의)?(?:계좌|잔고)/,/가족관계 입증자료/],
    photoFormat:[/사진(?:의|은|는)?(?:어떤)?(?:규격|종류|형식)|(?:규격|반명함)사진/,/반명함\s*사진|표준규격사진|여권용\s*사진/],
    photo:[/사진.{0,10}(?:몇장|매수|몇매)/,/사진\s*\d+\s*매/],
    proxy:[/대리인|대리신청/,/대리인.*위임장/],
    online:[/온라인|인터넷신청/,/온라인 신청/],
    finance:[/재정(?:능력)?(?:증빙|입증)/,/재정(?:능력)?(?:·체류지)?\s*(?:증빙|입증)|재정자료/],
  };
  function interpret(value, ids, codes) {
    const mentions=codeAliases.filter(([,rx])=>rx.test(value)).map(([c])=>c);
    if(ids.length>1 || (!ids.length && mentions.length>1))return {error:'multiple'};
    let code=ids[0] || mentions[0];
    const boundedSubtype=/^(?:D-10-(?:[1-3]|T)|D-8-[1-4]|F-5-\d{1,2}|F-2-(?:2|3|4|7|99))$/.test(code);
    if (code && !boundedSubtype && !codes.includes(code) && code!=='F-4' && !allowedSub.has(code)) return {error:'unsupported'};
    if (code && mentions.some(m=>m.split('-').slice(0,2).join('-')!==code.split('-').slice(0,2).join('-')))return {error:'multiple'};
    if(code && /^F-6-/.test(code) && code!=='F-6-1' && /국민의\s*배우자/.test(value))return {error:'multiple'};
    if(code==='F-6' && /국민의?\s*배우자|한국인\s*배우자/.test(value))code='F-6-1';
    if(code==='D-4' && mentions.includes('D-4-1'))code='D-4-1';
    if(code==='C-3' && mentions.includes('C-3-9'))code='C-3-9';
    if(code && mentions.some(m=>m.split('-').length===3 && m!==code))return {error:'multiple'};
    const words=compact(value);
    const scoped={enrollment:'reg',studentContract:'part',familyProof:'consul'};
    const needs=Object.keys(detailFields).filter(key=>!scoped[key]&&detailFields[key][0].test(words));
    // A request for a named attachment must not fall back to the filing office.
    const attachment = (code==='D-4-1' && /사진(?:도|을|이)?(?:함께)?(?:준비|챙|필요|제출|가져)/.test(words)) ? '사진'
      : code==='D-2' && /고유번호증/.test(words) ? '고유번호증' : null;
    const docs=!!attachment || /(?:준비|구비)\s*자료|제출\s*목록/.test(value) || needs.some(k=>['photoFormat','income','photo','proxy'].includes(k))||/서류|서식|증빙|준비물|구비|제출할\s*자료|지참물|뭘\s*제출|뭐(?:가|를)?\s*필요|뭘\s*(?:내|준비|가져|챙)|뭐\s*내|준비해야|챙겨야|내야\s*(?:해|하)|필요한\s*것|documents?|paperwork|\bpapers\b|giấy tờ|hồ sơ/.test(value);
    // Looking up a requirement in a checklist is distinct from asking
    // which office issues a certificate or accepts an application.
    let placeText=code==='F-4' && /(?:범죄경력|한국어)/.test(words)
      ? value.replace(/(서류|(?:제출|자료)\s*기준)(?:는|은|을|를)?\s*어디서\s*확인(?=하|할|해|[?!.]|$)/,'$1') : value;
    const trainingSchedule=code==='D-4-1' && /연수일정/.test(words);
    if(trainingSchedule)placeText=placeText.replace(/어디(?:에|다가|다)?\s*(?=적|쓰|기재|표시|명시|작성)/,'');
    // Place of residence is evidence, not the application venue.
    placeText=placeText.replace(/어디에?\s*사(?:는지|는\s*곳)(?:를|을)?\s*(?=입증|증명|증빙)/g,'');
    // Asking where a list is documented or how to start a conversation
    // does not specify a filing venue.
    placeText=placeText.replace(/어디부터\s*(?=얘기|이야기|말씀|설명)/g,'')
      .replace(/(제출\s*목록|구비\s*서류)(?:을|를)?\s*어디서\s*(?=찾|보|확인)/g,'$1');
    const location=/어디|신청\s*장소|접수\s*(?:장소|처)|신청처|관할|where|ở đâu/.test(placeText);
    const visa=/사증|비자|visa|thị thực/.test(value);
    const keys=[];
    const reentry=/재입국|출국.{0,12}(?:다시|돌아)|re[- ]?entry|tái nhập cảnh/.test(value);
    if(reentry) keys.push('reentry');
    if (/연장|renew|extend|extension|gia hạn/.test(value)) keys.push('extend');
    if (/자격\s*변경|비자\s*변경|변경\s*허가|chang\w* (?:of )?(?:status|visa)|đổi tư cách/.test(value)&&!/근무처/.test(value)) keys.push('change');
    if (/체류\s*자격\s*부여|자격부여|grant of status/.test(value)) keys.push('grant');
    // The heading on the confirmation request form can omit 서.
    // Resolve it before the broader visa issuance route.
    if (/사증\s*발급\s*인정(?=\s*신청)|인정서|인정번호|confirmation of visa|visa issuance confirmation|xác nhận cấp thị thực/.test(value)) keys.push('cert');
    else if (/전자\s*(비자|사증)|e-visa|electronic visa|thị thực điện tử/.test(value))keys.push('evisa');
    else if (/사증\s*(발급|신청)|비자\s*(발급|신청)|비자를\s*(신청|받)|사증을\s*(신청|발급|받)|재외공관|대사관|영사관|visa (issuance|application)|apply for (?:a )?(?:[a-z]-\d+ )?visa|cấp thị thực|xin visa/.test(value))keys.push('consul');
    // An employer's business registration or course enrollment isn't
    // foreigner registration. Preserve any separate registration request.
    const registrationContext=value.replace(/(?:업체|사업자|과정|강좌|수업|회사|교육기관)(?:을|를)?\s*등록/g,'');
    // Completed registration can qualify a person for re-entry.
    // A request to register as well remains a separate task.
    const registrationText=reentry
      ? registrationContext.replace(/(?:외국인\s*)?등록(?:을)?\s*(?:이미\s*)?(?:마쳤|마친|완료했|완료한|끝냈|끝낸|한\s*뒤|이\s*된)/,'')
        .replace(/등록\s+(?=d\s*-?\s*2\s*(?:학생|유학생))/,'') : registrationContext;
    if (/외국인\s*등록(?!증)|(?:^| )등록(?:$| |은|이|을|하|할)|거소\s*신고|registration|đăng ký người nước ngoài/.test(registrationText)) keys.push('reg');
    if (/근무처|직장(?:을|이)?\s*(?:변경|옮|바꾸|바뀌)|회사(?:를|가)?\s*(?:옮|바꾸|바뀌)|사업장\s*(?:변경|이동|옮)|이직|workplace|nơi làm việc/.test(value)) keys.push('work');
    if (/시간제\s*(?:취업|근로)|아르바이트|알바|part[- ]?time|làm thêm/.test(value)) keys.push('part');
    else if (/자격\s*외(?!국인)|other activities|hoạt động ngoài/.test(value)) keys.push('extra');
    if (keys.length > 1) return {error:'multiple'};
    // Address updates are a separate report, not proof of residence.
    if (/(?:주소지?|체류지|거주지).{0,5}(?:변경|바꾸|바뀌|옮기|이전|신고)|이사(?:하|했|를|로|간|가)/.test(words))return {error:'unsupported'};
    if (/재발급|등록사항\s*변경|조건\s*변경|분실|reissue|replacement/.test(value))return {error:'unsupported'};
    if(/거소\s*신고/.test(value) && code && code!=='F-4')return {error:'unsupported'};
    if(code==='F-4' && /외국인\s*등록/.test(value))return {error:'unsupported'};
    // A named certificate can carry a specific validity rule.
    const genericDocument=/서류|등본|(?:국내|국내\s*발급|국내에서\s*발급(?:받은|한))\s*증명서/.test(value);
    if(!code && /국내|한국에서|주민등록등본/.test(value) && genericDocument && /유효\s*기간/.test(value)){
      return {code:'common',task:'validity',side:visa?'v':/체류/.test(value)?'s':null};
    }
    if(!code && !visa && /여권(?:의)?\s*(잔여\s*)?유효\s*기간/.test(value))return {code:'common',task:'passport'};
    if(!keys.length && /활동\s*범위|자격\s*해당자/.test(value))keys.push('scope');
    if(!keys.length && /체류기간\s*(의\s*)?상한|1회\s*부여/.test(value))keys.push('period');
    if(!keys.length && visa && (docs || /잔고\s*증명/.test(value)) && !/국내|체류중|체류 중/.test(value))keys.push('consul');
    const task=keys[0];
    const details=Object.keys(scoped).filter(key=>code==='D-2' && task===scoped[key] && detailFields[key][0].test(words));
    needs.push(...details);
    if(needs.includes('income') && (code!=='E-7'||task!=='extend'||location))return {error:'unsupported'};
    if(location && !locationSupported(code,task)&&!['consul','cert','reg','change','extend','work'].includes(task)) return {error:'numbers'};
    if(!code && !task && !docs && !visa && !/체류|stay|lưu trú/.test(value))return {error:'unsupported'};
    if (/이혼|별거|사별|사망|혼인\s*단절|실종|가정폭력|거부|불허/.test(value))return {error:'risk'};
    const first=/최초|처음|첫\s*연장|first extension|lần đầu/.test(value);
    const regular=/재연장|일반\s*연장|두\s*번째|이미\s*등록|regular extension|lần sau/.test(value);
    if(first&&regular)return {error:'multiple'};
    const stage=first===regular?null:first?'first':'regular';
    const bankQuestion=['consul','cert'].includes(task) && !location &&
      (/잔고\s*증명/.test(value) || (code==='D-2' && needs.includes('balance')));
    const topic = bankQuestion ? [['bank']] : code==='D-2' && task==='extend' ? [
      ['housing',/기숙사|숙소|체류지|임대차|거주지|(?:주소|사는\s*곳).{0,14}(?:증명|증빙|입증)/],
      ['leave',/휴학|학업\s*중단/],
      ['finance',/재정|잔고|학점|인증대학/]
    ].filter(([,re])=>re.test(value)) : [];
    if(topic.length>1)return {error:'multiple'};
    const residenceProof=['D-4-1','E-7'].includes(code) && task==='extend' &&
      /(?:숙소|사는곳|거주지|체류지|주소).{0,6}(?:입증|증빙|증명)/.test(words);
    const contractProof=code==='E-7' && task==='extend' &&
      /고용.{0,6}계약(?:관련)?(?:자료|서류|증빙|사본)/.test(words);
    const scheduleProof=trainingSchedule && task==='extend';
    let focus=['소득금액','근로소득원천징수부','아포스티유','결핵진단서','재학증명서','잔고증명','가족관계','소득요건','범죄경력','고용추천','근로계약','재직증명','보험료','성적증명','신원보증','학력증명','출석률','고용계약','장학생','증명사진','사유서','초청장','졸업증명','임금','휴학','기숙사','숙소','체류지'].find(x=>words.includes(x));
    if(attachment && !location && ((task==='consul' && code==='D-4-1') || (task==='cert' && code==='D-2')))focus=attachment;
    else if(topic[0]?.[0]==='housing' && /(?:공공|전기|수도|가스)요금/.test(words))focus='공공요금';
    else if(code==='D-2' && task==='reentry' && /면제.{0,10}(?:제외|빠지|예외)|입국규제/.test(words))focus='입국규제';
    else if(code==='F-6-1' && task==='consul' && /여권(?:원본|사본)/.test(words))focus='여권원본';
    else if(code==='D-2' && task==='reg' && ['기숙사','숙소'].includes(focus) && /(?:주소지?|체류지)(?:의)?(?:입증|증빙|증명)(?:을|도|이)?(?:첨부|제출|필요|내야)/.test(words) &&
      !/어떤|무슨|대신|종류|인정|확인서|영수증|계약서|가능/.test(words))focus='체류지';
    else if(code==='C-3-9' && task==='consul' && !focus && /여행비용을?충당할능력/.test(words))focus='재정능력';
    else if(residenceProof)focus='체류지';
    else if(contractProof)focus='고용계약';
    else if(scheduleProof)focus='연수일정';
    else if(code==='E-7' && task==='extend' && /세금납부.{0,4}증명|납세증명서/.test(words))focus='납세증명서';
    else if(code==='D-2' && task==='part' && /(?:업체|사업자)등록/.test(words))focus='사업자등록증';
    else if(details.includes('studentContract'))focus='근로계약';
    else if(details.includes('enrollment'))focus='대체서류';
    else if(focus==='증명사진' && task==='reg' && ['D-2','F-4'].includes(code))focus='표준규격사진';
    else if(needs.includes('photoFormat') && focus==='증명사진')focus=undefined;
    const rawSection=/관련\s*절|원문\s*(?:보기|보여)|show (?:the )?section/.test(value);
    return {code,task,rawSection,docs:(docs||focus==='납세증명서'||details.length>0||residenceProof||contractProof||scheduleProof)&&!location,location,stage,needs:needs.length?needs:null,topic:topic.length===1?topic[0][0]:null,focus,side:['scope','period'].includes(task)&&visa?'v':undefined};
  }
  const refKey = p => [sideOf(p),p.code,p.task].join(':');
  function keyFor(p, bank){
    const key=refKey(p);
    if(p.docs && key==='v:D-2:evisa')return null;
    if(p.topic && !bank[key+':'+p.topic])return null;
    for (const k of [p.topic&&key+':'+p.topic,p.stage&&key+':'+p.stage,p.docs&&key+':docs',key]) {
      if(k && bank[k])return k;
    }
    return null;
  }
  function answer(p, bank, pages){
    const key=keyFor(p,bank);
    if(!key) return null;
    const item=bank[key];
    for(const {page,anchors} of item.refs){
      const row=pages[page-1];
      if(!row||row.source_id!==window.ArtemisCatalog.editions[sideOf(p)].id||row.page!==page||!anchors.length||!anchors.every(a=>compact(row.text).includes(compact(a))))throw Error('unmatched citation');
    }
    if(p.needs?.some(field=>!detailFields[field][1].test(item.text)))return null;
    if(p.focus && !p.topic && !compact(item.text).includes(p.focus))return null;
    return {...item,key};
  }
  function requestedClaim(p,claims){
    if(!p.needs && ['공공요금','입국규제','사업자등록증','납세증명서','여권원본','재정능력'].includes(p.focus)){
      return Math.max(0,claims.findIndex(c=>compact(c.text).includes(p.focus)));
    }
    if(p.needs?.length!==1)return 0;
    return Math.max(0,claims.findIndex(c=>detailFields[p.needs[0]][1].test(c.text)));
  }
  function choose(chapter,p){
    let matches=chapter.blocks.filter(b=>b.t==='sec' && b.k===p.task);
    if(p.code==='D-2' && ['consul','cert'].includes(p.task) && (p.docs||p.focus))
      matches=chapter.blocks.filter(b=>b.l==='사증발급 일반');
    if(p.task==='part')matches=chapter.blocks.filter(b=>/시간제\s*취업/.test(b.l||''));
    if(p.task==='evisa'&&!matches.length)matches=chapter.blocks.filter(b=>/전자\s*(비자|사증)/.test(b.l||''));
    if(p.code==='common' || p.code==='F-4') matches=chapter.blocks.filter(b=>b.t==='html');
    if(matches.length!==1 || !matches[0].h)return null;
    const block=matches[0];
    const anchor=block.k===p.task?block.k:String(chapter.blocks.indexOf(block));
    return {block,anchor};
  }
  // Page references come from matching the text, not from chapter page offsets.
  // A generic, short or repeated fragment cannot select a page by itself.
  function locate(lines, pages){
    const keys=lines.map(compact).filter(x=>x.length>=12 && x.length<=260);
    if(!keys.length)return [];
    const rows=pages.map(x=>compact(x.text));
    const scores=new Map();
    for(const key of keys.slice(0,14)){
      const matches=[];
      for(let i=0;i<rows.length;i++)if(rows[i].includes(key))matches.push(i+1);
      if(matches.length===1){
        const n=matches[0];
        scores.set(n,(scores.get(n)||0)+key.length);
      }
    }
    return [...scores.entries()].filter(([,n])=>n>=17).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([page])=>page).sort((a,b)=>a-b);
  }
  function sameDocument(a,b,distance){
    return !!(a && b && a.source_id && a.source_file && a.source_id===b.source_id &&
      a.source_file===b.source_file && a.domain===b.domain && Number.isInteger(a.page) &&
      a.page>0 && b.page===a.page+distance);
  }
  // For unlabelled Korean continuations only. Require two local topics,
  // one shared topic and exactly one missing word on the preceding page.
  // Never combine status requests, prices, deadlines or unrelated editions.
  function continuation(prev,row,body,tokens,procedures){
    if(!sameDocument(prev,row,1))return false;
    const missing=tokens.filter(t=>!body.includes(t));
    if(missing.length!==1 || missing[0].length<3)return false;
    const local=tokens.filter(t=>body.includes(t)&&!procedures.has(t));
    if(local.length<2 || local.join('').length<5)return false;
    const prior=compact(prev.text);
    if(!prior.includes(missing[0]))return false;
    if(!local.some(t=>prior.includes(t))){
      // Repeated technical phrases at the page seam also link an example
      // or a continued table to its heading. Ignore short generic phrases.
      const tail=prior.slice(-180),start=body.slice(0,180);
      if(![...start.matchAll(/(?=([가-힣]{6}))/g)].some(m=>tail.includes(m[1])))return false;
    }
    const codes=r=>new Set([...(r.status_codes_detected||[]),
      ...(r.text.match(/\b[A-H]-\d{1,2}(?:-[0-9A-Z]+)?\b/gi)||[]).map(x=>x.toUpperCase())]);
    const a=codes(prev),b=codes(row);
    if(a.size && b.size && ![...a].some(c=>b.has(c)))return false;
    // A shared incidental code cannot reconcile conflicting subtypes.
    for(const code of a){
      if(b.has(code)||code.split('-').length<3)continue;
      const family=code.slice(0,code.lastIndexOf('-')+1);
      if([...b].some(c=>c.startsWith(family)&&!a.has(c)))return false;
    }
    // An explicit new chapter or contents page breaks continuity.
    return !/^(?:목차|제\s*\d+\s*[장편부]|[가-힣 ]+\s*\([A-H]-\d+(?:-[0-9A-Z]+)?\)\s*$)/i.test(row.heading||'');
  }
  // Keep punctuation around status codes. Removing it would collapse
  // "F-6) 3만원" into F63, or turn "D-1" into a match for "D-10".
  // Format only the display copy. Never reorder extracted words or use
  // normalized snippets as citation proof, for ranking, or for amounts.
  function readableSnippet(text){
    const cleaned=text.replace(/[\uE000-\uF8FF\u{F0000}-\u{FFFFD}]/gu,'')
      .replace(/[ \t\r\n]+/g,' ').replace(/ +([,.:;%)\]」])/g,'$1')
      .replace(/([(\[「]) +/g,'$1').replace(/([,;])(?=[가-힣A-Za-z])/g,'$1 ')
      .replace(/(\d) +(?=개월|시간|만원|년|일|회|매|쪽|세)/g,'$1')
      .replace(/(체류지|거주지)(입증서류)/g,'$1 $2')
      .replace(/(입증서류|납부영수증|확인서)(?=임대차계약서|공공요금|기숙사비|체류기간)/g,'$1 ')
      .replace(/(기숙사비|공공요금)(?=영수증|납부영수증)/g,'$1 ')
      .replace(/(\d)차 +적발 +시/g,'$1차 적발 시').trim();
    return cleaned.replace(/\s/g,'')===text.replace(/[\s\uE000-\uF8FF\u{F0000}-\u{FFFFD}]/gu,'') ? cleaned : text;
  }
  function pageSearch(pages,query){
    query=query.normalize('NFKC').replace(/[‐‑‒–—−]/g,'-')
      .replace(/\b([a-h])\s*-?\s*(\d{1,2})(\s*-\s*\d{1,2})?(?![a-z0-9])/gi,
        (_,letter,n,sub)=>letter+'-'+n+(sub||'').replace(/\s/g,''));
    const words=[...new Set(query.normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(w=>compact(w)))];
    const tokens=words.map(compact);
    if(!tokens.length||tokens.length>8||tokens.join('').length<2)return [];
    const terms=words.map((word,i)=>{
      const code=word.match(/^([a-h])-?(\d{1,2})(?:-([0-9a-z]{1,3}))?$/);
      // Printed headings can inflect 자격 as 자격으로. Require a
      // contiguous phrase, never two isolated terms in different sections.
      if(tokens[i]==='자격변경')return (_,normalized)=>/자격(?:으로|의)?변경/.test(normalized);
      if(!code)return (_,normalized)=>normalized.includes(tokens[i]);
      const gap='[ \\t]*[-\\u00ad‐‑‒–—−][ \\t]*';
      const suffix=code[3]?gap+code[3]:'';
      const end='(?!'+gap+'[0-9a-z])(?:(?![a-z0-9])|(?=\\d{1,3}(?:,\\d{3})*\\s*만?원))';
      const re=new RegExp('(?:^|[^a-z0-9])'+code[1]+'(?:'+gap+'|[ \\t]*)'+code[2]+suffix+end,'i');
      return raw=>re.test(raw);
    });
    const phrase=tokens.join('');
    // Only the manual viewer may bridge a heading and its continuation.
    // Keep the exact status code boundary, same document and all topic words.
    const codes=words.flatMap((w,i)=>/^[a-h]-\d{1,2}(?:-[0-9a-z]{1,3})?$/.test(w)?[i]:[]);
    const procedures=new Set(['체류자격','변경','변경허가','사증발급인정서','사증발급','연장','신청']);
    const topics=tokens.filter((w,i)=>!codes.includes(i)&&!procedures.has(w));
    const bridge=codes.length===1 && topics.length>=2 && topics.join('').length>=4;
    const prose=!codes.length && tokens.length>=3 &&
      tokens.every(t=>/^(?:[가-힣]{2,}|제\d+조)$/.test(t)) &&
      !/수수료|금액|납부액|기한|요금|비용/.test(phrase.replace(/(?:소득|공사)금액/g,''));
    // Detect repeated lists independently of PDF line wrapping. A shared
    // opening and all terms in a short span are required for grouping.
    const listQuery=tokens.length>=3 && tokens.every(t=>/^[가-힣]{2,}$/.test(t));
    const repeated=new Map(), results=[];
    for(const [index,p] of pages.entries()){
      const body=compact(p.text);
      let contextPage=null;
      const exact=terms.every(match=>match(p.text,body));
      if(!exact && prose){
        const prev=pages[index-1];
        if(!continuation(prev,p,body,tokens,procedures))continue;
        contextPage=prev.page;
      }else if(!exact){
        if(!bridge || !p.source_id || !topics.every(t=>body.includes(t)))continue;
        // Do not borrow a sibling code or cross an edition boundary.
        const code=words[codes[0]].toUpperCase(),family=code.split('-').slice(0,2).join('-');
        if(p.status_codes_detected?.some(c=>c!==code && c.startsWith(family+'-')))continue;
        for(let delta=1;delta<=2;delta++){
          const prev=pages[index-delta];
          if(!sameDocument(prev,p,delta))break;
          const heading=compact(prev.text);
          if(terms[codes[0]](prev.text,heading) &&
             terms.every(match=>match(p.text,body)||match(prev.text,heading))){
            contextPage=prev.page;
            break;
          }
          if(code!==family && prev.status_codes_detected?.some(c=>c===family||c.startsWith(family+'-')))break;
        }
        if(!contextPage)continue;
      }
      const head=compact(p.heading||'');
      const lines=p.text.split('\n').map(l=>l.replace(/[\uE000-\uF8FF\u{F0000}-\u{FFFFD}]/gu,'').trim()).filter(Boolean);
      let best=-1,row=0,coveredThrough=-2,clusters=0;
      lines.forEach((line,i)=>{
        const j=compact(line);
        const context=lines.slice(Math.max(0,i-1),i+2).join(' ');
        const nearby=compact(context);
        const coverage=terms.filter(match=>match(context,nearby)).length;
        // Reward separate supporting passages, not overlapping windows or
        // repeated tokens in one line. Keep every original hard term filter.
        if(terms.length>1 && coverage===terms.length && i-1>coveredThrough){
          clusters++;
          coveredThrough=i+1;
        }
        const points=terms.filter(match=>match(line,j)).length*3+(j.includes(phrase)?3:0)+coverage;
        if(points>best){best=points;row=i;}
      });
      let wrapped=false;
      let snippet=lines.slice(Math.max(0,row-1),row+3).join(' ').slice(0,315);
      if(listQuery && !contextPage && row>=2 && !tokens.every(t=>compact(snippet).includes(t))){
        const wider=lines.slice(row-2,row+3).join(' ').slice(0,315);
        if(tokens.every(t=>compact(wider).includes(t))){snippet=wider;wrapped=true;}
      }
      // Favour a short topical heading and a passage covering the full query.
      // A status code mentioned far from the other terms is a weaker match.
      const excerpt=compact(snippet);
      const complete=terms.every(match=>match(p.heading||'',head)||match(snippet,excerpt));
      const isFeeTable=tokens.includes('수수료') && head.endsWith('심사수수료') && body.includes('업무명수수료');
      const support=Math.min(2,Math.max(0,clusters-1))*2;
      const score=support+(isFeeTable?12:0)+(complete?6:0)+(tokens.some(t=>head.endsWith(t))?5:0)+(head.includes(phrase)?15:0)+(body.includes(phrase)?8:0)+best+(p.page>2?2:0)
        +tokens.filter(t=>head.includes(t)).length*4+(head.length<15&&head.includes(phrase)?4:0);
      const result={page:p.page,snippet,score,...(contextPage?{contextPage}:{})};
      results.push(result);
      if(listQuery && !contextPage && complete && !body.includes(phrase)){
        const start=Math.min(...tokens.map(t=>excerpt.indexOf(t)));
        const passage=excerpt.slice(start,start+80);
        if(start>=0 && tokens.every(t=>passage.includes(t))){
          const opening=passage.slice(0,16);
          if(!repeated.has(opening))repeated.set(opening,[]);
          repeated.get(opening).push({result,wrapped,single:p.status_codes_detected?.length===1});
        }
      }
    }
    results.sort((a,b)=>Number(!!a.contextPage)-Number(!!b.contextPage)||b.score-a.score||a.page-b.page);
    // If a boilerplate list dominates the first four viewer results,
    // reserve the last slot for a single-status example hidden by wrapping.
    const first=results.slice(0,4);
    for(const group of repeated.values()){
      if(group.length<=4 || group.filter(x=>first.includes(x.result)).length<3)continue;
      if(group.some(x=>x.single && first.includes(x.result)))break;
      const example=group.find(x=>x.single && x.wrapped);
      if(example){
        results.splice(results.indexOf(example.result),1);
        results.splice(3,0,example.result);
      }
      break;
    }
    return results;
  }
  function snippet(lines,p) {
    if(p.focus)return lines.findIndex(line=>compact(line).includes(p.focus));
    return p.docs ? lines.findIndex(x=>/제출\s*서류|첨부\s*서류|구비\s*서류|신청\s*서류/.test(x)) : 0;
  }
  window.ArtemisManual = {readableSnippet,compact,requestedClaim,keyFor,locationSupported,snippet,sideOf,interpret,choose,answer,locate,pageSearch,allowedSub};
})();
