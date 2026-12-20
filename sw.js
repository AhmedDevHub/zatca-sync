/* ZATCA sync - offline shell */
var VERSION = 'zatca-sync-6799bd5e38';
/* the document readers: big, immutable for a build, and needed on every scan.
   cached on first use (or warmed from the app) and then always served from here. */
var VENDOR = [
  'vendor/pdf.min.mjs', 'vendor/pdf.worker.min.mjs',
  'vendor/tesseract/tesseract.min.js', 'vendor/tesseract/worker.min.js',
  'vendor/tesseract/tesseract-core-simd-lstm.wasm.js',
  'vendor/tesseract/tesseract-core-lstm.wasm.js',
  'vendor/tesseract/ara.traineddata.gz', 'vendor/tesseract/eng.traineddata.gz'
];
/* the reader is ~12 MB. It must survive a redeploy: a new build only changes the
   shell, never the reader, so the reader lives in its own cache with a stable name. */
var VENDOR_CACHE = 'zatca-sync-vendor-1';
var ROOT = new URL('./', self.location).pathname;
var SHELL = [
  ROOT, ROOT + 'index.html', ROOT + 'app.css', ROOT + 'app.js', ROOT + 'core.js',
  ROOT + 'xlsx.js', ROOT + 'i18n.js', ROOT + 'manifest.webmanifest',
  ROOT + 'icons/icon-192.png', ROOT + 'icons/icon-512.png',
  ROOT + 'icons/icon-maskable-512.png', ROOT + 'icons/apple-touch-icon.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VERSION).then(function (c) {
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERSION && k !== VENDOR_CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* keep the readers on the device: one fetch, then cache-first for this build */
function warmReader() {
  return caches.open(VENDOR_CACHE).then(function (c) {
    return Promise.all(VENDOR.map(function (rel) {
      var u = ROOT + rel;
      return c.match(u).then(function (hit) {
        if (hit) return null;
        return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
      });
    }));
  });
}

self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d && d.type === 'warm-reader') e.waitUntil(warmReader());
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // pdf.js and tesseract never change within a build: serve them from the cache
  if (url.pathname.indexOf(ROOT + 'vendor/') === 0) {
    e.respondWith(
      caches.open(VENDOR_CACHE).then(function (c) {
        return c.match(req).then(function (hit) {
          if (hit) return hit;
          return fetch(req).then(function (res) {
            if (res && res.status === 200) { var copy = res.clone(); c.put(req, copy); }
            return res;
          });
        });
      })
    );
    return;
  }
  // documents library is large: cache on first use, serve cache-first afterwards
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put(ROOT + 'index.html', copy); });
        return res;
      }).catch(function () {
        return caches.match(ROOT + 'index.html').then(function (r) { return r || caches.match(ROOT); });
      })
    );
    return;
  }
  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.status === 200 && res.type === 'basic') {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match(ROOT + 'index.html'); });
    })
  );
});
