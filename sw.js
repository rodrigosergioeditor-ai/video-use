/* Service worker: app funciona offline */
const CACHE = 'lagofilmes-3c17cfd';
const SHELL = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest', 'icons/icon.svg', 'icons/apple-touch-icon.png',
  'js/config.js', 'js/sync.js', 'js/db.js', 'js/scanner.js', 'js/icons.js', 'js/app.js',
  'js/views/estoque.js', 'js/views/producoes.js', 'js/views/mapa.js', 'js/views/assistente.js',
  'vendor/jsQR.js', 'vendor/qrcode.js', 'vendor/supabase.js', 'vendor/591.supabase.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(SHELL);
  }));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Rede primeiro (para receber atualizações), cache como reserva offline.
self.addEventListener('fetch', (e) => {
  // Só o próprio app passa pelo cache; chamadas à nuvem (Supabase) vão direto à rede.
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('index.html')))
  );
});
