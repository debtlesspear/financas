// Guarda o app no aparelho para abrir sem internet. Os dados ficam no localStorage, não aqui.
const CACHE = 'financas-3.10.0';
const FILES = [
  './', 'index.html', 'app.css', 'app.js', 'engine.js', 'parser.js', 'scene.js', 'manifest.webmanifest',
  'icons/moeda.svg', 'icons/moeda-192.png', 'icons/moeda-512.png', 'icons/moeda-180.png',
  'fonts/fraunces-latin-full-normal.woff2', 'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

// Abre direto do aparelho, sem esperar a internet. Versão nova: o navegador percebe que este arquivo mudou,
// baixa tudo de novo e o app recarrega sozinho. Por isso, toda publicação precisa trocar o nome em CACHE.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? c.match('index.html') : null)))
    .then((r) => r || fetch(req)));
});
