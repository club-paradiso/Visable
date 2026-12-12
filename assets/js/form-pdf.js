/* One renderer for the dedicated worker and the no-worker compatibility path.
   Accepts the renderer's drawing ops, never the form model or user files. */
(function (scope) {
  'use strict';
  const inWorker = typeof document === 'undefined';
  const base = new URL(inWorker ? '../forms/' : 'assets/forms/', scope.location.href);
  const file = path => new URL(path, base).href;
  const vendors = ['vendor/pdf-lib.min.js', 'vendor/fontkit.umd.min.js'];
  let libraries;
  function load() {
    if (inWorker) return importScripts(...vendors.map(file));
    if (!libraries) libraries = Promise.all(vendors.map(path => new Promise((ok, fail) => {
      const script = document.createElement('script');
      script.src = file(path); script.onload = ok; script.onerror = fail;
      document.head.append(script);
    }))).catch(error => { libraries = null; throw error; });
    return libraries;
  }
  async function read(path, signal) {
    const r = await fetch(file(path), { signal });
    if (!r.ok) throw Error();
    return r.arrayBuffer();
  }
  const finite = n => Number.isFinite(n) && Math.abs(n) < 10000;
  function valid(op) {
    if (!op || !Number.isInteger(op.page) || op.page < 0) return false;
    if (op.type === 'rect') return [op.x0, op.y0, op.x1, op.y1].every(finite);
    if (op.type === 'check') return [op.cx, op.cy, op.s].every(finite);
    return op.type === 'text' && [op.x, op.y, op.size].every(finite) && typeof op.text === 'string';
  }
  async function draw({ pdf, pageHeight: H, ink: color, ops }, signal) {
    if (!/^assets\/forms\/pdf\/F(?:0[1-9]|1[0-5])\.pdf$/.test(pdf) || !finite(H)
      || !Array.isArray(color) || color.length !== 3 || !color.every(finite)
      || !Array.isArray(ops) || ops.length > 5000 || !ops.every(valid)) throw Error();
    const [template, fontData] = await Promise.all([read(pdf.slice('assets/forms/'.length), signal),
      read('fonts/NanumGothic-Regular.ttf', signal), load()]);
    const { PDFDocument, rgb } = scope.PDFLib;
    const doc = await PDFDocument.load(template);
    doc.registerFontkit(scope.fontkit);
    const font = await doc.embedFont(fontData);
    const pages = doc.getPages(), ink = rgb(...color.map(n => n / 255)), white = rgb(1, 1, 1);
    for (const op of ops) {
      const page = pages[op.page];
      if (op.type === 'rect') {
        page.drawRectangle({ x: op.x0, y: H - op.y1, width: op.x1 - op.x0, height: op.y1 - op.y0, color: white });
      } else if (op.type === 'check') {
        const cx = op.cx, cy = H - op.cy, sz = op.s;
        page.drawLine({ start: { x: cx - 0.45 * sz, y: cy + 0.02 * sz }, end: { x: cx - 0.12 * sz, y: cy - 0.38 * sz }, thickness: 1.1, color: ink });
        page.drawLine({ start: { x: cx - 0.12 * sz, y: cy - 0.38 * sz }, end: { x: cx + 0.55 * sz, y: cy + 0.5 * sz }, thickness: 1.1, color: ink });
      } else page.drawText(op.text, { x: op.x, y: H - op.y, size: op.size, font, color: ink });
    }
    return doc.save();
  }
  if (inWorker) {
    scope.onmessage = async event => {
      try {
        const bytes = await draw(event.data);
        scope.postMessage(bytes, [bytes.buffer]);
      } catch { scope.postMessage(null); }
    };
    return;
  }
  scope.VisableFormPDF = (job, signal) => {
    let worker;
    try { worker = new Worker('assets/js/form-pdf.js'); }
    catch { return draw(job, signal); }
    return new Promise((resolve, reject) => {
      const abort = () => reject(Error());
      signal.addEventListener('abort', abort, { once: true });
      worker.onerror = abort;
      worker.onmessageerror = abort;
      worker.onmessage = ({ data }) => {
        if (!(data instanceof Uint8Array) || data.length < 5 || data.length > 25e6
          || String.fromCharCode(...data.subarray(0, 5)) !== '%PDF-') return abort();
        resolve(data);
      };
      worker.postMessage(job);
    }).finally(() => worker.terminate());
  };
})(self);
