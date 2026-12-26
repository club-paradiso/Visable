// Reader structure for the pinned pair of manuals. Entries identify boundaries
// in the source (zero-based rows, end exclusive), not prompts or answer text.
// A number alone uses the corresponding heading as the option label. Sections
// with nested lists or parallel columns need explicit boundaries.
(() => {
  'use strict';
  const split={
    'A-3:consul':[[0,'협정 자격 단수사증'],[5,'Fulbright 협정 대상자']],
    'D-1:extra':[[0,'전통문화·예술 지도 또는 대학부설 한국어 연수'],[1,'비영리 자원봉사'],[6,'정규 교육기관 수학'],[7,'주한 외국공관원 가족의 학술·예술 활동']],
    'D-9:extra':[0,2], 'E-5:extra':[0,2,4],
    'A-1:extra':[0,24], 'A-2:extra':[0,24],
    'A-1:consul':[0,10], 'A-2:consul':[0,8],

    'C-3:cert':[0,26,53,74],
    'C-4:work':[0,14], 'C-4:consul':[[0,'첨단기술 분야 등 복수사증'],8,15,30,89,108], 'C-4:cert':[0,29],
    'D-2:extra':[2,13],
    'D-4:extend':[0,22,27,34,44], 'D-4:change':[0,14,28,78,81,156],
    'D-4:reg':[[0,'일반 등록'],3,9,14], 'D-4:consul':[0,54], 'D-4:cert':[0,21,79,139,222,298],
    'D-5:extra':[0,2], 'D-6:extra':[0,2,11],
    'D-7:extend':[[10,'주재 자격 가목 · 외국 본사 파견 등'],[17,'주재 자격 나목'],[21,'외국법자문법률사무소']],
    'D-7:change':[0,3,16], 'D-7:extra':[0,2,11,13],
    'D-7:consul':[0,9,20],'D-7:cert':[0,13,25,39,50,71],
    'D-8:extra':[[0,'투자·창업 활동'],[17,'정규 교육기관 수학'],[19,'대학 강연']],
    'D-8:extend':[0,22,34,51], 'D-8:change':[45,70,82,102,120,123],
    'D-8:consul':[0,23,39,64,85,99,101,112], 'D-8:cert':[0,23,38,67,87,101],
    'D-9:extend':[0,14,23], 'D-9:change':[0,6,11,34,37],
    'D-9:reg':[[0,'개인사업자 외'],[3,'외국인 개인사업자']],
    'D-9:consul':[0,8,16,19], 'D-9:cert':[0,18,27,36],
    'E-1:change':[0,9,17,28,31], 'E-1:extra':[0,2,12,17,27,38,43,48,58],
    'E-1:cert':[0,30],
    'E-2:change':[[0,'등록외국인 등 일반 기준'],10,16,31,39],
    'E-2:extra':[0,2,12,30,37,48],
    'E-3:change':[0,8,25,32,35,43], 'E-3:extra':[0,2,8,24,33,38,43,53],
    'E-3:consul':[0,10], 'E-3:cert':[0,3,6,18,32,57],
    'E-4:change':[0,8,12,15], 'E-4:extra':[0,2,7,18], 'E-4:cert':[0,11],
    'E-5:change':[0,8,11],
    'E-6:change':[3,11,15,17,20],
    'E-6:work':[[0,'예술·스포츠 (E-6-1 또는 E-6-3)'],[14,'호텔·유흥업소 공연 (E-6-2)']],
    'E-6:extra':[0,11,13],
    'E-7:change':[[0,'일반 기준'],16,23,26,38,50],
    'E-7:extend':[[0,'일반 연장'],9,25],
    'E-7:extra':[0,2,7,17,22,32,35,38,42], 'E-7:consul':[0,14,28],
    'E-9:extend':[[0,'고용 중 또는 재고용'],[8,'구직신청자 특례']],
    'E-9:work':[[0,'사업장 변경'],[31,'농업 분야 근무처 추가']],
    'E-9:cert':[[0,'일반 절차'],37],
    'E-10:extend':[[0,'일반 연장'],14],
    'F-1:reg':[[0,'일반 등록'],3,8],
    'F-1:extend':[0,6,16,22,33,45,55,61,70,72,86,130,142,156],
    'F-1:change':[0,21,31,47,56,79,84,95,97,120,137],
    'F-1:extra':[0,2,5,10,14,18],
    'F-1:consul':[0,27,35,55,62,68,133], 'F-1:cert':[0,19,35],
    'F-2:extend':[[1,'국민의 미성년자녀 (F-2-2)'],[4,'영주권자 가족 (F-2-3)'],[8,'난민인정자 (F-2-4)'],[11,'고액투자자 (F-2-5)'],[13,'기타 장기체류자 (F-2-99)'],21,24,91,118,141,261],
    'F-2:change':[0,19,34,38,60,276,357,462,528,828,835],
    'F-2:extra':[0,12], 'F-2:consul':[1,13,23],
    'F-3:change':[0,23], 'F-3:extra':[0,15,17,27], 'F-3:consul':[0,22,30,38],
    'F-5:change':[460,481,628,651,670,685,707,736,872,881,889,918,943,962,987,1002,1013,1026],
    'F-5:consul':[0,10], 'F-6:reg':[0,5],
    'G-1:extend':[0,9,20,30,41,49,57,72,80,93], 'G-1:change':[0,13,27,48,60,73,82,94,103,116],
    'G-1:extra':[0,47,73]
  };
  const trimHeading=s=>s.replace(/^(?:[□❍◦➠☞①\s]+|\d+(?:-\d+)?\s*[.)]\s*|[ⅰ-ⅹ]\)\s*)+/u,'')
    .replace(/체류자격외활동허가 면제범위 확대/,'정규 교육기관 수학 등')
    .replace(/에 대한 (?:체류기간|체류자격|사증발급).*$/,'').replace(/\s+제출서류$/,'').trim();
  const named=(line)=>{const s=trimHeading(line);return s.length>42?s.slice(0,41)+'…':s;};
  const leaf=(name,...ranges)=>({name,ranges});
  function chapters(rows,starts,end=rows.length){
    const items=starts.map(x=>Array.isArray(x)?x:[x,named(rows[x].text)]);
    return items.map(([i,name],n)=>leaf(name,[i,items[n+1]?.[0]??end]));
  }
  const question=(field,items)=>({field,items});
  function jobSearch(rows,task){
    // In the change section, eligibility, disqualifiers and documents form
    // three parallel outlines. Never combine two neighbouring subtypes.
    const change=task==='change', visa=task==='consul';
    const ends=change?[74,97,156,165,182,186]:visa?[7,28,58,67,71]:[1,8,36,43,53,56];
    const base=ends.slice(0,-1).map((i,n)=>[i,ends[n+1]]);
    const scope=change?[[1,4],[4,18],[18,25],[25,33],[33,43]]:null;
    const restrict=[[51,53],[51,53],[53,55],[55,60],[60,73]];
    const common=n=>change?[scope[n],[43,51],restrict[n]]:visa?[[0,7]]:[];
    const group=(n,name)=>leaf(name,...common(n),base[n]);
    const [start,end]=base[1];
    const specials=rows.slice(start,end).filter(x=>/^[ⅰ-ⅹ]\)/u.test(x.text)).map(x=>x.i);
    const options=chapters(rows,specials,end);
    for(const item of options)item.ranges.unshift(...common(1),[start,start+1]);
    const general=question('points',[group(0,'점수제 적용'),{name:'점수제 면제 특례',...question('exception',options)}]);
    return question('subtype',[{name:'일반 구직 (D-10-1)',...general},group(2,'기술창업준비 (D-10-2)'),
      ...(!visa?[group(3,'첨단기술인턴 (D-10-3)')]:[]),group(base.length-1,'최우수인재 (D-10-T)')]);
  }
  function structure(p,rows){
    const key=p.code+':'+p.task;
    const stop=p.task==='reg'?rows.findIndex(r=>/등록사항\s*변경\s*신고/.test(r.text)):-1;
    const end=stop>0?stop:rows.length;
    if(p.code==='D-10'&&['extend','change','consul'].includes(p.task))return jobSearch(rows,p.task);
    // Parallel applicant categories followed by one shared documents list.
    const shared={
      'C-4:change':[6,[[1,'입단 테스트·국제대회 등'],[4,'저명인사의 강연 등']]],
      'D-1:change':[10,[[1,'해외입양으로 외국 국적 취득'],[2,'사증면제 입국 독일인'],[6,'6개월 미만 체류 캐나다인']]],
      'D-5:change':[5,[[0,'일시취재(C-1)에서 장기취재로 변경'],[2,'사증면제 입국 독일인']]],
      'D-6:change':[7,[[1,'사증면제 입국 독일인'],[4,'사증면제 입국 캐나다인']]],
      'D-6:cert':[5,[[0,'국내 등록 지부 파견'],[1,'국내 유관 종교단체 파견'],[2,'의료·교육·구호단체 등의 초청'],[4,'국내 종교단체 추천']]],
      'E-5:consul':[3,[[0,'항공기 조종사'],[1,'선박운항 필수 전문요원']]],
      'E-9:consul':[5,[[0,'일반 사증 신청'],[1,'재입국 취업특례']]]
    };
    if(shared[key]){
      const [documents,starts]=shared[key];
      const items=chapters(rows,starts,documents);
      for(const item of items){
        if(starts[0][0]!==0)item.ranges.unshift([0,starts[0][0]]);
        item.ranges.push([documents,rows.length]);
      }
      return question('category',items);
    }
    if(key==='C-3:consul'){
      const single=chapters(rows,[2,19,30,46,59,72,86],96);
      single[0]={name:'단기일반 (C-3-1)',...question('purpose',[
        leaf('친선경기·행사·회의',[4,8],[15,19]),leaf('기술·기능 연수',[8,10],[15,19]),
        leaf('인도적 사유의 가사보조인 동반',[10,12],[15,19]),leaf('난민인정자 가족',[12,13],[15,19]),
        leaf('그 밖의 단기일반',[13,19])])};
      return question('entries',[
      {name:'단수사증',...question('purpose',single)},
      {name:'복수사증',...question('purpose',chapters(rows,[97,154,185,234,257,268,289,331]))}
    ]);
    }
    if(key==='D-10:reg')return question('subtype',[
      leaf('첨단기술인턴 (D-10-3)',[0,6]),leaf('그 밖의 구직 자격',[0,5])]);
    if(key==='A-3:change')return question('category',[
      {name:'SOFA 해당자',...question('role',[leaf('본인',[1,4],[9,10]),leaf('피부양가족',[4,10])])},
      leaf('Fulbright 협정',[10,15]),leaf('퇴직 등 자격 상실',[15,16])]);
    if(key==='C-3:extend')return question('category',[leaf('단체관광·보증개별사증 (C-3-2)',[3,8]),leaf('기타 단기방문',[1,3],[5,8])]);
    if(key==='D-1:consul')return question('category',[
      leaf('한국국제교류재단·한국문화예술위원회 초청',[0,8]),leaf('그 밖의 경우',[8,9])]);
    if(key==='A-1:change')return question('role',['외교사절단·영사기관 구성원','동등한 특권과 면제 대상','동반가족'].map((s,i)=>leaf(s,[3+i,4+i],[6,7])));
    if(key==='A-2:change')return question('role',[leaf('본인',[1,3]),leaf('부양가족',[4,7])]);
    if(key==='D-2:change')return question('stay',[
      leaf('등록한 장기체류자',[2,4],[15,21],[26,34]),leaf('단기체류자 (B·C 계열)',[4,6],[15,21]),leaf('비자심사 강화대학',[34,end])]);
    if(key==='F-6:change')return question('subtype',[
      {name:'국민의 배우자 (F-6-1)',...question('program',[
        leaf('안내프로그램 대상 국가',[1,14],[14,133]),leaf('대상 국가 이외',[1,14],[133,272])])},
      leaf('자녀 양육자 (F-6-2)',[317,329]),leaf('혼인단절 (F-6-3)',[329,349])]);
    if(key==='E-7:work')return question('permission',[
      leaf('사전 허가 대상 직종',[1,3],[7,8],[18,25]),leaf('그 외 직종의 신고 요건',[3,4],[8,18])]);
    if(key==='E-8:work')return question('category',[
      leaf('고용주 귀책 등 계약 중도 해지',[0,4],[5,12]),leaf('등록 전 고용주와 합의',[0,1],[4,13])]);
    if(key==='E-8:extend')return question('remaining',[
      leaf('만료 60~40일 전',[1,3],[4,end]),leaf('만료 40일 이내',[3,end])]);
    if(key==='D-10:cert')return leaf('',[0,18]);
    if(key==='F-2:extend'){
      const items=chapters(rows,split[key]);
      items[3].ranges.push([14,21]);
      return question('subtype',items);
    }
    if(!split[key])return leaf('',[0,end]);
    const items=chapters(rows,split[key],end);
    if(key==='F-1:extend'){
      // The same section applies by explicit cross-reference to F-1-28.
      for(const index of [8,10]){
        const prefix=index===8?[[70,72]]:[];
        const phase=(name,i,j,k)=>({name,...question('purpose',[
          leaf('자녀 양육지원',...prefix,[i,j]),leaf('인도적 사정',...prefix,[j,k])])});
        items[index]={name:items[index].name,...question('stage',[
          phase('외국인등록 및 최초 연장',88,98,108),phase('재연장',109,120,130)])};
      }
    }
    if(key==='F-5:change'){
      for(const item of items)item.ranges.unshift([193,202]);
      items[1]={name:'결혼이민자와 국민의 자녀',...question('role',[
        leaf('혼인 유지',[193,202],[482,516]),leaf('국민과의 사이에서 출생한 자녀 양육',[193,202],[516,551]),
        leaf('배우자 사망·실종 등',[193,202],[551,588]),leaf('국민의 미성년 자녀',[193,202],[588,618])])};
    }
    if(key==='E-3:cert')for(const item of items.slice(0,2))item.ranges.push([10,18]);
    if(key==='A-1:extra'||key==='A-2:extra'){
      items[0].name='주한 외국공관원 가족의 국내 취업';
      items[1].name='국제기구 직원의 동반가족';
    }
    if(key==='D-8:change')for(const [i,start] of [2,6,11,16].entries())items[i].ranges.unshift([start,[6,11,16,22][i]]);
    return question(p.task==='extra'?'activity':p.task==='work'?'work':'category',items);
  }
  window.ArtemisStructure={structure,trimHeading};
})();
