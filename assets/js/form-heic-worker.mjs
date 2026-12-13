// This worker serves one request. Validate the file type box before loading
// the codec, then require a real, single primary still image from libheif.
/** @param {ArrayBuffer} data */
function checkBrand(data) {
  const size = new DataView(data).getUint32(0);
  if (size < 16 || size > 4096 || size % 4 || size > data.byteLength) throw Error();
  const header = String.fromCharCode(...new Uint8Array(data, 0, size));
  const major = header.slice(8, 12);
  if (header.slice(4, 8) !== 'ftyp' || !['heic','heix','mif1'].includes(major)) throw Error();
  const brands = [major];
  for (let pos = 16; pos < size; pos += 4) brands.push(header.slice(pos, pos + 4));
  if (!brands.some(b => b === 'heic' || b === 'heix') ||
      brands.some(b => ['msf1','hevc','hevx','avif','avis'].includes(b))) throw Error();
}

async function codec() {
  let url = new URL('../forms/ocr/libheif-bundle.mjs', import.meta.url);
  if (['localhost','127.0.0.1','[::1]'].includes(location.hostname)
      && !(await fetch(url, {method:'HEAD'})).ok) {
    url = new URL('../../node_modules/libheif-js/libheif-wasm/libheif-bundle.mjs', import.meta.url);
  }
  const {default: factory} = await import(url.href);
  const silent = () => {};
  // The shipped declaration omits this context-bound function from the
  // public bindings, though 1.23.7 exposes it alongside the raw C export.
  /** @type {import('libheif-js/libheif-wasm/libheif').MainModule & {
   *   heif_context_set_maximum_image_size_limit(ctx: import('libheif-js/libheif-wasm/libheif').heif_context, limit: number): void
   * }} */
  const lib = await factory({print:silent, printErr:silent});
  if (lib.heif_get_version() !== '1.23.7') throw Error();
  return lib;
}

/**
 * Read the strided WASM view directly. Area average onto white paper for
 * OCR, keeping only the reduced RGBA buffer outside the decoder heap.
 * @param {Uint8Array} source
 * @param {number} stride
 * @param {number} w
 * @param {number} h
 */
function thumbnail(source, stride, w, h) {
  const scale = Math.min(1, 2000 / Math.max(w,h));
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  const output = new Uint8ClampedArray(width * height * 4);
  let index = 0;
  for (let y = 0; y < height; y++) {
    const top = Math.floor(y * h / height);
    const bottom = Math.floor((y + 1) * h / height);
    for (let x = 0; x < width; x++) {
      const left = Math.floor(x * w / width);
      const right = Math.floor((x + 1) * w / width);
      let r = 0, g = 0, b = 0;
      for (let row = top; row < bottom; row++) {
        for (let col = left; col < right; col++) {
          const i = row * stride + col * 4;
          const alpha = source[i + 3] / 255;
          r += (255 - source[i]) * alpha;
          g += (255 - source[i+1]) * alpha;
          b += (255 - source[i+2]) * alpha;
        }
      }
      const count = (right-left) * (bottom-top);
      output[index++] = 255 - r / count;
      output[index++] = 255 - g / count;
      output[index++] = 255 - b / count;
      output[index++] = 255;
    }
  }
  return {width, height, pixels:output.buffer};
}

/** @param {unknown} data */
async function decode(data) {
  if (!(data instanceof ArrayBuffer) || data.byteLength < 24 || data.byteLength > 8 * 1024 * 1024) throw Error();
  checkBrand(data);
  const lib = await codec();
  const ctx = lib.heif_context_alloc();
  if (!ctx) throw Error();
  let handle, decoded;
  try {
    lib.heif_context_set_maximum_image_size_limit(ctx, 8192);
    const status = lib.heif_context_read_from_memory(ctx, new Uint8Array(data));
    if (status.code !== lib.heif_error_code.heif_error_Ok) throw Error();
    const ids = lib.heif_js_context_get_list_of_top_level_image_IDs(ctx);
    if (!Array.isArray(ids) || ids.length !== 1 || !Number.isInteger(ids[0])) throw Error();
    const image = lib.heif_js_context_get_image_handle(ctx, ids[0]);
    if (!image || image.code) throw Error();
    handle = image;
    if (!lib.heif_image_handle_is_primary_image(handle)) throw Error();
    const w = lib.heif_image_handle_get_width(handle);
    const h = lib.heif_image_handle_get_height(handle);
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 1 || h < 1 ||
        w > 8192 || h > 8192 || w * h > 16_000_000) throw Error();
    decoded = await lib.heif_js_decode_image2(handle, lib.heif_colorspace.heif_colorspace_RGB,
      lib.heif_chroma.heif_chroma_interleaved_RGBA);
    if (!decoded?.image || decoded.code || decoded.channels?.length !== 1) throw Error();
    const channel = decoded.channels[0];
    if (channel.id !== lib.heif_channel.heif_channel_interleaved ||
        channel.width !== w || channel.height !== h || !(channel.data instanceof Uint8Array) ||
        !Number.isSafeInteger(channel.stride) || channel.stride < w * 4 ||
        channel.data.byteLength !== channel.stride * h) throw Error();
    return thumbnail(channel.data, channel.stride, w, h);
  } finally {
    if (decoded?.image) lib.heif_image_release(decoded.image);
    if (handle) lib.heif_image_handle_release(handle);
    lib.heif_context_free(ctx);
  }
}

globalThis.onmessage = async event => {
  try {
    const result = await decode(event.data);
    globalThis.postMessage(result, {transfer:[result.pixels]});
  } catch {
    globalThis.postMessage(null);
  }
};
