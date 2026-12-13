// Keep the original File for download. Only a disposable copy crosses into
// the one-shot decoder worker. No native image fallback for rejected inputs.
/** @param {unknown} value */
function preview(value) {
  if (!value || typeof value !== 'object' || !('width' in value) || !('height' in value) || !('pixels' in value)) throw Error();
  const {width, height, pixels} = value;
  if (typeof width !== 'number' || typeof height !== 'number' ||
      !Number.isInteger(width) || !Number.isInteger(height) ||
      width < 1 || height < 1 || width > 2000 || height > 2000 ||
      !(pixels instanceof ArrayBuffer) || pixels.byteLength !== width * height * 4) throw Error();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw Error();
  context.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
  return canvas;
}

/**
 * @param {File} file
 * @param {AbortSignal} signal
 * @returns {Promise<HTMLCanvasElement>}
 */
export async function decodeHeic(file, signal) {
  signal.throwIfAborted();
  if (!(file instanceof File) || file.size < 24 || file.size > 8 * 1024 * 1024 ||
      (file.type && !['image/heic','image/heif','application/octet-stream'].includes(file.type))) throw Error();
  const data = await file.arrayBuffer();
  signal.throwIfAborted();
  const worker = new Worker(new URL('./form-heic-worker.mjs', import.meta.url), {type:'module'});
  let stop;
  let timeout;
  try {
    /** @type {Promise<unknown>} */
    const result = new Promise((resolve, reject) => {
      stop = () => reject(signal.reason);
      signal.addEventListener('abort', stop, {once:true});
      const fail = () => reject(Error());
      timeout = setTimeout(fail, 30_000);
      worker.onmessageerror = fail;
      worker.onerror = event => { event.preventDefault(); fail(); };
      worker.onmessage = event => resolve(event.data);
      worker.postMessage(data, [data]);
    });
    return preview(await result);
  } finally {
    if (stop) signal.removeEventListener('abort', stop);
    clearTimeout(timeout);
    worker.terminate();
  }
}
