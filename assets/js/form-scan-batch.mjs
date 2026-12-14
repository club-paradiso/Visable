// @ts-check
// One private, sequential Korean reader per run. No IndexedDB or remote
// endpoints. Use a new worker on retry after a worker error.
const timeLimit = 90000;

/**
 * @template T
 * @param {AbortSignal} signal
 * @param {(text:string,confidence:number)=>T} extract
 * @param {(value:number)=>void} [progress]
 */
export function reader(signal,extract,progress) {
  /** @type {Worker | undefined} */
  let worker;
  let seq = 0;
  function close() {
    worker?.terminate();
    worker = undefined;
  }
  signal.addEventListener('abort',close,{once:true});

  /**
   * @param {string} action
   * @param {object} payload
   * @param {Transferable[]} [transfer]
   * @returns {Promise<unknown>}
   */
  function send(action,payload,transfer=[]) {
    const target = worker;
    if (!target || signal.aborted) return Promise.reject(Error());
    const jobId = String(++seq);
    return new Promise((resolve,reject) => {
      const expire = setTimeout(fail,timeLimit);
      function cleanup() {
        clearTimeout(expire);
        signal.removeEventListener('abort',fail);
        if (target) target.onmessage = target.onerror = target.onmessageerror = null;
      }
      function fail() { cleanup(); close(); reject(Error()); }
      signal.addEventListener('abort',fail,{once:true});
      target.onerror = target.onmessageerror = fail;
      target.onmessage = ({data}) => {
        if (!data || data.jobId !== jobId || data.workerId !== 'address' || data.action !== action) return;
        if (data.status === 'resolve') { cleanup(); resolve(data.data); }
        else if (data.status !== 'progress') fail();
        else if (action==='recognize' && data.data?.status==='recognizing text' && Number.isFinite(data.data.progress)) {
          progress?.(Math.min(1,Math.max(0,data.data.progress)));
        }
      };
      try { target.postMessage({workerId:'address',jobId,action,payload},transfer); }
      catch { fail(); }
    });
  }
  async function init() {
    let base = new URL('../forms/ocr/',import.meta.url);
    let workerUrl = new URL('worker.min.js',base), core = base.href, lang = core;
    if (['localhost','127.0.0.1','[::1]'].includes(location.hostname)
        && !(await fetch(workerUrl,{method:'HEAD',signal})).ok) {
      base = new URL('../../node_modules/',import.meta.url);
      workerUrl = new URL('tesseract.js/dist/worker.min.js',base);
      core = new URL('tesseract.js-core/',base).href;
      lang = new URL('@tesseract.js-data/kor/4.0.0_best_int/',base).href;
    }
    signal.throwIfAborted();
    worker = new Worker(workerUrl);
    await send('load',{options:{lstmOnly:true,corePath:core,logging:false}});
    await send('loadLanguage',{langs:'kor',options:{langPath:lang,cacheMethod:'none',gzip:true,lstmOnly:true}});
    await send('initialize',{langs:'kor',oem:1,config:{}});
  }
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {()=>void} reading
   * @param {{line?:boolean,spaces?:boolean}} [mode]
   */
  async function recognize(canvas,reading,mode={}) {
    signal.throwIfAborted();
    if (!worker) await init();
    signal.throwIfAborted();
    reading();
    /** @type {Blob} */
    const blob = await new Promise((resolve,reject) =>
      canvas.toBlob(b=>b?resolve(b):reject(Error()),'image/png'));
    const image = new Uint8Array(await blob.arrayBuffer());
    const options = {
      tessedit_pageseg_mode:mode.line?'7':'6',
      ...(mode.spaces?{preserve_interword_spaces:'1'}:{})
    };
    const result = await send('recognize',{image,options,output:{text:true}},[image.buffer]);
    signal.throwIfAborted();
    if (!result || typeof result !== 'object' || !('text' in result) || typeof result.text !== 'string'
        || result.text.length > 50000 || !('confidence' in result)
        || typeof result.confidence !== 'number' || !Number.isFinite(result.confidence)) throw Error();
    return extract(result.text,result.confidence);
  }
  return {recognize,close};
}

/** @param {number} first @param {number} last @param {number} count */
export function pageRange(first,last,count) {
  if (![first,last,count].every(Number.isInteger) || first < 1 || first > last || last > count || count > 20) return [];
  return Array.from({length:last-first+1},(_,i)=>first+i);
}
