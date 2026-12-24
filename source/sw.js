// SagaPulse service worker, build __BUILD__. Newest page when there is signal, the saved copy when there is not.
const CACHE = 'sagapulse-__BUILD__';
const CORE = ['/', '/icon.svg?v=__BUILD__', '/manifest.webmanifest?v=__BUILD__'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') { e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); caches.open(CACHE).then(c => c.put('/', k)); } return r; }).catch(() => caches.open(CACHE).then(c => c.match('/')))); return; }
  /* icons and the barcode reader: saved the first time they are used, so scanning opens fast after that */
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
});
