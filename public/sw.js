const CACHE_NAME = "utiliora-shell-v1";
const OFFLINE_URL = "/offline.html";
const APP_SHELL = [
  "/",
  "/tools",
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/branding/utiliora-mark-96.png",
  "/branding/utiliora-logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const requestUrl = new URL(request.url);
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone)).catch(() => undefined);
          return response;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_NAME);
          return (await cache.match(request)) || (await cache.match(OFFLINE_URL));
        }),
    );
    return;
  }

  if (requestUrl.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const networkResponse = fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type !== "opaque") {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => cachedResponse);

      return cachedResponse || networkResponse;
    }),
  );
});

self.addEventListener("message", (event) => {
  const payload = event.data;
  if (!payload || payload.type !== "SHOW_NOTIFICATION") return;

  const title = payload.title || "Utiliora";
  const options = payload.options || {};
  self.registration.showNotification(title, {
    icon: "/icons/icon-192.png",
    badge: "/icons/favicon-48x48.png",
    tag: "utiliora-pwa",
    ...options,
  });
});

self.addEventListener("notificationclick", (event) => {
  // Only handle Utiliora's own notifications; leave others (e.g. Monetag) to their handlers.
  if (event.notification?.tag !== "utiliora-pwa") return;
  event.notification.close();
  const targetUrl = event.notification?.data?.url || "/tools";

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          if ("navigate" in client) {
            client.navigate(targetUrl);
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});

// --- Monetag (Multitag) — required for site verification & ad delivery. Do not remove. ---
// Loaded last so Utiliora's fetch/offline handlers above register first.
// Wrapped in try/catch so an ad blocker blocking the script can't break PWA install.
self.options = {
    "domain": "5gvci.com",
    "zoneId": 12252666
}
self.lary = ""
try {
  importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw')
} catch (e) {
  // ignore — Monetag script unavailable
}
