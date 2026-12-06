// Service worker tối giản: lưu đệm giao diện tĩnh để mở nhanh; dữ liệu API luôn lấy mới từ máy chủ
const CACHE = 'vivia-shell-v2';
const SHELL = ['/', '/index.html', '/css/app.css', '/js/app.js', '/js/core.js', '/js/layout.js', '/js/site.js', '/js/mystay.js', '/js/account.js', '/js/dash.js', '/js/hotel.js', '/js/admin.js', '/img/favicon.png', '/img/logo-mark.png', '/img/logo-word.png', '/manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  // Ưu tiên mạng, dự phòng bộ đệm khi mất kết nối
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((r) => r || caches.match('/index.html'))));
});
