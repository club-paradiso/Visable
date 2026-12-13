# Korean address reader

The Vite build copies the pinned Tesseract.js worker, SIMD and non-SIMD LSTM cores, notices and Korean language model here using `scripts/forms/copy-ocr.mjs`. Only one core loads per OCR request. A raw source server at localhost uses the installed npm packages when the built worker is absent. The application does not upload photos or request an address lookup. OCR candidates require confirmation. The PDF and user attachments remain separate.

To run the browser coverage after installing dependencies, use `npx playwright test tests/e2e/form-documents.spec.mjs --project=desktop-1280`. See `docs/rebuild/preparation/form-documents.md` in the repository for the measured scope and remaining limitations.

Scanned PDFs use the pinned Mozilla PDF.js legacy API, parser and renderer modules plus the Apache-2.0 license copied by the same build. The viewer and scripting sandbox are excluded. Keep the version in `form-pdf-source.mjs`, the copy step and package.json aligned. Test both raw-source and built paths with the two synthetic PDF cases. These assets are not part of either offline bundle.
