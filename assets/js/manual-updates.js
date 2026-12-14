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
 *  - the notice always says the new edition is not reviewed and the guidance still follows the earlier edition.
 * Used by status-guidance.js (search result page) and manual-reader.js (manual.html); checked by
 * scripts/check_manual_updates.mjs.
 */
(function (root) {
  'use strict';
  var STR = {
    ko: {
      title: '새 매뉴얼에서 바뀐 곳 (검토 전)', body: '법무부 매뉴얼이 새로 올라와 이 자격과 관련된 부분이 바뀐 것으로 보여요. 아직 사람이 검토하지 않았고, 이 화면의 안내는 이전 판을 따릅니다. 신청 전에 새 원문을 확인하세요.',
      bodyReader: '이 자격에서 새 매뉴얼로 바뀐 곳이에요. 아래 원문에는 이미 반영돼 있어요. 사람이 검토하기 전이라 Visable의 자격별 안내와 AI 답변은 아직 이전 판을 따릅니다.',
      bodyAll: '새로 올라온 법무부 매뉴얼에서 바뀐 곳이에요. 사람이 검토하기 전이라 Visable의 자격별 안내와 AI 답변은 아직 이전 판을 따릅니다. 신청 전에 새 원문을 확인하세요.',
      manualVisa: '사증발급 안내매뉴얼', manualStay: '외국인체류 안내매뉴얼', edition: '{date}판', open: '원문에서 바뀐 곳 보기', lines: '바뀐 원문', tag: '검토 전'
    },
    en: {
      title: 'Changed in the newer manual (not reviewed yet)', body: 'The Ministry of Justice posted a newer manual and part of it related to this status appears to have changed. It has not been reviewed yet, and the guidance on this page still follows the earlier edition. Check the new source before you apply.',
      bodyReader: 'These are the passages that changed for this status in the newer manual. The source text below already includes them. They have not been reviewed yet, so Visable\'s status guidance and AI answers still follow the earlier edition.',
      bodyAll: 'These are the passages that changed in the newly posted Ministry of Justice manuals. They have not been reviewed yet, so Visable\'s status guidance and AI answers still follow the earlier edition. Check the new source before you apply.',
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
  // The two editions can roll over separately. Do not attach a stale or
  // malformed revision to a newer chapter, or treat a failed read as no changes.
  // Source-line and HWP digest verification runs in check_manual_updates.mjs.
  function validPending(data, sources) {
    function hasText(s) { return typeof s === 'string' && !!s.trim(); }
    function strings(a) { return Array.isArray(a) && a.every(hasText); }
    if (!data || data.schema_version !== 1 || data.state !== 'pending_review' ||
        !data.editions || !Array.isArray(data.revisions)) return false;
    var editions = {visa:'v', stay:'s'};
    if (!Object.keys(editions).every(function (role) {
      var edition = data.editions[role];
      var book = sources && sources[editions[role]];
      return edition && edition.status === 'pending_review' && /^\d{4}-\d{2}-\d{2}$/.test(edition.source_date) &&
        (!sources || (book && book.date === edition.source_date && book.markdown === edition.reader_markdown));
    })) return false;
    return data.revisions.every(function (r) {
      if (!r || r.state !== 'pending_review' || !Object.prototype.hasOwnProperty.call(editions, r.role)) return false;
      var hash = /^c-[\w-]+\.([vs])(?:\.[\w-]+)?$/.exec(r.reader_hash);
      return !!hash && hash[1] === editions[r.role] &&
        strings(r.codes) && r.codes.length > 0 && (!r.procedures || strings(r.procedures)) &&
        hasText(r.title_ko) && hasText(r.summary_ko) && strings(r.manual_lines) && r.manual_lines.length > 0;
    });
  }
  function manualOf(data, r) { return data && data.editions && data.editions[r.role] || null; }
  function href(r, base) { return (base == null ? 'manual.html' : base) + '#' + r.reader_hash; }

  var overview = {
    "ko": "검토 전|매뉴얼 변경 사항|Visable의 자격별 안내와 AI 답변은 아직 이전 판을 따릅니다. 신청 전에 새 원문을 확인하세요.|아래 원문에는 변경 사항이 반영돼 있습니다.|사증발급 안내매뉴얼|외국인체류 안내매뉴얼|변경된 부분 보기|바뀐 원문",
    "en": "Not reviewed|Manual changes|Visable’s guidance and AI answers still use the previous edition. Check the new original before applying.|The source text below includes these changes.|Visa issuance manual|Stay manual|Open the affected section|Changed source text",
    "zh-CN": "尚未审核|手册变更|Visable 的资格指南和 AI 回答仍依据上一版。申请前请核对新版原文。|下方原文已包含这些变更。|签证签发手册|外国人停留指南|查看相关章节|变更的原文",
    "zh-TW": "尚未審核|手冊變更|Visable 的資格指南和 AI 回答仍依據上一版。申請前請核對新版原文。|下方原文已包含這些變更。|簽證核發手冊|外國人停留指南|查看相關章節|變更的原文",
    "ja": "未確認|マニュアルの変更点|Visableの資格案内とAIの回答は前の版に基づいています。申請前に新版の原文を確認してください。|以下の原文には変更が反映されています。|ビザ発給マニュアル|外国人滞在マニュアル|該当箇所を見る|変更された原文",
    "vi": "Chưa rà soát|Thay đổi trong sổ tay|Hướng dẫn và câu trả lời AI của Visable vẫn dựa trên bản trước. Hãy xem bản gốc mới trước khi nộp đơn.|Văn bản gốc dưới đây đã cập nhật các thay đổi này.|Sổ tay cấp thị thực|Sổ tay lưu trú|Mở phần liên quan|Bản gốc đã thay đổi",
    "id": "Belum ditinjau|Perubahan panduan|Panduan dan jawaban AI Visable masih memakai edisi sebelumnya. Periksa dokumen asli terbaru sebelum mengajukan.|Teks asli di bawah sudah memuat perubahan ini.|Panduan penerbitan visa|Panduan izin tinggal|Buka bagian terkait|Teks asli yang berubah",
    "tl": "Hindi pa nasusuri|Mga pagbabago sa manwal|Batay pa sa nakaraang edisyon ang gabay at mga sagot ng AI ng Visable. Suriin ang bagong orihinal bago mag-apply.|Kasama na ang mga pagbabagong ito sa orihinal na teksto sa ibaba.|Manwal sa pagbibigay ng visa|Manwal sa pananatili|Buksan ang kaugnay na bahagi|Binagong orihinal na teksto",
    "ru": "Не проверено|Изменения в справочнике|Инструкции Visable и ответы ИИ основаны на предыдущем издании. Перед подачей заявления проверьте новый оригинал.|Приведённый ниже оригинал уже содержит эти изменения.|Руководство по выдаче виз|Справочник о пребывании|Открыть раздел|Изменённый текст",
    "uk": "Ще не перевірено|Зміни в довіднику|Поради Visable та відповіді ШІ спираються на попереднє видання. Перед поданням заяви перевірте новий оригінал.|Наведений нижче оригінал уже містить ці зміни.|Довідник про видачу віз|Довідник про перебування|Відкрити розділ|Змінений текст",
    "fr": "Non vérifié|Modifications des manuels|Les guides de Visable et les réponses de l’IA suivent encore l’édition précédente. Consultez le nouvel original avant votre demande.|Le texte original ci-dessous inclut ces modifications.|Manuel de délivrance des visas|Manuel de séjour|Voir la rubrique concernée|Texte original modifié",
    "es": "Sin revisar|Cambios en los manuales|Las guías de Visable y las respuestas de la IA aún se basan en la edición anterior. Consulta el nuevo original antes de presentar la solicitud.|El texto original de abajo ya incluye estos cambios.|Manual de expedición de visados|Manual de estancia|Abrir la sección afectada|Texto original modificado",
    "de": "Noch ungeprüft|Änderungen im Handbuch|Visables Hinweise und KI-Antworten beruhen noch auf der vorigen Ausgabe. Prüfen Sie vor dem Antrag das neue Original.|Der folgende Originaltext enthält diese Änderungen bereits.|Handbuch zur Visumerteilung|Aufenthaltshandbuch|Betroffenen Abschnitt öffnen|Geänderter Originaltext",
    "tr": "Henüz incelenmedi|Kılavuz değişiklikleri|Visable kılavuzları ve yapay zekâ yanıtları hâlâ önceki baskıya dayanıyor. Başvurmadan önce yeni metnin aslını kontrol edin.|Aşağıdaki özgün metin bu değişiklikleri içerir.|Vize düzenleme kılavuzu|İkamet kılavuzu|İlgili bölümü aç|Değişen özgün metin",
    "ar": "لم تُراجع بعد|التغييرات في الأدلة|لا تزال إرشادات Visable وإجابات الذكاء الاصطناعي تعتمد على الطبعة السابقة. راجع النص الأصلي الجديد قبل التقديم.|يشمل النص الأصلي أدناه هذه التغييرات.|دليل إصدار التأشيرات|دليل الإقامة|افتح القسم المعني|النص الأصلي المعدل",
  };
  Object.keys(overview).forEach(function(lang) {
    var row=overview[lang].split('|');
    overview[lang]={tag:row[0],title:row[1],body:row[2]};
    if(STR[lang])return;
    STR[lang]={
      tag:row[0], title:row[1], body:row[2], bodyAll:row[2], bodyReader:row[3]+' '+row[2],
      manualVisa:row[4], manualStay:row[5], edition:'{date}', open:row[6], lines:row[7]
    };
  });
  function noticeHtml(data, items, lang, opts) {
    if (!items || !items.length) return '';
    lang = Object.prototype.hasOwnProperty.call(STR,lang) ? lang : 'ko';
    opts = opts || {};
    var base = opts.base == null && lang !== 'ko' ? 'manual.html?lang='+encodeURIComponent(lang) : opts.base;
    var titleId = 'muTitle'+esc(opts.idSuffix || '');
    var brief = overview[lang];
    var rows = items.map(function (r) {
      var ed = manualOf(data, r);
      var manual = t(lang, r.role === 'visa' ? 'manualVisa' : 'manualStay') + (ed ? ' · ' + t(lang, 'edition', { date: ed.source_date }) : '');
      var lines = (r.manual_lines || []).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('');
      // Only the Korean original and the supplied English editorial summaries
      // are available. Keep their actual language distinct from the controls.
      var heading = lang === 'en' && r.title_en;
      var summary = lang === 'en' && r.summary_en;
      return '<li class="mu-item"><p class="mu-item-title" lang="' + (heading?'en':'ko') + '" dir="ltr">' + esc(heading || r.title_ko) + '</p>'
        + '<p class="mu-item-sum" lang="' + (summary?'en':'ko') + '" dir="ltr">' + esc(summary || r.summary_ko) + '</p>'
        + '<details class="mu-lines"><summary>' + esc(t(lang, 'lines')) + '</summary><ul lang="ko" dir="ltr">' + lines + '</ul></details>'
        + '<p class="mu-item-src">' + esc(manual) + ' · <a href="' + esc(href(r, base)) + '">' + esc(t(lang, 'open')) + '</a></p></li>';
    }).join('');
    var list = '<ul class="mu-list">' + rows + '</ul>';
    // Only the unfiltered manual index folds the complete revision register.
    // Scope-specific changes stay visible next to the corresponding chapter.
    if(opts.variant==='all'){
      return '<aside class="mu-notice mu-overview" role="note" aria-labelledby="' + titleId + '">'
        + '<p class="mu-body"><strong id="' + titleId + '">' + esc(brief.tag) + '</strong> ' + esc(brief.body) + '</p>'
        + '<details class="mu-register"><summary>' + esc(brief.title) + ' · <bdi>' + items.length + '</bdi></summary>'
        + list + '</details></aside>';
    }
    return '<aside class="mu-notice" role="note" aria-labelledby="' + titleId + '">'
      + '<p class="mu-title" id="' + titleId + '"><strong class="mu-tag">' + esc(brief.tag) + '</strong> ' + esc(brief.title) + '</p>'
      + '<p class="mu-body">' + esc(t(lang, opts.variant === 'reader' ? 'bodyReader' : 'body')) + '</p>' + list + '</aside>';
  }

  var api = { validPending: validPending, forStatus: forStatus, noticeHtml: noticeHtml, href: href, STR: STR };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.VisableManualUpdates = api;
})(typeof window !== 'undefined' ? window : this);
