/*
 * manual-reader.js — Visable 매뉴얼 원문 읽기 (manual.html).
 * Data: data/manual-reader/catalog.json (sections only), chapters/<v|s>/<key>.json (lazy),
 * search.json (lazy, first search), editorial.json (Visable plain-language layer).
 * Built by scripts/build_manual_reader.py; checked by scripts/check_manual_reader.mjs.
 * The manual text is rendered as built; this file only adds navigation, a per-viewer
 * document checklist (tab by default, optional on-device persistence), glossary pop-overs and search highlighting.
 */
(function(){
'use strict';
const BASE = 'data/manual-reader/';
const fromPrep = new URLSearchParams(location.search).get('from') === 'prepare';
const compare = fromPrep && new URLSearchParams(location.search).get('return') === 'compare';
function stayPath(){
  return 'prepare.html' + (lang==='ko'?'':'?lang='+encodeURIComponent(lang)) + (compare?'#compare':'');
}
if (fromPrep) document.querySelector('.mr-access > a').hidden = true;
const I = window.VisableI18n;
const marks = window.VisableManualState;
let lang = I.getLocale();
let ui = window.VisableManualCopy[lang];
let common = window.VisableJourneyText(lang);
function updateControls(){
  document.querySelector('.mr-name').textContent = ui.name;
  document.querySelector('.mr-skip').textContent = lang==='ko'?'본문 바로가기':ui.fullText;
  document.querySelector('.mr-contents').textContent = ui.contents;
  const stay = document.querySelector('.mr-access > a');
  stay.textContent = lang==='ko' ? '내 준비' : common.myStay;
  stay.href = stayPath();
  const query = document.querySelector('#mr-q');
  query.setAttribute('aria-label',ui.search);
  query.dir = 'auto';
  query.placeholder = ui.search + (lang === 'ko' ? ' · D-2 연장, 시간제취업' : ' · D-2, F-6');
  const fs = document.querySelector('.mr-tools');
  fs.setAttribute('aria-label',ui.enlargement);
  for(const [i, btn] of Array.from(fs.querySelectorAll('button')).entries()){
    const sign = i ? '+' : '−';
    btn.textContent = (lang==='ko' ? '가' : 'A') + sign;
    btn.dir='ltr';
    btn.setAttribute('aria-label',btn.textContent+' · '+ui.enlargement);
  }
  const picker = document.getElementById('mr-lang');
  picker.setAttribute('aria-label',I.CHECKLIST_STRINGS.languageSelectLabel[lang] || 'Language');
  picker.replaceChildren(...I.getAvailableLocales().map(loc => new Option(loc.local,loc.code,false,loc.code===lang)));
  const offline = document.getElementById('mr-offline');
  offline.replaceChildren();
  window.VisableOffline?.mount(offline,lang);
}
updateControls();
const IMG_BASE = 'assets/manual-reader/img/';
const app = document.getElementById('mr-app');
// A fragment is a route in the reader. The native skip-link hash would
// inadvertently close an open chapter or clear the current search.
document.querySelector('.mr-skip').addEventListener('click',event=>{
  event.preventDefault();
  app.focus({preventScroll:true});
  app.scrollIntoView({block:'start'});
});
let CAT = null, ED = null, MU_DATA = null;            // catalog (sections only) + editorial layer
let GROUPS, VISAS, EXTRA_CHAPTERS, SEC, TASKS, QUICK, GLOSSARY;
const CH = {};                         // chapter cache: CH['F-6/s'] = {blocks}
const ROUTE = () => window.VisableManualReaderRoute;
async function fetchJson(url,signal){
  const r = await fetch(url, {signal});
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const edition = r.headers.get('X-Visable-Edition');
  if (edition && CAT && edition !== [CAT.sources.v.date, CAT.sources.s.date].join('/')) {
    throw new Error('Offline edition changed; reopen the reader.');
  }
  return r.json();
}
// Edition text comes from catalog.json (data/manual-reader), so a new edition needs no edit here.
function koDate(iso){ const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${m[1]}. ${+m[2]}. ${+m[3]}.` : (iso || ''); }
function srcLinks(tab){
  // The deployed site ships PDFs only. An edition whose official file is an HWP (not deployed) links to the HiKorea notice,
  // and the previous edition's PDF stays available for page-level checking.
  const s = CAT && CAT.sources && CAT.sources[tab];
  if (!s) return '';
  const kind = tab === 'v' ? ui.visa : ui.stay;
  const out = [];
  if (s.official_kind === 'pdf' && s.official_file) out.push(`<a href="${esc(s.official_file)}" target="_blank" rel="noopener">${esc(kind)} PDF (${esc(lang==='ko'?koDate(s.date):s.date)})</a>`);
  if (s.previous && s.previous.pdf) out.push(`<a href="${esc(s.previous.pdf)}" target="_blank" rel="noopener">${esc(ui.old)} · ${esc(kind)} PDF (${esc(s.previous.date)})</a>`);
  return out.join('');
}
function chapterIntro(tab){
  if(lang==='ko')return `<p class="disc" lang="ko" dir="ltr"><span class="state">공식 원문 발췌</span> 아래는 「${SRC_NAME[tab]}」(${esc(CAT.sources[tab].date.replace(/-/g, '. ').replace(/^(\d+)\. 0?(\d+)\. 0?(\d+)$/, '$1. $2. $3.'))}) 원문이에요. 굵은 제목은 Visable이 붙인 쉬운 말이고, 회색 꼬리표가 원문 항목명이에요. ${chapterSourceNote(tab)}</p>`;
  const s=CAT.sources[tab];
  const kind=tab==='v'?ui.visa:ui.stay;
  const pdf=s.official_kind==='pdf'&&s.official_file;
  const previous=s.previous?.pdf?
    `<a href="${esc(s.previous.pdf)}" target="_blank" rel="noopener noreferrer">${esc(ui.old)} · PDF <bdi>${esc(s.previous.date)}</bdi></a>`:'';
  const label=pdf?'PDF':s.official_kind==='hwp'?'HiKorea · HWP':'HiKorea';
  return `<div class="disc">
    <span class="state">${esc(ui.reader.excerpt)}</span> ${esc(ui.quick.plainTitles)} ${esc(ui.reader.checkOriginal)}
    <div class="srcline"><a href="${esc(pdf||s.official_url)}" target="_blank" rel="noopener noreferrer">${esc(kind)} · <bdi>${esc(s.date)}</bdi> (${label})</a>${previous}</div></div>`;
}
function chapterSourceNote(tab){
  const s = CAT.sources[tab];
  const isPdf = s.official_kind === 'pdf' && !!s.official_file;
  const currentUrl = isPdf ? s.official_file : s.official_url;
  const currentLabel = isPdf ? '해당 판 공식 PDF' : 'HiKorea 공지의 해당 판 HWP 원본';
  const previous = s.previous && s.previous.pdf
    ? ` 참고: <a href="${esc(s.previous.pdf)}" target="_blank" rel="noopener">이전 판 PDF (${esc(koDate(s.previous.date))})</a>는 현재 판의 근거가 아닙니다.`
    : '';
  return `표·그림과 적용 조건은 <a href="${esc(currentUrl)}" target="_blank" rel="noopener">${currentLabel}</a>에서 확인하세요.${previous}`;
}
function missingNotices(tab = "v"){
  return `<aside class="mu-notice" role="note"><p class="mu-body">${esc(ui.unavailableChanges)}</p>
    <a href="${esc(CAT.sources[tab].official_url)}" target="_blank" rel="noopener noreferrer">HiKorea · ${esc(ui.reader.readOriginal)}</a></aside>`;
}
function chapterNotices(key, tab){
  const MU = window.VisableManualUpdates;
  if (!MU || !MU_DATA) return missingNotices(tab);
  const role = tab === 'v' ? 'visa' : 'stay';
  const esc2 = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('^c-' + esc2 + '\\.' + tab + '(\\.|$)');
  return MU.noticeHtml(MU_DATA, MU_DATA.revisions.filter(r => r.role === role && re.test(r.reader_hash)), lang, { base: '', idSuffix: '-' + key + tab, variant: 'reader' });
}
function homeNotices(){
  const MU = window.VisableManualUpdates;
  if (!MU || !MU_DATA) return missingNotices();
  return MU.noticeHtml(MU_DATA, MU_DATA.revisions, lang, { base: '', idSuffix: '-home', variant: 'all' });
}
function renderEditionBanner(){
  const box = document.querySelector('.mr-pending-source');
  if (!box || !CAT || !CAT.sources) return;
  const opened=!!box.querySelector("details[open]");
  const v = CAT.sources.v, st = CAT.sources.s;
  const hwpOnly = [v, st].some(x => x.official_kind !== 'pdf');
  const detail = `<div class="mr-pending-source__info" lang="ko" dir="ltr"><strong>사증 ${esc(koDate(v.date))}자 · 체류 ${esc(koDate(st.date))}자 매뉴얼 (수록 판본)</strong>`
    + `<p>이 화면은 ${esc(koDate(v.date))}자 사증 안내매뉴얼과 ${esc(koDate(st.date))}자 체류 안내매뉴얼을 변환해 보여 줍니다. 변환된 본문을 사람이 한 줄씩 대조한 것은 아니며, 표·문단의 순서가 원문과 다를 수 있습니다.`
    + (hwpOnly ? ' 이 판본은 PDF 없이 HWP 원본에서 가져왔기 때문에 쪽 번호가 없고, 쪽 단위 근거(검색·AI 답변)는 아직 이전 판 PDF를 따릅니다.' : '')
    + ' 확인이 필요하면 HiKorea 공지의 공식 파일을 열어 주세요.</p></div>'
    + `<div class="mr-pending-source__links"><a href="${esc(v.official_url)}" target="_blank" rel="noopener">HiKorea · ${esc(ui.reader.readOriginal)}</a>${srcLinks('v')}${srcLinks('s')}</div>`;
  box.setAttribute('aria-label',ui.changed);
  box.innerHTML = `<details><summary>${esc(ui.changed)}<span>${esc(ui.visa)} <bdi>${esc(v.date)}</bdi> · ${esc(ui.stay)} <bdi>${esc(st.date)}</bdi></span></summary>
    ${lang === 'ko' ? '' : `<p>${esc(ui.korean)} ${esc(ui.note)}</p>`}${detail}
    <button type="button" id="mr-clear-checks">${esc(ui.erase)}</button></details>`;
  box.querySelector('details').open=opened;
  $('#mr-clear-checks').onclick = () => {
    if (!confirm(ui.erase+'?')) return;
    const ok = marks.clearChecks();
    if (ok) {
      route();
      toast(ui.reset);
    } else toast(ui.failed);
  };
}
// Only the markup generated by the manual converter belongs in an excerpt.
// Parse in an inert template. Reject unexpected nodes before the DOM can
// fetch resources or execute handlers. Rebuild links from known sources.
const manualTags = new Set('td div p tr br li th b i span ul table tbody sup ol h4 thead u h3 strong a img'.split(' '));
const manualAttrs = new Set('class colspan rowspan start href alt data-img loading aria-hidden data-cont'.split(' '));
function safeExcerpt(html){
  const fragment = document.createElement('template');
  fragment.innerHTML = html;
  for(const node of fragment.content.querySelectorAll('*')){
    if (!manualTags.has(node.localName) || node.namespaceURI !== 'http://www.w3.org/1999/xhtml')
      throw new Error('Invalid excerpt');
    for(const attr of [...node.attributes]){
      if (!manualAttrs.has(attr.name)) node.removeAttribute(attr.name);
    }
    if (node.localName==='img' && !/^[sv]_image_\d+$/i.test(node.dataset.img || '')) throw new Error('Invalid manual image');
    if (node.localName!=='a') continue;
    const url = (node.getAttribute('href') || '').split(/%29/i)[0];
    const match = /^https?:\/\/(www\.(?:hikorea\.go\.kr|topik\.go\.kr|visa\.go\.kr|socinet\.go\.kr|kiiptest\.org)|(?:www\.)?ecfs\.scourt\.go\.kr)\/?$/i.exec(url);
    if (!match) { node.removeAttribute('href'); continue; }
    const host = match[1].replace(/^www\.ecfs\./i,'ecfs.');
    node.href = 'https://' + host + '/';
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
  }
  return fragment.content;
}
const pendingChapters = new Map();
function chapterData(key, src){
  const id = key + '/' + src;
  if (CH[id]) return Promise.resolve(CH[id]);
  if (pendingChapters.has(id)) return pendingChapters.get(id);
  const request = fetchJson(BASE + 'chapters/' + src + '/' + encodeURIComponent(key) + '.json').then(d => {
    const sections = catSections(key,src);
    if (d?.key!==key || d.src!==src || !Array.isArray(d.blocks) || !d.blocks.length ||
        sections?.length!==d.blocks.length || !d.blocks.every((b,i) =>
          b && typeof b.h==='string' && b.t === sections[i].t && (b.k ?? null) === (sections[i].k ?? null)))
      throw new Error('Manual edition mismatch');
    CH[id] = d;
    return d;
  }).finally(()=>pendingChapters.delete(id));
  pendingChapters.set(id,request);
  return request;
}
function catEntry(key){ return CAT.chapters.find(c => c.key === key) || null; }
function catSections(key, src){ const e = catEntry(key); return e && e[src] ? e[src].sections : null; }
const $ = (s, r=document) => r.querySelector(s);
const $$ = (s, r=document) => Array.from(r.querySelectorAll(s));
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const store = {
  get(k, d){ try { const v = localStorage.getItem('visable:manual-reader:'+k); return v == null ? d : JSON.parse(v); } catch(e){ return d; } },
  set(k, v){ try { localStorage.setItem('visable:manual-reader:'+k, JSON.stringify(v)); } catch(e){} }
};
const SRC_NAME = { v:'사증발급 안내매뉴얼', s:'외국인체류 안내매뉴얼' };
const TAB = {
  v: { t:'한국에 오기 전', b:'비자(사증) 받기' },
  s: { t:'한국에 있을 때', b:'연장·변경·등록 등' }
};

// ---------- sticky header height → anchor offset (manual-reader.css reads --mr-top-h)
(function trackTopHeight(){
  const top = document.querySelector('.mr-top');
  if (!top) return;
  const set = () => document.documentElement.style.setProperty('--mr-top-h', Math.ceil(top.getBoundingClientRect().height) + 'px');
  set();
  if ('ResizeObserver' in window) new ResizeObserver(set).observe(top);
  else window.addEventListener('resize', set);
})();

// ---------- font size
const preferredSize = store.get('fs', 16);
let fs = Number.isInteger(preferredSize) && preferredSize>=14 && preferredSize<=22 ? preferredSize : 16;
function applyFs(){
  document.documentElement.style.setProperty('--fs', fs + 'px');
  $('#mr-fsm').disabled = fs<=14;
  $('#mr-fsp').disabled = fs>=22;
}
applyFs();
$('#mr-fsm').onclick = () => { fs = Math.max(14, fs - 1); applyFs(); store.set('fs', fs); };
$('#mr-fsp').onclick = () => { fs = Math.min(22, fs + 1); applyFs(); store.set('fs', fs); };

// ---------- helpers
function chapterInfo(key){
  const v = VISAS.find(x => x.key === key && !x.link);
  if (v) return v;
  if (EXTRA_CHAPTERS[key]) return Object.assign({ key, code: key === 'common' ? '공통' : '부록' }, EXTRA_CHAPTERS[key]);
  return { key, code: key, name: key, en: '', d: '' };
}
// Interface labels are for navigation. Never replace the Korean source title
// or reuse it as evidence of eligibility or a procedure in another volume.
function readingName(info,locale=lang){
  if(locale==='ko')return info.name;
  const words=window.VisableManualCopy[locale];
  const code=info.code;
  if(VisableFamily.has(code)){
    return window.VisableManualFamilies?.[locale]?.names?.[code] ||
      window.VisableStatusLabels?.get(code,locale) || info.en || info.name;
  }
  if(info.key==='common')return words.reader.preparation;
  if(info.key==='D-3-rule')return words.reader.training;
  return words.groups[info.key] || info.en || info.name;
}
const VisableFamily=new Set(window.VisableStatusLabels?.codes || []);
function exampleText(info){
  const pack=window.VisableManualFamilies?.[lang];
  const example=pack?.examples[info.code];
  return example ? esc(pack.example)+' · '+esc(example) : '';
}
function sectionLabel(key,locale=lang){
  const words=window.VisableManualCopy[locale];
  if(!words || !key)return '';
  return words.sections[key] || (['extra','work','grant','reentry'].includes(key) ? words[key] : '');
}
const topicKeys = new Map(Object.entries(window.VisableManualCopy.ko.topics)
  .map(([key,original])=>[original,key]));
function taskForTopic(key){
  return ({parttime:'parttime',online:'evisa',confirmation:'cert',outside:'extra'})[key] || 'topic.'+key;
}
// These are reading cues, not eligibility decisions. The manual validator
// checks the ENTIRE source block, section and edition for each entry. Never
// apply a word such as “제외” found inside an exception to the whole chapter.
function sectionNotice(key,tab,block){
  const notes=ED?.section_notes?.[tab];
  if(!notes || notes.date!==CAT.sources[tab].date || block.t!=='sec')return '';
  for(const tag of ['none','noConfirmation','restriction']){
    if(notes[tag]?.[block.k]?.includes(key))return tag;
  }
  return '';
}
function noticeText(tag){
  return tag ? `<span class="mr-scope-note" data-scope="${tag}">${esc(ui.scope[tag])}</span>` : '';
}
function sectionKey(block){
  const topic=block?.k==='other' && topicKeys.get(block.l);
  return topic ? taskForTopic(topic) : block?.k;
}
function topicLabel(block){
  if(lang==='ko')return '';
  if(block.k==='other')return ui.topics[topicKeys.get(block.l)] || '';
  return sectionLabel(block.k);
}
function taskSection(secs,task){
  return task && secs ? secs.findIndex(b=>b.t==='sec'&&sectionKey(b)===task) : -1;
}
function returnArrow(){
  return lang==='ar'?'→':'←';
}
function labelPair(name,translation){
  if(lang==='ko')return `<span lang="ko">${esc(name)}</span> <small lang="en">${esc(translation)}</small>`;
  return `<span>${esc(translation)}</span> <small lang="ko" dir="ltr">${esc(name)}</small>`;
}
function homeEntry(v){
  const local=exampleText(v);
  const summary=local || `<span lang="ko" dir="ltr">${esc(v.d)}</span>`;
  return `<span><span class="nm">${esc(readingName(v))}</span><br>
    <span class="en" lang="${lang==='ko'?'en':'ko'}" dir="ltr">${esc(lang==='ko'?v.en:v.name)}</span></span>
    <p>${summary}</p>`;
}
function chapterHeading(info,links){
  const local=exampleText(info);
  const source=info.d ? `<p class="lead" lang="ko" dir="ltr">${esc(info.d)}<span class="ed">Visable 편집 설명</span></p>` : '';
  return `<div><h1>${esc(readingName(info))}</h1>
    <div class="en" lang="${lang==='ko'?'en':'ko'}" dir="ltr">${esc(lang==='ko'?info.en||'':info.name)}
      ${links.length ? ' · '+links.map(esc).join(', ')+(lang==='ko'?' 포함':'') : ''}</div></div>
    ${lang==='ko' ? source : `${local?`<p class="lead">${local}</p>`:''}
      ${source?`<details class="mr-original"><summary>${esc(ui.reader.edited)} · 한국어</summary>${source}</details>`:''}`}`;
}
function stripTags(h){
  return h.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#x27;|&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
}
function secTitle(b){
  if (b.t === 'sec' && SEC[b.k]) return SEC[b.k].t;
  if (b.t === 'sec') return b.l || '이어지는 내용';
  return '본문';
}
function firstSentence(html, max){
  const t = stripTags(html);
  if (!t) return '';
  return t.length > max ? t.slice(0, max).replace(/\s\S*$/, '') + '…' : t;
}
function sectionIndex(secs, want){
  if (!secs || want == null || want === '') return -1;
  if (/^\d+$/.test(want)) return +want < secs.length ? +want : -1;
  if (want === 'parttime'){
    const i = secs.findIndex(b => b.t === 'sec' && /시간제\s*취업/.test(b.l || ''));
    return i >= 0 ? i : secs.findIndex(b => b.t === 'sec' && b.k === 'extra');
  }
  return taskSection(secs,want);
}
function toast(msg){
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; t.setAttribute('role','status');
  document.body.appendChild(t); setTimeout(() => t.remove(), 1800);
}

// ---------- routing
let task = marks.task();
function go(h){ if (location.hash === '#' + h) route(); else location.hash = h; }
window.addEventListener('hashchange', route);

// Only the constant fragment enters history. The query and list position
// live in this document's memory, never in history.state, URLs or storage.
let lastSearch = null;
let observer = null;
let tableView=null;
function resetView(back){
  delete app.dataset.chapter;
  clearTimeout(st);
  renderSeq++;
  closePop();
  observer?.disconnect();
  tableView?.disconnect();
  tableView=null;
  const link = $('.mr-return');
  link.hidden = !back && !fromPrep;
  link.href = back ? '#results' : stayPath();
  link.textContent = (lang==='ar'?'→ ':'← ') + (back ? ui.results : lang === 'ko' ? '내 준비' : common.myStay);
  $('.mr-contents').hidden = true;
  $('.mr-name').hidden = !link.hidden;
}
function route(){
  if (!CAT) return;
  let h;
  try { h = decodeURIComponent(location.hash.slice(1)); } catch { h = 'home'; }
  if (h === 'results' && lastSearch){
    $('#mr-q').value = lastSearch.q;
    renderSearch(lastSearch.q, lastSearch);
    return;
  }
  resetView(h.startsWith('c-') && !!lastSearch);
  const q = $('#mr-q');
  if (!h || h === 'home'){ lastSearch = null; q.value = ''; renderHome(); return; }
  if (h === 'glossary'){ renderGlossary(); return; }
  if (h.startsWith('c-')){
    const parts = h.slice(2).split('.');
    renderChapter(parts[0], parts[1], parts[2], { heading: parts.slice(3).join('.') });
    return;
  }
  renderHome();
}

// ---------- home
function taskName(row) {
  if (lang==='ko') return row.t;
  return (row.id==='visa' ? ui.visa : sectionLabel(row.id)) || row.t;
}
// Surface real chapter codes so readers can find e.g. D-2 before
// opening a group. Compact only consecutive runs with the same prefix.
function chapterCodes(items){
  const groups = new Map();
  for (const item of items) {
    const match = /^([A-Z])-(\d+)$/.exec(item.code);
    if (!match) continue;
    if (!groups.has(match[1])) groups.set(match[1],[]);
    groups.get(match[1]).push(Number(match[2]));
  }
  const out = [];
  for (const [letter,numbers] of groups) {
    const values = [...new Set(numbers)].sort((a,b)=>a-b);
    for(let start=0;start<values.length;start++){
      let end=start;
      while(values[end+1]===values[end]+1) end++;
      const code=i=>letter+'-'+values[i];
      if (end-start>=5) { out.push(code(start)+' – '+code(end)); start=end; }
      else out.push(code(start));
    }
  }
  return out.join(' · ');
}
// This state is confined to the open document. No query or reading path is
// added to URLs, history.state, persistent storage or the offline cache.
let lastHome = null;
function homeState(link){
  if(!$('.intro',app))return null;
  return {
    groups:$$('details.group[open]',app).map(el=>el.dataset.group),
    quick:$('.mr-quick',app).open,
    guide:!!$('.mr-how[open]',app),
    register:!!$('.mu-register[open]',app),
    lines:$$('.mu-lines',app).map(el=>el.open),
    anchor:link ? {index:homeLinks().indexOf(link),hash:link.hash,top:link.getBoundingClientRect().top} : null,
  };
}
function homeLinks(){
  return $$('a[href^="#c-"], a[href="#glossary"]',app);
}
app.addEventListener('click',event=>{
  if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey||event.button!==0)return;
  const link=event.target.closest('a[href^="#c-"], a[href="#glossary"]');
  if(link && $('.intro',app))lastHome=homeState(link);
});
function restoreHome(state){
  if(!state){ window.scrollTo(0,0); return; }
  $('.mr-quick',app).open=state.quick;
  const guide=$('.mr-how',app);
  if(guide)guide.open=state.guide;
  const list=$('.mu-register',app);
  if(list)list.open=state.register;
  $$('.mu-lines',app).forEach((el,i)=>{el.open=!!state.lines[i];});
  const anchor=state.anchor;
  if(!anchor)return;
  const link=homeLinks()[anchor.index];
  if(!link||link.hash!==anchor.hash||!link.getClientRects().length)return;
  // Keep the same visible position. Recompute the offset when the user
  // switched language or rotated the phone while reading the chapter.
  const header=$('.mr-top');
  const top=getComputedStyle(header).position==='sticky'?header.offsetHeight+12:12;
  const y=Math.max(top,Math.min(anchor.top,innerHeight-Math.min(100,link.offsetHeight)-12));
  link.focus({preventScroll:true});
  window.scrollBy(0,link.getBoundingClientRect().top-y);
}
function taskGuidance(t){
  if(!t)return '';
  return `<b>${esc(taskName(t))}</b> · ${esc(ui.chapters)} <button type="button" id="clr">${esc(ui.reader.clear)}</button><br>
    ${lang==='ko' ? `<span lang="ko" dir="ltr">${esc(t.s)} · ${esc(t.t)} · ${esc(t.d)}</span>` :
      `<span>${esc(t.src==='v'?ui.reader.before:ui.reader.inKorea)} · ${esc(ui.reader.choose)}</span>`}`;
}
function chapterCards(items,t){
  let html = '';
  for (const v of items){
    let href = '#c-' + v.key, miss = '', dim = false, goTxt = '';
    if (t){
      const src = t.src;
      const secs = catSections(v.key, src);
      const sec = secs ? secs.findIndex(b => b.t === 'sec' && t.keys.includes(sectionKey(b))) : -1;
      if (sec >= 0){
        href = `#c-${v.key}.${src}.${sec}`;
        const note=sectionNotice(v.key,src,secs[sec]);
        if(note)miss=noticeText(note);
        else goTxt=esc(taskName(t))+(lang==='ar'?' ←':' →');
      }
      else if (secs){ href = `#c-${v.key}.${src}`; miss = esc(ui.reader.missingTopic); dim = true; }
      else { href = `#c-${v.key}.${src}`; miss = esc(ui.unavailable); dim = true; }
    }
    html += `<a class="card${dim ? ' dim' : ''}" href="${esc(href)}"><span class="stamp${v.code.length > 5 || /[가-힣]/.test(v.code) ? ' k' : ''}">${esc(v.code)}</span>${homeEntry(v)}${goTxt ? `<span class="go">${goTxt}</span>` : ''}${miss ? `<span class="miss">${miss}</span>` : ''}</a>`;
  }
  return html;
}
function selectTask(id){
  const previous=$('.task[aria-pressed="true"]',app);
  task = id===task ? null : id;
  marks.choose(task);
  const t=TASKS.find(x=>x.id===task);
  $$('.task',app).forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.task===task)));
  $('.taskbar',app).innerHTML=taskGuidance(t);
  $$('details.group',app).forEach(group=>{
    const items=VISAS.filter(v=>v.g===group.dataset.group);
    $('.cards',group).innerHTML=chapterCards(items,t);
  });
  // A clear button disappears on use. Return keyboard users to their choice.
  if(!id && previous)previous.focus();
}
function renderHome(){
  const state=homeState() || lastHome;
  lastHome=null;
  document.title = ui.name+' | VISABLE';
  const t = TASKS.find(x => x.id === task);
  const openGroups = new Set(state?.groups);
  const statusTitle = lang==='ko' ? '매뉴얼 원문을 찾아보세요' : ui.name;
  let html = `
  <section class="intro">
    <h1>${esc(statusTitle)}</h1>
    <p>${lang==='ko'?'':esc(ui.korean)+' '}${esc(ui.note)}</p>
  </section>
  ${homeNotices()}
  <div class="block-h mr-task-title">
    <h2 id="taskh">${esc(ui.topic)}</h2>
    <details class="mr-how"><summary>${esc(ui.quick.instructions)}</summary><p>${esc(ui.quick.chooseTask)}</p></details>
  </div>
  <div class="tasks" role="group" aria-labelledby="taskh">
    ${TASKS.map(x => `<button class="task" type="button" data-task="${esc(x.id)}" aria-pressed="${x.id===task}">
      <b>${esc(taskName(x))}</b></button>`).join('')}
  </div>
  <div class="taskbar" aria-live="polite">${taskGuidance(t)}</div>
  <details class="mr-quick"><summary>${esc(ui.reader.frequent)}</summary>
    <div class="quick">${QUICK.map(quickLink).join('')}</div>
  </details>
  <div class="block-h"><h2>${esc(ui.chapters)}</h2>${lang==='ko'?'<span>코드는 외국인등록증·비자에 적혀 있어요</span>':''}</div>`;
  for (const g of GROUPS){
    const items = VISAS.filter(v => v.g === g.id);
    const codes = chapterCodes(items);
    html += `<details class="group" data-group="${esc(g.id)}" ${openGroups.has(g.id)?'open':''}><summary>${labelPair(g.name,lang==='ko'?g.en:ui.groups[g.id])} <bdi>${items.length}</bdi>${codes?`<span class="mr-codes" dir="ltr">${esc(codes)}</span>`:''}</summary><div class="cards">`;
    html += chapterCards(items,t);
    html += `</div></details>`;
  }
  html += `
  <div class="block-h"><h2>${esc(ui.reader.principle)}</h2></div>
  <div class="commons">
    <a href="#c-common"><b>${esc(ui.reader.preparation)}</b><span lang="ko" dir="ltr">서류 유효기간, 번역·아포스티유, 수수료, 결핵진단서, 여권 유효기간</span></a>
    <a href="#glossary"><b>${esc(ui.reader.glossary)}</b><span lang="ko" dir="ltr">사증발급인정서, 체류자격외 활동, 신원보증서 같은 말을 쉽게</span></a>
    <a href="#c-D-3-rule"><b>${esc(ui.reader.training)} (${esc(ui.reader.appendix)})</b><span lang="ko" dir="ltr">해외투자기업 기술연수생 관련 훈령과 서식</span></a>
  </div>
  ${footer()}`;
  app.innerHTML = html;
  $$('.task',app).forEach(b=>{b.onclick=()=>selectTask(b.dataset.task);});
  $('.taskbar',app).onclick=event=>{
    if(event.target.closest('#clr'))selectTask(null);
  };
  restoreHome(state);
}

function quickLink(x){
  const href=quickHref(x);
  if(!href)return '';
  const title=ui.quick[[x.key,x.src,x.sec||x.lab||''].join('.')];
  // Keep the original Korean link usable even when an editorial change
  // reaches a cached copy of this script before translations are available.
  const text=title && lang!=='ko' ? esc(title) : `<span lang="ko" dir="ltr">${esc(x.t)}</span>`;
  const code=/^[A-H]-[0-9]+$/.test(x.key)?x.key:x.key==='dongpo'?'H-2 · F-4':'';
  const label=code && (lang!=='ko'||!x.t.includes(code)) ? `<bdi dir="ltr">${esc(code)}</bdi>` : '';
  return `<a href="${esc(href)}"><span>${text}</span>${label}</a>`;
}
function quickHref(x){
  const secs = catSections(x.key, x.src);
  if (!secs) return null;
  let i = -1;
  if (x.lab) i = secs.findIndex(b => b.t === 'sec' && (b.l || '').includes(x.lab));
  else if (x.sec) i = secs.findIndex(b => b.t === 'sec' && b.k === x.sec);
  return `#c-${x.key}.${x.src}` + (i >= 0 ? '.' + i : '');
}
function footer(){
  return `<footer class="foot" lang="ko" dir="ltr">
    <p><b>법무부 출입국·외국인정책본부 「사증발급 안내매뉴얼」(${esc(koDate(CAT.sources.v.date))})·「외국인체류 안내매뉴얼」(${esc(koDate(CAT.sources.s.date))}) 원문을 Visable이 읽기 쉽게 나눠 보여 주는 화면입니다.</b> 원문 문장은 고치지 않았고, 쪽 넘김 때문에 반복된 항목명과 표지 그림만 뺐습니다. 쉬운 말 제목·자격 소개·용어 풀이·서류 체크는 Visable 편집 안내이며 법적 요건이 아닙니다. 원문 내용 검토는 아직 진행 중이므로, 표·그림과 적용 조건은 HiKorea 공지의 해당 판 원본에서 확인하세요. 허가 여부는 심사로 결정되며, 출입국·외국인관서는 필요하면 제출서류를 더하거나 줄일 수 있습니다.</p>
    <p>문의: 외국인종합안내센터 <span class="sel">1345</span> · 하이코리아 <a href="https://www.hikorea.go.kr" target="_blank" rel="noopener">www.hikorea.go.kr</a> · <a href="index.html" lang="${lang}">${esc(ui.reader.revert)}</a></p>
    <p lang="en">This reader shows the Korean original text. Use your browser's translate feature to read it in another language.</p>
  </footer>`;
}

// ---------- glossary
function renderGlossary(){
  document.title = ui.reader.glossary+' | '+ui.name+' | VISABLE';
  app.innerHTML = `<div class="crumb"><a href="#home">${returnArrow()} ${esc(ui.home)}</a></div>
    <h1 style="margin:0 0 6px">${esc(ui.reader.glossary)}<span class="ed">${esc(ui.reader.edited)}</span></h1>
    <p lang="ko" dir="ltr" style="color:var(--ink2);margin:0 0 16px">본문에서 점선 밑줄이 있는 말을 누르면 같은 설명이 나와요.</p>
    <dl class="gloss" lang="ko" dir="ltr">${GLOSSARY.map(([t,d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl>${footer()}`;
  window.scrollTo(0,0);
}

// ---------- chapter
function headingFor(link) {
  if(!link)return null;
  const section=document.getElementById('s'+link.dataset.i);
  if(!section)return null;
  return link.dataset.h==null ? $('header h2',section) :
    $$(headingSelector,section)[Number(link.dataset.h)];
}
// A language switch updates controls without losing open original text or
// the last destination. These values stay in this document for one redraw.
function readingState(){
  const list=$('#mr-toc .tocd');
  const active=$('a[aria-current]',list);
  return {
    keepY:window.scrollY,
    tables:tableView?.snapshot(),
    relativeTop:$('#secs').getBoundingClientRect().top<0 ?
      headingFor(active)?.getBoundingClientRect().top : undefined,
    openBodies:new Set($$('#secs .sec').filter(s=>!$('.mr-long:not([open])',s)).map(s=>s.id)),
    dictionaries:$$('#secs .mr-terms').map(d=>d.open),
    filter:$('input',list)?.value, openContents:list.open,
    selected:active && [active.dataset.i,active.dataset.h],
    missing:!!$('.mr-toc-missing',app)
  };
}
let current = null;
let renderSeq = 0;
function renderChapter(key, tab, secIdx, opts){
  const entry = catEntry(key);
  if (!entry || (['v','s'].includes(tab) && !entry[tab])){
    const other = entry && (entry.v ? 'v' : 's');
    const url = CAT.sources[tab==='s' ? 's' : 'v'].official_url;
    app.innerHTML = `<section class="mr-err" role="alert"><h1>${esc(ui.unavailable)}</h1>
      <a href="#home">${esc(ui.home)}</a> · <a href="${esc(url)}" target="_blank" rel="noopener noreferrer">HiKorea</a>
      ${other ? `<p><a href="#c-${esc(key)}.${other}">${esc(ui.chapter)} · ${esc(other==='s' ? ui.stay : ui.visa)}</a></p>` : ''}</section>`;
    app.focus({preventScroll:true});
    app.scrollIntoView({block:'start'});
    return;
  }
  if (!['v','s'].includes(tab)) tab = entry.v ? 'v' : 's';
  const seq = ++renderSeq;
  if (!app.querySelector('#secs') || !current || current.key !== key || current.tab !== tab) app.innerHTML = `<p class="mr-loading" role="status">${esc(ui.reader.loading)}</p>`;
  // The catalog already tells us which tabs exist. Fetch only the
  // selected source and never borrow quick facts from the other manual.
  chapterData(key, tab).then(data => {
    if (seq !== renderSeq) return;
    const ch = { [tab]: data };
    const secs = ch[tab].blocks;
    const resolved = sectionIndex(secs, secIdx);
    const matched = drawChapter(key, tab, ch, resolved >= 0 ? String(resolved) : null, opts);
    app.dataset.chapter = key + '.' + tab;
    if (opts?.keepY !== undefined) requestAnimationFrame(()=>{
      if(seq!==renderSeq)return;
      const top=headingFor($('#mr-toc a[aria-current]'))?.getBoundingClientRect().top;
      if(top!=null && opts.relativeTop!=null)window.scrollBy(0,top-opts.relativeTop);
      else window.scrollTo(0,opts.keepY);
    });
    if ((secIdx && resolved < 0) || !matched || opts?.missing) {
      const note = document.createElement('p');
      note.setAttribute('role','status');
      note.className = 'mr-toc-missing';
      note.textContent = ui.notHere;
      app.prepend(note);
      if(!opts?.missing)note.scrollIntoView({block:'center'});
    }
  }).catch(err => {
    if (seq !== renderSeq) return;
    app.innerHTML = `<div class="mr-err" role="alert">
      ${esc(lang==='ko'?'원문을 불러오지 못했어요.':common.failed)}
      <button type="button" id="mr-retry">${esc(common.retry)}</button>
      <a href="${esc(CAT.sources[tab].official_url)}" target="_blank" rel="noopener noreferrer">HiKorea · ${esc(ui.reader.readOriginal)}</a></div>`;
    $('#mr-retry').onclick = () => renderChapter(key, tab, secIdx, opts);
    delete CH[key+'/'+tab];
  });
}
const narrowReader = matchMedia('(max-width:900px)');
function orientContents() {
  const list=$('#mr-toc .tocd');
  if(!list)return;
  if(!narrowReader.matches)list.open=true;
  else if(!list.contains(document.activeElement))list.open=false;
}
if(narrowReader.addEventListener)narrowReader.addEventListener('change',orientContents);
else narrowReader.addListener?.(orientContents);
const headingSelector = 'h3.banner, h4.fh';
function contentsKey(text) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[٠-٩۰-۹]/g, digit=>String(digit.charCodeAt(0)&15))
    .replace(/[\s‐‑–—-]+/g,'');
}
function filterContents(nav, draft) {
  const rows = $$('a[data-i]', nav);
  if (rows.length < 7 && !nav.querySelector('.sub')) return;
  const controls = document.createElement('div');
  controls.className='mr-contents-filter';
  controls.innerHTML=`<div>
    <input type="search" autocomplete="off" spellcheck="false" maxlength="80"
      aria-label="${esc(ui.findTitle)}" placeholder="${esc(ui.findTitle)}" dir="auto">
    <button type="button" aria-label="${esc(ui.clearTitle)}" hidden>×</button>
    <output role="status" aria-live="polite" dir="ltr"></output>
  </div>`;
  rows[0].before(controls);
  const input=$('input',controls), clear=$('button',controls), count=$('output',controls);
  const titles=rows.map(a=>contentsKey(a.textContent));
  const empty=document.createElement('p');
  empty.className='mr-toc-empty';
  empty.textContent=ui.noTitles;
  rows[rows.length-1].after(empty);
  function apply() {
    const query=input.value.trim().split(/\s+/).map(contentsKey).filter(Boolean);
    let n=0;
    rows.forEach((a,i)=>{
      a.hidden=!query.every(q=>titles[i].includes(q));
      if(!a.hidden)n++;
    });
    empty.hidden=n!==0;
    clear.hidden=!input.value;
    count.textContent=n+' / '+rows.length;
  }
  function reset(){
    input.value='';
    apply();
    input.focus();
  }
  clear.addEventListener('click',reset);
  input.addEventListener('input',apply);
  input.addEventListener('keydown',event=>{
    if(event.isComposing||event.keyCode===229)return;
    if(event.key==='Escape'&&input.value){event.preventDefault();reset();}
    if(event.key==='Enter'){
      event.preventDefault();
      const first=rows.find(row=>!row.hidden);
      if(first)first.click();
    }
  });
  input.value=draft||'';
  apply();
}
// Derive the navigation from the same sanitized DOM the reader can see.
// Repeated captions keep distinct addresses. No filter text enters a URL.
function linkHeadings(wrap, key, tab, opts) {
  const nav=$('#mr-toc .tocd');
  const edition=CAT.sources[tab].date;
  for(const section of $$('.free-sec',wrap)){
    const i=section.id.slice(1);
    const primary=$(`a[data-i="${i}"]`,nav);
    const fragment=document.createDocumentFragment();
    const heads=$$(headingSelector,$('.sec-body',section));
    heads.forEach((heading,j)=>{
      const text=heading.textContent.replace(/\s+/g,' ').trim();
      if(!text)return;
      const tag=ROUTE()?.headingTag?.(j,edition);
      const link=document.createElement('a');
      link.className='sub';
      link.lang='ko';
      link.dir='ltr';
      link.href=`#c-${key}.${tab}.${i}`+(tag?'.'+tag:'');
      link.dataset.i=i;
      link.dataset.h=String(j);
      link.textContent=text;
      fragment.append(link);
    });
    primary.after(fragment);
  }
  filterContents(nav,opts.filter);
  if(opts.openContents!=null)nav.open=opts.openContents;
}
function drawChapter(key, tab, ch, secIdx, opts){
  opts = opts || {};
  const info = chapterInfo(key);
  const blocks = ch[tab].blocks;
  document.title = `${readingName(info)}${/[A-Z]-/.test(info.code) ? ' (' + info.code + ')' : ''} | ${ui.name} | VISABLE`;

  // quick facts from the selected manual only
  const facts = [];
  const pick = (src, k) => { const c = ch[src]; if (!c) return null; const i = c.blocks.findIndex(b => b.t === 'sec' && b.k === k); return i < 0 ? null : { i, b: c.blocks[i], src }; };
  const per = pick('s','period') || pick('v','period');
  const scope = pick('v','scope') || pick('s','scope') || pick('v','who');
  for (const fact of [scope,per]){
    if(!fact)continue;
    const label=sectionLabel(fact.b.k);
    facts.push(`<div class="fact"><small>${esc(label)} · ${esc(ui.reader.excerpt)}</small>
      <div lang="ko" dir="ltr">${esc(firstSentence(fact.b.h,110))}</div>
      <a href="#c-${key}.${fact.src}.${fact.i}" aria-label="${esc(ui.reader.readOriginal+' · '+label)}">${esc(ui.reader.readOriginal)}</a></div>`);
  }

  const tabBtn = s => {
    const has = !!catSections(key, s);
    return `<button class="tab" type="button" data-tab="${s}" aria-pressed="${s === tab}" ${has ? '' : 'disabled'}><small>${lang==='ko' ? TAB[s].t : esc(CAT.sources[s].date)}</small><b>${esc(lang==='ko' ? TAB[s].b : s==='s' ? ui.stay : ui.visa)}</b></button>`;
  };

  // toc
  let toc = `<b>${esc(ui.contents)}</b>`;
  blocks.forEach((b, i) => {
    if (b.t === 'sec'){
      const note=sectionNotice(key,tab,b);
      const label=note==='noConfirmation'?ui.topics.confirmation:topicLabel(b);
      const orig=label ? b.l : SEC[b.k]?.s;
      const main=label || (note ? b.l : secTitle(b));
      toc += `<a href="#c-${key}.${tab}.${i}" data-i="${i}">${esc(main)}${orig && main!==orig && !(note && lang==='ko') ? `<small lang="ko" dir="ltr">${esc(orig)}</small>` : ''}${noticeText(note)}</a>`;
    } else {
      toc += `<a href="#c-${key}.${tab}.${i}" data-i="${i}">${esc(blocks.length===1 ? ui.fullText : ui.text)}</a>`;
    }
  });

  const links = VISAS.filter(v => v.link && v.key === key).map(v => v.code);
  app.innerHTML = `
    <div class="crumb"><a href="#home">${returnArrow()} ${esc(ui.chapters)}</a></div>
    <div class="chead">
      <span class="stamp lg${/[가-힣]/.test(info.code) || info.code.length > 5 ? ' k' : ''}">${esc(info.code)}</span>
      ${chapterHeading(info,links)}
    </div>
    ${facts.length ? `<div class="facts">${facts.join('')}</div>` : ''}
    <div class="tabs" role="group" aria-label="${esc(ui.reader.chosenBook)}">${tabBtn('v')}${tabBtn('s')}</div>
    <div class="layout">
      <nav id="mr-toc" class="toc" aria-label="${esc(ui.contents)}"><details class="tocd" ${narrowReader.matches ? '' : 'open'}><summary>${esc(ui.contents)}</summary>${toc}</details></nav>
      <div class="doc">
        ${chapterIntro(tab)}
        ${chapterNotices(key, tab)}
        <div id="secs"></div>
      </div>
    </div>${footer()}`;
  current = { key, tab };
  const contents = $('.mr-contents');
  contents.hidden = false;
  contents.onclick = () => {
    const nav = $('#mr-toc');
    if (!nav) return;
    const list = $('.tocd', nav);
    list.open = true;
    const active = list.querySelector('a[aria-current]:not([hidden])') ||
      list.querySelector('a:not([hidden])') || list.querySelector('input');
    if (active) {
      active.focus({preventScroll:true});
      active.scrollIntoView({block:'center'});
    }
  };

  const wrap = $('#secs');
  const frag = document.createDocumentFragment();
  blocks.forEach((b, i) => {
    const s = document.createElement('section');
    s.className = 'sec' + (b.t === 'html' ? ' free-sec' : '');
    s.id = `s${i}`;
    const note=sectionNotice(key,tab,b);
    const label=note==='noConfirmation'?ui.topics.confirmation:topicLabel(b);
    const main=label || (note?b.l:secTitle(b));
    const orig=b.t==='sec' && b.l && main!==b.l && (label||SEC[b.k]) ?
      `<span class="orig" lang="ko" dir="ltr">${esc(b.l)}</span>` : '';
    const title = b.t === 'sec' ? `<header><h2>${esc(main)}</h2>${orig}</header>` : `<header><h2>${blocks.length===1 ? esc(readingName(info))+(lang==='ko'?' 안내 본문':' · '+esc(ui.fullText)) : esc(ui.text)}</h2></header>`;
    const kind = tab === 's' ? ui.stay : ui.visa;
    const procedure = b.k === 'extend' ? 'extension' : 'registration';
    const action = lang === 'ko' ? (b.k === 'extend' ? '연장' : '등록') + ' 준비 열기' : I.getProcedureName(procedure,lang) + ' · ' + common.myStay;
    const task = fromPrep ? `<a href="${esc(stayPath())}">${lang==='ko'?'내 준비로 돌아가기':(lang==='ar'?'→ ':'← ')+esc(common.myStay)}</a>` : !note && tab === 's' && ['extend','reg'].includes(b.k) && /^[A-H]-\d{1,2}$/.test(key) ?
      `<a href="prepare.html?procedure=${procedure}&amp;current=${key}${lang==='ko'?'':'&amp;lang='+encodeURIComponent(lang)}">${esc(action)}</a>` : '';
    s.innerHTML = `<div class="mr-source-line"><span>${esc(info.code)} · ${esc(kind)} · <bdi>${esc(CAT.sources[tab].date)}</bdi> · ${lang==='ko'?'변환본':esc(ui.korean)}</span>${task}</div>${title}${noticeText(note)}<div class="sec-body${b.t === 'html' ? ' free' : ''}"></div>`;
    const body = s.querySelector('.sec-body');
    body.lang = 'ko';
    body.dir = 'ltr';
    body.append(safeExcerpt(b.h));
    enhance(body, `${key}|${tab}|${i}`);
    const long = b.h.length > 9000 && b.t === 'sec';
    if (long && String(i) !== secIdx){
      // A visual crop used to leave invisible checkboxes in the tab order.
      const fold = document.createElement('details');
      fold.className = 'mr-long';
      fold.open = !!opts.openBodies?.has(s.id);
      const heading = document.createElement('summary');
      const mins = Math.max(1, Math.round(stripTags(b.h).length / 600));
      heading.textContent = lang==='ko' ? `전체 원문 · 약 ${mins}분 분량` : common.detail + ' · ' + ui.korean;
      body.before(fold);
      fold.append(heading, body);
    }
    frag.appendChild(s);
  });
  wrap.appendChild(frag);
  tableView=window.VisableManualTables?.mount(wrap,{
    key,tab,date:CAT.sources[tab].date,words:ui.table,lang,saved:opts.tables
  });
  if(!tableView)for(const box of wrap.querySelectorAll('.tw'))box.tabIndex=0;

  $$('.tab').forEach(bt => bt.onclick = () => { if (!bt.disabled) go(`c-${key}.${bt.dataset.tab}`); });
  linkHeadings(wrap,key,tab,opts);
  if(opts.selected)markCurrentSection(...opts.selected);
  if(opts.dictionaries)$$('.mr-terms',wrap).forEach((d,i)=>{d.open=!!opts.dictionaries[i];});
  $$('.toc a').forEach(a => a.addEventListener('click', e => {
    if(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button > 0)return;
    e.preventDefault();
    const i = a.dataset.i;
    history.replaceState(null, '', a.getAttribute('href'));
    $('.mr-toc-missing',app)?.remove();
    if (narrowReader.matches){ const d = a.closest('details'); if (d) d.open = false; }
    scrollToSec(i, a.dataset.h);
  }));
  setupSpy(opts.selected);
  let heading=null;
  if(opts.heading){
    heading=ROUTE()?.headingIndex?.(opts.heading,CAT.sources[tab].date)??-1;
    const section=secIdx!=null && document.getElementById('s'+secIdx);
    if(heading<0 || !section || !section.classList.contains('free-sec') ||
       !$$(headingSelector,section)[heading])return false;
  }
  if (secIdx != null && secIdx !== ''){
    requestAnimationFrame(() => {
      if(wrap.isConnected)scrollToSec(secIdx, heading, opts.term);
    });
  } else if(opts.keepY===undefined)window.scrollTo(0,0);
  return true;
}

function scrollToSec(i, h, term){
  const s = document.getElementById('s' + i);
  if (!s) return;
  const body = s.querySelector('.sec-body');
  const fold = body.closest('.mr-long');
  if (fold) fold.open = true;
  let target = s;
  markCurrentSection(i,h);
  if (h != null){
    const heads = $$(headingSelector, body);
    if (heads[+h]) target = heads[+h];
  }
  if (term){
    const m = markTerm(body, term);
    if (m) target = m;
  }
  const focus = target === s ? s.querySelector('header h2') : target;
  focus.tabIndex = -1;
  focus.focus({preventScroll:true});
  target.scrollIntoView({ block: target === s ? 'start' : 'center' });
  s.classList.add('hit'); setTimeout(() => s.classList.remove('hit'), 1600);
}

function markCurrentSection(i,h) {
  const nav=$('#mr-toc');
  if(!nav)return;
  const match=`a[data-i="${Number(i)}"]`+(h==null?':not(.sub)':`[data-h="${Number(h)}"]`);
  const active=$(match,nav);
  for(const a of $$('a[aria-current]',nav)){
    a.classList.remove('on');
    a.removeAttribute('aria-current');
  }
  if(active) {
    active.classList.add('on');
    active.setAttribute('aria-current','location');
  }
}
function setupSpy(restoring){
  const items=$$('#secs > section, #secs .free-sec .sec-body :is(h3.banner,h4.fh)');
  const nav=$('#mr-toc');
  const anchors=$$('a[data-i]',nav);
  if(!items.length || items.length!==anchors.length)return;
  const header=$('.mr-top');
  let frame=0;
  const positions=new Map(anchors.map((a,i)=>[a,i]));
  function track(){
    frame=0;
    // Keep an explicit destination while it is visible, even after focus
    // moves to a document control. Above the chapter retain the last place.
    const edge=Math.max(0,header.getBoundingClientRect().bottom);
    const y=Math.max(edge+8,innerHeight*.42);
    if(items[0].getBoundingClientRect().top>y)return;
    const last=positions.get($('a[aria-current]',nav));
    if(last!=null){
      const item=items[last];
      const title=item.matches('section') ? $('header h2',item) : item;
      const r=title.getBoundingClientRect();
      if(r.top<innerHeight && r.bottom>edge)return;
    }
    let first=0, next=items.length;
    while(first+1<next){
      const mid=(first+next)>>1;
      if(items[mid].getBoundingClientRect().top<=y)first=mid;
      else next=mid;
    }
    if(first!==last){
      markCurrentSection(anchors[first].dataset.i,anchors[first].dataset.h);
    }
  }
  function schedule(){
    if(!frame)frame=requestAnimationFrame(track);
  }
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  if(!restoring)schedule();
  observer={disconnect(){
    window.removeEventListener('scroll',schedule);
    window.removeEventListener('resize',schedule);
    cancelAnimationFrame(frame);
  }};
}

// ---------- enhancements: images, checklists, glossary terms
function enhance(body, base){
  $$('img[data-img]', body).forEach(img => { img.loading = 'lazy'; img.src = IMG_BASE + img.dataset.img + '.webp'; img.decoding = 'async'; });
  // checklist lists
  $$('ul.docs', body).forEach((ul, li_i) => {
    const items = $$(':scope > li.doc', ul);
    if (!items.length) return;
    const sk = `${base}|${li_i}`;
    const edition = CAT.sources[base.split('|')[1]].date;
    const labels = items.map(li => (li.querySelector('.dt') || li).textContent.trim());
    const state = marks.checklist(sk,edition,labels);
    const check = (li,on) => {
      li.classList.toggle('on', on);
      li.setAttribute('aria-checked', String(on));
    };
    ul.setAttribute('role','group');
    ul.setAttribute('aria-label',common.docs);
    items.forEach((li,j) => {
      li.setAttribute('role', 'checkbox');
      li.tabIndex = 0;
      check(li,state.initial.includes(j));
    });
    const bar = document.createElement('div');
    bar.className = 'dtools';
    bar.lang = lang;
    bar.dir = I.isRTL(lang) ? 'rtl' : 'ltr';
    bar.innerHTML = `<span class="cnt" role="status"></span><button type="button" data-a="copy">${esc(ui.copy)}</button><button type="button" data-a="reset">${esc(ui.reset)}</button>
      <button type="button" data-a="keep"></button><span class="dscope"></span>
      ${state.previous ? `<span>${esc(ui.previous)}</span>` : ''}`;
    ul.before(bar);
    const keep = bar.querySelector('[data-a=keep]');
    const indices = () => items.flatMap((li, j) => li.classList.contains('on') ? [j] : []);
    function update(write, persist=state.device){
      const checked = indices();
      const ok = !write || state.update(checked,persist);
      bar.querySelector('.cnt').textContent = `${checked.length} / ${items.length}`;
      keep.textContent = state.device ? ui.forget : ui.remember;
      keep.disabled = !checked.length && !state.device;
      bar.querySelector('[data-a=reset]').disabled = keep.disabled;
      bar.querySelector('.dscope').textContent = !ok ? ui.failed : state.device ? '' : ui.session;
      if (!ok) toast(ui.failed);
    }
    keep.onclick = () => update(true,!state.device);
    update(false);
    const toggle = li => { check(li,!li.classList.contains('on')); update(true); };
    items.forEach(li => {
      li.addEventListener('click', e => { if (!e.target.closest('a,button')) toggle(li); });
      li.addEventListener('keydown', e => {
        if (e.target===li && (e.key===' ' || e.key==='Enter')) { e.preventDefault(); toggle(li); }
      });
    });
    bar.querySelector('[data-a=reset]').onclick = () => {
      items.forEach(li => check(li,false));
      update(true);
    };
    const guide = document.createElement('div');
    guide.className='mr-dictionary';
    const seen = new Set();
    for (const label of labels.flatMap(label => {
      // Offer definitions for a simple list only. Never split an alternative
      // into separate checklist rows. The official line stays intact above.
      const parts=label.split(/,\s*/);
      if (!parts.every(s=>s.length<=38 && !/또는|혹은|택일|예[:：]/.test(s))) return [label];
      return parts;
    })) {
      const clean = label.replace(/^\s*(?:[①-⑳]|\d+[.)]|[◦○●\-])\s*/,'');
      const [status,book]=base.split('|');
      const ref = window.VisableDocuments?.id('',{label:clean,status,procedure:book==='v'?'visa_issuance':''});
      if (!ref || seen.has(ref)) continue;
      seen.add(ref);
      const b=document.createElement('button');
      b.type='button';
      b.textContent=clean;
      window.VisableDocuments.bind(b,ref,{task:status,item:label,language:'ko'});
      b.setAttribute('aria-haspopup','dialog');
      guide.append(b);
    }
    if (guide.childElementCount) {
      const offer = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = common.docs;
      summary.lang = lang;
      offer.className='mr-terms';
      offer.append(summary,guide);
      ul.after(offer);
    }
    bar.querySelector('[data-a=copy]').onclick = () => {
      const txt = items.map(li => (li.classList.contains('on') ? '[v] ' : '[ ] ') + li.querySelector('.dt').textContent.trim()).join('\n');
      const done = () => toast(ui.copied);
      try {
        navigator.clipboard.writeText(txt).then(done, () => fallbackCopy(bar, txt));
      } catch(e){ fallbackCopy(bar, txt); }
    };
  });
  // glossary terms: first occurrence per section
  const used = new Set(GL_SKIP_IDX);
  let added = 0;
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('button,a,th,li.doc,.dtools,b.k,.hd,h3,h4,mark') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes){
    if (used.size >= GLOSSARY.length || added >= 4) break;
    for (let gi = 0; gi < GLOSSARY.length; gi++){
      if (used.has(gi)) continue;
      const term = GLOSSARY[gi][0];
      const idx = n.data.indexOf(term);
      if (idx < 0) continue;
      used.add(gi);
      const after = n.splitText(idx); after.splitText(term.length);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'gl'; b.dataset.g = gi; b.textContent = term;
      after.replaceWith(b); added++;
      break;
    }
  }
}
let GL_SKIP_IDX = [];
function fallbackCopy(bar, txt){
  let ta = bar.nextElementSibling && bar.nextElementSibling.classList.contains('copybox') ? bar.nextElementSibling : null;
  if (!ta){ ta = document.createElement('textarea'); ta.className = 'copybox'; ta.setAttribute('aria-label', '복사할 서류 목록'); ta.readOnly = true; bar.after(ta); }
  ta.value = txt; ta.focus(); ta.select();
  toast('목록을 선택해 두었어요. 복사해서 쓰세요');
}

// glossary popover
let pop = null, popTrigger = null, stopTracking = null, popObserver = null;
function closePop(){
  stopTracking?.();
  popObserver?.disconnect();
  stopTracking=popObserver=null;
  pop?.remove();
  popTrigger?.removeAttribute('aria-describedby');
  popTrigger=pop=null;
}
document.addEventListener('click', e => {
  const b = e.target.closest('button.gl');
  if (!b){ if (!e.target.closest('.pop')) closePop(); return; }
  const same = b === popTrigger;
  closePop();
  const entry=GLOSSARY?.[+b.dataset.g];
  if(same || !entry)return;
  const [t, d] = entry;
  popTrigger=b;
  pop = document.createElement('div');
  pop.className='pop';
  pop.lang='ko';
  pop.dir='ltr';
  pop.id='mr-definition';
  pop.setAttribute('role','tooltip');
  pop.innerHTML = `<b>${esc(t)}</b>${esc(d)}`;
  document.body.appendChild(pop);
  b.setAttribute('aria-describedby',pop.id);
  // A keyboard activation can bring a term into view in two scroll
  // containers. Track it through both movements instead of closing on the
  // pending scroll event from focus().
  if(window.VisableOverlay?.track){
    stopTracking=window.VisableOverlay.track(pop,b,{margin:16});
    if(typeof IntersectionObserver==='function'){
      popObserver=new IntersectionObserver(entries=>{
        if(popTrigger===b && !entries[entries.length-1].isIntersecting)closePop();
      });
      popObserver.observe(b);
    }
  }else{
    const r=b.getBoundingClientRect();
    pop.style.left=Math.max(16,Math.min(r.left,innerWidth-pop.offsetWidth-16))+'px';
    pop.style.top=Math.max(16,Math.min(r.bottom+8,innerHeight-pop.offsetHeight-16))+'px';
  }
});
document.addEventListener('scroll',event=>{
  if(pop && !stopTracking && event.target!==pop)closePop();
},{passive:true,capture:true});
document.addEventListener('focusin',e=>{if(pop && e.target!==popTrigger)closePop();});
window.addEventListener('resize',()=>{if(!stopTracking)closePop();});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePop(); });

function markTerm(root, term){
  const words = term.split(/\s+/).filter(w => w.length >= 1);
  const w = words.sort((a,b) => b.length - a.length)[0];
  if (!w) return null;
  const rx = highlightPattern([w]);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let first = null, count = 0;
  const hits = [];
  while (walker.nextNode()){
    const n = walker.currentNode;
    if (n.parentElement?.closest('.dtools, .mr-terms, button')) continue;
    const match = rx.exec(n.data);
    if (match) hits.push([n,match.index]);
  }
  for (const [n,i] of hits){
    if (count >= 50) break;
    const mid = n.splitText(i); mid.splitText(w.length);
    const m = document.createElement('mark'); m.textContent = mid.data; mid.replaceWith(m);
    if (!first) first = m; count++;
  }
  return first;
}

// ---------- search
let INDEX = null, indexPromise = null;
function loadIndex(){
  if (INDEX) return Promise.resolve(INDEX);
  if (!indexPromise) indexPromise = fetchJson(BASE + 'search.json').then(rows => {
    const expected = CAT.chapters.reduce((n,c)=>n+(c.s?.sections?.length||0)+(c.v?.sections?.length||0),0);
    if (!Array.isArray(rows) || rows.length!==expected || !expected) throw new Error('Incomplete manual index');
    const seen = new Set();
    INDEX = rows.map(([key, src, i, text]) => {
      const id=key+'/'+src+'/'+i;
      if (!['v','s'].includes(src) || !Number.isInteger(i) || !catSections(key,src)?.[i] || seen.has(id) || typeof text!=='string') throw new Error('Mismatched index');
      seen.add(id);
      const secs = catSections(key, src) || [];
      const b = secs[i] || { t: 'html' };
      const info = chapterInfo(key);
      const head = norm(`${info.code} ${info.name} ${secTitle(b)} ${b.l || ''}`);
      return { key, src, i, block:b, section:sectionKey(b), title:secTitle(b), head, body:text.toLowerCase(), info, text };
    });
    return INDEX;
  }).catch(e => { indexPromise = null; throw e; });
  return indexPromise;
}
function norm(s){ return s.toLowerCase().replace(/\s+/g, ' ').trim(); }
// Mark raw text, then encode each part. A query must never modify our HTML
// or turn D-2-7 into a highlighted D-2 result for a specific subtype.
function highlightPattern(terms) {
  const expression = terms.map(t => {
    const literal = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return /^[a-h]-\d/i.test(t) ? '\\b' + literal + '(?![-\\da-z])' : literal;
  });
  return new RegExp(expression.join('|') || '(?!)', 'i');
}
function snippet(text, terms){
  const sorted = Array.from(new Set(terms.filter(Boolean))).sort((a,b)=>b.length-a.length);
  const phrase = sorted.filter(t=>!/^[a-h]-\d/i.test(t));
  const pattern = highlightPattern(phrase.length ? phrase : sorted);
  const pos = text.search(pattern);
  const start = Math.max(0, pos - 50);
  const sample = text.slice(start,start+170);
  let output = start>0 ? '…' : '';
  let cursor = 0;
  for (const match of sample.matchAll(new RegExp(pattern, 'gi'))){
    output += esc(sample.slice(cursor,match.index)) + '<mark>' + esc(match[0]) + '</mark>';
    cursor = match.index+match[0].length;
  }
  return output + esc(sample.slice(cursor)) + (start + 170 < text.length ? '…' : '');
}
function countUpToThree(haystack, term){
  let count = 0, pos = 0;
  while (count < 3 && (pos = haystack.indexOf(term, pos)) >= 0){ count++; pos += term.length; }
  return count;
}
function renderSearch(q, restore){
  if (!CAT) return;
  resetView(false);
  const seq = renderSeq;
  if (!restore) {
    if($('.intro',app))lastHome=homeState();
    lastSearch = {q};
    if (location.hash !== '#results') history.pushState(null, '', '#results');
  }
  if (!INDEX){
    app.innerHTML = `<p class="mr-loading" role="status">${esc(ui.reader.indexing)}</p>`;
    loadIndex().then(() => {
      if (seq === renderSeq && $('#mr-q').value.trim() === q) renderSearch(q, restore);
    }).catch(() => {
      if (seq !== renderSeq) return;
      app.innerHTML = '<div class="mr-err" role="alert">검색 색인을 불러오지 못했어요. 연결이나 저장한 자료를 확인하세요. <button type="button">다시 시도</button></div>';
      if (lang!=='ko') $('.mr-err',app).innerHTML=`${esc(common.failed)} <button type="button">${esc(common.retry)}</button>`;
      $('button', app).onclick = () => renderSearch(q, restore);
    });
    return;
  }
  showMatches(q, restore || {}, findSections(q));
}
// Match a complete navigation label, optionally followed or preceded by a
// known task. Do not split arbitrary sentences or "guess" a substatus.
let familyPhrases;
function manualWord(text){
  return norm(String(text).normalize('NFKC').replace(/[‐‑‒–—−]/g,'-'));
}
function matchChapterTitle(query,tasks){
  if(!familyPhrases){
    familyPhrases=new Map();
    for (const v of VISAS){
      if(!VisableFamily.has(v.code))continue;
      for(const locale of I.getAvailableLocales()){
        const title=manualWord(readingName(v,locale.code));
        if(!title)continue;
        if(familyPhrases.has(title) && familyPhrases.get(title)!==v.code)familyPhrases.set(title,null);
        else familyPhrases.set(title,v.code);
      }
    }
  }
  if(familyPhrases.get(query))return [familyPhrases.get(query),''];
  let result;
  for(const [label,code] of familyPhrases){
    if(!code)continue;
    const rest=query.startsWith(label+' ')?query.slice(label.length+1):
      query.endsWith(' '+label)?query.slice(0,-label.length-1):'';
    if(!rest || !Object.values(tasks).some(terms=>terms.includes(rest)))continue;
    if(result && result[0]!==code)return;
    result=[code,rest];
  }
  return result;
}
function taskVolume(task) {
  return !task || task.startsWith('topic.')?'': ['consul','cert','evisa'].includes(task)?'v':'s';
}
function searchPlan(value) {
  const taskTerms = {
    extend:['연장','extension','extend','visa extension','비자 연장','체류기간 연장','延长','延期','延長',
      'gia hạn','perpanjangan','продление','prolongation','prórroga','تمديد','verlängerung','uzatma','продовження'],
    change:['변경','체류자격 변경','change of status','change status','status change','变更','変更'],
    reg:['등록','외국인등록','외국인 등록','registration','foreigner registration','外国人登録','外国人登记'],
    reentry:['재입국','re-entry','reentry'], work:['근무처','workplace change'], grant:['부여','grant of status'],
    extra:['자격외','자격외활동','체류자격외 활동'],
    parttime:['시간제','아르바이트','시간제취업','시간제 취업','part-time work','part time work','part time job','part-time job','アルバイト','làm thêm','兼职','兼職','Teilzeitarbeit','подработка','travail à temps partiel','kerja paruh waktu','trabajo a tiempo parcial','yarı zamanlı çalışma','підробіток','عمل بدوام جزئي','part-time na trabaho'].map(manualWord),
    consul:['비자','사증','비자 발급','사증발급','visa issuance','consular application'],
    cert:['사증발급인정서','confirmation of visa issuance'], evisa:['전자비자','e-visa']
  };
  const raw = norm(value.normalize('NFKC').replace(/[‐‑‒–—−]/g,'-'))
    .replace(/\b([a-h])\s*-?\s*(\d{1,2})(?:\s*-\s*([a-z0-9]{1,4}))?(?![0-9a-z])/g,
      (_,a,n,sub)=>a+'-'+n+(sub?'-'+sub:'')+' ').trim();
  const codePattern=/^[a-h]-\d{1,2}(?:-[a-z0-9]{1,4})?$/;
  const words = raw.split(/\s+/).filter(Boolean);
  const codes = words.filter(w=>codePattern.test(w));
  let query = words.filter(w=>!codePattern.test(w)).join(' ');
  for(const words of Object.values(window.VisableManualCopy)){
    for(const id of Object.keys(taskTerms)){
      const name=words.sections[id] || words[id];
      if(name)taskTerms[id].push(manualWord(name));
    }
    taskTerms.consul.push(manualWord(words.visa));
    for(const [topic,label] of Object.entries(words.topics)){
      if(topic==='other')continue;
      const id=taskForTopic(topic);
      if(!taskTerms[id])taskTerms[id]=[window.VisableManualCopy.ko.topics[topic]];
      taskTerms[id].push(manualWord(label));
    }
  }
  for(const [id,proc] of [['extend','extension'],['reg','registration'],['change','change']]){
    for(const l of I.getAvailableLocales()){
      const phrase=I.getProcedureName(proc,l.code);
      if (phrase) {
        taskTerms[id].push(norm(phrase));
        // A reader can search either part of the two registration tasks.
        if (id==='reg') taskTerms[id].push(...phrase.split(/\s*(?:·|・|\/|거나|\bor\b|\bou\b|\bo\b|\boder\b|\batau\b|\bveya\b|\bhoặc\b|или|або| أو |及)\s*/iu).filter(Boolean).map(norm));
      }
    }
  }
  if(!codes.length && query){
    const pair=matchChapterTitle(query,taskTerms);
    if(pair){
      codes.push(norm(pair[0]));
      query=pair[1];
    }
  }
  const task = Object.keys(taskTerms).find(id=>taskTerms[id].includes(query));
  const terms = query ? (task ? [taskTerms[task][0]] : query.split(' ')) : [];
  const exact = !!codes.length;
  const chapter = exact ? ROUTE().chapterFor(codes[0]) : null;
  return {terms,codes,chapter,exact,task,sub:codes.some(c=>c.split('-').length>2)};
}

function findSections(q) {
  const plan=searchPlan(q);
  const {codes,chapter,terms,task,exact}=plan;
  const visaHits = VISAS.filter(v => {
    if (exact) return v.key===chapter && (!v.link || codes.includes(norm(v.code)));
    const hay=manualWord(`${v.code} ${v.name} ${v.en} ${readingName(v)} ${v.alias || ''} ${v.d}`);
    return terms.length && terms.every(t=>hay.includes(t));
  });
  const codePatterns = new Map(codes.map(c=>[c,highlightPattern([c])]));
  const scored = [];
  for (const e of INDEX){
    let score = 0;
    let ok = true;
    const source = taskVolume(task);
    const section = task && (!source || e.src===source) && e.section===task;
    for (const code of codes) {
      const inChapter = e.key===ROUTE().chapterFor(code);
      const inText = codePatterns.get(code).test(e.body);
      if (!inChapter && !inText) {ok=false;break;}
      if (inChapter) score += 45;
      if (inText) score += code.split('-').length>2 ? 22 : 3;
    }
    if (!ok) continue;
    for (const t of terms) {
      const inHead=e.head.includes(t), inBody=e.body.includes(t);
      if (!inHead && !inBody && !section){ok=false;break;}
      score += (inHead?5:0) + (inBody?countUpToThree(e.body,t):0);
    }
    if (!ok) continue;
    if (section) score+=25;
    if (task && e.src===source) score+=4;
    scored.push({e,score});
  }
  scored.sort((a,b)=>b.score-a.score);
  return {plan,visaHits,scored};
}
function showMatches(q, state, matches) {
  const seq = renderSeq;
  const {plan,visaHits,scored}=matches;
  const domain = state.domain || '';
  const limit = state.limit || 8;
  const filtered = scored.filter(({e})=>!domain || domain===e.src);
  const top = filtered.slice(0,limit);
  lastSearch = {q, domain, limit};
  const hits = top.map(({e}) => {
    const kind = e.src==='v' ? ui.visa : ui.stay;
    const note=sectionNotice(e.key,e.src,e.block);
    const label=note==='noConfirmation'?ui.topics.confirmation:topicLabel(e.block);
    return `<a class="res" href="#c-${e.key}.${e.src}.${e.i}" data-key="${e.key}" data-src="${e.src}" data-i="${e.i}">
      <span class="where"><bdi>${esc(e.info.code)}</bdi> ${esc(kind)} · <bdi>${esc(CAT.sources[e.src].date)}</bdi></span>
      ${label && lang!=='ko'?`<span class="mr-translation">${esc(label)}</span>`:''}
      <b lang="ko" dir="ltr">${esc(note?e.block.l:e.title)}</b>${noticeText(note)}<p lang="ko" dir="ltr">${snippet(e.text,plan.terms.concat(plan.codes))}</p></a>`;
  }).join('');
  const tab = domain || taskVolume(plan.task);
  const titles = visaHits.filter(v=>!tab||catSections(v.key,tab)).map(v=>{
    const i=tab ? taskSection(catSections(v.key,tab),plan.task) : -1;
    const sub=i>=0?'.'+i:'';
    const note=i>=0?sectionNotice(v.key,tab,catSections(v.key,tab)[i]):'';
    return `<a class="card" href="#c-${esc(v.key)}${tab ? '.'+tab : ''}${sub}" data-key="${esc(v.key)}" data-src="${tab}"${i>=0?` data-i="${i}"`:''}>
      <bdi>${esc(v.code)}</bdi> ${esc(readingName(v))}${noticeText(note)}</a>`;
  }).join('');
  const groups=[['',common.all],['v',ui.visa],['s',ui.stay]];
  app.innerHTML = `<div class="results">
    <div class="crumb"><a href="#home">${returnArrow()} ${esc(ui.home)}</a></div>
    <h1>${esc(ui.results)}${filtered.length||!titles?` · ${filtered.length}`:''}</h1>
    <div class="mr-filters" role="group" aria-label="${esc(common.source)}">
      ${groups.map(([id,label])=>`<button type="button" data-mr-filter="${id}" aria-pressed="${domain===id}">${esc(label)}</button>`).join('')}
    </div>
    ${titles ? `<div class="mr-status-hits">${titles}</div>` : ''}
    ${plan.sub ? `<p>${esc(ui.limit)}</p>` : ''}
    ${hits || (titles?'':`<p class="empty">${esc(ui.empty)}</p><a href="#home">${esc(ui.chapters)}</a>`)}
    ${filtered.length>limit ? `<button type="button" id="mr-more">${esc(common.more)} (${top.length}/${filtered.length})</button>` : ''}
  </div>`;
  document.title = ui.results+' | VISABLE';
  $('.mr-live').textContent = ui.results+' · '+(filtered.length||$$('.mr-status-hits a').length);
  const links = $$('.results a.res, .results a.card');
  links.forEach((a, index) => a.addEventListener('click', ev => {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    lastSearch = {q, index, y:scrollY, domain, limit};
    history.pushState(null, '', a.getAttribute('href'));
    resetView(true);
    renderChapter(a.dataset.key,a.dataset.src,a.dataset.i,{term:plan.terms.join(' ') || plan.codes[0]});
  }));
  for(const filter of $$('[data-mr-filter]')) filter.onclick=()=>{
    showMatches(q,{domain:filter.dataset.mrFilter},matches);
    $('[data-mr-filter][aria-pressed="true"]').focus({preventScroll:true});
  };
  const more = $('#mr-more');
  if (more) more.onclick=()=>{
    showMatches(q,{domain,limit:limit+8,from:limit},matches);
  };
  requestAnimationFrame(()=>{
    if (seq!==renderSeq || !app.querySelector('.results')) return;
    if(state.from) $$('.results .res')[state.from]?.focus();
    else if(links[state.index]) {
      links[state.index].focus({preventScroll:true});
      window.scrollTo(0,state.y);
    } else app.scrollIntoView({block:'start'});
  });
}
let st = null;
function onManualInput(e){
  clearTimeout(st);
  if (e.isComposing) return;
  const v = e.target.value.trim();
  st = setTimeout(() => {
    if (v) renderSearch(v);
    else { lastSearch = null; if (location.hash === '#results') history.replaceState(null, '', '#home'); route(); }
  }, 160);
}
$('#mr-q').addEventListener('input',onManualInput);
$('#mr-q').addEventListener('compositionend',onManualInput);
$('#mr-q').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing){ clearTimeout(st); const v = e.target.value.trim(); if (v) renderSearch(v); } });

// Changing language must never confuse the current article with the search it came from.
$('#mr-lang').onchange = async event => {
  lang = await I.setLocale(event.target.value);
  ui = window.VisableManualCopy[lang];
  common = window.VisableJourneyText(lang);
  const url = new URL(location.href);
  url.searchParams.set('lang',lang);
  history.replaceState(history.state,'',url);
  updateControls();
  renderEditionBanner();
  if (!CAT) return;
  const chapter = location.hash.startsWith('#c-');
  const draft = $('#mr-q').value;
  if (chapter && current && app.dataset.chapter) {
    const saved=readingState();
    resetView(!!lastSearch);
    renderChapter(current.key,current.tab,null,saved);
  } else route();
  $('#mr-q').value = draft;
};
function validSource(s){
  const pdf = p => typeof p==='string' && /^docs\/source-manuals\/[\d-]+\/[\w.-]+\.pdf$/.test(p);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s.date) &&
    /^https:\/\/(?:www\.)?hikorea\.go\.kr\//.test(s.official_url) &&
    (!s.previous || pdf(s.previous.pdf)) && (s.official_kind!=='pdf' || pdf(s.official_file));
}
async function readNotices(){
  const ctrl=new AbortController();
  const timer=setTimeout(()=>ctrl.abort(),4500);
  try { return await fetchJson('data/manual-updates/pending_revisions.json',ctrl.signal); }
  catch { return null; }
  finally { clearTimeout(timer); }
}
async function loadManual(){
  try {
    const [cat,ed,mu] = await Promise.all([
      fetchJson(BASE + 'catalog.json'),
      fetchJson(BASE + 'editorial.json'),
      readNotices()
    ]);
    if (!validSource(cat?.sources?.s) || !validSource(cat.sources.v) ||
        !Array.isArray(cat.chapters) || !cat.chapters.length || !cat.chapters.every(c=>
          c && /^[\w-]+$/.test(c.key) && (c.v||c.s) && ['v','s'].every(src=>!c[src]||Array.isArray(c[src].sections))) ||
        !['groups','statuses','tasks','quick','glossary'].every(k=>Array.isArray(ed?.[k]) && ed[k].length))
      throw new Error('Invalid manual');
    CAT=cat;
    ED=ed;
    MU_DATA=window.VisableManualUpdates?.validPending?.(mu,cat.sources) ? mu : null;
    GROUPS=ed.groups; VISAS=ed.statuses; EXTRA_CHAPTERS=ed.extra_chapters; SEC=ed.section_titles;
    TASKS=ed.tasks; QUICK=ed.quick; GLOSSARY=ed.glossary.map(g=>[g.term,g.text]);
    GL_SKIP_IDX=GLOSSARY.map((g,i)=>['사증','체류자격','근무처','약호','TOPIK'].includes(g[0]) ? i : -1).filter(i=>i>=0);
    renderEditionBanner();
    const query = $('#mr-q').value.trim();
    if (query && !location.hash.startsWith('#c-')) renderSearch(query);
    else route();
  } catch {
    CAT=null;
    app.innerHTML=`<div class="mr-err" role="alert">${esc(common.failed)} <button type="button" id="mr-retry">${esc(common.retry)}</button></div>`;
    $('#mr-retry').onclick=event=>{event.currentTarget.disabled=true;loadManual();};
  }
}
loadManual();
})();
