/* One policy for the typed query, reviewed photo text, and JUSO proxy.
 * The normalized copy below is for detection only. Never replace a user's
 * query with a guessed base address, or treat this as free-text redaction. */
(function (root, create) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = create(require('./identifier-guard'));
  } else {
    root.VisableAddressIssue = create(root.VisableHasIdentifier);
  }
})(globalThis, function (hasIdentifier) {
  'use strict';
  const invalid = /[\p{Cc}\p{Cf}<>%=[\]{};]/u;
  const idOrPhone = /(?:\d{6}\s*-?\s*\d{7}|01[016789][.\s-]?\d{3,4}[.\s-]?\d{4})/;
  // A locality like 상계8동, or a shop like 2호점, is not a unit number.
  const room =
    /(?:\d{1,5}\s*동\s*\d{1,5}\s*호|(?:^|[\s,(/-])(?:제\s*)?\d{1,5}\s*(?:호실?|동)(?=$|[\s,()./;-]))/;
  const unit =
    /(?:#\s*[a-z]?\s*\d+|\b(?:unit|apt\.?|apartment|suite|room)\s*[:.]?\s*(?:no\.?\s*)?#?\s*[a-z]?\s*\d+)/i;
  // A second number pair after a street and building number can itself
  // encode a block and apartment. Keep normal hyphenated building numbers.
  const buildingPair = /(?:대로|로|길)\s*\d+(?:-\d+)?[\s,]+\d{1,5}\s*-\s*\d{1,5}(?=$|[\s,().])/;

  function digit(value) {
    const n = value.charCodeAt(0);
    for (const zero of [0x660, 0x6f0, 0x966]) if (n >= zero && n < zero + 10) return String(n - zero);
    return value;
  }
  return function issue(keyword) {
    if (typeof hasIdentifier !== 'function') return 'unavailable';
    if (typeof keyword !== 'string' || keyword.length > 80) return 'queryRejected';
    if (keyword.trim().length < 2) return 'enter';
    const text = keyword
      .normalize('NFKC')
      .replace(/\p{Cf}/gu, '')
      .replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f]/g, digit)
      .replace(/[\u2010-\u2015\u2212]/g, '-');
    if (
      text.includes('@') ||
      idOrPhone.test(text) ||
      hasIdentifier(text) ||
      /\d{9,}/.test(text.replace(/[\s().-]/g, ''))
    )
      return 'sensitive';
    if (room.test(text) || unit.test(text) || buildingPair.test(text)) return 'unitOnly';
    if (invalid.test(keyword) || invalid.test(text) || !/[^\d\s\-.,]/u.test(text)) return 'queryRejected';
    return '';
  };
});
