const CACHE = "fwz-v318";
const FILES = ["./", "index.html", "style.css", "app.js", "data.enc", "lock.js", "sync.js", "ao.js", "games.js", "logo.jpg", "adl-seite.jpg", "joystick.html", "haus.enc", "face.png", "three.min.js", "fx/leiter-body.png", "fx/leiter-korb.png", "fx/leiter-lad0.png", "fx/leiter-lad1.png", "fx/leiter-lad2.png", "fx/leiter-lad3.png", "manifest.webmanifest", "icon-512.png", "icon-180.png", "fz.enc", "psa.enc", "psa-hose.enc", "psa-polo.enc", "psa-soft.enc", "psa-grad.enc", "psa-haut.enc", "hautle/weste.jpg",
  "grad/a1.jpg", "grad/a2.jpg", "grad/a3.jpg", "grad/a4.jpg", "grad/a5.jpg", "grad/a6.jpg", "grad/a7.jpg", "grad/a8.jpg", "grad/a9.jpg", "grad/a10.jpg", "grad/a11.jpg", "grad/g2.jpg", "grad/g3.jpg", "grad/g4.jpg", "grad/g5.jpg", "grad/g6.jpg", "grad/g7.jpg", "grad/g8.jpg", "grad/g9.jpg", "grad/g10.jpg", "grad/g11.jpg", "grad/k1.jpg", "grad/k2.jpg", "grad/k3.jpg", "grad/k4.jpg", "grad/k5.jpg", "grad/k6.jpg", "grad/k7.jpg", "grad/k8.jpg", "grad/k9.jpg", "grad/k10.jpg", "grad/k11.jpg", "psa-m20.jpg", "psa-m25.jpg", "pdfjs/pdf.min.mjs", "pdfjs/pdf.worker.min.mjs"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  if (new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
