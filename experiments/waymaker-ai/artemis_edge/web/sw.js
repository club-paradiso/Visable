// Dedicated lab origin. Never cache requests, credentials or audio from the pilot.
const name = 'artemis-edge-v5'
const shell = ['/', '/style.css', '/app.mjs', '/pcm.js', '/local.mjs', '/manifest.webmanifest', '/profile.json']
self.addEventListener('install', e => e.waitUntil(caches.open(name).then(c=>c.addAll(shell))))
self.addEventListener('activate', e => e.waitUntil((async()=>{
  for (const key of await caches.keys()) {
    if (key.startsWith('artemis-edge-') && key !== name) await caches.delete(key)
  }
  await self.clients.claim()
})()))
self.addEventListener('fetch', e=>{
  const url = new URL(e.request.url)
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.search ||
      !shell.includes(url.pathname) || e.request.headers.has('Authorization')) return
  e.respondWith(caches.open(name).then(async c=>(await c.match(e.request)) || fetch(e.request)))
})
