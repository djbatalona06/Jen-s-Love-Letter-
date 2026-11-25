// The service worker: what lets Our Book live on a phone's home screen and open with no internet.
// It sits between the page and the network and decides, for each file, where it comes from.
//
//   The app's own pages, code and styles: the internet first (so a new version shows up right
//     away), and the saved copy when there is no internet.
//   Letters files (data/*.json): the same, internet first.
//   Big pictures, the globe library, icons: the saved copy first (they rarely change), saved the
//     first time they are used. A new VERSION below starts them fresh.
//   Map tiles and fonts: saved as they are seen (never downloaded ahead of time), at most 400 tiles.
//   /api/sync (the two-phone sync): never touched, always the live server.
//
// Change VERSION whenever the files in SHELL or the pictures change.
const VERSION = '2026-11-25.1';
const SHELL_CACHE = 'ob-shell-' + VERSION;
const MEDIA_CACHE = 'ob-media-' + VERSION;
const TILE_CACHE = 'ob-tiles';
const FONT_CACHE = 'ob-fonts';
const MAX_TILES = 400;

// Saved when the app is installed, so the book opens offline from the very first visit.
const SHELL = [
  './', 'index.html', 'admin.html', 'manifest.webmanifest',
  'css/tokens.css', 'css/base.css', 'css/letters.css', 'css/places.css',
  'js/app.js', 'js/admin.js', 'js/bucket.js', 'js/clock.js', 'js/composer.js', 'js/config.js',
  'js/countries.js', 'js/crypto.js', 'js/decor.js', 'js/edits.js', 'js/gate.js', 'js/globe.js',
  'js/ideas.js', 'js/letter-view.js', 'js/letters.js', 'js/lock.js', 'js/merge.js', 'js/pincats.js',
  'js/places.js', 'js/pwa.js', 'js/reveal.js', 'js/store.js', 'js/studio.js', 'js/sun.js',
  'js/sync.js', 'js/util.js',
  'vendor/leaflet/leaflet.js', 'vendor/leaflet/leaflet.css',
  'icons/icon-192.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  'media/earth-poster.jpg',
  'data/letters.sealed.json', 'data/vault.json', 'data/decor.json'
];

const TILE_HOSTS = ['tile.openstreetmap.org', 'tiles.maps.eox.at', 'gibs.earthdata.nasa.gov'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  // One missing file must not stop the whole install, so each is saved on its own.
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => Promise.all(SHELL.map((u) =>
    fetch(u, { cache: 'no-cache' }).then((r) => (r.ok ? c.put(u, r) : null)).catch(() => null)))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys
      .filter((k) => k.startsWith('ob-') && ![SHELL_CACHE, MEDIA_CACHE, TILE_CACHE, FONT_CACHE].includes(k))
      .map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// The page's "Refresh" button on a new version.
self.addEventListener('message', (e) => { if (e.data === 'skip-waiting') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/api/')) return;                       // sync: always live
    if (/^\/(media|vendor|icons)\//.test(url.pathname)) { e.respondWith(savedFirst(req, MEDIA_CACHE)); return; }
    e.respondWith(internetFirst(req));
    return;
  }
  if (TILE_HOSTS.includes(url.hostname)) { e.respondWith(tile(req)); return; }
  if (FONT_HOSTS.includes(url.hostname)) { e.respondWith(savedFirst(req, FONT_CACHE)); }
});

// The internet, or the saved copy if it is slow (4 s) or missing. Pages also fall back to the
// saved book, whatever the ?date= or #tab in the address.
async function internetFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  const net = fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  });
  net.catch(() => {});                  // offline is handled below; no "unhandled" warning
  try {
    return await withTimeout(net, 4000);
  } catch (err) {
    let saved = await cache.match(req, { ignoreSearch: true });
    if (!saved && req.mode === 'navigate') {
      saved = await cache.match(new URL(req.url).pathname.endsWith('admin.html') ? 'admin.html' : 'index.html');
    }
    return saved || net;                // nothing saved: keep waiting for the slow internet
  }
}

async function savedFirst(req, name) {
  const cache = await caches.open(name);
  const saved = await cache.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

// Map tiles: saved as seen. Only readable answers are kept (an opaque one can take megabytes of
// the phone's space), and only the newest MAX_TILES.
async function tile(req) {
  const cache = await caches.open(TILE_CACHE);
  const saved = await cache.match(req);
  if (saved) return saved;
  const res = await fetch(req);
  if (res.ok && res.type === 'cors') {
    await cache.put(req, res.clone());
    trim(cache);
  }
  return res;
}

async function trim(cache) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - MAX_TILES; i++) await cache.delete(keys[i]);
}

function withTimeout(p, ms) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('slow')), ms);
    p.then((v) => { clearTimeout(t); res(v); }, (x) => { clearTimeout(t); rej(x); });
  });
}
