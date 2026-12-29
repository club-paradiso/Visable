/*
 * manual-updates.js — shared helper for the "새 매뉴얼 개정 후보" notices.
 *
 * Data: data/manual-updates/pending_revisions.json (built by scripts/build_manual_update_notices.py from the
 * reviewed paragraph diffs). Each revision names the status code(s), the manual (visa | stay) and optionally the
 * procedure(s) it belongs to, and carries the changed manual lines verbatim.
 *
 * Rules this module keeps (CLAUDE.md):
 *  - visa revisions only for visa procedures, stay revisions only for stay procedures (never mixed);
 *  - a revision written for a subcode (D-4-3) is shown for that subcode only, never as a parent-code (D-4) rule;
 *  - distinguish a pending clause comparison from the current PDF edition.
 * Used by status-guidance.js (search result page) and manual-reader.js (manual.html); checked by
 * scripts/check_manual_updates.mjs.
 */
(function (root) {
  'use strict';
  var STR = {
    ko: {
      title: '새 매뉴얼에서 바뀐 곳 (검토 전)', body: '변경 조항은 개별 검토 전입니다. PDF 판본의 승인과 별개로 해당 조항의 적용 범위는 원문에서 확인하세요.',
      bodyReader: '변경 조항은 개별 검토 전입니다. PDF 판본의 승인과 별개로 해당 조항의 적용 범위는 원문에서 확인하세요.',
      bodyAll: '변경 조항은 개별 검토 전입니다. PDF 판본의 승인과 별개로 해당 조항의 적용 범위는 원문에서 확인하세요.',
      manualVisa: '사증발급 안내매뉴얼', manualStay: '외국인체류 안내매뉴얼', edition: '{date}판', open: '원문에서 바뀐 곳 보기', lines: '바뀐 원문', tag: '검토 전'
    },
    en: {
      title: 'Changed in the newer manual (not reviewed yet)', body: 'Individual changes await review. Check the original text for scope even when the PDF edition is approved.',
      bodyReader: 'Individual changes await review. Check the original text for scope even when the PDF edition is approved.',
      bodyAll: 'Individual changes await review. Check the original text for scope even when the PDF edition is approved.',
      manualVisa: 'Visa Issuance Guide Manual', manualStay: 'Foreigner Stay/Residence Guide Manual', edition: '{date} edition', open: 'See the changed passage in the manual', lines: 'Changed source text', tag: 'Not reviewed'
    }
  };
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function t(lang, key, vars) { var s = (STR[lang] || STR.ko)[key]; return vars ? s.replace(/\{(\w+)\}/g, function (_, k) { return vars[k] == null ? '' : vars[k]; }) : s; }

  // domain: 'visa' | 'stay'; codes: candidate status codes (e.g. [model.status, model.target]); procedure: procedure id or null.
  function forStatus(data, domain, codes, procedure) {
    if (!data || !Array.isArray(data.revisions)) return [];
    var want = (codes || []).map(function (c) { return String(c || '').split('#')[0]; }).filter(Boolean);
    return data.revisions.filter(function (r) {
      if (r.role !== domain) return false;
      if (!r.codes.some(function (c) { return want.indexOf(c) >= 0; })) return false;
      return !r.procedures || !r.procedures.length || (procedure && r.procedures.indexOf(procedure) >= 0);
    });
  }
  function manualOf(data, r) { return data && data.editions && data.editions[r.role] || null; }
  function href(r, base) { return (base == null ? 'manual.html' : base) + '#' + r.reader_hash; }

  function noticeHtml(data, items, lang, opts) {
    if (!items || !items.length) return '';
    lang = lang === 'en' ? 'en' : 'ko'; opts = opts || {};
    var rows = items.map(function (r) {
      var ed = manualOf(data, r);
      var manual = t(lang, r.role === 'visa' ? 'manualVisa' : 'manualStay') + (ed ? ' · ' + t(lang, 'edition', { date: ed.source_date }) : '');
      if (ed && ed.current_pdf_date) manual += ' · ' + (lang === 'en' ? 'Current PDF ' : '현행 PDF ') + ed.current_pdf_date;
      var lines = (r.manual_lines || []).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('');
      return '<li class="mu-item"><p class="mu-item-title">' + esc(lang === 'en' ? (r.title_en || r.title_ko) : r.title_ko) + '</p>'
        + '<p class="mu-item-sum">' + esc(lang === 'en' ? (r.summary_en || r.summary_ko) : r.summary_ko) + '</p>'
        + '<details class="mu-lines"><summary>' + esc(t(lang, 'lines')) + '</summary><ul lang="ko">' + lines + '</ul></details>'
        + '<p class="mu-item-src">' + esc(manual) + ' · <a href="' + esc(href(r, opts.base)) + '">' + esc(t(lang, 'open')) + '</a></p></li>';
    }).join('');
    return '<aside class="mu-notice" role="note" aria-labelledby="muTitle' + esc(opts.idSuffix || '') + '"><p class="mu-title" id="muTitle' + esc(opts.idSuffix || '') + '"><span class="mu-tag">' + esc(t(lang, 'tag')) + '</span> ' + esc(t(lang, 'title')) + '</p>'
      + '<p class="mu-body">' + esc(t(lang, opts.variant === 'reader' ? 'bodyReader' : opts.variant === 'all' ? 'bodyAll' : 'body')) + '</p><ul class="mu-list">' + rows + '</ul></aside>';
  }

  var api = { forStatus: forStatus, noticeHtml: noticeHtml, href: href, STR: STR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VisableManualUpdates = api;
})(typeof window !== 'undefined' ? window : this);
