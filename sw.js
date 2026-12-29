const CACHE_NAME = 'v-control-nm-v6.5.0';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/styles.css?v=6.5.0',
  './js/tally-parser.js?v=6.5.0',
  './js/json-sync-pipeline.js?v=6.5.0',
  './js/supabase-client.js?v=6.5.0',
  './js/india-places.js?v=6.5.0',
  './js/voice-coach.js?v=6.5.0',
  './js/voice-commands.js?v=6.5.0',
  './js/order-pdf.js?v=6.5.0',
  './js/month-close.js?v=6.5.0',
  './js/data.js?v=6.5.0',
  './js/app.js?v=6.5.0'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok && event.request.url.startsWith(self.location.origin)) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
