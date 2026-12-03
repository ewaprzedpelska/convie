/* Convie – service worker (generowany przy buildzie). 
   1) zapisuje wszystkie pliki aplikacji, żeby działała offline,
   2) dodaje nagłówki COOP/COEP, których wymaga dekoder RAW (wątki WebAssembly). */
const CACHE = 'convie-__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('convie-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function withIsolation(res) {
  if (!res || res.status === 0 || res.type === 'opaque') return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin');
  h.set('Cross-Origin-Embedder-Policy', 'require-corp');
  h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    let res = await cache.match(req, { ignoreSearch: true });
    if (!res && req.mode === 'navigate') res = await cache.match(new URL('./index.html', self.registration.scope).href);
    if (res) return withIsolation(res);
    try {
      const net = await fetch(req);
      if (net.ok) cache.put(req, net.clone());
      return withIsolation(net);
    } catch (err) {
      return new Response('Brak połączenia', { status: 503 });
    }
  })());
});
