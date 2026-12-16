// For OCR, ship the English and Korean LSTM model and two matched WebAssembly builds.
// The worker picks a single build after testing SIMD support on the device.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function copyFormOCR(root, out) {
  const dest = join(out, 'assets/forms/ocr');
  mkdirSync(dest, { recursive: true });
  const copy = (name, version, files) => {
    const src = join(root, 'node_modules', name);
    if (JSON.parse(readFileSync(join(src, 'package.json'), 'utf8')).version !== version) {
      throw new Error('Review the OCR worker protocol before upgrading ' + name);
    }
    for (const [source, target] of files) copyFileSync(join(src, source), join(dest, target));
  };
  copy('libheif-js', '1.23.7', [
    ['libheif-wasm/libheif-bundle.mjs', 'libheif-bundle.mjs'],
    ['LICENSE', 'libheif-js-LICENSE'],
    ['libheif-wasm/LICENSE', 'libheif-LICENSE']
  ]);
  copy('pdfjs-dist', '6.5.438', [
    ['LICENSE', 'PDF.js-LICENSE'],
    ...['pdf.min.mjs','pdf.worker.min.mjs','pdf.renderer.min.mjs'].map(file => ['legacy/build/' + file, file])
  ]);
  copy('tesseract.js', '6.0.1', [
    ['dist/worker.min.js', 'worker.min.js'],
    ['dist/worker.min.js.LICENSE.txt', 'worker.min.js.LICENSE.txt'],
    ['LICENSE.md', 'Tesseract.js-LICENSE.md']
  ]);
  copy('tesseract.js-core', '6.0.0', [
    ['LICENSE', 'Tesseract-core-LICENSE'],
    ...['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js'].map(file => [file, file])
  ]);
  copy('jsqr','1.4.0',[['dist/jsQR.js','jsQR.js'],['LICENSE','jsQR-LICENSE']]);
  copy('@tesseract.js-data/eng','1.0.0',[['4.0.0_best_int/eng.traineddata.gz','eng.traineddata.gz']]);
  copy('@tesseract.js-data/kor', '1.0.0', [['4.0.0_best_int/kor.traineddata.gz', 'kor.traineddata.gz']]);
  writeFileSync(join(dest, 'NOTICE.txt'), [
    'libheif-js 1.23.7 (Kiril Vatev), libheif 1.23.7, LGPL-3.0. Used for HEIC only.',
    'Includes the libde265 1.0.15 HEVC decoder (LGPL). Source: https://github.com/strukturag/libde265/tree/v1.0.15',
    'See libheif-js-LICENSE and libheif-LICENSE alongside this file.',
    'Sources and build: https://github.com/catdad-experiments/libheif-js/tree/58e826020e6d52021d9351427a4c037cbc554212 and https://github.com/strukturag/libheif/tree/v1.23.7',
    'The unmodified libheif-bundle.mjs can be replaced here with a compatible module.',
    'PDF.js 6.5.438 (Mozilla), Apache-2.0. Only loaded for PDF scans.',
    'Tesseract.js 6.0.1 and tesseract.js-core 6.0.0, Apache-2.0 (licenses alongside).',
    'jsQR 1.4.0 (Apache-2.0); English trained data from @tesseract.js-data/eng 1.0.0.',
    'Korean trained data distributed by @tesseract.js-data/kor 1.0.0 (package MIT, https://github.com/naptha/tessdata).',
    'Tesseract language data: https://github.com/tesseract-ocr/tessdata_fast, Apache-2.0.'
  ].join('\n'));
}
