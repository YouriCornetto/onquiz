// Gedeelde functies: opslag (Firebase of demomodus) en hulpjes voor de schermen.
(function () {
  const cfg = window.QUIZ_CONFIG || { firebase: {} };
  const demo = !(cfg.firebase && cfg.firebase.apiKey);
  const Q = window.Quiz = { titel: cfg.titel || "Quiz", demo, versie: 7 };
  // Draait dit scherm nog een oudere versie dan het hostscherm? Dan één keer vers laden.
  Q.check = v => {
    if (!v || !v.versie || v.versie <= Q.versie) return;
    try { if (sessionStorage.quizVers === String(v.versie)) return; sessionStorage.quizVers = v.versie; } catch { return; }
    location.replace(location.pathname + "?vers=" + v.versie);
  };

  Q.h = function (tag, props, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
      else if (k === "value" || k === "checked" || k === "disabled" || k === "selected") e[k] = v;
      else e.setAttribute(k, v === true ? "" : v);
    }
    kids.flat(9).forEach(c => c != null && c !== false && e.append(c));
    return e;
  };
  Q.show = (el, ...kids) => el.replaceChildren(...kids.flat(9).filter(x => x != null && x !== false));
  Q.id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  Q.norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/^(de|het|een|the) /, "");
  Q.pts = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n);
  Q.score = n => (n < 0 ? "−" : "") + Math.abs(n);
  Q.price = t => { // "€ 1.299,95" wordt 1299.95
    let x = String(t ?? "").replace(/[€\s]/g, "").replace(/,-+$/, "");
    if (x.includes(",")) x = x.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(\.\d{3})+$/.test(x)) x = x.replace(/\./g, "");
    return /^\d+(\.\d+)?$/.test(x) ? +x : null;
  };
  Q.euro = n => "€\u00a0" + n.toLocaleString("nl-NL", Number.isInteger(n) ? {} : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  Q.face = (faces, k, cls) => faces && faces[k] ? Q.h("img", { class: "face" + (cls ? " " + cls : ""), src: faces[k], alt: "" }) : null;
  Q.parse = (s, d) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
  Q.setPath = (tree, path, val) => {
    const p = path.split("/"), last = p.pop(); let o = tree;
    for (const k of p) { if (typeof o[k] !== "object" || o[k] === null) o[k] = {}; o = o[k]; }
    if (val == null) delete o[last]; else o[last] = val;
  };
  Q.wake = () => { // houd het scherm aan
    const ask = () => document.visibilityState === "visible" && navigator.wakeLock && navigator.wakeLock.request("screen").catch(() => {});
    document.addEventListener("visibilitychange", ask); document.addEventListener("click", ask, { once: true }); ask();
  };
  // De klok loopt van 20:00 naar middernacht naarmate de quiz vordert.
  Q.clock = p => {
    const t = 20 + 4 * Math.min(1, Math.max(0, p || 0)), min = (t % 1) * 360, hr = (t % 12) * 30;
    const ticks = Array.from({ length: 12 }, (_, i) => `<line x1="50" y1="5" x2="50" y2="${i % 3 ? 10 : 15}" transform="rotate(${i * 30} 50 50)"/>`).join("");
    const d = document.createElement("div"); d.className = "clock"; d.setAttribute("aria-hidden", "true");
    d.innerHTML = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47"/>${ticks}<line class="hr" x1="50" y1="55" x2="50" y2="27" transform="rotate(${hr} 50 50)"/><line class="mn" x1="50" y1="57" x2="50" y2="14" transform="rotate(${min} 50 50)"/></svg>`;
    return d;
  };

  if (demo) {
    const KEY = "oudennieuwquiz", subs = [];
    const read = () => Q.parse(localStorage.getItem(KEY), {});
    const get = (t, p) => p.split("/").reduce((o, k) => (o == null ? null : o[k] ?? null), t);
    const fire = () => { const t = read(); [...subs].forEach(s => { const v = get(t, s.p), j = JSON.stringify(v); if (j !== s.j) { s.j = j; s.cb(v); } }); };
    addEventListener("storage", fire);
    let uid = null; try { uid = sessionStorage.quizUid || (sessionStorage.quizUid = Q.id()); } catch { uid = Q.id(); }
    Q.store = {
      uid: () => uid,
      player: async () => uid,
      host: cb => cb({ ok: true }),
      on(p, cb) { const s = { p, cb, j: undefined }; subs.push(s); const v = get(read(), p); s.j = JSON.stringify(v); cb(v); return () => subs.splice(subs.indexOf(s), 1); },
      async update(ch) { const t = read(); for (const [k, v] of Object.entries(ch)) Q.setPath(t, k, v); localStorage.setItem(KEY, JSON.stringify(t)); fire(); },
      online: cb => cb(true)
    };
    Q.ready = Promise.resolve();
  } else {
    const V = "https://www.gstatic.com/firebasejs/10.12.2/firebase-";
    const load = n => new Promise((ok, no) => { const s = document.createElement("script"); s.src = V + n + "-compat.js"; s.onload = ok; s.onerror = () => no(new Error("Kan Firebase niet laden. Controleer de internetverbinding.")); document.head.append(s); });
    let db, auth;
    Q.ready = (async () => { await load("app"); await Promise.all([load("auth"), load("database")]); firebase.initializeApp(cfg.firebase); db = firebase.database(); auth = firebase.auth(); })();
    const first = () => new Promise(r => { const off = auth.onAuthStateChanged(u => { off(); r(u); }); });
    Q.store = {
      uid: () => auth.currentUser && auth.currentUser.uid,
      async player() { const u = await first(); return (u || (await auth.signInAnonymously()).user).uid; },
      host(cb) { auth.onAuthStateChanged(u => {
        if (!u || u.isAnonymous) return cb({ ok: false });
        db.ref("host/nav").once("value").then(() => cb({ ok: true }), () => cb({ ok: false, wrong: u.email }));
      }); },
      login: () => { const p = new firebase.auth.GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" }); return auth.signInWithPopup(p); },
      on(p, cb, err) { const r = db.ref(p), f = r.on("value", s => cb(s.val()), err || (e => console.warn(p, e.message))); return () => r.off("value", f); },
      update: ch => db.ref().update(ch),
      online: cb => db.ref(".info/connected").on("value", s => cb(!!s.val()))
    };
  }
})();
