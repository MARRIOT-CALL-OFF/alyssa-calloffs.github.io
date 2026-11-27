/* Room Checklist background helper. It keeps a copy of the app on this phone so it opens with no signal.
   Change VERSION whenever the app's files change; the new copy replaces the old one. */
const VERSION = "1.0.0";
const CACHE = "rooms-" + VERSION;
const FILES = ["./", "index.html", "lake.jpg", "mountain.jpg", "lake-sm.jpg", "mountain-sm.jpg", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(FILES.map(f => new Request(f, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith("rooms-") && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // the trip to the sheet always goes to the web
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req.mode === "navigate" ? "index.html" : req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); }
    catch (e) { return new Response("The room checklist needs signal the first time it opens.", { status: 503, headers: { "Content-Type": "text/plain" } }); }
  })());
});
