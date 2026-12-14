// Service worker — Random Workshop · Copyright © SRISP 2026
const CACHE = 'randomworkshop-v3.1.0';
// Hanya file kecil halaman konsumen yang dipasang di awal (±150 KB) supaya ringan di HP.
// File aplikasi staf & library PDF baru diunduh/di-cache saat benar-benar dipakai.
const SHELL = [
  './', './index.html', './style.css', './home.js', './util.js', './tracking.js', './version.js', './theme.js', './pwa.js',
  './ledclock.js', './firebase-config.js', './logo-dark.png', './logo-light.png', './favicon.png', './icon-192.png', './manifest.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Library Firebase & font: cache-first (jarang berubah)
  if (url.hostname === 'www.gstatic.com' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
    return;
  }

  // File aplikasi sendiri: network-first agar update dari GitHub langsung terpakai
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit
        || (req.mode === 'navigate' ? caches.match(/staf\.html/.test(url.pathname) ? './staf.html' : './index.html') : undefined))
        .then((r) => r || Response.error()))
    );
  }
  // Permintaan lain (Firestore, Auth) tidak disentuh
});

// ---- Notifikasi push (dikirim Cloud Function saat booking masuk) ----
self.addEventListener('push', (e) => {
  let p = {};
  try { p = e.data ? e.data.json() : {}; } catch { p = { data: { body: e.data?.text?.() || '' } }; }
  const d = { ...(p.notification || {}), ...(p.data || {}) };
  e.waitUntil((async () => {
    // Jika aplikasi sedang terbuka & difokus, aplikasi sendiri yang membunyikan notifikasi
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.some((w) => w.focused)) return;
    await self.registration.showNotification(d.title || 'Random Workshop', {
      body: d.body || 'Ada booking servis baru', icon: 'icon-192.png', badge: 'icon-192.png',
      tag: d.tag || 'booking', renotify: true, vibrate: [200, 100, 200, 100, 300], data: { url: d.url || './staf.html#booking' },
    });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || './staf.html', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope)) { await w.focus(); try { await w.navigate(url); } catch {} return; }
    }
    await self.clients.openWindow(url);
  })());
});
