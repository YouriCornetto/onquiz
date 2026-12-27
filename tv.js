(async function () {
  const { h, show, store } = Quiz, app = document.getElementById("app"), flash = document.getElementById("flash");
  Quiz.wake();
  try { await Quiz.ready; } catch (e) { return show(app, h("h1", {}, e.message)); }
  let view = null, teams = {}, img = null, answered = [], last = "";
  const url = new URL("./", location.href).href;
  const qr = () => { const m = makeQR(url), n = m.length; const d = h("div", { class: "qr", role: "img", "aria-label": "QR-code naar " + url });
    d.innerHTML = `<svg viewBox="-3 -3 ${n + 6} ${n + 6}" shape-rendering="crispEdges"><path d="${m.map((r, y) => r.map((x, i) => x ? `M${i} ${y}h1v1h-1z` : "").join("")).join("")}"/></svg>`; return d; };
  const chips = () => h("ul", { class: "chips" }, Object.entries(teams).map(([id, t]) => h("li", { class: answered.includes(id) ? "in" : null }, t.name)));
  const table = v => h("ol", { class: "table" }, (v.table || []).map(t => h("li", { class: t.rank === 1 && v.phase === "final" ? "win" : null }, h("i", {}, String(t.rank)), h("span", {}, t.name), h("b", {}, Quiz.score(t.pts)))));
  function render() {
    const v = view || { phase: "lobby", progress: 0 };
    const key = JSON.stringify([v, img && img.qid, teams, answered]); if (key === last) return; last = key;
    app.className = v.phase;
    const bar = (l) => h("header", {}, h("span", {}, l), Quiz.clock(v.progress));
    if (v.phase === "lobby") { const n = Object.keys(teams).length; return show(app, h("section", { class: "join" }, h("div", {}, h("h1", {}, Quiz.titel), h("p", { class: "big" }, "Scan de code en kies een teamnaam. Eén telefoon per team."), h("p", { class: "url" }, url.replace(/^https?:\/\//, "")), n ? chips() : h("p", { class: "muted" }, "Nog geen teams aangemeld")), qr())); }
    if (v.phase === "intro") return show(app, bar(`Ronde ${v.round.n} van ${v.round.of}`), h("section", { class: "mid" }, h("h1", { class: "huge" }, v.round.title), v.round.type === "price" ? h("p", { class: "big" }, "Zet de voorwerpen op volgorde van prijs. Bovenaan komt het goedkoopste.") : v.round.type === "personal" ? h("p", { class: "big" }, "Wie gaf welk antwoord? Is het een teamgenoot, dan krijgt jullie team geen punt.") : h("p", { class: "big" }, v.round.count === 1 ? "1 vraag" : v.round.count + " vragen")));
    if (v.phase === "standings" || v.phase === "final") return show(app, bar(v.phase === "final" ? "Eindstand" : "Tussenstand na ronde " + v.round.n), h("section", { class: "mid" }, v.phase === "final" && !(v.table || []).length ? h("h1", { class: "huge" }, "En de winnaar is…") : table(v)));
    if (v.phase === "review") return show(app, bar(v.round.title), h("section", { class: "mid" }, h("h1", { class: "huge" }, "Alle vragen gehad!"), h("p", { class: "big" }, "De antwoorden worden nagekeken.")));
    if (v.phase === "answers") { const cell = r => h("td", { class: r.excl ? "excl" : r.pts ? "ok" : "no" }, r.excl ? "eigen team" : r.max > 1 ? `${r.pts} van ${r.max}` : r.pts ? "✓" : "✗");
      const d = h("section", { class: "all" }, h("table", {}, h("thead", {}, h("tr", {}, h("th", { colspan: 2 }, "Antwoorden"), v.teams.map(t => h("th", {}, t.name)))), h("tbody", {}, v.list.map((x, i) => h("tr", {}, h("td", { class: "ask", colspan: x.items ? 2 : null }, h("div", {}, `${i + 1}. ${x.quote || x.text}`), x.items ? h("ol", { class: "prices" }, x.items.map(y => h("li", {}, y.name + " ", h("b", {}, y.price)))) : null), x.items ? null : h("td", { class: "sol" }, x.answer), x.res.map(cell)))), h("tfoot", {}, h("tr", {}, h("td", { colspan: 2 }, "Punten deze ronde"), v.sum.map(n => h("td", {}, String(n)))))));
      show(app, bar(v.round.title), d); // zo groot mogelijk, maar altijd passend
      const t = d.firstChild, fit = () => { let f = 1.9; const cut = () => f > .95 && [...t.querySelectorAll(".ask>div")].some(e => e.scrollHeight > e.clientHeight + 2); do { t.style.fontSize = f + "em"; f -= .05; } while (f > .4 && (t.offsetHeight > d.clientHeight || t.offsetWidth > d.clientWidth + 1 || cut())); }; fit(); if (document.fonts) document.fonts.ready.then(fit); return; }
    const q = v.q, mine = img && img.qid === q.id ? img : {}, pic = q.img && mine.data;
    show(app, bar(`Vraag ${q.num} van ${q.total} · ${v.round.title}`), h("section", { class: "q" + (pic ? " pic" : "") + (q.text.length > 110 ? " long" : "") }, h("div", {}, h("h1", {}, q.text), q.quote ? h("blockquote", {}, q.quote) : null,
      q.options ? h("ul", { class: "options" + (q.quote ? " names" : "") }, q.options.map(o => h("li", {}, o))) : null,
      q.order ? h("ul", { class: "things", style: `--n:${q.order.length > 5 ? 4 : q.order.length}` }, q.order.map(o => h("li", {}, mine.items && mine.items[o.k] ? h("img", { src: mine.items[o.k], alt: "" }) : null, h("span", {}, o.name)))) : null), pic ? h("img", { src: mine.data, alt: "" }) : null),
      h("footer", {}, v.phase === "locked" ? h("strong", { class: "timeup" }, "De tijd is op!") : [h("span", {}, q.again ? "Jullie mogen deze vraag opnieuw beantwoorden" : "Ingestuurd"), chips()]));
  }
  store.on("teams", t => { teams = t || {}; render(); });
  store.on("public/img", i => { img = i; render(); });
  store.on("public/answered", s => { answered = Quiz.parse(s, []); render(); });
  store.on("public/view", s => { view = Quiz.parse(s, null); render(); });
  let seen, t; store.on("public/flash", f => { const id = f ? f.id : null; if (seen !== undefined && f && id !== seen) {
    show(flash, h("b", {}, Quiz.pts(f.pts)), h("span", {}, f.name + (f.reason ? ": " + f.reason : ""))); flash.className = "on"; clearTimeout(t); t = setTimeout(() => flash.className = "", 7000); } seen = id; });
})();
