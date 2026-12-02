// MotoVeya service worker — receives Web Push events and shows a device
// notification when a new group or private message arrives, even when the
// app is closed. Clicking the notification focuses/opens the app and
// jumps to the relevant conversation.
const APP_NAME = 'MotoVeya';
const NOTIFICATION_ICON = '/icon-192.png';
const NOTIFICATION_BADGE = '/icon-badge-96.png';

// Lightweight app-shell cache. Hashed build assets are served cache-first so the
// shell opens instantly and works offline; navigations stay network-first so a
// new deploy is picked up immediately. API and backend calls are never cached.
const SHELL_CACHE = 'motoveya-shell-v1';
const SHELL_ASSETS = ['/', '/index.html', '/manifest.json', '/icon-192.png', '/icon-badge-96.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== SHELL_CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

const isShellAsset = (request) => ['script', 'style', 'image', 'font'].includes(request.destination);

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Cross-origin requests (maps, media, CDNs) and app API calls pass straight through.
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/functions/') || url.pathname.startsWith('/api/') || url.pathname.startsWith('/entities/')) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const fresh = await fetch(request);
        const cache = await caches.open(SHELL_CACHE);
        cache.put('/index.html', fresh.clone());
        return fresh;
      } catch (e) {
        return (await caches.match('/index.html')) || Response.error();
      }
    })());
    return;
  }

  if (isShellAsset(request)) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      const fresh = await fetch(request);
      if (fresh && fresh.ok) {
        const cache = await caches.open(SHELL_CACHE);
        cache.put(request, fresh.clone());
      }
      return fresh;
    })());
  }
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { body: event.data ? event.data.text() : '' };
  }

  const title = data.title || APP_NAME;
  const conversationId = data.conversationId || null;
  const targetUrl = data.action_url || data.url || (data.type && data.type.startsWith('crowd_clip_') ? '/crowd-clips' : '/community');
  const options = {
    body: (data.body || '').slice(0, 200),
    tag: data.clipId ? `crowd-clip-${data.clipId}` : (conversationId || 'motogo-message'),
    renotify: true,
    icon: NOTIFICATION_ICON,
    badge: NOTIFICATION_BADGE,
    data: {
      conversationId,
      url: targetUrl,
    },
    vibrate: [80, 40, 80],
  };

  event.waitUntil(
    (async () => {
      try {
        // If a page is open and focused, the in-app notification already
        // handles it — skip the system notification to avoid duplicates.
        const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const focused = clients.some((c) => c.focused === true);
        if (focused) return;
        return self.registration.showNotification(title, options);
      } catch (e) {
        return self.registration.showNotification(title, options);
      }
    })()
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const conversationId = event.notification.data && event.notification.data.conversationId;
  const targetUrl = (event.notification.data && event.notification.data.url) || '/community';

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of allClients) {
        if ('focus' in c) {
          await c.focus();
          // Post a navigation message so the app deep-links to the
          // notification's target, whether it's a conversation or a
          // general page (ride invite, event, distress alert, etc.).
          c.postMessage({ type: 'motoveya:navigate', url: targetUrl, conversationId });
          return;
        }
      }
      const newClient = await self.clients.openWindow(targetUrl);
      if (newClient && conversationId) {
        setTimeout(() => {
          try {
            newClient.postMessage({ type: 'motoveya:navigate', url: targetUrl, conversationId });
          } catch (e) {
            /* ignore */
          }
        }, 1500);
      }
    })()
  );
});
