const CACHE_NAME = 'profiloox-survey-v5';

// Minimal offline shell only — never cache hashed /_next files or app HTML.
const ASSETS_TO_CACHE = ['/', '/manifest.json', '/profiloo.png'];

function isNextBuildAsset(pathname) {
  return pathname.startsWith('/_next/');
}

function isApiRequest(pathname) {
  return pathname.startsWith('/api/');
}

function isNavigationRequest(request) {
  return (
    request.mode === 'navigate' ||
    (request.method === 'GET' &&
      (request.headers.get('accept') || '').includes('text/html'))
  );
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS_TO_CACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (isApiRequest(url.pathname)) return;

  // Always network for Next.js build files. Stale HTML + missing chunks
  // causes ChunkLoadError after every redeploy.
  if (isNextBuildAsset(url.pathname)) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response('App update required. Please refresh.', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/plain' }
        })
      )
    );
    return;
  }

  // HTML: network-only while online. Do not cache /settings etc. — cached HTML
  // points at old chunk hashes after deploy.
  if (isNavigationRequest(request)) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => networkResponse)
        .catch(() => caches.match('/').then((cached) => cached || caches.match(request)))
    );
    return;
  }

  // Icons / manifest: cache-first
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});
