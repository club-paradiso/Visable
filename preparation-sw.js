// Opt-in, network-first fallback. This worker NEVER writes a cache, intercepts
// mutations, caches an incoming request, or forces activation/reloads.
'use strict';
const base = new URL(self.registration.scope);
const generation = 'visable-public-v1-';
const dictionary = new Set([
  'doc_master.json','data/doc_guide.json','data/document_help.json','data/document_forms.json',
  ...'ko en zh-CN zh-TW vi id ja tl ru fr es ar de tr uk'.split(' ').map(lang=>'data/document_terms/'+lang+'.json')
]);
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

async function saved(path, pkg, client) {
  const marker = await caches.match(new URL('.offline-' + pkg, base), {cacheName:generation + 'active'});
  if (!marker) return;
  const {name, edition, date} = await marker.json();
  if (typeof name !== 'string' || !name.startsWith(generation + pkg + '-')) return;
  const response = await caches.match(new URL(path, base), {cacheName:name});
  if (!response) return;
  if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    if (path === pkg + '.html') {
      // Mark only the actual fallback document. Neither the saved HTML nor the
      // network response carries a query, user data or a generated script.
      const html = (await response.text()).replace('<head>', '<head><meta name="visable-snapshot" content="' + date + '">');
      return new Response(html, {headers:response.headers});
    }
    if (path.startsWith('data/') || dictionary.has(path)) client?.postMessage({type:'visable-snapshot', date});
  }
  if (!path.startsWith('data/') && !dictionary.has(path)) return response;
  const headers = new Headers({'Content-Type':'application/json', 'X-Visable-Edition':edition});
  if (dictionary.has(path) && /^\d{4}-\d{2}-\d{2}$/.test(date)) headers.set('X-Visable-Snapshot-Date',date);
  return new Response(response.body, {headers});
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.cache === 'no-store' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;
  const path = url.pathname.slice(base.pathname.length);
  const navigation = req.mode === 'navigate';
  if (navigation) {
    if (!['prepare.html', 'manual.html'].includes(path)) return;
  } else {
    // No fallback for other pages, external fonts, forms, AI, API, or arbitrary query strings.
    const asset = /^assets\/(?:visable-(?:wordmark(?:-white)?|favicon)-[\w-]{6,32}\.svg|brand\/|manual-reader\/|(?:css|js)\/(?:checklist-(?:copy|progress)\.js$|waymaker-progress\.js$|document-library|document-help|journey-copy|preparation|manual-|visable-|ui-|service-navigation|anchored-overlay|tokens))/.test(path);
    if (!asset && !dictionary.has(path) && !/^data\/(manual-reader|manual-updates)\//.test(path)) return;
    if (dictionary.has(path) && url.search) return;
    if (url.search && !/^\?v=[\w.-]+$/.test(url.search)) return;
  }
  event.respondWith((async () => {
    // HTTP failures resolve normally. Recover only transient service failures,
    // never a missing, withdrawn or access-controlled resource.
    const network = await fetch(req).catch(() => null);
    if (network && ![500, 502, 503, 504].includes(network.status)) return network;
    let owner = path, client;
    if (!navigation) {
      if (!event.clientId) return network || Response.error();
      client = await self.clients.get(event.clientId);
      if (!client) return network || Response.error();
      owner = new URL(client.url).pathname.slice(base.pathname.length);
      if (!['prepare.html','manual.html'].includes(owner)) return network || Response.error();
    }
    const cached = await saved(path, owner === 'manual.html' ? 'manual' : 'prepare', client).catch(() => null);
    return cached || network || Response.error();
  })());
});
