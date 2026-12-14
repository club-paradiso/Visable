(() => {
  'use strict';
  /* Visable Address Helper — ported from club-paradiso/jusoyuno app.js when
   JUSOYUNO was folded into Visable as a tool. Changes vs the original:
   - official search calls /api/address/search (Visable api/<domain>/<action> layout)
   - the optional Azure handwriting block is NOT ported (separate, paid, consent-gated)
   - default UI language is Korean (Visable convention), ?lang= wins when supported */
  const $ = (id) => document.getElementById(id);
  const lexicon = window.VisableAddressCopy;
  const preferences = (key) => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const save = (key, value) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* Private tab. */
    }
  };
  const requested = new URLSearchParams(location.search).get('lang');
  const initial = [requested, preferences('paradiso:language'), 'ko'].find(lexicon.supports);
  const shared = (code) => (code === 'zh' ? 'zh-CN' : code === 'hi' ? 'en' : code);
  let lang = lexicon.present(initial) ? initial : 'en',
    languageVersion = 0;
  let selected = null,
    photoURL = null,
    drag = null;
  const t = (key) => lexicon.present(lang)[key];
  const messages = new Map();
  function status(id, key, kind = '', suffix = '') {
    const node = $(id);
    if (key) messages.set(id, { key, kind, suffix });
    else messages.delete(id);
    if (
      id === 'searchStatus' &&
      ['unavailable', 'authProblem', 'timeout', 'providerError', 'network', 'rateLimited'].includes(key)
    )
      $('manualHelp').hidden = false;
    node.hidden = !key;
    node.textContent = key ? t(key) + suffix : '';
    node.className = 'status' + (kind ? ' ' + kind : '');
  }
  function syncTheme() {
    const dark = document.body.dataset.theme === 'dark';
    $('brightness').setAttribute('aria-pressed', String(dark));
    document.querySelector('meta[name=theme-color]').content = dark ? '#0E1116' : '#F3F2EE';
  }
  const colorScheme = window.matchMedia('(prefers-color-scheme: dark)');
  function refreshBrightness() {
    const choice = preferences('paradiso:brightness');
    if (!choice) return;
    document.body.dataset.theme =
      choice === 'dark' || (choice === 'system' && colorScheme.matches) ? 'dark' : 'light';
    syncTheme();
  }
  colorScheme.addEventListener?.('change', refreshBrightness);
  window.addEventListener('pageshow', refreshBrightness);
  window.addEventListener('storage', (e) => {
    if (e.key === 'paradiso:brightness') refreshBrightness();
  });
  $('brightness').addEventListener('click', () => {
    const next = document.body.dataset.theme === 'dark' ? 'light' : 'dark';
    document.body.dataset.theme = next;
    save('paradiso:brightness', next);
    syncTheme();
  });
  function updateAction() {
    $('clearData').hidden = !(
      $('keyword').value ||
      $('unit').value ||
      photoURL ||
      pendingPhoto ||
      scanResults.length
    );
  }
  function translate() {
    const language = $('language');
    language.value = lang === 'zh-CN' ? 'zh' : lang;
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('sectionTitle') + ' · Visable';
    language.setAttribute('aria-label', t('language'));
    $('brightness').setAttribute('aria-label', t('brightness'));
    $('clearData').setAttribute('aria-label', t('clear'));
    $('clearData').title = t('clear');
    $('previewImage').alt = t('photoAlt');
    $('ocrCandidates').setAttribute('aria-label', t('ocrCandidatesTitle'));
    keys.textContent = t('keys');
    crop.setAttribute('aria-label', t('cropTitle'));
    document.querySelectorAll('[data-i18n]').forEach((n) => (n.textContent = t(n.dataset.i18n)));
    for (const [id, { key, kind, suffix }] of messages) status(id, key, kind, suffix);
    document.querySelectorAll('a[data-page]').forEach((link) => {
      const path = link.dataset.page;
      const [base, hash] = path.split('#');
      // Only the public task and language. No address, photograph or unit.
      const locale = lang === 'ko' ? '' : (base.includes('?') ? '&' : '?') + 'lang=' + shared(lang);
      link.setAttribute('href', base + locale + (hash ? '#' + hash : ''));
    });
    if (scanResults.length) showOcrCandidates(scanResults);
    if (selected) writeAddress(selected);
    updateAction();
  }
  function changeLanguage(code, explicit) {
    if (!lexicon.supports(code)) return;
    const request = ++languageVersion;
    const language = $('language'),
      note = $('languageNote');
    note.hidden = true;
    note.replaceChildren();
    const finish = (labels) => {
      if (request !== languageVersion) return;
      language.removeAttribute('aria-busy');
      if (!labels) {
        const [message, again] = lexicon.fallback(code);
        note.lang = code;
        note.dir = 'auto';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = again;
        retry.onclick = () => {
          language.focus();
          changeLanguage(code, explicit);
        };
        note.append(message, ' ', retry);
        note.hidden = false;
        language.value = lang === 'zh-CN' ? 'zh' : lang;
        return;
      }
      lang = code;
      if (explicit) {
        if (lang !== 'hi') save('paradiso:language', shared(lang));
        const url = new URL(location.href);
        url.searchParams.set('lang', lang);
        try {
          history.replaceState(history.state, '', url);
        } catch {}
      }
      translate();
    };
    if (lexicon.present(code)) finish(lexicon.present(code));
    else {
      language.value = code;
      language.setAttribute('aria-busy', 'true');
      lexicon.load(code).then(finish);
    }
  }
  $('language').addEventListener('change', (e) => changeLanguage(e.target.value, true));

  let scanResults = [],
    ocrGeneration = 0,
    scanController = null;
  let lookupVersion = 0,
    pendingLookup = null;
  function invalidateLookup() {
    lookupVersion++;
    $('keyword').removeAttribute('aria-invalid');
    pendingLookup?.abort();
    pendingLookup = null;
    $('search').disabled = false;
    $('search').removeAttribute('aria-busy');
    clear();
    status('searchStatus', '');
  }
  $('keyword').addEventListener('input', () => {
    // A manual correction wins over both an outstanding scan and an HTTP response.
    cancelReading();
    invalidateLookup();
    updateAction();
  });
  let pendingPhoto = null;
  function resetPhoto() {
    pendingPhoto?.abort();
    pendingPhoto = null;
    invalidateLookup();
    cancelReading();
    if (photoURL) {
      URL.revokeObjectURL(photoURL);
      photoURL = null;
    }
    drag = null;
    $('previewArea').hidden = true;
    $('photo').value = '';
    $('galleryPhoto').value = '';
    $('previewImage').removeAttribute('src');
    $('ocrCandidates').replaceChildren();
    $('ocrCandidates').hidden = true;
    if (scanResults.some((item) => item.text === $('keyword').value)) $('keyword').value = '';
    scanResults = [];
    status('ocrStatus', '');
    $('removePhoto').hidden = true;
    $('previewArea').removeAttribute('aria-busy');
    updateAction();
  }
  async function installPhoto(file) {
    if (!file) return;
    resetPhoto();
    const job = new AbortController();
    pendingPhoto = job;
    updateAction();
    const { signal } = job;
    const image = $('previewImage');
    let failed = 'imageError';
    const reveal = async (source) => {
      signal.throwIfAborted();
      if (photoURL) URL.revokeObjectURL(photoURL);
      photoURL = URL.createObjectURL(source);
      if (typeof image.decode === 'function') {
        image.src = photoURL;
        await image.decode();
      } else {
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = reject;
          image.src = photoURL;
        });
      }
      signal.throwIfAborted();
      if (!image.naturalWidth || !image.naturalHeight) throw Error();
    };
    try {
      const { inspectScan } = await import('./form-scan-image.mjs');
      signal.throwIfAborted();
      const type = await inspectScan(file, 'address');
      signal.throwIfAborted();
      failed = 'ocrImageDecodeError';
      // Let mobile Safari decode HEIC natively. When that fails, use the local
      // HEVC decoder already shipped for the form assistant, with its own bounds.
      try {
        await reveal(file);
      } catch (e) {
        if (type !== 'image/heic' || signal.aborted) throw e;
        const { decodeHeic } = await import('./form-heic.mjs');
        const canvas = await decodeHeic(file, signal);
        try {
          const png = await new Promise((resolve, reject) =>
            canvas.toBlob((blob) => (blob ? resolve(blob) : reject(Error()))),
          );
          await reveal(png);
        } finally {
          canvas.width = canvas.height = 0;
        }
      }
      if (signal.aborted) return;
      $('removePhoto').hidden = false;
      $('previewArea').hidden = false;
      const selection = $('crop');
      selection.style.cssText = 'left:6%;top:22%;width:88%;height:50%';
      refreshCrop();
      status('ocrStatus', 'ocrNewImage');
    } catch (_) {
      if (!signal.aborted) {
        resetPhoto();
        status('ocrStatus', failed, 'error');
      }
    } finally {
      if (pendingPhoto === job) pendingPhoto = null;
      updateAction();
    }
  }
  $('photo').addEventListener('change', (e) => {
    void installPhoto(e.target.files[0]);
  });
  // Desktop: drop an image onto the upload area. Same checks as the file picker
  // (installPhoto validates type and size); only a single dropped file is accepted.
  (function () {
    const zone = document.querySelector('label.upload');
    if (!zone) return;
    const over = (on) => zone.classList.toggle('is-drag', on);
    ['dragenter', 'dragover'].forEach((ev) =>
      zone.addEventListener(ev, (e) => {
        if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          over(true);
        }
      }),
    );
    ['dragleave', 'dragend'].forEach((ev) => zone.addEventListener(ev, () => over(false)));
    zone.addEventListener('drop', (e) => {
      over(false);
      const files = e.dataTransfer && e.dataTransfer.files;
      if (!files || !files.length) return;
      e.preventDefault();
      if (files.length === 1) void installPhoto(files[0]);
      else status('ocrStatus', 'imageError', 'error');
    });
  })();
  $('galleryPhoto').addEventListener('change', (e) => {
    void installPhoto(e.target.files[0]);
  });
  $('removePhoto').addEventListener('click', resetPhoto);
  const crop = $('crop'),
    frame = $('imageFrame');
  crop.tabIndex = 0;
  crop.setAttribute('role', 'group');
  crop.setAttribute('aria-describedby', 'cropKeys');
  const keys = document.createElement('p');
  keys.id = 'cropKeys';
  keys.className = 'fine';
  frame.after(keys);
  // Native range controls give a non-drag alternative to repositioning or
  // resizing the photo selection. The image always has physical left/top axes.
  const sliders = Array.from(document.querySelectorAll('#cropTools input'));
  function refreshCrop() {
    const opposite = { left: 'width', width: 'left', top: 'height', height: 'top' };
    for (const bar of sliders) {
      const key = bar.dataset.prop;
      const value = parseFloat(crop.style[key]);
      const max = 100 - parseFloat(crop.style[opposite[key]]);
      if (!Number.isFinite(value) || !Number.isFinite(max)) continue;
      bar.max = String(Math.floor(max + 0.01));
      bar.value = String(Math.round(value));
      bar.setAttribute('aria-valuetext', bar.value + '%');
    }
  }
  function newRegion() {
    if (scanController) cancelReading();
    if (!scanResults.length) return;
    if (scanResults.some((item) => item.text === $('keyword').value)) {
      $('keyword').value = '';
      invalidateLookup();
    }
    showOcrCandidates([]);
    status('ocrStatus', 'ocrNewImage');
  }
  for (const bar of sliders)
    bar.addEventListener('input', () => {
      newRegion();
      crop.style[bar.dataset.prop] = bar.value + '%';
      refreshCrop();
    });

  crop.addEventListener('keydown', (e) => {
    const delta = { ArrowUp: [0, -2], ArrowDown: [0, 2], ArrowLeft: [-2, 0], ArrowRight: [2, 0] }[e.key];
    if (!delta || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    newRegion();
    const [dx, dy] = delta;
    const [x, y, w, h] = ['left', 'top', 'width', 'height'].map((k) => parseFloat(crop.style[k]));
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    if (e.shiftKey) {
      crop.style.width = clamp(w + dx, 12, 100 - x) + '%';
      crop.style.height = clamp(h + dy, 10, 100 - y) + '%';
    } else {
      crop.style.left = clamp(x + dx, 0, 100 - w) + '%';
      crop.style.top = clamp(y + dy, 0, 100 - h) + '%';
    }
    refreshCrop();
  });
  crop.addEventListener('pointerdown', (e) => {
    const r = frame.getBoundingClientRect(),
      c = crop.getBoundingClientRect();
    drag = {
      pointer: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: ((c.left - r.left) / r.width) * 100,
      top: ((c.top - r.top) / r.height) * 100,
      w: (c.width / r.width) * 100,
      h: (c.height / r.height) * 100,
      resize: e.clientX >= c.right - 42 && e.clientY >= c.bottom - 42,
    };
    crop.setPointerCapture?.(e.pointerId);
    e.preventDefault();
  });
  crop.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pointer) return;
    newRegion();
    const r = frame.getBoundingClientRect(),
      dx = ((e.clientX - drag.x) / r.width) * 100,
      dy = ((e.clientY - drag.y) / r.height) * 100;
    const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
    if (drag.resize) {
      crop.style.width = clamp(drag.w + dx, 12, 100 - drag.left) + '%';
      crop.style.height = clamp(drag.h + dy, 10, 100 - drag.top) + '%';
    } else {
      crop.style.left = clamp(drag.left + dx, 0, 100 - drag.w) + '%';
      crop.style.top = clamp(drag.top + dy, 0, 100 - drag.h) + '%';
    }
    refreshCrop();
  });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) =>
    crop.addEventListener(ev, () => (drag = null)),
  );
  function imageRegion() {
    const img = $('previewImage');
    const l = Math.max(0, Math.min(100, parseFloat(crop.style.left) || 0));
    const top = Math.max(0, Math.min(100, parseFloat(crop.style.top) || 0));
    const w = Math.max(1, Math.min(100 - l, parseFloat(crop.style.width) || 88));
    const h = Math.max(1, Math.min(100 - top, parseFloat(crop.style.height) || 50));
    const pixelW = Math.max(1, Math.round((img.naturalWidth * w) / 100));
    const pixelH = Math.max(1, Math.round((img.naturalHeight * h) / 100));
    // Upscale small address crops before recognition; never exceed mobile memory bounds.
    const wanted = Math.max(1, Math.min(2.1, 1100 / Math.max(pixelW, pixelH)));
    const ratio = Math.min(wanted, 1900 / pixelW, 1900 / pixelH, Math.sqrt(2300000 / (pixelW * pixelH)));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(pixelW * ratio));
    c.height = Math.max(1, Math.round(pixelH * ratio));
    const x = c.getContext('2d', { willReadFrequently: true });
    if (!x) throw Error('Canvas unsupported');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(
      img,
      (img.naturalWidth * l) / 100,
      (img.naturalHeight * top) / 100,
      pixelW,
      pixelH,
      0,
      0,
      c.width,
      c.height,
    );
    return c;
  }
  function variation(canvas, mode) {
    if (mode === 'original') return canvas;
    const image = document.createElement('canvas');
    image.width = canvas.width;
    image.height = canvas.height;
    const context = image.getContext('2d', { willReadFrequently: true });
    const input = canvas
      .getContext('2d', { willReadFrequently: true })
      .getImageData(0, 0, canvas.width, canvas.height);
    const output = window.JusoOCRCore.enhancePixels(input.data, canvas.width, canvas.height, mode);
    input.data.set(output);
    context.putImageData(input, 0, 0);
    return image;
  }
  function showOcrCandidates(items) {
    scanResults = items;
    const container = $('ocrCandidates');
    container.replaceChildren();
    container.hidden = !items.length;
    if (!items.length) return;
    const title = document.createElement('strong');
    title.className = 'ocr-list-title';
    title.textContent = t('ocrCandidatesTitle');
    const help = document.createElement('p');
    help.className = 'fine';
    help.textContent = t('ocrHint');
    container.append(title, help);
    items.forEach((item, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'candidate ocr-candidate';
      const number = document.createElement('span');
      number.className = 'candidate-no';
      number.textContent = String(i + 1).padStart(2, '0');
      const word = document.createElement('b');
      word.dir = 'auto';
      word.textContent = item.text;
      const label = document.createElement('small');
      label.textContent =
        t('ocrOption') +
        (window.JusoOCRCore.confidenceHint([item]) === 'low' ? ' · ' + t('ocrLowConfidence') : '');
      button.append(number, word, label);
      button.addEventListener('click', () => {
        invalidateLookup();
        $('keyword').value = item.text;
        status('ocrStatus', 'ocrNotVerified', 'ok');
        $('keyword').focus();
        $('keyword').scrollIntoView({ block: 'center' });
      });
      container.append(button);
    });
  }
  function candidateFromRecords(records) {
    if (!window.JusoOCRCore) throw Error('OCR parser unavailable');
    return window.JusoOCRCore.extractCandidates(records, 6);
  }
  // Run a private worker only after the user chooses recognition. The same
  // pinned Korean model and WASM engine are shipped with the form assistant.
  // No language, image, or result is persisted by the worker.
  function cancelReading() {
    ocrGeneration++;
    scanController?.abort();
    scanController = null;
    const run = $('runOcr');
    if (run.disabled) status('ocrStatus', '');
    $('stopOcr').hidden = true;
    run.disabled = false;
    run.removeAttribute('aria-busy');
  }
  $('stopOcr').addEventListener('click', () => {
    cancelReading();
    $('runOcr').focus();
  });
  $('runOcr').addEventListener('click', async () => {
    const btn = $('runOcr');
    if (!photoURL || !$('previewImage').naturalWidth || !window.JusoOCRCore) {
      status('ocrStatus', 'ocrError', 'error');
      return;
    }
    if (scanController) return;
    invalidateLookup();
    const gen = ++ocrGeneration;
    const controller = new AbortController();
    scanController = controller;
    $('stopOcr').hidden = false;
    btn.disabled = true;
    btn.setAttribute('aria-busy', 'true');
    showOcrCandidates([]);
    let engine = null,
      original = null;
    try {
      status('ocrStatus', 'ocrLoading');
      const { reader } = await import('./form-scan-batch.mjs');
      if (gen !== ocrGeneration) return;
      const passes = ['original', 'sharpen', 'contrast', 'binary'];
      const records = [];
      let lastProgress = -1;
      engine = reader(
        controller.signal,
        (text, confidence) => ({ text, confidence }),
        (fraction) => {
          // Avoid a live-region update for every word of a scan.
          const percent = Math.floor(fraction * 5) * 20;
          if (gen !== ocrGeneration || percent <= lastProgress) return;
          lastProgress = percent;
          status(
            'ocrStatus',
            'ocrProgress',
            '',
            ' ' + (records.length + 1) + '/' + passes.length + ' · ' + percent + '%',
          );
        },
      );
      original = imageRegion();
      for (const [index, source] of passes.entries()) {
        if (gen !== ocrGeneration) return;
        lastProgress = -1;
        const input = variation(original, source);
        try {
          const reading = () => {
            if (gen === ocrGeneration)
              status('ocrStatus', 'ocrProgress', '', ' ' + (index + 1) + '/' + passes.length);
          };
          const data = await engine.recognize(input, reading, { line: index === 1, spaces: true });
          records.push({ ...data, source });
        } finally {
          if (input !== original) input.width = input.height = 0;
        }
        if (window.JusoOCRCore.isConfidentRead(candidateFromRecords(records))) break;
      }
      if (gen !== ocrGeneration) return;
      const results = candidateFromRecords(records);
      showOcrCandidates(results);
      if (results.length) {
        // This is a draft. Only the separate Search event may start a lookup.
        $('keyword').value = results[0].text;
        status('ocrStatus', 'reviewScan');
        $('keyword').focus();
      } else status('ocrStatus', 'ocrNoCandidates', 'error');
    } catch {
      if (gen === ocrGeneration) status('ocrStatus', 'ocrError', 'error');
    } finally {
      engine?.close();
      if (original) original.width = original.height = 0;
      if (scanController === controller) {
        scanController = null;
        $('stopOcr').hidden = true;
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
      }
    }
  });
  // Manual address entry does not require a worker or language downloads.

  let copyVersion = 0;
  function resetCopy() {
    copyVersion++;
    status('copyStatus', '');
  }
  function resultTitle(key) {
    const title = $('result-title');
    title.dataset.i18n = key;
    title.textContent = t(key);
  }
  function clear() {
    resetCopy();
    resultTitle('emptyTitle');
    $('unit').value = '';
    selected = null;
    $('selected').hidden = true;
    $('candidates').hidden = true;
    $('candidates').replaceChildren();
    $('manualHelp').hidden = true;
    $('empty').hidden = false;
    for (const id of ['krResult', 'enResult', 'zipResult', 'extraResult']) $(id).textContent = '';
  }
  function detailLine(id, text, label = '', locale = 'ko') {
    const value = $(id);
    value.replaceChildren();
    value.parentElement.hidden = !text;
    value.hidden = !text;
    if (!text) return;
    if (label) value.append(t(label) + ' · ');
    const detail = document.createElement('bdi');
    detail.lang = locale;
    detail.dir = 'ltr';
    detail.textContent = text;
    value.append(detail);
  }
  function writeAddress(result) {
    $('krResult').textContent = result.roadAddr;
    $('enResult').textContent = result.engAddr || '';
    $('enResult').parentElement.hidden = !result.engAddr;
    $('copyEn').hidden = !result.engAddr;
    detailLine('zipResult', result.zipNo, 'postal', 'en');
    $('copyZip').hidden = !result.zipNo;
    detailLine('extraResult', result.jibunAddr, 'lot');
    if (result.buildingName) {
      const building = document.createElement('bdi');
      building.lang = 'ko';
      building.textContent = result.buildingName;
      const extra = $('extraResult');
      extra.parentElement.hidden = extra.hidden = false;
      extra.prepend(building, result.jibunAddr ? ' · ' : '');
    }
    $('copyLot').hidden = !result.jibunAddr;
    $('otherMatches').hidden = $('candidates').childElementCount < 2;
  }
  function choose(result) {
    if (selected !== result) $('unit').value = '';
    selected = result;
    $('candidates').hidden = true;
    $('selected').hidden = false;
    $('empty').hidden = true;
    resultTitle('step2');
    writeAddress(result);
    status('searchStatus', '');
    resetCopy();
    $('result-title').focus({ preventScroll: true });
    $('result-title').scrollIntoView?.({
      block: window.matchMedia('(max-width: 799px)').matches ? 'start' : 'nearest',
    });
  }
  $('otherMatches').addEventListener('click', () => {
    resetCopy();
    status('searchStatus', 'select');
    resultTitle('emptyTitle');
    $('selected').hidden = true;
    $('candidates').hidden = false;
    $('candidates').firstElementChild?.focus();
  });
  $('unit').addEventListener('input', resetCopy);

  function issue(keyword) {
    return typeof window.VisableAddressIssue === 'function'
      ? window.VisableAddressIssue(keyword)
      : 'unavailable';
  }
  function validMatch(row) {
    if (!row || typeof row.roadAddr !== 'string' || !row.roadAddr.trim()) return false;
    return ['roadAddr', 'engAddr', 'buildingName', 'jibunAddr', 'zipNo'].every((key) => {
      const value = row[key];
      return (
        value == null ||
        (typeof value === 'string' && value.length <= 300 && !/[<>\p{Cc}\p{Cf}]/u.test(value))
      );
    });
  }
  // Tries each query in turn until JUSO returns something; photo lookups pass several OCR-tolerant queries.
  async function lookupOfficial(queries, fromPhoto) {
    invalidateLookup();
    const version = lookupVersion;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    // The server's upstream timeout does not cover a stalled trip to this
    // device or a response body that never finishes downloading.
    const timer = setTimeout(
      () => {
        if (version !== lookupVersion) return;
        invalidateLookup();
        status('searchStatus', 'timeout', 'error');
      },
      queries.length > 1 ? 24000 : 12000,
    );
    pendingLookup = {
      abort() {
        clearTimeout(timer);
        controller?.abort();
      },
    };
    $('search').setAttribute('aria-busy', 'true');
    const btn = $('search');
    btn.disabled = true;
    status('searchStatus', 'searching');
    try {
      for (let i = 0; i < queries.length; i++) {
        const keyword = queries[i],
          last = i === queries.length - 1;
        const reason = issue(keyword);
        if (reason) {
          status('searchStatus', reason, 'error');
          return;
        }
        const res = await fetch('/api/address/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ keyword }),
          cache: 'no-store',
          credentials: 'omit',
          mode: 'same-origin',
          referrerPolicy: 'no-referrer',
          redirect: 'error',
          signal: controller?.signal,
        });
        const data = await res.json();
        if (version !== lookupVersion) return;
        if (!data || typeof data !== 'object') {
          status('searchStatus', 'providerError', 'error');
          return;
        }
        if (data.code === 'NOT_CONFIGURED') {
          status('searchStatus', 'unavailable', 'error');
          $('manualHelp').hidden = false;
          return;
        }
        if (data.code === 'SENSITIVE_QUERY') {
          status('searchStatus', 'sensitive', 'error');
          return;
        }
        if (data.code === 'JUSO_AUTH_FAILED') {
          status('searchStatus', 'authProblem', 'error');
          return;
        }
        if (!last && (data.code === 'INVALID_QUERY' || data.code === 'JUSO_QUERY_REJECTED')) continue;
        if (data.code === 'JUSO_QUERY_REJECTED' || data.code === 'INVALID_QUERY') {
          status('searchStatus', 'queryRejected', 'error');
          return;
        }
        if (data.code === 'RATE_LIMITED') {
          status('searchStatus', 'rateLimited', 'error');
          return;
        }
        if (data.code === 'UPSTREAM_TIMEOUT') {
          status('searchStatus', 'timeout', 'error');
          return;
        }
        if (
          !res.ok ||
          data.code !== 'OK' ||
          !Array.isArray(data.results) ||
          data.results.length > 8 ||
          !data.results.every(validMatch)
        ) {
          status('searchStatus', 'providerError', 'error');
          return;
        }
        const results = data.results;
        if (!results.length) {
          if (last) status('searchStatus', 'none');
          continue;
        }
        if (fromPhoto) $('keyword').value = keyword;
        if (fromPhoto && results.length === 1) {
          choose(results[0]);
          status('searchStatus', 'matchCheck', 'ok');
          return;
        }
        status('searchStatus', 'select');
        $('empty').hidden = true;
        $('candidates').hidden = false;
        results.forEach((r) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'candidate';
          const title = document.createElement('b'),
            subtitle = document.createElement('small');
          title.lang = 'ko';
          title.dir = subtitle.dir = 'auto';
          title.textContent = r.roadAddr;
          subtitle.textContent = [r.buildingName, r.engAddr, r.jibunAddr, r.zipNo]
            .filter(Boolean)
            .join(' · ');
          b.append(title, subtitle);
          b.addEventListener('click', () => choose(r));
          $('candidates').append(b);
        });
        const first = $('candidates').firstElementChild;
        first?.focus({ preventScroll: true });
        first?.scrollIntoView?.({ block: 'nearest' });
        return;
      }
    } catch (_) {
      if (version !== lookupVersion) return;
      status('searchStatus', 'network', 'error');
      $('manualHelp').hidden = false;
    } finally {
      clearTimeout(timer);
      if (version === lookupVersion) {
        pendingLookup = null;
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
      }
    }
  }
  $('search').addEventListener('click', () => {
    cancelReading();
    const keyword = $('keyword').value.trim();
    // Check the whole review before generating any narrower OCR lookup.
    const reason = issue(keyword);
    if (reason) {
      invalidateLookup();
      status('searchStatus', reason, 'error');
      $('keyword').setAttribute('aria-invalid', 'true');
      return;
    }
    const reviewed = scanResults.some((item) => item.text === keyword);
    const queries = reviewed ? window.JusoOCRCore.addressQueries(keyword) : [keyword];
    if (!queries.length) {
      invalidateLookup();
      status('searchStatus', 'queryRejected', 'error');
      return;
    }
    void lookupOfficial(queries, reviewed);
  });
  $('keyword').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      $('search').click();
    }
  });
  async function copy(text, button) {
    if (!text) return;
    const request = ++copyVersion;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {}
    if (request !== copyVersion) return;
    const note = $('copyStatus');
    // Keep the outcome next to the control, even on short phone screens.
    if (button.closest('.actions')) button.closest('.actions').after(note);
    else button.after(note);
    status('copyStatus', ok ? 'copied' : 'copyError', ok ? 'ok' : 'error');
  }
  for (const [id, field] of Object.entries({
    copyKr: 'roadAddr',
    copyEn: 'engAddr',
    copyZip: 'zipNo',
    copyLot: 'jibunAddr',
  })) {
    $(id).addEventListener('click', (e) => copy(selected?.[field], e.currentTarget));
  }
  $('copyComplete').addEventListener('click', (e) => {
    if (!selected) return;
    const unit = $('unit').value.trim();
    copy(selected.roadAddr + (unit ? ' ' + unit : ''), e.currentTarget);
  });
  $('copyInput').addEventListener('click', (e) => copy($('keyword').value.trim(), e.currentTarget));
  function restart() {
    resetPhoto();
    $('keyword').value = '';
    updateAction();
    $('keyword').focus();
  }
  $('restart').addEventListener('click', restart);
  $('clearData').addEventListener('click', restart);
  syncTheme();
  translate();
  clear();
  changeLanguage(initial, false);
})();
