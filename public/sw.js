const CACHE_NAME = 'profiloox-survey-v6';

// Minimal install shell — full offline pack is filled by OfflinePrepGate.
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

  // Next.js build files: network first, fall back to offline pack cache
  if (isNextBuildAsset(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => networkResponse)
        .catch(() =>
          caches.match(request).then(
            (cached) =>
              cached ||
              new Response('App update required. Please go online and refresh.', {
                status: 503,
                statusText: 'Service Unavailable',
                headers: { 'Content-Type': 'text/plain' }
              })
          )
        )
    );
    return;
  }

  // HTML: network first, then cached page from offline pack
  if (isNavigationRequest(request)) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => networkResponse)
        .catch(() =>
          caches
            .match(request)
            .then(
              (cached) =>
                cached ||
                caches.match('/survey') ||
                caches.match('/dashboard') ||
                caches.match('/')
            )
        )
    );
    return;
  }

  // Icons / manifest / other static: cache-first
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
