const CACHE = "educational-platform-v8";
const BASE = new URL(self.registration.scope).pathname.replace(/\/$/, "");
const APP_SHELL = [
  `${BASE}/`,
  `${BASE}/manifest.webmanifest`,
  `${BASE}/app-icon.svg`,
  `${BASE}/app-icon-192.png`,
  `${BASE}/app-icon-512.png`,
  `${BASE}/app-icon-180.png`,
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(event.request, copy));
        return response;
      })
      .catch(() => caches.match(event.request).then((response) => response || caches.match(`${BASE}/`)))
  );
});

self.addEventListener("push", (event) => {
  let message = {};
  try { message = event.data?.json() ?? {}; } catch { message = {}; }
  const route = typeof message.route === "string"
    ? /^\/([a-z-]*)(#(?:result|slot)-[0-9a-f-]{36})?$/.exec(message.route)
    : null;
  const url = new URL(route?.[1] ? route[1] + "/" + (route[2] ?? "") : "", self.registration.scope).href;
  event.waitUntil(self.registration.showNotification(message.title || "المنصة التعليمية", {
    body: message.body || "لديك تحديث جديد في المنصة.",
    icon: `${BASE}/app-icon-192.png`,
    badge: `${BASE}/app-icon-192.png`,
    data: { url },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = event.notification.data?.url || self.registration.scope;
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const current = windows.find((client) => client.url.startsWith(self.registration.scope));
    if (current) { await current.focus(); await current.navigate(url); }
    else await self.clients.openWindow(url);
  })());
});
