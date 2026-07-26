const CACHE_NAME = 'profiloox-survey-v3';
const ASSETS_TO_CACHE = [
  '/',
  '/dashboard',
  '/survey',
  '/records',
  '/settings',
  '/m/survey',
  '/manifest.json',
  '/profiloo.png'
];

// Save the pages so the app opens without internet
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS_TO_CACHE);
    }).then(() => self.skipWaiting())
  );
});

// Clear out pages saved by older versions of the app
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keyList) => {
      return Promise.all(
        keyList.map((key) => {
          if (key !== CACHE_NAME) {
            return caches.delete(key);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Show the saved copy right away, then refresh it in the background
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never serve saved copies of data requests; those are handled by the app itself
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      const fetchPromise = fetch(event.request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200 && networkResponse.type === 'basic') {
          const responseToCache = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseToCache);
          });
        }
        return networkResponse;
      }).catch(() => {
        return cachedResponse;
      });

      return cachedResponse || fetchPromise;
    })
  );
});
