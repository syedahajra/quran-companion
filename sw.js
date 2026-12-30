// Keeps the app itself available without a connection. The network copy wins when there is one.
const SHELL = 'quran-shell-2';
const CORE = ['./', 'style.css', 'app.js', 'match.js', 'mp3.js', 'data/index.js', 'manifest.json', 'icon-192.png', 'fonts/amiri-quran-arabic-400-normal.woff2', 'fonts/noto-nastaliq-urdu-arabic-400-normal.woff2', 'fonts/figtree-latin-400-normal.woff2', 'fonts/figtree-latin-600-normal.woff2'];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(CORE)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(SHELL).then(s => s.put(e.request, c))); } return r; }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
