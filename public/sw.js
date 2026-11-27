// Offline support. The placeholders are replaced at build time (see astro.config.mjs).
const VERSION = '__VERSION__';
const PRECACHE = ['__PRECACHE__'];
const CACHE = `effleure-${VERSION}`;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      // "reload" bypasses the HTTP cache so a new version never stores stale files.
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key.startsWith('effleure-') && key !== CACHE).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      // ignoreVary: module scripts send an Origin header that the precache requests did not have.
      const options = { ignoreSearch: true, ignoreVary: true };
      if (request.mode === 'navigate') {
        // Content shared with the app stays on the device: it is never sent to the server.
        if (['title', 'text', 'url'].some((name) => url.searchParams.has(name))) {
          return (await cache.match('/', options)) ?? fetch('/');
        }
        // Network first, so an online visit never shows an outdated page.
        // Offline, the requested page if it is cached, otherwise the app.
        return fetch(request).catch(
          async () => (await cache.match(request, options)) ?? (await cache.match('/', options)) ?? Response.error(),
        );
      }
      // Built assets have a content hash in their name: the cache can be trusted.
      return (await cache.match(request, options)) ?? fetch(request);
    }),
  );
});
