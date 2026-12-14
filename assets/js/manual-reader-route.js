/*
 * manual-reader-route.js — one place that turns (status code, procedure id) into a
 * manual.html deep link. Used by manual.html itself and by the civic search
 * "관련 원문" panel, and checked by scripts/check_manual_reader.mjs.
 *
 * Hash format: manual.html#c-<chapter>.<v|s>[.<section>]
 *   chapter  = parent status (F-6), or a program chapter (dongpo, regional, youth, toptier, kstar, metro, common)
 *   v / s    = 사증발급 안내매뉴얼 / 외국인체류 안내매뉴얼 (never mixed)
 *   section  = a section key (extend, change, reg, …) or a block index
 *   optional subheading suffix = .h<zero-based index>-<edition YYYYMMDD>
 * Subcodes link to the parent chapter; the reader never presents a parent chapter
 * as a subcode-specific rule.
 */
(function (root) {
  'use strict';
  var PROCEDURE_SECTION = {
    visa_issuance: ['v', 'consul'],
    visa_issuance_confirmation: ['v', 'cert'],
    electronic_visa: ['v', 'evisa'],
    status_grant: ['s', 'grant'],
    status_change: ['s', 'change'],
    extension: ['s', 'extend'],
    registration: ['s', 'reg'],
    card_reissue: ['s', 'reg'],
    activities_outside_status: ['s', 'extra'],
    part_time_work: ['s', 'parttime'],
    workplace_change: ['s', 'work'],
    workplace_report: ['s', 'work'],
    reentry: ['s', 'reentry']
  };
  var STAY_ONLY = { residence_report: 1, registration_info_report: 1, program_condition_change: 1 };

  function normCode(code) {
    return String(code || '').trim().toUpperCase().replace(/[‐‑‒–—−－]/g, '-').replace(/\s+/g, '');
  }
  var PROGRAMS = { 'DONGPO': 'dongpo', 'REGIONAL': 'regional', 'YOUTH': 'youth', 'TOP-TIER': 'toptier', 'METRO': 'metro', 'K-STAR': 'kstar' };
  function chapterFor(code) {
    var c = normCode(code);
    if (!c) return null;
    if (c.indexOf('PROGRAM:') === 0) return PROGRAMS[c.slice(8)] || null;
    if (c.indexOf('~') > 0) { if (/~DONGPO$/.test(c)) return 'dongpo'; c = c.split('~')[0]; }
    if (c === 'K-STAR' || /^(F-2-7S|F-5-S\d*|F-2-71)$/.test(c)) return 'kstar';
    if (/^[A-H]-\d{1,2}-T\d*$/.test(c) || c === 'F-1-15' || c === 'F-1-24') return 'toptier';
    if (/^E-7-Y$/.test(c)) return 'youth';
    if (/^[A-H]-\d{1,2}-\d*R$|^REGION-S$/.test(c)) return 'regional';
    if (/^F-4(-|$)|^H-2(-|$)|^C-3-8$/.test(c)) return 'dongpo';
    var m = /^([A-H])-(\d{1,2})/.exec(c);
    return m ? m[1] + '-' + m[2] : null;
  }
  // Keep in sync with the generated catalog, verified by check_manual_reader.
  function available(chapter, tab) {
    return !(tab === 'v' && ['regional','metro','youth'].includes(chapter))
      && !(tab === 's' && chapter === 'D-3-rule');
  }
  /* Returns 'manual.html#c-…' or null when the code is unknown to the manuals. */
  function href(code, procedure, opts) {
    opts = opts || {};
    var chapter = opts.chapter || chapterFor(code);
    if (!chapter) return null;
    var sec = PROCEDURE_SECTION[procedure] || null;
    var tab = sec ? sec[0] : (STAY_ONLY[procedure] ? 's' : (opts.domain === 'visa_issuance' ? 'v' : opts.domain === 'stay' ? 's' : ''));
    if (!available(chapter,tab)) return null;
    var base = opts.base == null ? 'manual.html' : opts.base;
    return base + '#c-' + chapter + (tab ? '.' + tab + (sec ? '.' + sec[1] : '') : '');
  }
  // The reader can open a newer, unpaginated HWP. Never put a PDF
  // citation on that link. A programme-specific chapter supplements (and
  // does not replace) the parent status chapter. Unverified internal
  // suffixes such as E-9-R are not reliable programme identifiers.
  function references(code, bundle) {
    var status = bundle?.codes?.[code];
    if (!status || !['status','substatus'].includes(status.kind)) return [];
    var parent = status.parent || code;
    var preferred = chapterFor(status.lifecycle === 'active' ? code : parent);
    var keys = Array.from(new Set([preferred,chapterFor(parent)].filter(Boolean)));
    var pages = [];
    ['stay','visa'].forEach(function (domain) {
      var source = Object.values(bundle.sources || {}).find(function (s) { return s?.domain === domain; });
      if (!source) return;
      var tab = domain === 'stay' ? 's' : 'v';
      keys.forEach(function (key) {
        var reader = href(code,null,{chapter:key,domain:tab==='s'?'stay':'visa_issuance'});
        if (!reader) return;
        var slot = ({regional:'REGION',youth:'YOUTH',dongpo:'DONGPO',kstar:'KSTAR',metro:'METRO',toptier:'TOPTIER'})[key] || key;
        var chapter = bundle.chapters?.[source.id]?.[slot];
        var pdf = null;
        if (chapter && Number.isInteger(chapter.pdf_start) && chapter.pdf_start > 0 &&
            Number.isInteger(chapter.pdf_end) && chapter.pdf_end >= chapter.pdf_start &&
            /^\d{4}-\d{2}-\d{2}$/.test(source.date) &&
            source.pdf === 'docs/source-manuals/'+source.date+'/'+domain+'_manual_'+source.date.replace(/-/g,'').slice(2)+'.pdf') {
          pdf = source.pdf+'#page='+chapter.pdf_start;
        }
        pages.push({reader:reader,tab:tab,key:key,chapter:chapter,source:source,pdf:pdf});
      });
    });
    return pages;
  }
  // An answer can cite the earlier, page-numbered PDF while the current
  // reader uses a newer HWP. Only the published PDF has these page numbers.
  // The path comes from the catalogue, never from the model or the question.
  function citedStayPdf(source) {
    if (!source || source.verified!==true || source.title!=='외국인체류 안내매뉴얼' || source.edition!=='2026.11') return null;
    var match=/^([1-9]\d{0,2})(?:\s*[-–]\s*([1-9]\d{0,2}))?$/.exec(String(source.page_range||''));
    if (!match || Number(match[1])>813 || (match[2] && (Number(match[2])<Number(match[1]) || Number(match[2])>813))) return null;
    return 'docs/source-manuals/2026-11-02/stay_manual_261102.pdf#page='+match[1];
  }
  // Keep headings in their own edition. Equal Korean titles are common
  // across neighbouring annexes, so a title search cannot identify one.
  function headingTag(index, date) {
    if (!Number.isInteger(index) || index < 0 || index > 9999 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
    return 'h' + index + '-' + date.replace(/-/g, '');
  }
  function headingIndex(tag, date) {
    var match = /^h(\d{1,4})-(\d{8})$/.exec(tag);
    if (!match || headingTag(+match[1], date) !== tag) return -1;
    return +match[1];
  }
  // The manual validator compares each of these four targets with its
  // complete source heading, HWP edition, and chapter block.
  function skilledAnnex(topic) {
    var links = new Map([['points', 6], ['change', 7], ['extend', 8], ['self', 9]]);
    return links.has(topic) ? '#c-E-7.s.11.' + headingTag(links.get(topic), '2026-12-04') : null;
  }
  var api = { headingTag:headingTag, headingIndex:headingIndex, skilledAnnex:skilledAnnex,
    references:references, citedStayPdf:citedStayPdf, href: href, available: available, chapterFor: chapterFor, PROCEDURE_SECTION: PROCEDURE_SECTION };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VisableManualReaderRoute = api;
})(typeof window !== 'undefined' ? window : this);
