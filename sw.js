// ==================== Service Worker - المساعد الصحي الذكي ====================
// ارفع رقم الإصدار (v2 -> v3 -> ...) كلما عدّلت ملفات التطبيق على GitHub لتحديث الكاش تلقائياً
const CACHE_NAME = 'health-app-v12';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(ASSETS_TO_CACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // لا نخزّن طلبات API الخارجية في الكاش
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const networkFetch = fetch(event.request)
        .then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});

// ==================== استقبال إشعارات Web Push الحقيقية ====================
self.addEventListener('push', (event) => {
  let payload = {
    title: 'المساعد الصحي الذكي 🥗',
    body: 'تذكير بمتابعة وجباتك اليوم!',
    url: './',
    tag: 'health-reminder'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch (e) {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: './icon.png',
    badge: './icon.png',
    dir: 'rtl',
    lang: 'ar',
    tag: payload.tag || 'health-reminder',
    renotify: true,
    vibrate: [180, 80, 180],
    data: { url: payload.url || './' }
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, options)
  );
});

// فتح التطبيق عند النقر على الإشعار
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const scopeUrl = self.registration.scope;
  const rawUrl = event.notification.data && event.notification.data.url;
  const targetUrl = (rawUrl && rawUrl !== './') ? new URL(rawUrl, scopeUrl).href : scopeUrl;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.startsWith(scopeUrl) && 'focus' in client) {
          return client.focus();
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// إعادة تجديد الاشتراك تلقائياً إذا قام النظام بتدوير رمز الإشعارات في الخلفية
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil(
    self.registration.pushManager.subscribe(
      event.oldSubscription ? event.oldSubscription.options : { userVisibleOnly: true }
    ).catch(() => {})
  );
});
