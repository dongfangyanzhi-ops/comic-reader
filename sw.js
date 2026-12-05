// Offline cache. The page: network first (3s), then the saved copy. Everything else: answer from the cache at once,
// refresh it from the network in the background.
// Bump VERSION when the file list changes.
const VERSION = 'comic-reader-v34';
const FILES = ['./', './index.html', './manifest.webmanifest', './seal-64.png', './seal-180.png', './seal-192.png', './seal-512.png', './seal-maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin) return;
  // the page itself: newest from the network first, so one refresh is enough to get an update; the saved copy
  // only when the network doesn't answer within 3 seconds (offline, or a very slow connection)
  if (req.mode === 'navigate') {
    e.respondWith(caches.open(VERSION).then(async cache => {
      const net = fetch(req, { cache: 'no-cache' }).then(res => {
        if (res.ok) cache.put('./', res.clone());
        return res;
      }).catch(() => null);
      e.waitUntil(net);
      const res = await Promise.race([net, new Promise(r => setTimeout(() => r(null), 3000))]);
      return res || (await cache.match('./')) || (await cache.match('./index.html')) || (await net) || Response.error();
    }));
    return;
  }
  e.respondWith(caches.open(VERSION).then(async cache => {
    const hit = await cache.match(req, { ignoreSearch: true });
    // past the browser's own cache (GitHub Pages lets it keep files for 10 minutes), or an update could take that long
    const net = fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    e.waitUntil(net);
    return hit || (await net) || (req.mode === 'navigate' ? cache.match('./index.html') : Response.error());
  }));
});
