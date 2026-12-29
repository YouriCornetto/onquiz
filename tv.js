(async function () {
  const { h, show, store } = Quiz, app = document.getElementById("app"), flash = document.getElementById("flash");
  Quiz.wake();
  try { await Quiz.ready; } catch (e) { return show(app, h("h1", {}, e.message)); }
  let view = null, teams = {}, img = null, faces = {}, photos = {}, order = [], slide = 0, answered = [], last = "";
  const url = new URL("./", location.href).href;
  const qr = () => { const m = makeQR(url), n = m.length; const d = h("div", { class: "qr", role: "img", "aria-label": "QR-code naar " + url });
    d.innerHTML = `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges"><path d="${m.map((r, y) => r.map((x, i) => x ? `M${i} ${y}h1v1h-1z` : "").join("")).join("")}"/></svg>`; return d; };
  // Sfeerfoto's: een vaste foto of een wisselende reeks.
  const frame = (fixed) => { const k = fixed || order[slide % order.length]; return k && photos[k] ? h("div", { class: "print" + (fixed ? "" : " slides") }, h("img", { src: photos[k], alt: "" })) : null; };
  setInterval(() => { const f = app.querySelector(".slides"); if (!f || order.length < 2) return; slide++; const n = h("img", { src: photos[order[slide % order.length]], alt: "", class: "in" }), old = [...f.children]; n.decode().catch(() => {}).then(() => { if (!f.isConnected) return; old.forEach(o => o.classList.add("out")); f.append(n); setTimeout(() => old.forEach(o => o.remove()), 900); }); }, 7000);
  const people = l => (l || []).some(k => faces[k]) ? h("div", { class: "faces" }, l.map(k => Quiz.face(faces, k))) : null;
  const chips = () => h("ul", { class: "chips" }, Object.entries(teams).map(([id, t]) => h("li", { class: answered.includes(id) ? "in" : null }, t.name)));
  const table = v => h("ol", { class: "table" }, (v.table || []).map(t => h("li", { class: t.rank === 1 && v.phase === "final" ? "win" : null }, h("i", {}, String(t.rank)), h("span", {}, t.name, t.extra ? h("small", {}, t.extra) : null), people(t.faces) || h("div"), h("b", {}, Quiz.score(t.pts)))));
  function render() {
    const v = view || { phase: "lobby", progress: 0 };
    const key = JSON.stringify([v, img && (img.rev || img.qid), teams, answered, Object.keys(photos).length, Object.keys(faces).length]); if (key === last) return; last = key;
    app.className = v.phase;
    const bar = (l) => h("header", {}, h("span", {}, l), Quiz.clock(v.progress));
    if (v.phase === "lobby") { const n = Object.keys(teams).length, pic = frame(); return show(app, h("section", { class: "join" + (pic ? " split" : "") }, h("div", {}, h("h1", {}, Quiz.titel), pic ? qr() : null, h("p", { class: "big" }, "Scan de code en kies een teamnaam. Eén telefoon per team."), h("p", { class: "url" }, url.replace(/^https?:\/\//, "")), n ? chips() : h("p", { class: "muted" }, "Nog geen teams aangemeld")), pic || qr())); }
    if (v.phase === "intro") { const p = v.round.photo, pic = p === "-" ? null : frame(photos[p] ? p : order[(v.round.n - 1) % order.length]); return show(app, bar(`Ronde ${v.round.n} van ${v.round.of}`), h("section", { class: pic ? "split" : "mid" }, h("div", {}, h("h1", { class: "huge" }, v.round.title), v.round.type === "match" ? h("p", { class: "big" }, "Combineer elke foto met de juiste naam.") : v.round.type === "price" ? h("p", { class: "big" }, "Zet de voorwerpen op volgorde van prijs. Bovenaan komt het goedkoopste.") : v.round.type === "personal" ? h("p", { class: "big" }, "Hoe goed kennen jullie elkaar? Gaat het om een teamgenoot, dan krijgt jullie team geen punt.") : h("p", { class: "big" }, v.round.count === 1 ? "1 vraag" : v.round.count + " vragen")), pic)); }
    if (v.phase === "standings") return show(app, bar("Tussenstand na ronde " + v.round.n), h("section", { class: "mid" }, table(v)));
    if (v.phase === "final") { const w = v.table || []; return show(app, bar(Quiz.titel), h("section", { class: "mid" }, !w.length ? h("h1", { class: "huge" }, "En de winnaar is…") : [h("p", { class: "big" }, w.length > 1 ? "Gedeelde eerste plaats" : "De winnaar"), w.map(t => [h("h1", { class: "champ" }, t.name), people(t.faces)]), h("p", { class: "big" }, `${Quiz.score(w[0].pts)} ${w[0].pts === 1 ? "punt" : "punten"}`), w.filter(t => t.extra).map(t => h("p", { class: "muted" }, (w.length > 1 ? t.name + ": " : "") + t.extra))])); }
    if (v.phase === "review") return show(app, bar(v.round.title), h("section", { class: order.length ? "split" : "mid" }, h("div", {}, h("h1", { class: "huge" }, "Alle vragen gehad!"), h("p", { class: "big" }, "De antwoorden worden nagekeken.")), frame()));
    if (v.phase === "answers") { const cell = r => h("td", { class: r.excl ? "excl" : r.pts ? "ok" : "no" }, r.excl ? "eigen team" : r.max > 1 ? `${r.pts} van ${r.max}` : r.pts ? "✓" : "✗");
      const d = h("section", { class: "all" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", { colspan: 2 }, "Antwoorden"), v.teams.map(t => h("th", {}, t.name)))), h("tbody", {}, v.list.map((x, i) => h("tr", {}, h("td", { class: "ask", colspan: x.items ? 2 : null }, h("div", {}, `${i + 1}. ${x.quote || x.text}`), x.items ? h("ol", { class: "prices" }, x.items.map(y => h("li", {}, img && img.items && img.items[y.k] ? h("img", { src: img.items[y.k], alt: "" }) : null, h("span", {}, y.name + " "), y.price ? h("b", {}, y.price) : null))) : null), x.items ? null : h("td", { class: "sol" }, x.who ? Quiz.face(faces, x.who) : null, x.answer), x.res.map(cell)))), h("tfoot", {}, h("tr", {}, h("td", { colspan: 2 }, "Punten deze ronde"), v.sum.map(n => h("td", {}, String(n)))))));
      show(app, bar(v.round.title), d); // zo groot mogelijk, maar altijd passend
      const t = d.firstChild, fit = () => { let f = 1.9; const cut = () => f > .95 && [...t.querySelectorAll(".ask>div")].some(e => e.scrollHeight > e.clientHeight + 2); do { t.style.fontSize = f + "em"; f -= .05; } while (f > .4 && (t.offsetHeight > d.clientHeight || t.offsetWidth > d.clientWidth + 1 || cut())); }; fit(); if (document.fonts) document.fonts.ready.then(fit); return; }
    const q = v.q, mine = img && img.qid === q.id ? img : {}, pic = q.img && mine.data;
    show(app, bar(`Vraag ${q.num} van ${q.total} · ${v.round.title}`), h("section", { class: "q" + (q.match ? " matching" : "") + (pic ? " pic" : "") + (q.text.length > 110 ? " long" : "") }, h("div", {}, h("h1", {}, q.text), q.quote ? h("blockquote", {}, q.quote) : null,
      q.options ? h("ul", { class: "options" + (q.who ? " names" : "") }, q.options.map((o, i) => h("li", {}, q.who ? Quiz.face(faces, q.who[i]) : null, h("span", {}, o)))) : null,
      q.match ? [h("ul", { class: "match" + (q.match.photos.length > 5 ? " two" : ""), style: `--n:${q.match.photos.length > 5 ? Math.ceil(q.match.photos.length / 2) : q.match.photos.length}` }, q.match.photos.map((k, i) => h("li", {}, mine.items && mine.items[k] ? h("img", { src: mine.items[k], alt: "" }) : null, h("b", {}, String(i + 1))))), h("ul", { class: "terms" }, q.match.names.map(n => h("li", {}, n.name)))] : null,
      q.order ? h("ul", { class: "things", style: `--n:${q.order.length > 5 ? 4 : q.order.length}` }, q.order.map(o => h("li", {}, mine.items && mine.items[o.k] ? h("img", { src: mine.items[o.k], alt: "" }) : null, h("span", {}, o.name)))) : null), pic ? h("img", { src: mine.data, alt: "" }) : null),
      h("footer", {}, v.phase === "locked" ? h("strong", { class: "timeup" }, "De tijd is op!") : [h("span", {}, q.again ? "Jullie mogen deze vraag opnieuw beantwoorden" : "Ingestuurd"), chips()]));
    if (q.match) { // foto's zo groot mogelijk, zonder dat de namen buiten beeld vallen
      const sec = app.querySelector(".matching"), box = sec.firstChild, m = box.querySelector(".match"), fit = () => { let hh = q.match.photos.length > 5 ? 26 : 46; do m.style.setProperty("--h", hh-- + "vh"); while (hh > 9 && box.offsetHeight > sec.clientHeight - 12); };
      fit(); if (document.fonts) document.fonts.ready.then(fit); }
  }
  store.on("teams", t => { teams = t || {}; render(); });
  store.on("public/faces", f => { faces = f || {}; render(); });
  // De sfeerfoto's zijn alleen leesbaar voor de host. De tv leent de login van het hostscherm in dezelfde browser.
  let got = false; store.host(r => { if (!r.ok || got) return; got = true; store.on("host/photos", p => { photos = p || {}; const known = order.filter(k => photos[k]), fresh = Object.keys(photos).filter(k => !known.includes(k)).sort(() => Math.random() - .5); order = [...known, ...fresh]; render(); }); });
  store.on("public/img", i => { img = i; render(); });
  store.on("public/answered", s => { answered = Quiz.parse(s, []); render(); });
  store.on("public/view", s => { view = Quiz.parse(s, null); Quiz.check(view); render(); });
  let seen, t; store.on("public/flash", f => { const id = f ? f.id : null; if (seen !== undefined && f && id !== seen) {
    show(flash, h("b", {}, Quiz.pts(f.pts)), h("span", {}, f.name + (f.reason ? ": " + f.reason : ""))); flash.className = "on"; clearTimeout(t); t = setTimeout(() => flash.className = "", 7000); } seen = id; });
})();
