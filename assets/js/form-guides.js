// Interface translations for the form helper. The only keys are complete
// guide strings from form_definitions, never answers, coordinates or filenames.
(function (root) {
  'use strict';
  const locales = new Set('zh-CN zh-TW vi id ja tl ru fr es ar de tr uk'.split(' '));
  // Reuse the exact document articles. F08 has its own title because the
  // address-change article also covers supporting documents.
  const documents = new Map(
    Object.entries({
      '통합신청서(신고서)': 'doc_app_form',
      '재외동포(F-4) 통합신청서 · 국내거소신고서': 'doc_form_f04',
      '거주·숙소제공확인서': 'doc_form_f06',
      신원보증서: 'doc_guarantee',
      '모바일외국인등록증 신규 발급·재발급 신청서': 'doc_form_f09',
      '사실증명 발급·열람 신청서': 'doc_form_f10',
      '자동출입국심사 등록신청서': 'doc_form_f11',
      '재입국허가기간 연장허가 신청서': 'doc_form_f12',
      '방문취업동포 취업개시 등 신고서': 'doc_form_f13',
      '고용·연수외국인 변동사유 발생 신고서 (고용주용)': 'doc_form_f14',
      '회화지도(E-2) 자격 사증신청자 건강확인서': 'doc_form_f15',
    }),
  );
  const guides = new Map();
  const requests = new Map();
  function text(value) {
    return typeof value === 'string' &&
      value.length <= 700 &&
      value.trim() &&
      !/[<>\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value)
      ? value
      : '';
  }
  function label(entry, lang) {
    const guide = guides.get(lang);
    const source = entry?.ko;
    if (!guide || typeof source !== 'string') return '';
    if (documents.has(source)) return text(guide.titles?.[documents.get(source)]);
    return Object.hasOwn(guide.labels, source) ? text(guide.labels[source]) : '';
  }

  async function read(lang, signal) {
    const response = await fetch('data/i18n/form-guides/' + lang + '.json', {
      mode: 'same-origin',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal,
    });
    if (!response.ok) return null;
    const data = await response.json();
    if (
      data?.version !== 1 ||
      data.language !== lang ||
      !data.labels ||
      typeof data.labels !== 'object' ||
      Array.isArray(data.labels)
    )
      return null;
    return data.labels;
  }
  async function load(lang) {
    // Stay usable when one static resource is unavailable. A late reply must
    // never rebuild the active step or change labels under a user's fingers.
    const controller = root.AbortController && new root.AbortController();
    let stop;
    const deadline = new Promise((resolve) => {
      stop = setTimeout(() => {
        resolve(null);
        controller?.abort();
      }, 4500);
    });
    try {
      const [labels, titles] = await Promise.all([
        Promise.race([read(lang, controller?.signal).catch(() => null), deadline]),
        Promise.race([
          Promise.resolve()
            .then(() => root.VisableDocuments?.labels(lang))
            .catch(() => null),
          deadline,
        ]),
      ]);
      if (labels) guides.set(lang, { labels, titles });
    } finally {
      clearTimeout(stop);
    }
  }
  function aliases(pack, lang) {
    const names = {};
    for (const key of ['F08', 'F01', 'F06', 'F07', 'F04']) {
      const title = text(pack?.['find' + key]);
      if (title) names[key] = lang === 'zh-TW' && root.ParadisoZhT ? root.ParadisoZhT.convert(title) : title;
    }
    return names;
  }
  function prepare(lang) {
    if (!locales.has(lang) || guides.get(lang)?.titles) return;
    if (!requests.has(lang))
      requests.set(
        lang,
        load(lang).finally(() => requests.delete(lang)),
      );
    return requests.get(lang);
  }

  root.VisableFormGuides = Object.freeze({ prepare, label, aliases });
})(window);
