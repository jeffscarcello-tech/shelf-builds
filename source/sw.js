// SagaPulse service worker, build __BUILD__. Newest page when there is signal, the saved copy when there is not.
const CACHE = 'sagapulse-__BUILD__', COVERS = 'sagapulse-covers', MOST = 3000;
const CORE = ['/', '/icon.svg?v=__BUILD__', '/manifest.webmanifest?v=__BUILD__'];
const fill = () => caches.open(CACHE).then(c => c.addAll(CORE));
self.addEventListener('install', e => { e.waitUntil(fill().then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== COVERS).map(k => caches.delete(k)))).then(() => caches.open(CACHE)).then(c => c.match('/')).then(hit => hit || fill().catch(() => {})).then(() => self.clients.claim())); });
/* covers are made small (360 px wide) and kept across updates, so a big library still fits and shows with no signal */
async function small(r) {
  try { const b = await r.clone().blob(), p = await createImageBitmap(b), k = Math.min(1, 360 / p.width); if (k === 1 && b.size < 60000) return r; const c = new OffscreenCanvas(Math.round(p.width * k), Math.round(p.height * k)); c.getContext('2d').drawImage(p, 0, 0, c.width, c.height); p.close(); return new Response(await c.convertToBlob({ type: 'image/jpeg', quality: 0.8 }), { headers: { 'Content-Type': 'image/jpeg' } }); } catch (e) { return r; }
}
let added = 0;
async function cover(req) {
  const c = await caches.open(COVERS), hit = await c.match(req); if (hit) return hit; const r = await fetch(req); if (!r.ok) return r; const s = await small(r);
  await c.put(req, s.clone()).catch(() => {}); if (++added % 50 === 0) { const ks = await c.keys(); for (const k of ks.slice(0, Math.max(0, ks.length - MOST))) await c.delete(k); } return s;
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (u.pathname === '/cover') { e.respondWith(cover(e.request).catch(() => Response.error())); return; }
  if (e.request.mode === 'navigate') { if (u.pathname !== '/') return; e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put('/', k))); } return r; }).catch(() => caches.open(CACHE).then(c => c.match('/')))); return; }
  /* icons and the barcode reader: saved the first time they are used, so scanning opens fast after that */
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }))));
});
