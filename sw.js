const CACHE = 'syranx-v2';
const SHELL = ['./', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE && k !== 'syranx-shell').map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    if (list.some(c => c.visibilityState === 'visible' && c.focused)) return;
    return self.registration.showNotification(d.title || 'Syranx', { body: d.body || 'Pesan baru', icon: 'icon-192.png', badge: 'badge.png', tag: d.tag || 'dm', renotify: true, vibrate: [140, 70, 140] });
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) return c.focus(); }
    return self.clients.openWindow('./');
  }));
});

// Offline: halaman utama jaringan dulu (maks 4 detik) lalu cache; skrip/gaya/ikon dari cache lebih dulu
const CDN = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'unpkg.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.search.includes('__ping')) return;
  if (req.mode === 'navigate') {
    e.respondWith(new Promise(resolve => {
      let done = false;
      const fallback = () => caches.match('./').then(r => r || caches.match(req)).then(r => { if (!done) { done = true; resolve(r || new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } })); } });
      const t = setTimeout(fallback, 4000);
      fetch(req).then(res => { clearTimeout(t); if (!done) { done = true; resolve(res); } const c = res.clone(); caches.open(CACHE).then(ch => ch.put('./', c)).catch(() => {}); }).catch(() => { clearTimeout(t); fallback(); });
    }));
    return;
  }
  const same = url.origin === self.location.origin && !url.pathname.startsWith('/api/');
  if (same || CDN.includes(url.hostname)) {
    e.respondWith(caches.open(CACHE).then(ch => ch.match(req).then(hit => {
      const net = fetch(req).then(res => { if (res && (res.ok || res.type === 'opaque')) ch.put(req, res.clone()).catch(() => {}); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
});
