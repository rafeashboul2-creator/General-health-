// ==================== Service Worker v20 - المساعد الصحي الذكي ====================
// ارفع رقم الإصدار (v12 -> v13 -> ...) كلما عدّلت ملفات التطبيق على GitHub لتحديث الكاش تلقائياً
const CACHE_NAME = 'health-app-v20';
const PUSH_META_CACHE = 'health-push-meta';
const PUSH_META_KEY = '/__push_meta__';
const DEFAULT_WORKER_URL = 'https://steep-field-be68health-push.rafea-shboul2.workers.dev';
const ASSETS_TO_CACHE = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  './badge.png'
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
          .filter((key) => key.startsWith('health-app-') && key !== CACHE_NAME)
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
    title: 'المساعد الصحي الذكي',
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
    badge: './badge.png',
    dir: 'rtl',
    lang: 'ar',
    tag: payload.tag || 'health-reminder',
    renotify: true,
    vibrate: [180, 80, 180],
    actions: [
      { action: 'open', title: 'سجّل وجبتك' },
      { action: 'dismiss', title: 'إغلاق' }
    ],
    data: { url: payload.url || './' }
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, options)
  );
});

// التعامل مع النقر على الإشعار أو أزراره التفاعلية
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  // زر "إغلاق": يغلق هذا الإشعار فقط محلياً بدون إبلاغ السيرفر أو التأثير على باقي الإشعارات
  if (event.action === 'dismiss') return;

  const scopeUrl = self.registration.scope;
  const rawUrl = event.notification.data && event.notification.data.url;
  let targetUrl = scopeUrl;
  if (rawUrl && rawUrl !== './') {
    try {
      const parsedUrl = new URL(rawUrl, scopeUrl);
      if (parsedUrl.origin === self.location.origin) {
        targetUrl = parsedUrl.href;
      }
    } catch (e) {}
  }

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

function urlBase64ToUint8ArraySW(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function readPushMetaFromIDB() {
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open('health-push-meta-db', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('meta')) {
          req.result.createObjectStore('meta');
        }
      };
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction('meta', 'readonly');
          const getReq = tx.objectStore('meta').get('push_meta');
          getReq.onsuccess = () => {
            const val = getReq.result || null;
            try { db.close(); } catch (e) {}
            resolve(val);
          };
          getReq.onerror = () => {
            try { db.close(); } catch (e) {}
            resolve(null);
          };
        } catch (e) {
          try { db.close(); } catch (err) {}
          resolve(null);
        }
      };
      req.onerror = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}

async function readPushMeta() {
  const fromIdb = await readPushMetaFromIDB();
  if (fromIdb && fromIdb.deviceId) return fromIdb;
  try {
    const cache = await caches.open(PUSH_META_CACHE);
    const res = await cache.match(PUSH_META_KEY);
    if (!res) return {};
    return await res.json();
  } catch (e) {
    return {};
  }
}

// إعادة تجديد الاشتراك تلقائياً وإبلاغ Cloudflare فوراً عند تدوير مفتاح الإشعارات بالخلفية
self.addEventListener('pushsubscriptionchange', (event) => {
  event.waitUntil((async () => {
    try {
      const meta = await readPushMeta();
      const workerUrl = (meta.workerUrl || DEFAULT_WORKER_URL).replace(/\/+$/, '');
      const deviceId = meta.deviceId;
      if (!deviceId || !workerUrl) return;

      let newSub = event.newSubscription || null;
      if (!newSub) {
        let subscribeOpts = event.oldSubscription ? event.oldSubscription.options : null;
        if (!subscribeOpts || !subscribeOpts.applicationServerKey) {
          const keyRes = await fetch(`${workerUrl}/api/public-key`);
          const keyData = await keyRes.json().catch(() => null);
          if (!keyRes.ok || !keyData || !keyData.publicKey) return;
          subscribeOpts = {
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8ArraySW(keyData.publicKey)
          };
        }
        newSub = await self.registration.pushManager.subscribe(subscribeOpts);
      }

      if (newSub) {
        await fetch(`${workerUrl}/api/subscribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId, subscription: newSub.toJSON() })
        });
      }
    } catch (e) {
      // صامت في الخلفية
    }
  })());
});
