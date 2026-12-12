// Opt-in, network-first fallback. This worker NEVER writes a cache, intercepts
// mutations, caches an incoming request, or forces activation/reloads.
'use strict';
const base = new URL(self.registration.scope);
const generation = 'visable-public-v1-';
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

async function saved(path, pkg) {
  const marker = await caches.match(new URL('.offline-' + pkg, base), {cacheName:generation + 'active'});
  if (!marker) return;
  const {name, edition} = await marker.json();
  if (typeof name !== 'string' || !name.startsWith(generation + pkg + '-')) return;
  const response = await caches.match(new URL(path, base), {cacheName:name});
  if (!response || !path.startsWith('data/')) return response;
  const headers = new Headers({'Content-Type':'application/json', 'X-Visable-Edition':edition});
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
    const asset = /^assets\/(?:visable-(?:wordmark(?:-white)?|favicon)-[\w-]{6,32}\.svg|brand\/|manual-reader\/|(?:css|js)\/(?:preparation|manual-|visable-|ui-|service-navigation|anchored-overlay|tokens))/.test(path);
    if (!asset && !/^data\/(manual-reader|manual-updates)\//.test(path)) return;
    if (url.search && !/^\?v=[\w.-]+$/.test(url.search)) return;
  }
  event.respondWith(fetch(req).catch(async error => {
    // Both pages can suppress Referrer. Resolve the requesting client only
    // on network failure, and never persist or log client URLs.
    let owner = path;
    if (!navigation) {
      if (!event.clientId) throw error;
      const client = await self.clients.get(event.clientId);
      if (!client) throw error;
      owner = new URL(client.url).pathname.slice(base.pathname.length);
      if (!['prepare.html','manual.html'].includes(owner)) throw error;
    }
    const cached = await saved(path, owner === 'manual.html' ? 'manual' : 'prepare');
    if (cached) return cached;
    throw error;
  }));
});
