# Korean address reader

The Vite build copies the pinned Tesseract.js worker, SIMD and non-SIMD LSTM cores, notices and Korean language model here using `scripts/forms/copy-ocr.mjs`. Only one core loads per OCR request. A raw source server at localhost uses the installed npm packages when the built worker is absent. The application does not upload photos or request an address lookup. OCR candidates require confirmation. The PDF and user attachments remain separate.

To run the browser coverage after installing dependencies, use `npx playwright test tests/e2e/form-documents.spec.mjs --project=desktop-1280`. See `docs/rebuild/preparation/form-documents.md` in the repository for the measured scope and remaining limitations.
