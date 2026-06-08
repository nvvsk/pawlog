// Pawlog service worker
// Strategy:
//  - /api/*           → network-only (writes + reads must reach the server)
//  - /uploads/*       → cache-first, fall back to network (user photos rarely change)
//  - HTML navigations → network-first, fall back to cached shell when offline
//  - Static assets    → stale-while-revalidate
//
// Bump CACHE_VERSION to force clients to refresh cached shells/assets.
const CACHE_VERSION = 'v1';
const SHELL_CACHE = `pawlog-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `pawlog-assets-${CACHE_VERSION}`;
const UPLOAD_CACHE = `pawlog-uploads-${CACHE_VERSION}`;

const SHELL_URLS = [
  '/pets',
  '/export',
  '/css/styles.css',
  '/js/app.js',
  '/js/pets.js',
  '/js/charts.js',
  '/js/records.js',
  '/js/vitals.js',
  '/js/pet-detail.js',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      // Best-effort: don't fail install if a single asset 401s (user not logged in yet)
      Promise.all(
        SHELL_URLS.map((url) =>
          cache.add(url).catch((err) => console.warn('[sw] precache miss', url, err.message))
        )
      )
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => !k.endsWith(CACHE_VERSION))
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 1. API: always go to the network. Don't cache.
  if (url.pathname.startsWith('/api/')) return;

  // 2. Auth / setup / cert endpoints: passthrough, never cache.
  // Cert files must always come fresh from the server so a regenerated cert
  // is picked up immediately.
  if (
    url.pathname === '/login' ||
    url.pathname === '/setup' ||
    url.pathname === '/cert-help' ||
    url.pathname.startsWith('/cert/')
  ) return;

  // 3. User-uploaded photos: cache-first.
  if (url.pathname.startsWith('/uploads/')) {
    event.respondWith(cacheFirst(req, UPLOAD_CACHE));
    return;
  }

  // 4. HTML page navigations: network-first.
  if (req.mode === 'navigate' || req.destination === 'document') {
    event.respondWith(networkFirst(req, SHELL_CACHE));
    return;
  }

  // 5. Everything else (CSS/JS/icons/manifest): stale-while-revalidate.
  event.respondWith(staleWhileRevalidate(req, ASSET_CACHE));
});

async function networkFirst(req, cacheName) {
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const cache = await caches.open(cacheName);
      cache.put(req, res.clone());
    }
    return res;
  } catch (err) {
    const cached = await caches.match(req);
    if (cached) return cached;
    // Last-ditch offline page
    return new Response(
      '<!doctype html><meta charset=utf-8><title>Offline</title>' +
      '<style>body{font:15px -apple-system,sans-serif;padding:40px;text-align:center;color:#374151}</style>' +
      '<h1>Offline</h1><p>Pawlog can\'t reach the server right now.</p>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

async function cacheFirst(req, cacheName) {
  const cached = await caches.match(req);
  if (cached) return cached;
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const cache = await caches.open(cacheName);
      cache.put(req, res.clone());
    }
    return res;
  } catch (err) {
    return cached || Response.error();
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  const fetchPromise = fetch(req)
    .then((res) => {
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => cached);
  return cached || fetchPromise;
}
