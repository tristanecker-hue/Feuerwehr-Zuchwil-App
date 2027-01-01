const CACHE = "fwz-v384";
const FILES = ["./", "index.html", "style.css", "app.js", "data.enc", "lock.js", "sync.js", "ao.js", "games.js", "logo.jpg", "adl-seite.jpg", "joystick.html", "haus.enc", "face.png", "three.min.js", "fx/leiter-body.png", "fx/leiter-korb.png", "fx/leiter-lad0.png", "fx/leiter-lad1.png", "fx/leiter-lad2.png", "fx/leiter-lad3.png", "manifest.webmanifest", "icon-512.png", "icon-180.png", "fz.enc", "psa.enc", "psa-hose.enc", "psa-polo.enc", "psa-soft.enc", "psa-grad.enc", "psa-haut.enc", "psa-tshirt.enc", "psa-pulli.enc", "psa-ros.enc", "psa-grow-scout.enc", "psa-grow-keil.enc", "psa-f1291.enc", "psa-bking.enc", "psa-kauf.enc", "psa-haug.enc", "psa-muetze.enc", "psa-sfv.enc", "psa-sfv-etui.enc", "vollmacht.enc", "ci.enc", "tb10.enc", "tb20.enc", "psa/jacke-mann.jpg.enc", "psa/jacke-of.jpg.enc", "psa/bandschlinge.jpg.enc", "psa/pullgo.jpg.enc", "psa/tshirt.jpg.enc", "psa/pullover.jpg.enc", "psa/polo.jpg.enc", "psa/softshell.jpg.enc", "psa/scout.jpg.enc", "psa/hose.jpg.enc", "psa/logobelt.jpg.enc", "psa/namensschild-4030.jpg.enc", "psa/buff.jpg.enc", "psa/cap.jpg.enc", "psa/muetze.jpg.enc", "psa/keil.jpg.enc", "psa/asbrille.jpg.enc", "psa/asbrille-etui.jpg.enc", "psa/handschuhe.jpg.enc", "psa/helm-heros.jpg.enc", "psa/helmlampe.jpg.enc", "psa/statikseil.jpg.enc", "psa/karabiner.jpg.enc", "psa/stiefel-haix.jpg.enc", "psa/brandschutzhose.jpg.enc", "hautle/weste.jpg.enc",
  "grad/a1.jpg.enc", "grad/a2.jpg.enc", "grad/a3.jpg.enc", "grad/a4.jpg.enc", "grad/a5.jpg.enc", "grad/a6.jpg.enc", "grad/a7.jpg.enc", "grad/a8.jpg.enc", "grad/a9.jpg.enc", "grad/a10.jpg.enc", "grad/a11.jpg.enc", "grad/g2.jpg.enc", "grad/g3.jpg.enc", "grad/g4.jpg.enc", "grad/g5.jpg.enc", "grad/g6.jpg.enc", "grad/g7.jpg.enc", "grad/g8.jpg.enc", "grad/g9.jpg.enc", "grad/g10.jpg.enc", "grad/g11.jpg.enc", "grad/k1.jpg.enc", "grad/k2.jpg.enc", "grad/k3.jpg.enc", "grad/k4.jpg.enc", "grad/k5.jpg.enc", "grad/k6.jpg.enc", "grad/k7.jpg.enc", "grad/k8.jpg.enc", "grad/k9.jpg.enc", "grad/k10.jpg.enc", "grad/k11.jpg.enc", "psa-m20.jpg.enc", "psa-m25.jpg.enc", "pdfjs/pdf.min.mjs", "pdfjs/pdf.worker.min.mjs", "ah.js", "k10/l01-ausruestung-pdf.enc","k10/l02-kommunikation-pdf.enc","k10/l02-textkarte-pdf.enc","k10/l03-einsatzort-pdf.enc","k10/l04-leitern-anlern-pdf.enc","k10/l05-leitern-festig-pdf.enc","k10/l06-techn-geraete-pdf.enc","k10/l07-kleinloeschgeraete-pdf.enc","k10/l08-personenrettung-pdf.enc","k10/l09-leitungsbau-pdf.enc","k10/l10-verbraucher-pdf.enc","k10/l11-tlf-anlern-pdf.enc","k10/l12-tlf-festig-pdf.enc","k10/l13-ms-gewaesser-pdf.enc","k10/l14-absturzsicherung-pdf.enc","k10/l15-uebung-factum-pdf.enc","k10/l02-funk-behelf.enc"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => c.add(f).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

/* Bilder liegen verschluesselt im Repository. Der Schluessel kommt nach dem Entsperren aus der App. */
const IMGRE = /(^|\/)((psa|logos|grad|hautle)\/[^\/]+|psa-[^\/]+)\.(jpg|jpeg|png)$/i;
let IMGKEY = null, keyWait = null, keyGo = null;
const keyReady = () => { if (IMGKEY) return Promise.resolve(IMGKEY); if (!keyWait) keyWait = new Promise(r => { keyGo = r; }); return keyWait; };
self.addEventListener("message", async e => {
  const d = e.data || {};
  if (d.t !== "code" || !d.c || IMGKEY) return;
  try {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(d.c), "PBKDF2", false, ["deriveKey"]);
    IMGKEY = { base };
    if (keyGo) keyGo(IMGKEY);
  } catch (err) {}
});
const KC = {};
async function bildKey(salt) {
  const id = Array.from(salt).join(",");
  if (KC[id]) return KC[id];
  const k = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" }, IMGKEY.base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  return KC[id] = k;
}
async function bild(req, u) {
  const encReq = new Request(u.pathname + ".enc" + u.search, { credentials: "same-origin" });
  let r = await caches.match(encReq, { ignoreSearch: true });
  if (!r) {
    r = await fetch(encReq, { cache: "no-cache" }).catch(() => null);
    if (r && r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(encReq, c)); }
  }
  if (!r || !r.ok) return new Response("", { status: 404 });
  const to = new Promise(res => setTimeout(() => res(null), 8000));
  const ok = await Promise.race([keyReady(), to]);
  if (!ok) return new Response("", { status: 503 });
  try {
    const raw = new Uint8Array(await r.arrayBuffer());
    const key = await bildKey(raw.slice(0, 16));
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(16, 28) }, key, raw.slice(28));
    const typ = /\.png$/i.test(u.pathname) ? "image/png" : "image/jpeg";
    return new Response(pt, { headers: { "Content-Type": typ, "Cache-Control": "no-store" } });
  } catch (e) { return new Response("", { status: 500 }); }
}
const CFIRST = /\.(enc|jpg|jpeg|png|mjs|webmanifest)$|three\.min\.js$/i;
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;
  const hol = () => fetch(e.request, { cache: "no-cache" }).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; });
  if (IMGRE.test(u.pathname)) { e.respondWith(bild(e.request, u)); return; }
  if (CFIRST.test(u.pathname)) { e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(c => c || hol())); return; }
  e.respondWith(hol().catch(() => caches.match(e.request, { ignoreSearch: true })));
});
