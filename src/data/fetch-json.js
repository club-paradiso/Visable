// @ts-check
/**
 * Data loading layer (Phase 3). Behaviour mirrors the inline helpers it replaces:
 *  - every request uses `cache: 'no-store'` unless told otherwise (the inline code did);
 *  - `fetchJson` throws on a non-2xx response with the same message shape the caller used;
 *  - `fetchOptionalJson` never throws: it warns and resolves to null;
 *  - `fetchJsonWithTimeout` aborts the request (and a stalled body) after `timeoutMs`.
 * Nothing here interprets legal content; it only moves bytes.
 *
 * Plain ES module + JSDoc on purpose (ADR-010): the source tree is still served without a
 * build by the legacy e2e jobs, so modules must run natively in the browser.
 */

/**
 * @typedef {Object} FetchJsonOptions
 * @property {RequestCache} [cache] Passed straight to fetch(); defaults to 'no-store' like the legacy inline code.
 * @property {string | ((status: number) => string)} [errorMessage] Message of the Error thrown on a non-2xx status. Default: `HTTP <status>`.
 * @property {AbortSignal} [signal]
 * @property {Record<string, string>} [headers]
 */

/**
 * @template T
 * @param {string} url
 * @param {FetchJsonOptions} [options]
 * @returns {Promise<T>}
 */
export async function fetchJson(url, options = {}) {
  const res = await fetch(url, { cache: options.cache ?? 'no-store', signal: options.signal });
  if (!res.ok) throw new Error(errorText(options.errorMessage, res.status));
  return /** @type {T} */ (await res.json());
}

/** @param {string | ((status: number) => string) | undefined} msg @param {number} status */
function errorText(msg, status) {
  if (typeof msg === 'function') return msg(status);
  return msg ?? `HTTP ${status}`;
}

/**
 * POST a JSON body and return the raw Response (callers that branch on status codes,
 * e.g. the AI modal's 503 "provider unavailable" state, keep their own handling).
 * @param {string} url
 * @param {unknown} body
 * @param {{ signal?: AbortSignal, headers?: Record<string, string> }} [options]
 * @returns {Promise<Response>}
 */
export function postRaw(url, body, options = {}) {
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: JSON.stringify(body),
    signal: options.signal
  });
}

/**
 * Optional data: a missing or broken file is logged and yields null (legacy `fetchOptionalJson`).
 * @template T
 * @param {string} path
 * @param {number} [timeoutMs] Optional deadline for startup dependencies, including the response body.
 * @returns {Promise<T | null>}
 */
export async function fetchOptionalJson(path, timeoutMs = 0) {
  try {
    return await (timeoutMs > 0 ? fetchJsonWithTimeout(path, timeoutMs) : fetchJson(path));
  } catch (e) {
    console.warn(`Optional Visable data not loaded: ${path}`, e);
    return null;
  }
}

/**
 * Fetch JSON with a hard ceiling. The timer also covers a stalled response body, exactly
 * like the legacy visa-data loader (a cold backend must never keep search locked).
 * @template T
 * @param {string} url
 * @param {number} timeoutMs
 * @param {FetchJsonOptions} [options]
 * @returns {Promise<T>}
 */
export async function fetchJsonWithTimeout(url, timeoutMs, options = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    return await fetchJson(url, { ...options, signal: ctl.signal });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * POST a JSON body and parse a JSON response; throws on a non-2xx status.
 * @template T
 * @param {string} url
 * @param {unknown} body
 * @param {FetchJsonOptions} [options]
 * @returns {Promise<T>}
 */
export async function postJson(url, body, options = {}) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    body: JSON.stringify(body),
    cache: options.cache ?? 'no-store',
    signal: options.signal
  });
  if (!res.ok) throw new Error(errorText(options.errorMessage, res.status));
  return /** @type {T} */ (await res.json());
}
