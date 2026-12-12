const version="aa1bf058d55efc2cf0c0", files=["desk.svg","icon-192.png","icon-512.png","index.html","manifest.webmanifest","assets/access-abef0bbfc86d936598e6.js","assets/manrope-cyrillic-wght-normal-DfGDO6bq.woff2","assets/manrope-greek-wght-normal-DYTlBpHj.woff2","assets/manrope-latin-ext-wght-normal-C-cYlMBm.woff2","assets/manrope-latin-wght-normal-B6Sd7_ZV.woff2","assets/manrope-vietnamese-wght-normal-CYN2vEce.woff2","assets/pdf.worker.min-CIqJB0yW.mjs","assets/portal-ba1cfecfb572b365d9c8.bin","assets/style-BS4XuXvA.css"];
const base = self.registration.scope;
const prefix = "kodologia:" + base + ":";
const name = prefix + version;
const urls = files.map((file) => new URL(file, base).href);
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(name)
      .then((cache) =>
        cache.addAll(urls.map((url) => new Request(url, { cache: "reload" }))),
      ),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const id of await caches.keys())
        if (id.startsWith(prefix) && id !== name) await caches.delete(id);
      await self.clients.claim();
    })(),
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const address = new URL(req.url);
  address.hash = "";
  const url = address.href === base ? base + "index.html" : address.href;
  if (!urls.includes(url)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(name);
      if (req.mode === "navigate") {
        try {
          const response = await fetch(req);
          if (response.ok) return response;
        } catch {}
      }
      return (await cache.match(url, { ignoreVary: true })) || fetch(req);
    })(),
  );
});
