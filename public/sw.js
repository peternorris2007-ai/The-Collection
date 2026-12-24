// The Collection: offline support.
// The app itself is kept on the device so it opens in a cellar with no signal.
// Cellar data is not handled here; it lives in IndexedDB on the device.
const VERSION = 'tc-v14';
const SHELL = [
  './',
  'help.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-32.png'
];
// The manual's pictures (used in help.js). A missing one must not stop the app itself from installing.
const HELP = [
  'sync-off', 'sync-code', 'mock-safari', 'mock-icon', 'mock-share', 'mock-add', 'mock-home',
  'rack-edit', 'add-1', 'add-2', 'add-3', 'bottle', 'drink-list', 'edit-1',
  'edit-2', 'spirits', 'dinner', 'overview', 'overview-value', 'move-1', 'move-2',
  'move-3', 'move-4', 'across-1', 'across-2', 'across-3', 'backups', 'own-backup',
  'soon-note', 'remind-off', 'remind-on', 'key-before', 'key-after', 'ai-filled'
].map(n => `help/${n}.webp`);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(HELP.map(u => c.add(u)))));
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'tc-fonts').map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Google Fonts: keep a copy so the type looks right offline.
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open('tc-fonts').then(async c => {
      const hit = await c.match(req);
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }

  if (url.origin !== location.origin) return;
  // The sync service is always fetched live, never from the copy on the device.
  if (url.pathname.startsWith('/api/')) return;

  // The app: open instantly from the copy on the device, and fetch any update in the background.
  e.respondWith(caches.open(VERSION).then(async c => {
    const key = req.mode === 'navigate' ? './' : req;
    const hit = await c.match(key, { ignoreSearch: req.mode === 'navigate' });
    const net = fetch(req).then(r => { if (r.ok && !r.redirected) c.put(key, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});

// Drink-soon reminders: the server sends one on the 1st of each month (src/reminders.js).
self.addEventListener('push', e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(m.title || 'The Collection', {
    body: m.body || 'Some wines should be drunk soon.',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: m.tag || 'drink-soon',
    data: { url: m.url || '/#drink' },
  }));
});

// Tapping it opens the app on Drink now
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/#drink', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (new URL(c.url).origin === self.location.origin && 'focus' in c) { c.postMessage({ go: 'drink' }); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
