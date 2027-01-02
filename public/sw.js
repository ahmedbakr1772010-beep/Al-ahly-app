const CACHE_NAME = 'ahly-portal-v22';
const DEFAULT_ICON = '/icons/icon-192.png?v=9';
const DEFAULT_BADGE = '/icons/ahly-crest.png?v=9';
const EMPTY_ICON = '/icons/empty-192.png?v=1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll(['/', DEFAULT_BADGE, DEFAULT_ICON, EMPTY_ICON]).catch(() => {})
      )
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
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.pathname.startsWith('/api/')) {
    return;
  }
  if (event.request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cached = await caches.match('/');
        const networkFetch = fetch(event.request, {cache: 'no-store'}).then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy)).catch(() => {});
          }
          return res;
        });

        if (!cached) {
          return networkFetch;
        }

        return Promise.race([
          networkFetch.catch(() => cached),
          new Promise((resolve) => setTimeout(() => resolve(cached), 900)),
        ]);
      })()
    );
    return;
  }
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});

function safeAssetUrl(raw, fallback) {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  const trimmed = raw.trim();
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // Ignore invalid URL
  }
  return fallback;
}

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json() || {};
    } catch {
      payload = {body: event.data.text()};
    }
  }

  const title = typeof payload.title === 'string' && payload.title.trim()
    ? payload.title.trim()
    : 'النادي الأهلي';
  const body = typeof payload.body === 'string' ? payload.body.trim() : '';
  const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
  const tag = typeof payload.tag === 'string' && payload.tag.trim()
    ? payload.tag.trim()
    : `ahly-${Date.now()}`;

  const options = {
    body,
    icon: safeAssetUrl(payload.icon, EMPTY_ICON),
    badge: safeAssetUrl(payload.badge, DEFAULT_BADGE),
    tag,
    renotify: Boolean(payload.renotify ?? true),
    vibrate: Array.isArray(payload.vibrate) ? payload.vibrate : [150, 80, 150],
    dir: payload.dir === 'ltr' ? 'ltr' : 'rtl',
    lang: payload.lang === 'en' ? 'en' : 'ar',
    data,
  };
  if (typeof payload.image === 'string' && payload.image.trim()) {
    const safeImg = safeAssetUrl(payload.image, '');
    if (safeImg) options.image = safeImg;
  }
  if (Array.isArray(payload.actions) && payload.actions.length > 0) {
    const validActions = payload.actions
      .filter((a) => a && typeof a.action === 'string' && typeof a.title === 'string' && a.title.trim())
      .slice(0, 2)
      .map((a) => ({action: a.action, title: a.title.trim().slice(0, 32)}));
    if (validActions.length > 0) options.actions = validActions;
  }

  event.waitUntil(
    self.registration.showNotification(title, options).catch(() =>
      self.registration
        .showNotification(title, {
          body,
          icon: EMPTY_ICON,
          badge: DEFAULT_BADGE,
          tag,
          renotify: true,
          dir: options.dir,
          lang: options.lang,
          data,
        })
        .catch(() => {})
    )
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const validTabs = ['details', 'events', 'videos', 'lineup', 'stats'];
  const matchTab = validTabs.includes(data.matchTab) ? data.matchTab : 'events';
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
          } else if (data.matchId) {
            client.postMessage({
              type: 'OPEN_MATCH_EVENTS',
              matchId: data.matchId,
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

self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    fetch('/api/push/public-key')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!json || typeof json.publicKey !== 'string') return null;
        const padding = '='.repeat((4 - (json.publicKey.length % 4)) % 4);
        const base64 = (json.publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
        const raw = self.atob(base64);
        const key = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) key[i] = raw.charCodeAt(i);
        return self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: key,
        });
      })
      .then((subscription) => {
        if (!subscription) return null;
        return fetch('/api/push/subscribe', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({subscription: subscription.toJSON()}),
        });
      })
      .catch(() => {})
  );
});
