// Offline smoke cases for the reviewed pathways. No chat, no training data.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

globalThis.window=globalThis;
await import('../../assets/js/artemis-catalog.js');
await import('../../assets/js/artemis-manual.js');
const {ArtemisManual:m,ArtemisCatalog:cat}=globalThis;
const read=path=>JSON.parse(readFileSync(new URL('../../'+path,import.meta.url),'utf8'));
const pages={s:read(cat.editions.s.corpus),v:read(cat.editions.v.corpus)};
const bank=read(cat.answers);
export const scenarios=[
  ['D-2 사증발급인정서 서류','v',61,'표준입학허가서'],
  ['D-2 비자 잔고증명서 유효기간','v',64,'30일 이내'],
  ['D-2 사증발급인정서 잔고증명','v',64,'신청일'],
  ['D-4-1 비자 잔고증명서 유효기간','v',72,'가족관계증명서'],
  ['D-4-1 사증 신청 장소','v',72,'거주국'],
  ['D-2 연장 준비물','s',44,'성적증명서'],
  ['D-2 체류기간 연장','s',42,'연구유학'],
  ['D-2 외국인 등록 서류','s',44,'표준규격사진'],
  ['D-2 재입국','s',44,'남은 체류기간'],
  ['유학생 알바 신청 서류','s',37,'표준근로계약서'],
  ['D-4-1 연장 서류','s',91,'연수계획서'],
  ['E-7 연장 서류','s',227,'고용계약서'],
  ['F-6-1 최초 연장 서류','s',499,'표준규격사진'],
  ['F-6-1 재연장 서류','s',500,'혼인관계증명서'],
  ['F-6-2 첫 연장','s',501,'기본증명서'],
  ['F-6-2 일반 연장','s',501,'양육'],
  ['재외동포 체류기간 연장','s',540,'한국어능력'],
  ['F-4 거소신고','s',539,'통합신청서'],
  ['여권 잔여 유효기간','s',6,'예외'],
  ['체류 국내 발급 서류 유효기간','s',3,'3개월'],
  ['사증 국내발급 서류 유효기간','v',3,'3개월'],
  ['D-2 비자 신청 어디서 하나요?','v',65,'거주국'],
  ['D-2 사증 발급 서류','v',61,'표준입학허가서'],
  ['D-2 사증발급인정서 신청처','v',66,'분교'],
  ['D-2 전자비자','v',67,'사증포털'],
  ['어학당 비자 신청 서류','v',72,'연수계획서'],
  ['E-7 사증발급인정서','v',176,'초청업체 소재지'],
  ['E-7 사증발급인정서 신청 서류','v',177,'국세'],
  ['일반관광 비자 신청 서류','v',32,'재정능력'],
  ['결혼이민 사증발급인정서','v',337,'발급 대상이 아니'],
  ['F-6-1 사증 발급 서류','v',329,'의사소통'],
  ['F-4 사증 발급','v',391,'범죄경력증명서'],
  ['D-2 연장 기숙사 증빙','s',44,'기숙사비 영수증'],
  ['유학생 휴학 중 연장','s',43,'연장이 제한'],
  ['D-2 연장 재정입증 생략','s',43,'우대 기준']
];
const tested=new Set();
for(const [question,side,page,text] of scenarios){
  const parts=m.interpret(question.toLowerCase(),question.match(/[A-Z]-\d+(?:-\d+)?/g)||[],cat.codes);
  assert.equal(m.sideOf(parts),side,question);
  const answer=m.answer(parts,bank,pages[side]);
  assert.ok(answer?.text.includes(text),question);
  assert.ok(answer.refs.some(ref=>ref.page===page),question);
  tested.add(answer.key);
  const parent=parts.code==='F-4'?'dongpo':parts.code.split('-').slice(0,2).join('-');
  const chapter=read('data/manual-reader/chapters/'+side+'/'+parent+'.json');
  assert.ok(m.choose(chapter,parts),question);
  assert.throws(()=>m.answer(parts,bank,pages[side==='s'?'v':'s']),/unmatched citation/,question);
}
assert.deepEqual(tested,new Set(Object.keys(bank)));
const changed=pages.s.slice();
changed[43]={...changed[43],text:'unrelated'};
assert.throws(()=>m.answer({code:'D-2',task:'extend',docs:true},bank,changed),/unmatched citation/);
assert.equal(m.pageSearch([{text:'D-10'}],'D-1').length,0);
assert.equal(m.pageSearch([{text:'결혼이민(F-6) 1년'}],'F-6-1').length,0);
assert.equal(m.pageSearch([{text:'결혼이민(F-6) 3만원'}],'F-6').length,1);
assert.equal(m.pageSearch(pages.s,'F-6 연장 수수료')[0].page,5);
assert.ok(m.pageSearch(pages.s,'F-6-1 연장').some(r=>r.page===499));
console.log('Verified '+tested.size+' answer paths, section selection, references and changed evidence.');
