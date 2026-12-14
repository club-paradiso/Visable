// @ts-check
// Bound decoded dimensions before handing a raster to an image decoder.
// The form assistant keeps its stricter format and size policy. Only the
// standalone address reader accepts still WebP and up to 12 MiB.
/**
 * @param {File} file
 * @param {'address'|'form'} [use]
 */
export async function inspectScan(file, use = 'form') {
  const address = use === 'address';
  if (!(file instanceof File) || !file.size || file.size > (address ? 12 : 8) * 1024 * 1024) throw Error();
  const view = new DataView(await file.arrayBuffer());
  const u8 = (/** @type {number} */ i) => view.getUint8(i);
  const u16 = (/** @type {number} */ i) => view.getUint16(i);
  const u32 = (/** @type {number} */ i) => view.getUint32(i);
  function check(/** @type {number} */ w, /** @type {number} */ h, /** @type {string} */ type) {
    if (!w || !h || w * h > 16000000 || Math.max(w, h) > 8192 || (file.type && file.type !== type))
      throw Error();
    return type;
  }
  if (
    u32(4) === 0x66747970 &&
    ['', 'image/heic', 'image/heif', 'application/octet-stream'].includes(file.type)
  )
    return 'image/heic';
  if (u32(0) === 0x89504e47 && u32(4) === 0x0d0a1a0a && u32(8) === 13 && u32(12) === 0x49484452) {
    for (let i = 33, count = 0; i + 12 <= file.size && count < 4096; count++) {
      const type = u32(i + 4);
      if (type === 0x6163544c) throw Error(); // acTL
      i += u32(i) + 12;
      if (type === 0x49454e44 && i === file.size) return check(u32(16), u32(20), 'image/png');
    }
  } else if (u16(0) === 0xffd8 && u16(file.size - 2) === 0xffd9) {
    for (let i = 2, count = 0; i < file.size && count < 4096; count++) {
      if (u8(i++) !== 0xff) break;
      while (u8(i) === 0xff) i++;
      const type = u8(i++),
        size = u16(i);
      if (size < 2 || type === 0xda || i + size > file.size) break;
      if ([0xc0, 0xc1, 0xc2].includes(type)) return check(u16(i + 5), u16(i + 3), 'image/jpeg');
      i += size;
    }
  } else if (
    address &&
    u32(0) === 0x52494646 &&
    u32(8) === 0x57454250 &&
    view.getUint32(4, true) + 8 === file.size
  ) {
    // RIFF / WEBP. Validate both VP8X canvas and the actual still image.
    for (let i = 12, count = 0; i + 8 <= file.size && count < 4096; count++) {
      const tag = u32(i),
        size = view.getUint32(i + 4, true);
      i += 8;
      if (i + size > file.size || tag === 0x414e494d || tag === 0x414e4d46) throw Error();
      if (tag === 0x56503858) {
        if (size !== 10 || u8(i) & 2) throw Error();
        const dim = (/** @type {number} */ j) => view.getUint16(j, true) + (u8(j + 2) << 16) + 1;
        check(dim(i + 4), dim(i + 7), 'image/webp');
      } else if (tag === 0x56503820 && size >= 10 && u16(i + 3) === 0x9d01 && u8(i + 5) === 0x2a) {
        return check(
          view.getUint16(i + 6, true) & 0x3fff,
          view.getUint16(i + 8, true) & 0x3fff,
          'image/webp',
        );
      } else if (tag === 0x5650384c && size >= 5 && u8(i) === 0x2f) {
        const dimensions = view.getUint32(i + 1, true);
        return check((dimensions & 0x3fff) + 1, ((dimensions >>> 14) & 0x3fff) + 1, 'image/webp');
      }
      i += size + (size & 1);
    }
  }
  throw Error();
}
