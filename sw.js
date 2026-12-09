const CACHE = "pelita-v2"; // naikkan versi setiap kali kode diubah
const SHELL = ["./", "index.html", "style.css", "manifest.json", "icon.svg",
  "js/config.js", "js/app.js", "js/engine.js", "js/puzzles.js", "js/store.js",
  "data/opportunities.json"];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(new Request(u, { cache: "reload" })))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const timeout = ms => new Promise((_, rej) => setTimeout(rej, ms));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  // Data peluang: utamakan versi terbaru (maks 3 detik), cadangan dari cache
  if (url.pathname.endsWith("/opportunities.json")) {
    e.respondWith(
      Promise.race([fetch(req), timeout(3000)])
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req).then(r => r || Response.error()))
    );
    return;
  }

  // Selain itu: cache dulu, jaringan sebagai cadangan
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(hit =>
      hit || fetch(req).catch(() =>
        req.mode === "navigate" ? caches.match("index.html") : Response.error()))
  );
});
