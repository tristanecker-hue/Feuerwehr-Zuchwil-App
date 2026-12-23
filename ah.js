/* Ausbildungshilfe Kurs 10: Tagesbefehl, Lektionen, Notizen.
   Der Tagesbefehl wird als Datei geladen; angemeldet wird er mit dem eigenen Konto synchronisiert. */
const AH = { kurs: "10", tab: "tb", les: null, info: null, tb: null, urls: [] };
const ahN = k => (AH.kurs === "20" ? "k20:" : "") + k;
const ahLEK = () => (AH.kurs === "20" ? K20LEK : K10LEK);
const ahFILES = () => (AH.kurs === "20" ? K20FILES : K10FILES);
/* Speicher je Konto; ohne Anmeldung auf dem Gerät. t = Zeit der letzten Änderung. */
const AH_BASE = ["klasse", "tb"].concat(Array.from({ length: 15 }, (_, i) => "note-" + (i + 1)));
const AH_KEYS = AH_BASE.concat(AH_BASE.map(k => "k20:" + k));
const ahLs = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const ahPut = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
function ahUid() {
  if (typeof FWZ === "undefined") return "";
  if (FWZ.user) return FWZ.user.uid;
  return ahLs("fwz-sync") === "1" ? ahLs("fwz-ah-uid") || "" : "";
}
const ahKey = (k, u) => "fwz-ah-" + ((u === undefined ? ahUid() : u) ? (u === undefined ? ahUid() : u) + ":" : "") + k;
const ahGet = k => ahLs(ahKey(k)) || "";
function ahSet(k, v) { ahPut(ahKey(k), v); ahPut(ahKey(k) + ":t", Date.now()); if (k === "tb" || k === "k20:tb") AH.tb = null; ahSpaeter(); }

let ahTimer = null, ahStand = "";
function ahSpaeter() { ahStand = "offen"; ahStatus(); clearTimeout(ahTimer); ahTimer = setTimeout(ahSync, 1500); }
function ahStatus() {
  const el = document.getElementById("ah-sync"); if (!el) return;
  el.textContent = !(typeof FWZ !== "undefined" && FWZ.user) ? "Nur auf diesem Gerät. Melde dich in der App an, um zu synchronisieren."
    : ahStand === "ok" ? "✓ Synchronisiert" : ahStand === "fehler" ? "Noch nicht synchronisiert (offline?)." : "Synchronisiere …";
}
/* Was vor der Anmeldung erfasst wurde, gehört danach zum Konto. */
function ahUebernehmen(u) {
  AH_KEYS.forEach(k => {
    const alt = ahKey(k, ""), neu = ahKey(k, u), v = ahLs(alt);
    if (v === null) return;
    if (ahLs(neu) === null) { ahPut(neu, v); ahPut(neu + ":t", ahLs(alt + ":t") || 1); }
    try { localStorage.removeItem(alt); localStorage.removeItem(alt + ":t"); } catch (e) {}
  });
}
async function ahSync() {
  clearTimeout(ahTimer);
  if (typeof FWZ === "undefined" || !FWZ.user) { ahStatus(); return; }
  const u = FWZ.user.uid; ahPut("fwz-ah-uid", u); ahUebernehmen(u);
  let neu = false;
  try {
    await FWZ.syncAh(cloud => {
      const data = Object.assign({}, cloud); let push = false;
      AH_KEYS.forEach(k => {
        const key = ahKey(k, u), v = ahLs(key), t = v === null ? 0 : +ahLs(key + ":t") || 1, c = cloud[k];
        if (c && c.t > t) { if (c.v !== v) neu = true; ahPut(key, c.v); ahPut(key + ":t", c.t); }
        else if (v !== null && (!c || t > c.t)) { data[k] = { v, t }; push = true; }
      });
      return { data, push };
    });
    ahStand = "ok";
  } catch (e) { ahStand = "fehler"; }
  const ae = document.activeElement;
  if (neu && document.getElementById("ah-body") && !(ae && ae.tagName === "TEXTAREA") && !AH.les) { AH.tb = null; ahDraw(); }
  else ahStatus();
}
let ahHoert = false;
function ahStart() {
  if (typeof FWZ === "undefined" || !FWZ.enabled) return;
  if (!ahHoert) {
    ahHoert = true;
    FWZ.onChange(() => { AH.tb = null; if (document.getElementById("ah-body")) { if (!AH.les) ahDraw(); ahSync(); } });
    window.addEventListener("online", ahSync);
    document.addEventListener("visibilitychange", () => { if (document.hidden && ahStand === "offen") ahSync(); else if (!document.hidden && document.getElementById("ah-body")) ahSync(); });
  }
  if (ahLs("fwz-sync") === "1") FWZ.init().then(ahSync).catch(() => { ahStand = "fehler"; ahStatus(); });
}

const ahEsc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ahMap = t => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(t);

function ahCheck(t) {
  const d = JSON.parse(t);
  if (!d || !d.places || !d.plan || !d.plan.d1 || !d.plan.d2) throw new Error("format");
  return d;
}
const ahKlassen = () => +((ahTagesbefehl() || {}).klassen) || 6;
const AH_SEED_V = { "10": 3, "20": 2 };
const AHTBSEED = {};
/* mitgelieferter Tagesbefehl (verschluesselt) */
async function ahTbSeed() {
  const kurs = AH.kurs;
  if (AHTBSEED[kurs]) return AHTBSEED[kurs];
  if (!window.FWZ_CODE) return null;
  try {
    const r = await fetch("tb" + kurs + ".enc?v=" + APP_VERSION); if (!r.ok) return null;
    const raw = new Uint8Array(await r.arrayBuffer());
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(window.FWZ_CODE), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt: raw.slice(0, 16), iterations: 600000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: raw.slice(16, 28) }, key, raw.slice(28));
    const t = new TextDecoder().decode(pt);
    ahCheck(t);
    return AHTBSEED[kurs] = t;
  } catch (e) { return null; }
}
function ahTagesbefehl() {
  if (!AH.tb && ahGet(ahN("tb"))) { try { AH.tb = ahCheck(ahGet(ahN("tb"))); } catch (e) {} }
  return AH.tb;
}
function ahImport(body, text) {
  const l = document.createElement("label");
  l.className = "ah-imp"; l.innerHTML = `<span>${text}</span><input type="file" accept=".json,application/json">`;
  l.querySelector("input").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const t = await f.text(); const d = ahCheck(t);
      d.seed = AH_SEED_V[AH.kurs] || 1;
      AH.tb = d; ahSet(ahN("tb"), JSON.stringify(d)); ahDraw();
    }
    catch (err) { l.querySelector("span").textContent = "Diese Datei ist kein Tagesbefehl. Bitte tagesbefehl.json wählen."; }
  };
  body.appendChild(l);
}

function ahView(kurs) { AH.kurs = kurs === "20" ? "20" : "10"; AH.les = null; AH.tab = "tb"; AH.tb = null; ahDraw(); ahStart(); }

function ahDraw() {
  const k = +ahGet(ahN("klasse")) || 0, KZ = ahKlassen();
  app.innerHTML = `<section class="hero"><h1>Kurs ${AH.kurs}</h1><p>Ausbildungshilfe</p></section>
    <div class="ah-tabs">${[["tb", "Tagesbefehl"], ["lek", "Lektionen"], ["not", "Notizen"]].map(t => `<button class="${AH.tab === t[0] && !AH.les ? "on" : ""}" data-t="${t[0]}">${t[1]}</button>`).join("")}</div>
    <label class="ah-kl">Meine Klasse <select>${Array.from({ length: KZ + 1 }, (_, n) => n).map(n => `<option value="${n}"${n === k ? " selected" : ""}>${n || "–"}</option>`).join("")}</select></label>
    <div id="ah-body"></div><p class="sinfo" id="ah-sync"></p>`;
  ahStatus();
  app.querySelectorAll(".ah-tabs button").forEach(b => b.onclick = () => { AH.tab = b.dataset.t; AH.les = null; ahDraw(); });
  app.querySelector(".ah-kl select").onchange = e => { ahSet(ahN("klasse"), e.target.value); ahDraw(); };
  const body = document.getElementById("ah-body");
  if (AH.les) ahLektion(body); else if (AH.tab === "tb") ahPlan(body); else if (AH.tab === "lek") ahListe(body); else ahNotizen(body);
}

function ahOpen(n, info) { AH.les = n; AH.info = info || null; ahDraw(); window.scrollTo(0, 0); }

function ahPlan(body) {
  const tb = ahTagesbefehl();
  if (!tb) {
    body.innerHTML = '<p class="sinfo">Lade Tagesbefehl …</p>';
    ahTbSeed().then(t => {
      if (ahGet(ahN("tb"))) return;
      if (t) { ahSet(ahN("tb"), t); ahDraw(); return; }
      body.innerHTML = "";
      ahImport(body, "Tagesbefehl laden (tagesbefehl.json). Angemeldet wird er mit deinem Konto synchronisiert.");
    });
    return;
  }
  if (!tb.seed || tb.seed < (AH_SEED_V[AH.kurs] || 1)) {
    ahTbSeed().then(t => { if (t) { ahSet(ahN("tb"), t); ahDraw(); } });
  }
  const k = +ahGet(ahN("klasse")) || 0, K = ahKlassen();
  body.innerHTML = k ? '<p class="sinfo">Antippbar sind nur die Lektionen der Klasse ' + k + '.</p>'
    : '<p class="sinfo">Wähle oben deine Klasse – dann lassen sich nur noch deine Lektionen antippen.</p>';
  ["d1", "d2"].forEach(id => {
    const p = tb.plan[id], sheet = document.createElement("div");
    sheet.className = "ah-sheet";
    let h = `<div class="ah-head"><b>${AH.kurs === "20" ? "Fachausbildung 20" : "Basisausbildung 10"}${tb.ort ? " " + ahEsc(tb.ort) : ""}<br>Feuerwehr</b><span><b>Tagesbefehl</b><br>${ahEsc(p.day)}<br><small>Version: ${ahEsc(tb.version)}</small></span></div>
      <table class="${K > 6 ? "eng" : ""}"><tr class="th"><th>Zeit</th>${Array.from({ length: K }, (_, i) => i + 1).map(n => `<th class="${k === n ? "mine" : ""}">Klasse<br>${n}</th>`).join("")}</tr>`;
    p.rows.forEach((r, ri) => {
      h += `<tr class="${r[3] ? "yellow" : ""}"><td>${ahEsc(r[0]).replace(" – ", "<br>")}</td>`;
      if (Array.isArray(r[1])) {
        let sp = 0;
        r[1].forEach((c, i) => {
          const span = +c[3] || K / r[1].length, von = sp + 1; sp += span;
          const mein = k >= von && k <= sp, zu = k > 0 && !mein;
          h += `<td colspan="${span}" class="${mein ? "mine" : ""}"><button data-r="${ri}" data-i="${i}"${zu ? " disabled" : ""}>L ${ahEsc(c[0])} /<br>${ahEsc(c[1])}${c[2] ? "<br>" + ahEsc(c[2]) : ""}</button></td>`;
        });
      } else {
        const z = Array.isArray(r[2]) ? r[2] : ["", r[2]];
        h += `<td colspan="${K}" class="all"><div class="allrow"><span>${ahEsc(r[1])}</span><span class="mi">${ahEsc(z[0])}</span><span>${ahEsc(z[1])}</span></div></td>`;
      }
      h += "</tr>";
    });
    h += `</table><div class="ah-orte">${p.legend.map(x => `<a href="${ahMap(tb.places[x][1])}" target="_blank" rel="noopener">${ahEsc(x + " · " + tb.places[x][0])} 📍</a>`).join("")}</div>`;
    sheet.innerHTML = h;
    sheet.querySelectorAll("td button").forEach(b => b.onclick = () => {
      const r = p.rows[+b.dataset.r], i = +b.dataset.i, c = r[1][i];
      let sp = 0, von = 1, span = 1;
      for (let j = 0; j <= i; j++) { span = +r[1][j][3] || K / r[1].length; von = sp + 1; sp += span; }
      const ort = tb.places[c[1]] || [c[1], c[1]];
      ahOpen(+c[0], { zeit: r[0], klasse: span > 1 ? von + "–" + (von + span - 1) : String(von), ort: c[1] + " · " + ort[0], query: ort[1] });
    });
    body.appendChild(sheet);
  });
  ahImport(body, "Neuen Tagesbefehl laden");
  const std = document.createElement("button");
  std.className = "mbtn"; std.textContent = "Mitgelieferten Tagesbefehl laden";
  std.onclick = async () => {
    std.disabled = true;
    const t = await ahTbSeed();
    if (t) { ahSet(ahN("tb"), t); ahDraw(); } else { std.textContent = "Mitgelieferter Tagesbefehl nicht verfügbar"; }
  };
  body.appendChild(std);
}

const ahHat = n => !!ahGet(ahN("note-" + n)).trim();
function ahListe(body) {
  body.innerHTML = `<div class="menu">${Object.keys(ahLEK()).map(n => `<button class="mbtn ah-les" data-n="${n}">L ${n} · ${ahEsc(ahLEK()[n])}${ahHat(n) ? " ●" : ""}</button>`).join("")}<button class="mbtn" id="ah-alle">Alle Dateien (Word, eigene)</button></div>`;
  body.querySelectorAll(".ah-les").forEach(b => b.onclick = () => ahOpen(+b.dataset.n));
  document.getElementById("ah-alle").onclick = () => { state.lc = "k" + AH.kurs; lesView(); window.scrollTo(0, 0); };
}

function ahNotizFeld(n) {
  const t = document.createElement("textarea");
  t.className = "ah-note"; t.rows = 5; t.placeholder = "Meine Notizen"; t.value = ahGet(ahN("note-" + n));
  t.oninput = () => ahSet(ahN("note-" + n), t.value);
  return t;
}

function ahNotizen(body) {
  Object.keys(ahLEK()).forEach(n => {
    const d = document.createElement("details");
    d.className = "lgrp";
    d.innerHTML = `<summary><span>L ${n} · ${ahEsc(ahLEK()[n])}</span><b>${ahHat(n) ? "●" : ""}</b></summary>`;
    d.appendChild(ahNotizFeld(n)); body.appendChild(d);
  });
}

let AHPDF = null;
async function ahSeiten(file, box, zoom) {
  if (!AHPDF) { AHPDF = await import("./pdfjs/pdf.min.mjs"); AHPDF.GlobalWorkerOptions.workerSrc = new URL("./pdfjs/pdf.worker.min.mjs", location.href).href; }
  const doc = await AHPDF.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  box.innerHTML = "";
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i), vp = page.getViewport({ scale: 2 * zoom }), cv = document.createElement("canvas");
    cv.width = vp.width; cv.height = vp.height; cv.style.width = zoom * 100 + "%";
    box.appendChild(cv);
    await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
  }
}

function ahVoll(file) {
  let z = 1;
  const o = document.createElement("div");
  o.className = "ah-full";
  o.innerHTML = '<div class="bar"><button data-a="-">−</button><button data-a="+">+</button><button data-a="x">✕ Schliessen</button></div><div class="pages"></div>';
  const pages = o.querySelector(".pages"), zu = () => { o.remove(); window.removeEventListener("hashchange", zu); };
  o.querySelectorAll("button").forEach(b => b.onclick = () => {
    if (b.dataset.a === "x") return zu();
    z = Math.min(3, Math.max(1, z + (b.dataset.a === "+" ? .5 : -.5))); ahSeiten(file, pages, z);
  });
  document.body.appendChild(o); ahSeiten(file, pages, z);
}

async function ahDatei(f, box) {
  box.innerHTML = '<p class="sinfo">Lade Datei …</p>';
  try {
    const file = await k10Load({ enc: f.e, name: f.n });
    await ahSeiten(file, box, 1);
    const b = document.createElement("button");
    b.className = "mbtn"; b.textContent = "⛶ Vollbild"; b.onclick = () => ahVoll(file);
    box.prepend(b);
    box.querySelectorAll("canvas").forEach(c => { c.style.cursor = "zoom-in"; c.onclick = () => ahVoll(file); });
  } catch (e) { box.innerHTML = '<div class="note">PDF konnte nicht geladen werden (offline und noch nie geöffnet?).</div>'; }
}


/* ---------- Basiswissen zur Lektion: die in den Lektionen genannten BW-Ziffern ---------- */
const AH_BW = {
  1: ["1.2", "1.3", "10.2.1", "10.2.2", "10.2.3", "10.2.4|10.2.5", "10.2.5|10.2.6"],
  2: ["4.3"],
  3: ["1.5", "1.5.1", "1.5.2"],
  4: ["5.11", "5.11.1", "5.11.2", "5.11.6", "5.11.7"],
  5: ["5.11.2", "5.11.6", "5.11.7"],
  6: ["8.1", "8.3.2", "10.11.1|10.12.1", "10.11.3|10.12.3", "10.12|10.13"],
  8: ["5.9", "5.11.8"],
  9: ["6.7.1", "6.8.2", "6.8.3", "6.8.4", "6.8.5", "6.8.6"],
  10: ["6.6", "6.6.2", "6.11.1"],
  11: ["6.8", "6.12"],
  12: ["6.8", "6.12"],
  13: ["6.13", "6.13.3"],
  14: ["10.2.1", "10.2.6|10.2.8"]
};
const AH_BW20 = {
  1: ["5.11.2", "5.11.6", "5.11.7"],
  2: ["5.11.8", "10.2.1", "10.2.2", "10.2.3", "10.2.6"],
  3: ["6.8", "6.8.2", "6.8.4", "6.8.5"],
  4: ["6.13", "6.13.1", "6.13.3"],
  5: ["6.13", "6.13.1", "6.13.2"],
  6: ["4.1", "4.3#ohne 4.3.2"],
  7: ["6.12"],
  8: ["8.1.1", "8.1.2", "8.3.1"],
  9: ["1.5", "1.6"],
  11: ["6.3", "6.4#ohne CAFS", "6.5", "6.11.1", "6.11.5", "6.11.6"]
};
const ahBwTab = () => (AH.kurs === "20" ? AH_BW20 : AH_BW);
const ahToc = () => (window.RGTOC || {}).basis || [];
/* Ziffer im Inhaltsverzeichnis suchen, sonst die übergeordnete Ziffer (nie die blosse Kapitelnummer) */
function ahBwRes(e) {
  const roh = String(e).split("#"), hin = roh[1] || "";
  const teil = roh[0].split("|"), z = teil[0], alt = teil[1] || "";
  const toc = ahToc();
  let r = toc.find(x => x[0] === z);
  if (r) return { z, alt, hin, num: r[0], t: r[1], p: r[2], ex: true };
  let q = z;
  while (q.indexOf(".") > 0) {
    q = q.slice(0, q.lastIndexOf("."));
    if (q.indexOf(".") < 0) break;
    r = toc.find(x => x[0] === q);
    if (r) return { z, alt, hin, num: r[0], t: r[1], p: r[2], ex: false };
  }
  return { z, alt, hin, num: z, t: "", p: 0, ex: false };
}
const ahBwBis = p2 => { let n = 0; ahToc().forEach(x => { if (x[2] > p2 && (!n || x[2] < n)) n = x[2]; }); return n ? Math.max(p2, Math.min(p2 + 2, n - 1)) : p2; };
let AHRGDOC = null;
async function ahRgDoc(box) {
  if (AHRGDOC) return AHRGDOC;
  const file = await rgLoad(box, "basis");
  if (!AHPDF) { AHPDF = await import("./pdfjs/pdf.min.mjs"); AHPDF.GlobalWorkerOptions.workerSrc = new URL("./pdfjs/pdf.worker.min.mjs", location.href).href; }
  return AHRGDOC = await AHPDF.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
}
async function ahBwRender(doc, von, bis, box, zoom) {
  box.innerHTML = "";
  for (let i = von; i <= bis; i++) {
    const page = await doc.getPage(i), vp = page.getViewport({ scale: 2 * zoom }), cv = document.createElement("canvas");
    cv.width = vp.width; cv.height = vp.height; cv.style.width = zoom * 100 + "%";
    box.appendChild(cv);
    await page.render({ canvasContext: cv.getContext("2d"), viewport: vp }).promise;
  }
}
function ahBwVoll(doc, von, bis) {
  let z = 1;
  const o = document.createElement("div");
  o.className = "ah-full";
  o.innerHTML = '<div class="bar"><button data-a="-">−</button><button data-a="+">+</button><button data-a="x">✕ Schliessen</button></div><div class="pages"></div>';
  const pages = o.querySelector(".pages"), zu = () => { o.remove(); window.removeEventListener("hashchange", zu); };
  o.querySelectorAll("button").forEach(b => b.onclick = () => {
    if (b.dataset.a === "x") return zu();
    z = Math.min(3, Math.max(1, z + (b.dataset.a === "+" ? .5 : -.5)));
    ahBwRender(doc, von, bis, pages, z);
  });
  window.addEventListener("hashchange", zu);
  document.body.appendChild(o);
  ahBwRender(doc, von, bis, pages, z);
}
async function ahBwSeiten(r, box, n) {
  box.innerHTML = '<p class="sinfo">Lade Reglement …</p>';
  try {
    const doc = await ahRgDoc(box);
    box.innerHTML = (r.alt ? '<p class="foot">In der Lektion steht BW ' + ahEsc(r.alt) + ' – das ist die Nummer der alten Ausgabe.</p>' : "")
      + (r.hin ? '<p class="foot">Laut Lektion: ' + ahEsc(r.hin) + '.</p>' : "");
    const bis = Math.min(ahBwBis(r.p), doc.numPages);
    const hin = box.innerHTML;
    const seiten = document.createElement("div");
    box.appendChild(seiten);
    await ahBwRender(doc, r.p, bis, seiten, 1);
    const v = document.createElement("button");
    v.className = "mbtn"; v.textContent = "⛶ Vollbild"; v.onclick = () => ahBwVoll(doc, r.p, bis);
    box.insertBefore(v, seiten);
    seiten.querySelectorAll("canvas").forEach(c => { c.style.cursor = "zoom-in"; c.onclick = () => ahBwVoll(doc, r.p, bis); });
    const b = document.createElement("button");
    b.className = "mbtn"; b.textContent = "Im Reglement weiterlesen · S. " + r.p;
    b.onclick = () => rgJump("basis", r.p, () => { aoGo("k" + AH.kurs); AH.tab = "les"; AH.les = n; ahDraw(); window.scrollTo(0, 0); });
    box.appendChild(b);
  } catch (e) { box.innerHTML = '<div class="note">Das Reglement konnte nicht geladen werden (offline und noch nie geöffnet?).</div>'; }
}
function ahBasis(n, box) {
  const refs = (ahBwTab()[n] || []).map(ahBwRes);
  if (!refs.length) { box.innerHTML = ""; return; }
  const seen = {};
  box.innerHTML = '<h3 class="zh">Basiswissen zur Lektion</h3><p class="foot">Die Ziffern, die in der Lektion unter «Hinweise / Hilfen» stehen. Antippen zeigt die Seite aus dem Reglement Basiswissen.</p>'
    + refs.map(r => {
      if (!r.p) return `<div class="note">BW ${ahEsc(r.z)} · im Inhaltsverzeichnis des Reglements nicht gefunden</div>`;
      const tit = "BW " + r.num + " · " + r.t;
      const mehr = seen[r.p] ? "" : "";
      seen[r.p] = 1;
      return `<details class="lgrp ah-bw" data-p="${r.p}" data-z="${ahEsc(r.z)}"><summary><span>${ahEsc(tit)}</span><b>S. ${r.p}</b></summary><div class="lgbody"></div></details>${mehr}`;
    }).join("");
  box.querySelectorAll(".ah-bw").forEach(d => {
    const r = refs.find(x => String(x.p) === d.dataset.p && x.z === d.dataset.z);
    d.ontoggle = () => { const b = d.querySelector(".lgbody"); if (d.open && !b.firstChild) ahBwSeiten(r, b, n); };
  });
}

function ahLektion(body) {
  const n = AH.les, i = AH.info, files = ahFILES().filter(f => f.l === n && /\.pdf$/i.test(f.n));
  body.innerHTML = `<button class="mbtn" id="ah-zur">← Zurück</button><h2>L ${n} · ${ahEsc(ahLEK()[n])}</h2>
    ${i ? `<div class="note"><b>${ahEsc(i.zeit)}</b> · Klasse ${ahEsc(i.klasse)}<br>${ahEsc(i.ort)}<br><a class="lnk" href="${ahMap(i.query)}" target="_blank" rel="noopener">📍 In Google Maps öffnen</a></div>` : ""}
    <div id="ah-pdf"></div><div id="ah-hilf"></div><div id="ah-bw"></div><h3 class="zh">Meine Notizen</h3>`;
  document.getElementById("ah-zur").onclick = () => { AH.les = null; ahDraw(); };
  body.appendChild(ahNotizFeld(n));
  ahBasis(n, document.getElementById("ah-bw"));
  if (files[0]) ahDatei(files[0], document.getElementById("ah-pdf"));
  files.slice(1).forEach(f => {
    const d = document.createElement("details"), box = document.createElement("div");
    d.className = "lgrp"; d.innerHTML = `<summary><span>${ahEsc(f.n.replace(/^L\d+ |\.pdf$/gi, ""))}</span><b>Übungshilfe</b></summary>`;
    d.appendChild(box); d.ontoggle = () => { if (d.open && !box.firstChild) ahDatei(f, box); };
    document.getElementById("ah-hilf").appendChild(d);
  });
}
