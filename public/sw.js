const CACHE_NAME = 'ahly-portal-v2';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['/']).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/')) {
    return;
  }
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const matchTab = data.matchTab === 'lineup' ? 'lineup' : 'events';
  const targetUrl = data.articleId
    ? `/?articleId=${encodeURIComponent(data.articleId)}`
    : data.matchId
      ? `/?matchId=${encodeURIComponent(data.matchId)}&matchTab=${matchTab}`
      : '/';

  event.waitUntil(
    self.clients.matchAll({type: 'window', includeUncontrolled: true}).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus();
          if (data.articleId) {
            client.postMessage({
              type: 'OPEN_ARTICLE',
              articleId: data.articleId,
            });
          } else {
            client.postMessage({
              type: 'OPEN_MATCH_EVENTS',
              matchId: data.matchId || null,
              matchTab,
            });
          }
          return;
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
