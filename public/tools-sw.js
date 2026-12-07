/* AlloyPress Tools service worker. Scope: /tools only.
   Separate from webpushr-sw.js (root scope), so the two never clash.
   Online only: pages always load from the network (same as the website).
   When there is no connection, it shows public/tools-offline.html instead of a browser error.
   Bump VERSION when you change this file. */
const VERSION = "v2";
const OFFLINE_CACHE = "ap-tools-offline-" + VERSION;
const OFFLINE_URL = "/tools-offline.html";
const OFFLINE_FILES = [OFFLINE_URL, "/icons/icon-192.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(OFFLINE_CACHE);
      await cache.addAll(OFFLINE_FILES.map((u) => new Request(u, { cache: "reload" })));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Removes the old v1 offline copies of every tool page and asset.
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("ap-tools-") && k !== OFFLINE_CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Page loads: network only, offline screen when that fails.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error())
    );
    return;
  }

  // The offline screen's logo, so it shows even with no connection.
  if (url.pathname === "/icons/icon-192.png") {
    event.respondWith(fetch(req).catch(async () => (await caches.match(req)) || Response.error()));
  }
  // Everything else goes straight to the network, exactly like the website.
});