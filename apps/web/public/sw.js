const PUBLIC_CACHE = 'fasohack-public-v1';
const PUBLIC_PRECACHE = ['/', '/hackathons', '/manifest.webmanifest', '/icons/icon-192.svg', '/icons/icon-512.svg'];
const PRIVATE_PREFIXES = [
  '/api/',
  '/dashboard',
  '/profile',
  '/teams',
  '/workspace',
  '/organizer',
  '/jury',
  '/admin',
  '/login',
  '/register',
  '/2fa',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(PUBLIC_CACHE).then((cache) => cache.addAll(PUBLIC_PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PUBLIC_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_ALL_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))),
    );
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (PRIVATE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) return;

  const isPublicRoute =
    url.pathname === '/' ||
    url.pathname.startsWith('/hackathons') ||
    url.pathname.startsWith('/organizations') ||
    url.pathname.startsWith('/icons/') ||
    url.pathname === '/manifest.webmanifest';

  if (!isPublicRoute) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(PUBLIC_CACHE).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request)),
  );
});
