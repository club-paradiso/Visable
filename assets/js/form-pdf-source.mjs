// Read-only scan preview. No viewer, scripting manager, links, annotation
// layers, embedded attachments or URL-based document load.
const maxBytes = 8 * 1024 * 1024;
const maxPages = 20;

/** @param {AbortSignal} signal */
async function library(signal) {
  let base = new URL('../forms/ocr/', import.meta.url);
  if (['localhost','127.0.0.1','[::1]'].includes(location.hostname)
      && !(await fetch(new URL('pdf.min.mjs',base), {method:'HEAD',signal})).ok) {
    base = new URL('../../node_modules/pdfjs-dist/legacy/build/', import.meta.url);
  }
  /** @type {typeof import('pdfjs-dist')} */
  const api = await import(new URL('pdf.min.mjs',base).href);
  if (api.version !== '6.5.438') throw Error();
  return {base, api};
}

/**
 * Render one page on demand. A fresh ArrayBuffer is transferred on each
 * request; the original File is never detached or re-serialized. Workers
 * belong to this request so even an unresponsive parser can be stopped.
 * @param {File} file
 * @param {number} number
 * @param {AbortSignal} signal
 * @param {string} [password] Supplied by the local prompt, never used as a URL.
 */
export async function scanPage(file, number, signal, password = '') {
  if (file.size < 12 || file.size > maxBytes || (file.type && file.type !== 'application/pdf')
      || !Number.isInteger(number) || number < 1 || number > maxPages) throw Error();
  if (!/^%PDF-\d\.\d/.test(await file.slice(0,8).text())
      || !/%%EOF\s*$/.test(await file.slice(-1024).text())) throw Error();
  signal.throwIfAborted();
  const {api,base} = await library(signal);
  const data = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  const parser = new Worker(new URL('pdf.worker.min.mjs',base),{type:'module'});
  /** @type {Worker | undefined} */
  let renderer;
  /** @type {import('pdfjs-dist').PDFWorker | undefined} */
  let worker;
  /** @type {import('pdfjs-dist').PDFDocumentLoadingTask | undefined} */
  let loading;
  /** @type {import('pdfjs-dist').RenderTask | undefined} */
  let render;
  const canvas = document.createElement('canvas');
  let complete = false;
  /** @type {() => void} */
  let stop = () => {};
  /** @type {Promise<never>} */
  const aborted = new Promise((_,reject) => {
    stop = () => reject(Error());
    signal.addEventListener('abort',stop,{once:true});
    parser.onerror = e => { e.preventDefault(); stop(); };
    parser.onmessageerror = stop;
  });
  try {
    worker = api.PDFWorker.create({port:parser, verbosity:0});
    const options = api.GlobalWorkerOptions;
    const ports = options.rendererPorts;
    if (typeof OffscreenCanvas !== 'undefined' && document.fonts) {
      renderer = new Worker(new URL('pdf.renderer.min.mjs',base),{type:'module'});
      options.rendererPorts = [renderer];
    }
    try {
      loading = api.getDocument({
        data, worker, password, verbosity:0, stopAtErrors:true, enableXfa:false,
        useWorkerFetch:false, useWasm:false, disableFontFace:true,
        useSystemFonts:false, maxImageSize:16000000, canvasMaxAreaInBytes:64000000
      });
    } finally { options.rendererPorts = ports; }
    const pdf = await Promise.race([loading.promise,aborted]);
    const count = pdf.numPages;
    if (!Number.isInteger(count) || count < number || count > maxPages) throw Error();
    const page = await Promise.race([pdf.getPage(number),aborted]);
    const {width,height} = page.getViewport({scale:1});
    if (![width,height].every(n => Number.isFinite(n) && n >= 1 && n <= 14400)) throw Error();
    const viewport = page.getViewport({scale:Math.min(3,2000/Math.max(width,height))});
    canvas.width = Math.max(1,Math.round(viewport.width));
    canvas.height = Math.max(1,Math.round(viewport.height));
    render = page.render({canvas,viewport,annotationMode:api.AnnotationMode.DISABLE});
    await Promise.race([render.promise,aborted]);
    complete = true;
    return {count,canvas};
  } catch (error) {
    if (error instanceof api.PasswordException) {
      throw new PasswordNeeded(error.code === api.PasswordResponses.INCORRECT_PASSWORD);
    }
    throw error;
  } finally {
    signal.removeEventListener('abort',stop);
    if (!complete) {
      render?.cancel();
      canvas.width = canvas.height = 1;
    }
    // Graceful close on success. Never wait indefinitely for a worker ACK.
    const close = loading?.destroy().catch(() => {});
    if (close && complete) await Promise.race([close,new Promise(resolve => setTimeout(resolve,250))]);
    worker?.destroy();
    parser.terminate();
    renderer?.terminate();
  }
}

// Do not propagate a library message or a submitted value into UI/logs.
export class PasswordNeeded extends Error {
  /** @param {boolean} wrong */
  constructor(wrong) {
    super('Password needed');
    this.wrong = wrong;
  }
}
