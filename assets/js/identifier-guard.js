/* Shared by the browser and the same-origin API. This is only a first pass:
 * names and places can still appear in free text. Never use a negative result
 * as authorization to forward a narrative or to log it. */
(function (root) {
  'use strict';
  function hasIdentifier(text) {
    const value = String(text || '').normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g, '');
    return /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(value)
      || /\d{6}\s*-?\s*[1-8]\d{6}|\d{2,4}[ .-]?\d{3,4}[ .-]?\d{4}|\d{9,}/.test(value)
      || /(?:^|[^a-z0-9])(?:[a-z]\d{3}[a-z]\d{4}|[a-z]{1,2}\d{7,9})(?![a-z0-9])/i.test(value);
  }
  if (typeof module === 'object' && module.exports) module.exports = hasIdentifier;
  else root.VisableHasIdentifier = hasIdentifier;
})(globalThis);
