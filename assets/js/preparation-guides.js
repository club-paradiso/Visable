/* My Stay. Only the card task lists source-backed attachments. Change and
   naturalization are personal planning steps, never eligibility decisions. */
var PrepGuides = (() => {
'use strict';
// BEGIN GENERATED REFERENCES
const refs = {
  "edition": "stay_manual_2026_11_02",
  "previous": {
    "href": "https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=290501",
    "effective": "2026-10-02",
    "reviewState": "BODY_REVALIDATION_PENDING"
  },
  "rows": [
    {
      "id": "card_reissue.app_form_34",
      "label": [
        "통합신청서 (별지 제34호 서식)",
        "Integrated application form (Form 34)"
      ],
      "kind": "required",
      "condition": [
        "",
        ""
      ],
      "note": [
        "통합신청서(별지 제34호 서식)의 \"등록증 재발급\"란에 표시합니다.",
        "Tick \"등록증 재발급 / Reissuance of registration card\" on the integrated form (Form 34)."
      ],
      "revision": "826abb023a77"
    },
    {
      "id": "card_reissue.photo_reissue",
      "label": [
        "사진 1장 (여권용 35㎜×45㎜, 촬영일부터 6개월 이내)",
        "One photo (passport size 35×45 mm, taken within the last 6 months)"
      ],
      "kind": "required",
      "condition": [
        "",
        ""
      ],
      "note": [
        "",
        ""
      ],
      "revision": "8159088a2588"
    },
    {
      "id": "card_reissue.arc_existing_original",
      "label": [
        "원래의 외국인등록증",
        "The existing residence card"
      ],
      "kind": "conditional",
      "condition": [
        "분실이 아닌 사유(훼손, 기재란 부족, 체류자격 변경, 등록사항 변경, 일괄 갱신)로 재발급받는 경우",
        "Reissue for any reason other than loss (damage, no space, status change, information change, general renewal)"
      ],
      "note": [
        "기존 등록증 실물을 제출하며 관서에서 파기합니다 (시행령 제42조 제3항).",
        "Hand in the physical card; the office destroys it (Decree Art. 42(3))."
      ],
      "revision": "802d33f8eb6e"
    }
  ],
  "steps": {
    "checkPath": "eb71d69781b2",
    "checkDocs": "1e2b9e550c4a",
    "checkVisit": "2034b7d4487d",
    "checkNationality": "0521cc0285c7",
    "checkStudy": "aee4a1acdadf"
  }
};
// END GENERATED REFERENCES

// 2026-12-13, article 42 and the front of Form 34 only. The registry's
// earlier edition and its pending body review remain visible independently.
function card(lang){
  const i=lang==='ko'?0:1;
  const label=(ko,en)=>i?en:ko;
  return {
    version:'2026-12-03/2022-04-12',
    conditions:[
      label('외국인등록증 재발급 준비용입니다. 분실한 경우 기존 등록증은 해당하지 않습니다. 분실 외 사유라면 기존 등록증 제출 조건을 확인하세요.',
        'For a replacement foreign resident card. The existing card does not apply if lost. For other reasons, check the condition for surrendering the card.'),
      label('신청서에 사진 1장을 붙여 체류지 관할 출입국관서에 제출합니다. 이 목록은 시행령 제42조와 제34호 서식의 해당 항목만 다룹니다. 추가 증빙과 수수료는 관할 기관에 확인하세요.',
        'Attach one photo to the application and submit it to the immigration office for your address. This list covers only Decree Article 42 and the relevant fields on Form 34. Check additional evidence and fees with the office.')
    ],
    requirements:refs.rows.map(r=>({
      id:r.id,revision:r.revision,kind:r.kind,label:r.label[i],labelKo:r.label[0],
      condition:[r.condition[i],r.note[i]].filter(Boolean).join(' '),
      sourceId:r.kind==='conditional'?'decree42':'form34'
    })),
    sources:[
      {title:label('출입국관리법 시행령','Enforcement Decree of the Immigration Act'),
        location:label('제42조 · 외국인등록증의 재발급','Article 42 · Reissue of residence cards'),
        href:'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=292177',effective:'2026-12-03',reviewedAt:'2026-12-13'},
      {title:label('출입국관리법 시행규칙','Enforcement Rule of the Immigration Act'),
        location:label('별지 제34호 · 통합신청서 (사진·재발급란)','Form 34 · Photo and reissue boxes'),
        version:'2022-04-12',href:'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=291289',effective:'2026-10-23',reviewedAt:'2026-12-13'},
      {title:label('기존 안내의 시행령 제42조','Article 42 in the earlier guidance'),
        location:label('이전 판본 · 본문 재검토 대기','Earlier edition · body review pending'),
        href:refs.previous.href,version:refs.previous.effective,reviewState:refs.previous.reviewState}
    ]
  };
}

function get(procedure,lang) {
  if(procedure==='card_reissue')return card(lang);
  const change=procedure==='status_change';
  if(!change&&procedure!=='naturalization')throw new RangeError('Unknown preparation guide');
  const copy=PrepGuideCopy[lang];
  const keys=change?['checkPath','checkDocs','checkVisit']:['checkNationality','checkDocs','checkStudy','checkVisit'];
  return {
    personal:true,version:'2026-12-13',
    conditions:change?[copy.changeReview,copy.personal]:[copy.personal],
    requirements:keys.map(key=>({
      id:procedure+'.'+key,revision:refs.steps[key],kind:'recommended',label:copy[key],
      labelKo:PrepGuideCopy.ko[key],condition:'',sourceId:'personal'
    })),
    sources:change?[
      {title:'HiKorea',href:'https://www.hikorea.go.kr/'},
      {title:VisableJourneyText(lang).source,href:'manual.html?from=prepare&lang='+lang}
    ]:[
      {title:lang==='ko'?'국적법':'Nationality Act',version:'2026-12-03',href:'https://www.law.go.kr/LSW/lsInfoP.do?lsiSeq=286415'},
      {title:'New Home · '+VisableJourneyText(lang).source,href:'new-home.html?lang='+lang+'#sources'}
    ]
  };
}
return Object.freeze({get});
})();
