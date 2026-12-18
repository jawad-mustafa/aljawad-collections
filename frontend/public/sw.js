/* Al Jawad Collections service worker: keeps images, fonts and built files in the browser's
   cache, so repeat visits load them from the device instead of the network.
   Change VERSION to throw away the old caches after replacing images with the same names. */
const VERSION = 'v1';
const IMAGES = `ajc-images-${VERSION}`;
const STATIC = `ajc-static-${VERSION}`;
const MAX_IMAGES = 120;

// The brand's own pictures, saved on first visit so every page shows them at once
const PRECACHE = [
  '/brand/logo-maroon.png', '/brand/logo-white.png', '/brand/mark-maroon.png', '/brand/mark-white.png', '/brand/banner.webp',
  ...['oud-al-royale', 'sultan-e-sehar', 'eternelle', 'pehchan', 'fleurea'].flatMap((s) => [`/products/${s}.webp`, `/posters/${s}.webp`]),
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(IMAGES).then((cache) => Promise.allSettled(PRECACHE.map((url) => cache.add(url)))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ajc-') && k !== IMAGES && k !== STATIC).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const isImage = (req, url) =>
  req.destination === 'image' || /\.(webp|png|jpe?g|avif|gif|svg)$/i.test(url.pathname);
// Supabase Storage public files (admin-uploaded product images)
const isSupabaseImage = (url) => url.hostname.endsWith('.supabase.co') && url.pathname.includes('/storage/v1/object/public/');
// Vite's built files have a content hash in their names, so they never change
const isBuiltFile = (url) => url.origin === self.location.origin && url.pathname.startsWith('/assets/');

async function cacheFirst(cacheName, request, limit) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok || res.type === 'opaque') {
    cache.put(request, res.clone());
    if (limit) trim(cache, limit);
  }
  return res;
}

async function trim(cache, limit) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - limit; i += 1) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.pathname.startsWith('/api/')) return; // data always comes from the server

  if ((url.origin === self.location.origin && isImage(request, url)) || isSupabaseImage(url)) {
    event.respondWith(cacheFirst(IMAGES, request, MAX_IMAGES).catch(() => fetch(request)));
  } else if (isBuiltFile(url)) {
    event.respondWith(cacheFirst(STATIC, request, 200).catch(() => fetch(request)));
  }
});
