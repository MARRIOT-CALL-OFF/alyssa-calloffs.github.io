/* Call Off List background helper. Keeps a copy of the app on this phone so it opens with no signal,
   and on Android sends waiting changes to the master sheet by itself once there's service, even with the app closed.
   A new version (the line below changes) replaces the old copy. */
const VERSION = "2026.12.29-2a81fc";
importScripts("config.js", "sync-core.js");
const CACHE = "co-" + VERSION;
const FILES = ["./", "index.html", "app.js", "sync-core.js", "config.js", "manifest.webmanifest",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"];
const SCOPE = new URL(self.registration.scope);
const PAGES = new Set([SCOPE.pathname, SCOPE.pathname + "index.html"]);
const OWN = new Set(FILES.map(f => new URL(f, SCOPE).pathname));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Straight from the web, not the browser's short-term cache, so a new version is really new.
    await cache.addAll(FILES.map(f => new Request(f, { cache: "reload" })));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith("co-") && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
// The app's page and files come from the copy on the phone; a new version arrives when this file changes.
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // the master sheet always goes to the web
  if (req.mode === "navigate") {
    if (!PAGES.has(url.pathname)) return;
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const page = await cache.match("index.html");
      if (page) return page;
      try { return await fetch(req); } catch (e) { return new Response("Call Off List needs signal the first time it opens.", { status: 503, headers: { "Content-Type": "text/plain" } }); }
    })());
    return;
  }
  if (!OWN.has(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreSearch: true });
    return hit || fetch(req);
  })());
});
// Android: the browser wakes this up once there's signal again.
self.addEventListener("sync", event => {
  if (event.tag !== "co-push") return;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (wins.some(w => w.visibilityState === "visible")) return;   // an open app sends its own
    const r = await COSync.withLock(() => COSync.syncAll({ timeout: 40000 }));
    wins.forEach(w => w.postMessage({ t: "synced" }));
    if (r && !r.ok && r.offline) throw new Error("No signal yet");   // the browser tries again later
  })());
});
