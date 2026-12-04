/* AlloyPress Tools service worker. Scope: /tools only.
   Separate from webpushr-sw.js (root scope), so the two never clash.
   Bump VERSION when you change this file's caching rules. */
const VERSION = "v1";
const PAGES = "ap-tools-pages-" + VERSION;
const ASSETS = "ap-tools-assets-" + VERSION;

const TOOL_PAGES = [
  "/tools",
  "/tools/word-counter",
  "/tools/case-converter",
  "/tools/ai-text-cleaner",
  "/tools/text-compare",
  "/tools/markdown-viewer",
  "/tools/markdown-to-pdf",
  "/tools/pdf-to-markdown",
];
const STATIC = ["/icons/icon-192.png", "/icons/icon-512.png", "/tools.webmanifest"];
const NAV_TIMEOUT_MS = 4000;

/* Same-origin JS/CSS/fonts referenced by a page's HTML, so tools open offline after install. */
function assetUrls(html) {
  const out = new Set();
  const re = /(?:src|href)=["'](\/[^"'#?]+\.(?:m?js|css|woff2?))(?:\?[^"']*)?["']/g;
  let m;
  while ((m = re.exec(html))) out.add(m[1]);
  return [...out];
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const pages = await caches.open(PAGES);
      const assets = await caches.open(ASSETS);
      const found = new Set(STATIC);

      await Promise.allSettled(
        TOOL_PAGES.map(async (url) => {
          const res = await fetch(url, { cache: "reload" });
          if (!res.ok) return;
          await pages.put(url, res.clone());
          assetUrls(await res.text()).forEach((u) => found.add(u));
        })
      );
      await Promise.allSettled(
        [...found].map(async (u) => {
          const res = await fetch(u, { cache: "reload" });
          if (res.ok) await assets.put(u, res);
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keep = [PAGES, ASSETS];
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith("ap-tools-") && !keep.includes(k)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })()
  );
});

function timeout(ms) {
  return new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), ms));
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGES);
  try {
    const res = await Promise.race([fetch(request), timeout(NAV_TIMEOUT_MS)]);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch {
    const hit = (await cache.match(request, { ignoreSearch: true })) || (await cache.match("/tools"));
    if (hit) return hit;
    return new Response("You are offline.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSETS);
  const hit = await cache.match(request);
  const net = fetch(request)
    .then((res) => {
      if (res.ok && res.status === 200) cache.put(request, res.clone());
      return res;
    })
    .catch(() => null);
  return hit || (await net) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // GTM, AdSense, Webpushr, media CDN: never touch
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/_next/image")) return;

  if (req.mode === "navigate") {
    event.respondWith(networkFirstPage(req));
    return;
  }
  event.respondWith(staleWhileRevalidate(req));
});