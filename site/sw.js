// Offline support: the app shell is cached so DigiPhone opens without a
// connection. Network first, so a new deploy is picked up when online.
// Sprites are not here: they live in IndexedDB (see tamadigi/loader.js).
const CACHE = 'digiphone-v2';  // bump to force a refresh of the shell
const SHELL = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'tamadigi/', 'tamadigi/index.html', 'tamadigi/loader.js',
  'tamadigi/tamadigi.js', 'tamadigi/tamadigi.wasm',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request)));
});
