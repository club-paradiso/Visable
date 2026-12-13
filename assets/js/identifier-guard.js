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
  if (typeof module === 'object' && module.exports) {
    module.exports = hasIdentifier;
    return;
  }
  // Search and chat share the same warning. Keep it next to the field rather
  // than echoing its value into a toast, URL or diagnostic message.
  const hints = {
    ko: '개인 식별번호, 전화번호, 이메일을 빼고 다시 시도해 주세요.',
    en: 'Remove ID numbers, phone numbers and email addresses, then try again.',
    'zh-CN': '请删除证件号码、电话号码和电子邮箱后重试。',
    'zh-TW': '請刪除證件號碼、電話號碼和電子郵箱後重試。',
    vi: 'Hãy xóa số giấy tờ, số điện thoại và email rồi thử lại.',
    id: 'Hapus nomor identitas, nomor telepon, dan alamat email, lalu coba lagi.',
    ja: '身分証番号、電話番号、メールアドレスを削除して、もう一度お試しください。',
    tl: 'Alisin ang mga numero ng ID, telepono at email address, at subukang muli.',
    ru: 'Удалите номера документов, телефоны и адреса электронной почты и повторите попытку.',
    fr: 'Retirez les numéros de pièce d’identité, de téléphone et les adresses e-mail, puis réessayez.',
    es: 'Elimina números de identificación, teléfonos y correos electrónicos y vuelve a intentarlo.',
    ar: 'احذف أرقام الهوية والهاتف وعناوين البريد الإلكتروني ثم أعد المحاولة.',
    de: 'Entfernen Sie Ausweisnummern, Telefonnummern und E-Mail-Adressen und versuchen Sie es erneut.',
    tr: 'Kimlik numaralarını, telefon ve e-posta bilgilerini silip tekrar deneyin.',
    uk: 'Видаліть номери документів, телефони й адреси електронної пошти та спробуйте ще раз.'
  };
  function blockPrivateEntry(input, value = input?.value, focus = true) {
    if (!hasIdentifier(value)) return false;
    if (!input) return true;
    const key = input.id + 'IdentifierWarning';
    if (!document.getElementById(key)) {
      const notice = document.createElement('p');
      notice.id = key;
      notice.dir = 'auto';
      notice.className = 'identifier-warning';
      notice.setAttribute('role', 'alert');
      notice.textContent = identifierHint();
      const described = input.getAttribute('aria-describedby');
      const invalid = input.getAttribute('aria-invalid');
      input.setAttribute('aria-describedby', [described, key].filter(Boolean).join(' '));
      input.setAttribute('aria-invalid', 'true');
      if (input.id === 'civicQuery') input.closest('form').append(notice);
      else (input.closest('.sbar') || input).after(notice);
      const clear = () => {
        notice.remove();
        if (described) input.setAttribute('aria-describedby', described);
        else input.removeAttribute('aria-describedby');
        if (invalid) input.setAttribute('aria-invalid', invalid);
        else input.removeAttribute('aria-invalid');
        input.removeEventListener('input', clear);
        input.removeEventListener('visable:clear-private-notice', clear);
      };
      input.addEventListener('input', clear);
      input.addEventListener('visable:clear-private-notice', clear);
    }
    if (focus) input.focus();
    return true;
  }
  function identifierHint() { return hints[document.documentElement.lang] || hints.en; }
  root.VisableIdentifierHint = identifierHint;
  root.VisableHasIdentifier = hasIdentifier;
  root.VisableBlockPrivateEntry = blockPrivateEntry;
})(globalThis);
