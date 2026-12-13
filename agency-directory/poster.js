/* Render locally. The destination is never fetched, stored or put in page history. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const production = 'https://visable-mu.vercel.app/agency-directory/index.html?mode=field';
  const { VisableI18n: i18n } = window;
  const editable = !!$('url');
  const controls = [$('png'), $('svg'), $('print')];
  const custom = new Set();
  const quiet = 4; // QR modules, not CSS pixels
  let labels,
    current,
    preset = editable ? 'local' : 'site';
  const linkFor = (kind, lang) => {
    const target =
      kind === 'local' && /^https?:$/.test(location.protocol)
        ? new URL('./index.html?mode=field', location.href)
        : new URL(production);
    if (lang !== 'ko') target.searchParams.set('lang', lang);
    return target.href;
  };

  function destination(input) {
    // String-to-bytes in the bundled QR library uses one byte per code unit.
    // A canonical URL encodes Unicode domains/paths without truncating them.
    const raw = input.trim();
    if (!/^https?:\/\/[^\s/]/i.test(raw) || /[\x00-\x1f\x7f\\]/.test(raw)) return null;
    try {
      const url = new URL(raw);
      if (!url.hostname || url.username || url.password) return null;
      for (const key of url.searchParams.keys()) {
        if (
          /^(?:token|password|pass|access_token|authorization|auth|signature|session|api[_-]?key|key|credential|secret|refresh_token)$/i.test(
            key,
          )
        )
          return null;
      }
      if (!window.VisableHasIdentifier || window.VisableHasIdentifier(decodeURIComponent(url.href)))
        return null;
      return url;
    } catch {
      return null;
    }
  }

  function showError(message = '') {
    $('err').textContent = message;
    $('err').hidden = !message;
  }

  function invalid(message) {
    current = null;
    $('poster').hidden = true;
    $('qrbox').replaceChildren();
    $('pUrl').textContent = '';
    $('destination').textContent = '';
    if (editable) $('url').setAttribute('aria-invalid', 'true');
    for (const control of controls) control.disabled = true;
    showError(message);
  }

  function svg(qr, cellSize, scalable) {
    return qr.createSvgTag({ cellSize, margin: quiet * cellSize, scalable });
  }

  function render() {
    const url = destination(editable ? $('url').value : linkFor('site', i18n.getLocale()));
    if (!url) return invalid(labels.invalid);
    $('pHeadline').textContent = editable ? $('headline').value.trim() : labels.fieldName;
    $('pSub').textContent = editable ? $('subline').value.trim() : labels.subtitle;
    if (!current || current.href !== url.href) {
      try {
        const qr = window.qrcode(0, 'M');
        qr.addData(url.href);
        qr.make();
        // Only geometry and static SVG attributes are produced by the local encoder.
        const graphic = new DOMParser().parseFromString(svg(qr, 6, true), 'image/svg+xml').documentElement;
        if (graphic.localName !== 'svg') throw new Error();
        $('qrbox').replaceChildren(document.importNode(graphic, true));
        current = { qr, href: url.href };
      } catch {
        return invalid(labels.fail);
      }
    }
    if (editable) {
      $('url').removeAttribute('aria-invalid');
      $('destination').textContent = (preset ? labels[preset] : labels.changed) + ' · ' + url.host;
    } else $('who').textContent = url.href;
    $('pUrl').textContent = url.href;
    $('poster').hidden = false;
    showError();
    for (const control of controls) control.disabled = false;
  }

  function download(blob, format) {
    try {
      if (!blob) throw new Error();
      const href = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = href;
      link.download =
        (i18n.getLocale() === 'ko' ? '행정사_사무소_찾기_QR' : 'Visable-agencies-QR') + '.' + format;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(href), 30000);
    } catch {
      showError(labels.fail);
    }
  }

  function png() {
    if (!current) return;
    const snapshot = current;
    try {
      const { qr } = snapshot;
      const count = qr.getModuleCount();
      const scale = Math.min(24, Math.floor(2048 / (count + quiet * 2)));
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = (count + quiet * 2) * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#000';
      for (let r = 0; r < count; r++)
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
        }
      canvas.toBlob((blob) => {
        if (current === snapshot) download(blob, 'png');
      }, 'image/png');
    } catch {
      showError(labels.fail);
    }
  }

  function translate() {
    const lang = i18n.getLocale();
    labels = window.posterLabels(lang);
    $('locale').value = lang;
    $('locale').setAttribute('aria-label', labels.language);
    for (const el of document.querySelectorAll('[data-message]')) el.textContent = labels[el.dataset.message];
    document.title = labels.poster + ' · ' + labels.fieldName;
    $('back').search = lang === 'ko' ? '' : '?lang=' + lang;
    if (editable) {
      if (!custom.has('headline'))
        $('headline').value = lang === 'ko' ? '행정사 사무소, 여기서 찾으세요' : labels.fieldName;
      if (!custom.has('subline')) $('subline').value = labels.subtitle;
      if (preset) $('url').value = linkFor(preset, lang);
    } else $('edit').search = $('back').search;
    for (const format of ['png', 'svg'])
      $(format).textContent = labels.download + ' (' + format.toUpperCase() + ')';
    render();
  }

  if (editable) {
    for (const id of ['url', 'headline', 'subline']) {
      $(id).addEventListener('input', () => {
        if (id === 'url') preset = '';
        else custom.add(id);
        render();
      });
    }
    for (const button of $('presets').querySelectorAll('button')) {
      button.onclick = () => {
        preset = button.dataset.message;
        $('url').value = linkFor(preset, i18n.getLocale());
        render();
      };
    }
  }
  $('print').onclick = () => {
    if (current) window.print();
  };
  $('png').onclick = png;
  $('svg').onclick = () => {
    if (current) download(new Blob([svg(current.qr, 8, false)], { type: 'image/svg+xml' }), 'svg');
  };
  try {
    const mode = localStorage.getItem('paradiso:brightness');
    if (mode === 'dark' || (mode !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches))
      document.documentElement.dataset.theme = 'dark';
  } catch {
    /* A blocked storage area doesn't prevent printing. */
  }
  if (!i18n || !window.posterLabels || !window.VisableHasIdentifier || !window.qrcode) {
    invalid(
      '인쇄 도구를 불러오지 못했습니다. 페이지를 다시 열어 주세요. Reopen this page to load the print tools.',
    );
    return;
  }
  for (const locale of i18n.getAvailableLocales()) $('locale').add(new Option(locale.name, locale.code));
  $('locale').onchange = async () => {
    await i18n.setLocale($('locale').value);
    if (location.protocol !== 'file:')
      history.replaceState(null, '', location.pathname + '?lang=' + i18n.getLocale());
    translate();
  };
  translate();
})();
