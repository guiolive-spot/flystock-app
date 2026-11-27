/* FlyStock service worker: offline app shell + background push notifications */
const CACHE = 'flystock-v6';
const SHELL = [
  './', './index.html', './styles.css', './config.js', './manifest.webmanifest',
  './icons/icon.svg', './icons/icon-192.png',
  './js/app.js', './js/firebase.js', './js/data.js', './js/ui.js',
  './js/views/dashboard.js', './js/views/stocks.js', './js/views/stock.js',
  './js/views/forms.js', './js/views/nursery.js', './js/views/activity.js',
  './js/views/admin.js', './js/views/profile.js', './js/views/labels.js', './js/views/import.js', './js/backup.js', './js/views/catalog.js', './js/views/requests.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// Network first for our own files (so updates show up), cache as fallback when offline.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/__/')) return; // Firebase reserved URLs
  // Always check the server for a newer file (bypassing the browser's own cache); page loads need a plain URL fetch
  const fresh = e.request.mode === 'navigate'
    ? fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' })
    : fetch(new Request(e.request, { cache: 'no-cache' }));
  e.respondWith(
    fresh
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html')))
  );
});

// ---- Firebase Cloud Messaging (background push) ----
try {
  importScripts('./config.js');
  const cfg = self.APP_CONFIG;
  if (cfg && cfg.vapidKey && cfg.firebase && !String(cfg.firebase.apiKey).startsWith('PASTE')) {
    importScripts(
      'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
      'https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js'
    );
    firebase.initializeApp(cfg.firebase);
    firebase.messaging(); // messages with a "notification" payload are shown automatically
  }
} catch (err) {
  console.warn('Push not configured', err);
}

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const target = (e.notification.data && e.notification.data.link) || './#/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ('focus' in c) { c.navigate(target); return c.focus(); } }
    return self.clients.openWindow(target);
  }));
});
