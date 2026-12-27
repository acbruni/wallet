const CACHE = "wallet-v95";
async function prepare() {
  const cache = await caches.open(CACHE);
  await cache.addAll([new Request("./", { cache: "reload" }), "./manifest.webmanifest", "./icon-192.png?v=4"]);
  const html = await (await cache.match("./")).text();
  const assets = [...new Set(html.match(/\.\/assets\/[\w.-]+\.(?:js|css)/g) ?? [])];
  await cache.addAll(assets);
  for (const path of assets.filter((a) => a.endsWith(".css"))) {
    const css = await (await cache.match(path)).text();
    const fonts = [...css.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)].map((m) => new URL(m[1], new URL(path, self.location.href)).href);
    await Promise.allSettled([...new Set(fonts)].map((f) => cache.add(f)));
  }
}
self.addEventListener("install", (e) => {
  e.waitUntil(prepare().then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.includes("/assets/")) {
    e.respondWith(
      caches.match(e.request, { ignoreVary: true }).then((hit) => hit || fetch(e.request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request, copy));
        }
        return res;
      })),
    );
    return;
  }
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(e.request.mode === "navigate" ? "./" : e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreVary: true }).then((hit) => hit || caches.match("./", { ignoreVary: true }))),
  );
});
