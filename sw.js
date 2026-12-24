// Guarda o app no aparelho para abrir sem internet. Os dados ficam no localStorage, não aqui.
const CACHE = 'financas-3.5.0';
const FILES = [
  './', 'index.html', 'app.css', 'app.js', 'engine.js', 'parser.js', 'leitor.js', 'scene.js', 'manifest.webmanifest',
  'icons/moeda.svg', 'icons/moeda-192.png', 'icons/moeda-512.png', 'icons/moeda-180.png',
  'fonts/fraunces-latin-full-normal.woff2', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Rede primeiro para a página e o código do app (pega versão nova), cache quando offline.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  const isVendor = req.url.includes('/vendor/');
  if (isVendor) {
    e.respondWith(caches.match(req).then((r) => r || fetch(req)));
    return;
  }
  e.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
