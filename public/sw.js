// Service worker: casca offline, rede primeiro para a API e notificações push
const V = 'office-v1', SHELL = ['/', '/index.html', '/ui.css', '/manifest.json', '/icon-192.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url); if (r.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(r).then((res) => { if (res.ok) { const c = res.clone(); caches.open(V).then((k) => k.put(r, c)); } return res; }).catch(() => caches.match(r).then((m) => m || caches.match('/index.html'))));
});
self.addEventListener('push', (e) => {
  let d = {}; try { d = e.data.json(); } catch { d = { title: 'Escritório', body: e.data?.text() || '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Escritório na Cobertura', { body: d.body || '', icon: '/icon-192.png', badge: '/icon-192.png', data: d.data || {}, tag: d.data?.tag }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close(); const url = e.notification.data?.url || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => { const c = cs[0]; return c ? c.focus() : self.clients.openWindow(url); }));
});
