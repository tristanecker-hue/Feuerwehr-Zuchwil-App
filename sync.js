/* Synchronisation über Firebase (eigenes Projekt, eigene Benutzer). Ohne Konfiguration bleibt alles lokal. */
const FWZ = (function () {
  const CFG = {
    apiKey: "AIzaSyB2NFTwBtS4oVw0UtyC-LkY0HRB53W6PXw",
    authDomain: "feuerwehr-zuchwil-app.firebaseapp.com",
    projectId: "feuerwehr-zuchwil-app",
    storageBucket: "feuerwehr-zuchwil-app.firebasestorage.app",
    messagingSenderId: "864668105341",
    appId: "1:864668105341:web:bfb06877af522c79110f14"
  };
  const DOMAIN = "feuerwehr-zuchwil-app.ch", FLAG = "fwz-sync", PART = 512 * 1024, MAXSIZE = 8 * 1024 * 1024;
  let ready = null, listeners = [];
  const api = { user: null, MAXSIZE, enabled: !!CFG.apiKey };
  const emit = () => listeners.forEach(f => { try { f(api.user); } catch (e) {} });
  const load = src => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Firebase konnte nicht geladen werden (offline?)")); document.head.appendChild(s); });
  function init() {
    if (ready) return ready;
    ready = (async () => {
      const b = "https://www.gstatic.com/firebasejs/10.12.2/";
      await load(b + "firebase-app-compat.js");
      await Promise.all([load(b + "firebase-auth-compat.js"), load(b + "firebase-firestore-compat.js")]);
      firebase.initializeApp(CFG);
      await new Promise(res => { let first = true; firebase.auth().onAuthStateChanged(u => { api.user = u; if (first) { first = false; res(); } else emit(); }); });
      emit();
    })();
    ready.catch(() => { ready = null; });
    return ready;
  }
  const db = () => firebase.firestore();
  api.onChange = f => listeners.push(f);
  api.init = init;
  api.label = () => api.user ? (api.user.email || "").split("@")[0] : "";
  api.login = async (name, pw) => {
    await init();
    name = name.trim().toLowerCase();
    if (name.includes("@")) await firebase.auth().signInWithEmailAndPassword(name, pw);
    else { try { await firebase.auth().signInWithEmailAndPassword(name + "@" + DOMAIN, pw); } catch (e) { if (!/user-not-found|invalid-credential|invalid-login/.test((e && e.code) || "")) throw e; await firebase.auth().signInWithEmailAndPassword(name + "@feuerwehr-zuchwil.ch", pw); } }
    try { localStorage.setItem(FLAG, "1"); } catch (e) {}
  };
  api.createUser = async (name, pw) => {
    await init();
    let app2; try { app2 = firebase.app("fwz-new"); } catch (e) { app2 = firebase.initializeApp(CFG, "fwz-new"); }
    const au = app2.auth();
    try { await au.createUserWithEmailAndPassword(name + "@" + DOMAIN, pw); } finally { try { await au.signOut(); } catch (e) {} }
  };
  api.logout = async () => { try { await firebase.auth().signOut(); } catch (e) {} try { localStorage.removeItem(FLAG); } catch (e) {} api.user = null; emit(); };
  api.pullProgress = async () => { const s = await db().collection("fwz_progress").doc(api.user.uid).get(); return s.exists ? JSON.parse(s.data().data) : null; };
  api.pushProgress = o => db().collection("fwz_progress").doc(api.user.uid).set({ data: JSON.stringify(o), updatedAt: Date.now() });
  api.lessons = async () => { const s = await db().collection("fwz_lessons").get(); return s.docs.map(d => Object.assign({ id: d.id, cloud: true }, d.data())); };
  const readB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = () => rej(r.error); r.readAsDataURL(blob); });
  api.addLesson = async (file, mod, ch, progress) => {
    if (file.size > MAXSIZE) throw new Error("«" + file.name + "» ist grösser als 8 MB.");
    const n = Math.max(1, Math.ceil(file.size / PART));
    const ref = db().collection("fwz_lessons").doc();
    for (let i = 0; i < n; i++) {
      await db().collection("fwz_parts").doc(ref.id + "_" + i).set({ lesson: ref.id, i, d: await readB64(file.slice(i * PART, (i + 1) * PART)) });
      if (progress) progress(i + 1, n);
    }
    await ref.set({ mod, ch, name: file.name, size: file.size, added: Date.now(), parts: n, by: api.label() });
  };
  api.getLesson = async f => {
    const bytes = [];
    for (let i = 0; i < f.parts; i++) {
      const s = await db().collection("fwz_parts").doc(f.id + "_" + i).get();
      if (!s.exists) throw new Error("PDF unvollständig.");
      const bin = atob(s.data().d), a = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
      bytes.push(a);
    }
    return new Blob(bytes, { type: "application/pdf" });
  };
  api.renameLesson = (f, name) => db().collection("fwz_lessons").doc(f.id).update({ name });
  api.delLesson = async f => {
    await db().collection("fwz_lessons").doc(f.id).delete();
    for (let i = 0; i < f.parts; i++) await db().collection("fwz_parts").doc(f.id + "_" + i).delete();
  };
  /* Persönliche Dateiablage: gehört dem Konto (Feld uid); Regeln in Firestore müssen Lesen/Schreiben nur für die eigene uid erlauben. */
  api.myFiles = async () => { const s = await db().collection("fwz_files").where("uid", "==", api.user.uid).get(); return s.docs.map(d => Object.assign({ id: d.id, cloud: true }, d.data())); };
  api.addFile = async (file, progress) => {
    if (file.size > MAXSIZE) throw new Error("«" + file.name + "» ist grösser als 8 MB.");
    const n = Math.max(1, Math.ceil(file.size / PART)), uid = api.user.uid, ref = db().collection("fwz_files").doc();
    for (let i = 0; i < n; i++) {
      await db().collection("fwz_fparts").doc(ref.id + "_" + i).set({ uid, file: ref.id, i, d: await readB64(file.slice(i * PART, (i + 1) * PART)) });
      if (progress) progress(i + 1, n);
    }
    await ref.set({ uid, name: file.name, size: file.size, type: file.type || "", added: Date.now(), parts: n });
  };
  api.getFile = async f => {
    const bytes = [];
    for (let i = 0; i < f.parts; i++) {
      const s = await db().collection("fwz_fparts").doc(f.id + "_" + i).get();
      if (!s.exists) throw new Error("Datei unvollständig.");
      const bin = atob(s.data().d), a = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) a[k] = bin.charCodeAt(k);
      bytes.push(a);
    }
    return new Blob(bytes, { type: f.type || "application/octet-stream" });
  };
  api.delFile = async f => {
    await db().collection("fwz_files").doc(f.id).delete();
    for (let i = 0; i < f.parts; i++) await db().collection("fwz_fparts").doc(f.id + "_" + i).delete();
  };
  /* Geräte: jedes Gerät meldet sich alle paar Minuten in fwz_presence/<Geräte-ID> */
  const devId = () => { try { let d = localStorage.getItem("fwz-dev"); if (!d) { d = Math.random().toString(36).slice(2, 10) + Date.now().toString(36); localStorage.setItem("fwz-dev", d); } return d; } catch (e) { return "x" + Math.random().toString(36).slice(2, 8); } };
  const devKind = () => { const u = navigator.userAgent || ""; return /iPhone/.test(u) ? "iPhone" : /iPad/.test(u) ? "iPad" : /Android/.test(u) ? "Android" : /Mac/.test(u) ? "Mac" : /Windows/.test(u) ? "Windows" : /Linux/.test(u) ? "Linux" : "Gerät"; };
  const sess = Date.now();
  api.ping = async () => { if (!api.user) return; const now = Date.now(), v = typeof APP_VERSION !== "undefined" ? APP_VERSION : "";
    await db().collection("fwz_presence").doc(devId()).set({ name: api.label(), kind: devKind(), seen: now, v }, { merge: true });
    /* Protokoll: eine Sitzung = ein Dokument (Start, zuletzt gesehen) */
    await db().collection("fwz_log").doc(devId() + "_" + sess + "_" + api.label()).set({ name: api.label(), kind: devKind(), start: sess, last: now, v }, { merge: true }); };
  api.log = async n => { const s = await db().collection("fwz_log").orderBy("last", "desc").limit(n || 120).get(); return s.docs.map(d => Object.assign({ id: d.id }, d.data())); };
  api.clearLog = async days => { const s = await db().collection("fwz_log").where("last", "<", Date.now() - days * 864e5).get(); for (const d of s.docs) await d.ref.delete(); return s.size; };
  api.devices = async () => { const s = await db().collection("fwz_presence").get(); return s.docs.map(d => Object.assign({ id: d.id, me: d.id === devId() }, d.data())); };
  /* Ausbildungshilfe: eigenes Dokument lesen, zusammenführen und speichern */
  api.syncAh = merge => { const ref = db().collection("fwz_ah").doc(api.user.uid);
    return db().runTransaction(async tx => { const s = await tx.get(ref), r = merge(s.exists ? JSON.parse(s.data().data) : {}); if (r.push) tx.set(ref, { data: JSON.stringify(r.data), updatedAt: Date.now() }); }); };
  api.delDevice = id => db().collection("fwz_presence").doc(id).delete();
  api.getCfg = async () => { const s = await db().collection("fwz_config").doc("main").get(); return s.exists ? JSON.parse(s.data().data) : null; };
  api.getAdl = async () => { const s = await db().collection("fwz_config").doc("adl").get(); return s.exists ? JSON.parse(s.data().data) : null; };
  api.setAdl = o => db().collection("fwz_config").doc("adl").set({ data: JSON.stringify(o), t: o.t || Date.now() });
  api.getDoc = async id => { const s = await db().collection("fwz_config").doc(id).get(); return s.exists ? JSON.parse(s.data().data) : null; };
  api.setDoc = (id, o) => db().collection("fwz_config").doc(id).set({ data: JSON.stringify(o), t: (o && o.t) || Date.now() });
  api.setCfg = o => db().collection("fwz_config").doc("main").set({ data: JSON.stringify(o), admins: o.admins || [], t: o.t || Date.now() });
  if (!api.enabled) { api.init = () => Promise.reject(new Error("Synchronisation nicht eingerichtet.")); return api; }
  try { if (localStorage.getItem(FLAG) === "1" && navigator.onLine) init().catch(() => {}); } catch (e) {}
  return api;
})();
