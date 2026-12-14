/* TruDaze service worker. GD, 2026-12-14: "let's make the app work offline."
   It keeps a copy of the app's own files (the page, its script, its styles, its icons) so TruDaze opens with no
   signal, and the body marks and the doctor page work in a doctor's office with a weak signal. It never keeps
   anything personal: the marks are in the phone's own storage, and /api answers are never stored here.
   Network first: with a signal he always gets the newest app; the kept copy is used only when there is none. */
var CACHE = 'trudaze-app-v1';
var SHELL = ['/app/', '/app/app.js', '/app/lib.js', '/app/app.css', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.indexOf('/api/') === 0) return;
  var isApp = r.mode === 'navigate' ? (u.pathname === '/app' || u.pathname.indexOf('/app/') === 0) : SHELL.indexOf(u.pathname) >= 0;
  if (!isApp) return;
  var key = r.mode === 'navigate' ? '/app/' : u.pathname;
  e.respondWith(fetch(r).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(key, copy); }); }
    return res;
  }).catch(function () { return caches.match(key); }));
});
