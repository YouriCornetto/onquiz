(async function () {
  const { h, show, store, id: newId, norm, setPath, parse } = Quiz, root = document.getElementById("app");
  document.title = "Host: " + Quiz.titel;
  try { await Quiz.ready; } catch (e) { return show(root, h("p", { class: "pad" }, e.message)); }

  const S = { quiz: { rounds: [], people: [] }, nav: { cur: { phase: "lobby" }, hist: [] }, marks: {}, revealed: {}, played: {}, assign: {}, adjust: {}, teams: {}, members: {}, answers: {}, photos: {}, faces: {} };
  let tab = "play", online = true, started = false, lastQuiz = "", lastImg = null, lastFaces = null, busy = "", saveT, msg = "", dirty = false;

  // ---------- spelregels ----------
  const rounds = () => S.quiz.rounds.filter(r => r.questions.length);
  const find = () => { const c = S.nav.cur, rs = rounds(), ri = rs.findIndex(r => r.id === c.r), r = rs[ri], qi = r ? r.questions.findIndex(q => q.id === c.q) : -1; return { c, rs, ri, r, qi, q: r && r.questions[qi] }; };
  const person = pid => S.quiz.people.find(p => p.id === pid);
  // Vormen van een persoonlijke vraag: quote (wie gaf dit antwoord), who (kies de persoon), open en mc (over een persoon).
  const form = q => q.form || "quote";
  const quoteOf = (r, q) => r.type === "personal" && form(q) === "quote" ? q.quote : null;
  const kind = (r, q) => r.type === "personal" ? (["open", "mc"].includes(form(q)) ? form(q) : "personal") : r.type === "price" ? "order" : r.type === "match" ? "match" : q.type;
  const items = q => (q.items || []).filter(x => x.name.trim() && Quiz.price(x.price) != null);
  const sorted = q => [...items(q)].sort((a, b) => Quiz.price(a.price) - Quiz.price(b.price));
  const shuffled = q => { const l = [...items(q)].sort((a, b) => a.id < b.id ? -1 : 1), g = sorted(q); return l.every((x, i) => Quiz.price(x.price) === Quiz.price(g[i].price)) ? l.reverse() : l; };
  const itemName = (q, k) => ((q.items || []).find(x => x.id === k) || {}).name || "?";
  // Matchvraag: x.id hoort bij de foto en x.nid bij de naam, zodat de telefoons niet kunnen zien wat bij elkaar hoort.
  const pairs = q => (q.items || []).filter(x => x.name.trim() && x.img).sort((a, b) => a.id < b.id ? -1 : 1);
  const picks = a => Object.fromEntries((a || "").split(",").filter(Boolean).map(p => p.split(":")));
  const complete = (r, q, a) => kind(r, q) !== "match" ? !!a : pairs(q).every(x => picks(a)[x.id]);
  const readable = (r, q, a) => kind(r, q) === "match" && a ? pairs(q).map((x, i) => `${i + 1}: ${(pairs(q).find(y => y.nid === picks(a)[x.id]) || { name: "niets" }).name}`).join(", ") : kind(r, q) === "order" && a ? a.split(",").map(k => itemName(q, k)).join(" → ") : a;
  const maxPts = (r, q) => q.score !== "all" && kind(r, q) === "order" ? items(q).length : q.score !== "all" && kind(r, q) === "match" ? pairs(q).length : 1;
  const answerOf = (r, q) => kind(r, q) === "match" ? pairs(q).map((x, i) => `${i + 1}: ${x.name}`).join(", ") : kind(r, q) === "order" ? sorted(q).map(x => `${x.name} (${Quiz.euro(Quiz.price(x.price))})`).join(" → ") : kind(r, q) === "personal" ? (person(q.person) || {}).name || "" : kind(r, q) === "mc" ? (q.options[q.correct] || "").trim() : q.answer.split("|")[0].trim();
  const optionsOf = (r, q) => kind(r, q) === "personal" ? S.quiz.people.map(p => p.name).filter(Boolean) : kind(r, q) === "mc" ? q.options.map(o => o.trim()).filter(Boolean) : null;
  const problem = (r, q) => !q.text.trim() ? "vraag ontbreekt" : kind(r, q) === "match" ? (pairs(q).length < 2 ? "minstens 2 foto's met naam nodig" : q.items.some(x => (x.name.trim() || x.img) && !pairs(q).includes(x)) ? "foto of naam ontbreekt" : "") : kind(r, q) === "order" ? (items(q).length < 2 ? "minstens 2 voorwerpen met prijs nodig" : (q.items || []).some(x => (x.name.trim() || x.price.trim() || x.img) && !items(q).includes(x)) ? "naam of geldige prijs ontbreekt" : "") : r.type === "personal" && !person(q.person) ? "kies een persoon" : kind(r, q) === "personal" ? (form(q) === "quote" && !q.quote.trim() ? "gegeven antwoord ontbreekt" : !answerOf(r, q) ? "de gekozen persoon heeft geen naam" : "") : kind(r, q) === "mc" ? (optionsOf(r, q).length < 2 ? "te weinig opties" : !answerOf(r, q) ? "kies het goede antwoord" : "") : !answerOf(r, q) ? "antwoord ontbreekt" : "";
  const given = (q, t) => (S.answers[q.id] || {})[t] || "";
  function verdict(r, q, t) { // true, false of null (nog beoordelen)
    const a = given(q, t), k = kind(r, q);
    if (k === "match") { const g = pairs(q), p = picks(a), n = g.filter(x => { const y = g.find(z => z.nid === p[x.id]); return y && norm(y.name) === norm(x.name); }).length, all = g.length > 0 && n === g.length; return { ok: all, n, of: g.length, pts: q.score === "all" ? +all : n }; }
    if (k === "order") { const g = sorted(q), l = a ? a.split(",") : [], n = l.length === g.length ? g.filter((x, i) => { const y = g.find(z => z.id === l[i]); return y && Quiz.price(y.price) === Quiz.price(x.price); }).length : 0, all = g.length > 0 && n === g.length; return { ok: all, n, of: g.length, pts: q.score === "all" ? +all : n }; }
    if (r.type === "personal" && q.person && S.assign[q.person] === t) return { ok: false, excl: true };
    const m = (S.marks[q.id] || {})[t]; if (m && m.a === a) return { ok: m.ok, hand: true };
    if (!a) return { ok: false };
    if (k !== "open") return { ok: a === answerOf(r, q) };
    return { ok: q.answer.split("|").some(x => norm(x) && norm(x) === norm(a)) ? true : null };
  }
  const points = (r, q, t) => { const v = verdict(r, q, t); return v.pts ?? (v.ok === true ? 1 : 0); };
  // Bijvoorbeeld: "−2 gegoogeld · +1 bonuspunt"
  const extra = t => Object.entries(S.adjust).filter(([, a]) => a.team === t).sort((a, b) => a[0].localeCompare(b[0])).map(([, a]) => `${Quiz.pts(a.pts)} ${a.reason || (a.pts < 0 ? "straf" : "bonus") + (Math.abs(a.pts) === 1 ? "punt" : "punten")}`).join(" · ");
  function table() {
    const s = {}; Object.keys(S.teams).forEach(t => s[t] = 0);
    S.quiz.rounds.forEach(r => { if (S.revealed[r.id]) r.questions.forEach(q => { for (const t in s) s[t] += points(r, q, t); }); });
    Object.values(S.adjust).forEach(a => { if (a.team in s) s[a.team] += a.pts; });
    const l = Object.entries(s).map(([id, pts]) => ({ id, name: S.teams[id].name, pts, extra: extra(id), faces: S.quiz.people.filter(p => S.assign[p.id] === id && S.faces[p.id]).map(p => p.id) })).sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name));
    return l.map(x => ({ ...x, rank: 1 + l.filter(y => y.pts > x.pts).length }));
  }
  const hash = t => { let n = 7; for (let i = 0; i < t.length; i++) n = (n * 31 + t.charCodeAt(i)) | 0; return (n >>> 0).toString(36); };
  function publicState() {
    const { c, rs, ri, r, qi, q } = find(), all = rs.flatMap(x => x.questions), done = all.filter(x => S.played[x.id]).length;
    const v = { versie: Quiz.versie, phase: c.phase, progress: c.phase === "final" ? 1 : all.length ? done / all.length * .97 : 0 }, out = {};
    let live = { qid: "-", open: false }, img = null, ans = [];
    if (r) v.round = { title: r.title || "Ronde " + (ri + 1), type: r.type, n: ri + 1, of: rs.length, count: r.questions.length, photo: r.photo || "" };
    if (["question", "locked"].includes(c.phase)) {
      if (!q) v.phase = "lobby"; else {
        v.q = { id: q.id, num: qi + 1, total: r.questions.length, text: q.text, options: optionsOf(r, q), quote: quoteOf(r, q), who: kind(r, q) === "personal" ? S.quiz.people.filter(p => p.name).map(p => p.id) : null, match: kind(r, q) === "match" ? { photos: pairs(q).map(x => x.id), names: [...pairs(q)].sort((a, b) => a.name.localeCompare(b.name) || (a.nid < b.nid ? -1 : 1)).map(x => ({ k: x.nid, name: x.name.trim() })) } : null, img: kind(r, q) === "match" || !!q.img || (kind(r, q) === "order" && items(q).some(x => x.img)), order: kind(r, q) === "order" ? shuffled(q).map(x => ({ k: x.id, name: x.name })) : null, again: c.phase === "question" && !!S.played[q.id] };
        live = { qid: q.id, open: c.phase === "question" }; if (v.q.img) { img = { qid: q.id }; if (q.img && !["order", "match"].includes(kind(r, q))) img.data = q.img; if (v.q.match) img.items = Object.fromEntries(pairs(q).map(x => [x.id, x.img])); if (v.q.order) { img.items = {}; items(q).forEach(x => { if (x.img) img.items[x.id] = x.img; }); } }
        ans = Object.keys(S.teams).filter(t => complete(r, q, given(q, t)));
      }
    }
    if (c.phase === "answers" && r) { v.teams = Object.entries(S.teams).map(([id, t]) => ({ id, name: t.name }));
      v.list = r.questions.map(q => ({ text: q.text, quote: quoteOf(r, q), answer: answerOf(r, q), who: kind(r, q) === "personal" ? q.person : null, items: kind(r, q) === "match" ? pairs(q).map((x, i) => ({ k: x.id, name: `${i + 1}. ${x.name}` })) : kind(r, q) === "order" ? sorted(q).map(x => ({ k: x.id, name: x.name, price: Quiz.euro(Quiz.price(x.price)) })) : null,
        res: v.teams.map(({ id }) => { const x = verdict(r, q, id); return { ans: readable(r, q, given(q, id)), pts: points(r, q, id), max: maxPts(r, q), excl: !!x.excl, n: x.n ?? null, of: x.of ?? null }; }) }));
      const pics = r.questions.flatMap(q => kind(r, q) === "match" ? pairs(q) : kind(r, q) === "order" ? items(q).filter(x => x.img) : []); if (pics.length) img = { qid: "ronde-" + r.id, items: Object.fromEntries(pics.map(x => [x.id, x.img])) };
      v.sum = v.teams.map(({ id }) => r.questions.reduce((n, q) => n + points(r, q, id), 0)); }
    if (c.phase === "standings") v.table = table();
    if (c.phase === "final") { v.hidden = !c.step; v.table = c.step ? table().filter(x => x.rank === 1) : []; }
    out["public/view"] = JSON.stringify(v); out["public/live"] = live; out["public/answered"] = JSON.stringify(ans);
    const key = img ? img.qid + hash(JSON.stringify(img)) : ""; if (img) img.rev = key;
    // Portretten staan alleen openbaar zolang ze ergens in beeld zijn.
    const show = ["standings", "final"].includes(v.phase) || r && r.type === "personal" && ["intro", "question", "locked", "review", "answers"].includes(v.phase);
    const faces = show && Object.keys(S.faces).length ? S.faces : null, fk = faces ? hash(JSON.stringify(faces)) : "";
    if (fk !== lastFaces) { out["public/faces"] = faces; lastFaces = fk; } if (key !== lastImg) { out["public/img"] = img; lastImg = key; }
    return out;
  }
  const paths = { quiz: "host/quiz", nav: "host/nav", marks: "host/marks", revealed: "host/revealed", played: "host/played", assign: "host/assign", adjust: "host/adjust", photos: "host/photos", faces: "host/faces" };
  function act(ch) { // ch gebruikt korte paden, zoals "marks/v1/t1"
    const up = {};
    for (const [k, v] of Object.entries(ch || {})) { setPath(S, k, v); const [a, ...b] = k.split("/");
      up[[paths[a] || a, ...b].join("/")] = a === "quiz" || a === "nav" ? JSON.stringify(v) : v; }
    for (const k of ["marks", "revealed", "played", "assign", "adjust", "teams", "members", "answers", "photos", "faces"]) if (S[k] == null) S[k] = {};
    if (ch && ch.quiz) lastQuiz = up["host/quiz"];
    Object.assign(up, publicState());
    msg = ""; render();
    return store.update(up).catch(e => { msg = "Opslaan mislukt: " + e.message; render(); });
  }
  // ---------- spelverloop ----------
  function go(cur, extra) { const hist = [...S.nav.hist, S.nav.cur].slice(-60); act({ ...extra, nav: { cur, hist } }); scrollTo(0, 0); }
  const openQ = (r, q) => go({ phase: S.played[q.id] ? "locked" : "question", r: r.id, q: q.id });
  const reopen = (r, q) => go({ phase: "question", r: r.id, q: q.id }, { ["revealed/" + r.id]: null });
  const todo = r => r.questions.find(q => !S.played[q.id]);
  const roundCur = r => ({ phase: "review", r: r.id });
  function step() {
    const { c, rs, ri, r, q } = find(), num = x => r.questions.indexOf(x) + 1;
    if (c.phase === "lobby" || !r && c.phase !== "final") return rs[0] ? ["Start ronde 1", () => go({ phase: "intro", r: rs[0].id })] : null;
    if (c.phase === "intro" || c.phase === "locked") { const n = todo(r); return n ? [(c.phase === "intro" ? "Toon vraag " : "Volgende: vraag ") + num(n), () => openQ(r, n)] : ["Naar nakijken", () => go(roundCur(r))]; }
    if (c.phase === "question") return ["Sluit antwoorden", () => go({ ...c, phase: "locked" }, { ["played/" + q.id]: true })];
    if (c.phase === "review") return ["Toon alle antwoorden", () => go({ phase: "answers", r: r.id }, { ["revealed/" + r.id]: true })];
    if (c.phase === "answers" && !rs[ri + 1]) return ["Naar de winnaar", () => go({ phase: "final", step: 0 })]; // geen tussenstand: die zou de winnaar verklappen
    if (c.phase === "answers") return ["Toon tussenstand", () => go({ phase: "standings", r: r.id })];
    if (c.phase === "standings") return rs[ri + 1] ? ["Start ronde " + (ri + 2), () => go({ phase: "intro", r: rs[ri + 1].id })] : ["Naar de winnaar", () => go({ phase: "final", step: 0 })];
    if (c.phase === "final") return c.step ? null : ["Onthul de winnaar", () => go({ phase: "final", step: 1 })];
    return null;
  }
  // Een stap terug zet een vraag nooit vanzelf weer open; dat doet alleen de knop "Vraag opnieuw beantwoorden".
  function back() { const hist = [...S.nav.hist]; let prev = hist.pop(); while (prev && prev.phase === "question") prev = hist.pop(); if (!prev) return; const c = S.nav.cur, ex = {};
    if (c.phase === "answers") ex["revealed/" + c.r] = null;
    act({ ...ex, nav: { cur: prev, hist } }); }
  function restart(r) {
    if (!confirm(`"${r.title || "Ronde"}" herstarten? Alle antwoorden en punten van deze ronde worden gewist. Straf- en bonuspunten blijven staan.`)) return;
    const ex = { ["revealed/" + r.id]: null }; r.questions.forEach(q => { for (const k of ["answers", "marks", "played"]) ex[k + "/" + q.id] = null; });
    act({ ...ex, nav: { cur: { phase: "intro", r: r.id }, hist: S.nav.hist.filter(h => h.r !== r.id) } }); scrollTo(0, 0);
  }

  // ---------- tab Spelen ----------
  const NAMES = { lobby: "Teams melden zich aan", intro: "Ronde-intro", question: "Vraag staat open", locked: "De tijd is op", review: "Nakijken (teams zien nog niets)", answers: "Alle antwoorden in beeld", standings: "Tussenstand in beeld", final: "De winnaar" };
  function judge(r, q, big) {
    const alts = kind(r, q) === "open" ? q.answer.split("|").slice(1).map(x => x.trim()).filter(Boolean) : [], T = Object.entries(S.teams);
    return [h(big ? "h2" : "h3", {}, `${r.questions.indexOf(q) + 1}. ${q.text}`), quoteOf(r, q) ? h("blockquote", {}, q.quote) : null,
      h("p", { class: "key" }, "Goed antwoord: ", h("b", {}, answerOf(r, q) || "niet ingevuld"), alts.length ? ` (ook: ${alts.join(", ")})` : ""),
      kind(r, q) === "match" ? h("div", { class: "row" }, pairs(q).map((x, i) => h("figure", {}, h("img", { src: x.img, alt: "" }), h("figcaption", {}, `${i + 1}. ${x.name}`)))) : null,
      kind(r, q) === "order" && items(q).some(x => x.img) ? h("div", { class: "row" }, sorted(q).filter(x => x.img).map(x => h("img", { src: x.img, alt: x.name, title: x.name }))) : null,
      r.type === "personal" && !S.assign[q.person] ? h("p", { class: "warn" }, "Deze persoon zit nog niet in een team. Regel dat op het tabblad Teams, anders krijgt het eigen team wel punten.") : null,
      h("ul", { class: "judge" }, T.map(([t, x]) => { const vd = verdict(r, q, t), a = given(q, t), mark = ok => act({ ["marks/" + q.id + "/" + t]: { ok, a } });
        return h("li", {}, h("div", {}, h("b", {}, x.name), h("span", {}, readable(r, q, a) || "nog geen antwoord")), vd.excl ? h("em", {}, "eigen team") : ["order", "match"].includes(kind(r, q)) ? h("em", {}, `${vd.n} van ${vd.of} goed: ${Quiz.pts(vd.pts)}`) : h("div", { class: "pair" },
          h("button", { "aria-pressed": String(vd.ok === true), "aria-label": `Goed voor ${x.name}, vraag ${r.questions.indexOf(q) + 1}`, class: "good", onclick: () => mark(true) }, "Goed"), h("button", { "aria-pressed": String(vd.ok === false && (!!a || !!vd.hand)), "aria-label": `Fout voor ${x.name}, vraag ${r.questions.indexOf(q) + 1}`, class: "bad", onclick: () => mark(false) }, "Fout"))); }))];
  }
  function play() {
    const { c, rs, r, qi, q } = find(), st = step(), out = [];
    out.push(h("p", { class: "phase" }, NAMES[c.phase], r ? ` · ${r.title || "ronde"}` : ""));
    if (c.phase === "lobby") out.push(h("p", {}, Object.keys(S.teams).length ? Object.values(S.teams).map(t => t.name).join(", ") : "Nog geen teams. Open het tv-scherm en laat de QR-code scannen."),
      rs.length ? null : h("p", { class: "warn" }, "Er zijn nog geen vragen. Vul ze in op het tabblad Vragen."), checks());
    if (c.phase === "intro" && r.type === "personal") out.push(checks());
    if (q && ["question", "locked"].includes(c.phase)) {
      out.push(judge(r, q, true));
      if (c.phase === "locked") out.push(h("button", { onclick: () => reopen(r, q) }, "Vraag opnieuw beantwoorden"));
    }
    if (r && (c.phase === "review" || c.phase === "answers")) out.push(r.questions.some(x => Object.keys(S.teams).some(t => verdict(r, x, t).ok === null)) ? h("p", { class: "warn" }, "Nog niet alles is beoordeeld. Zonder keuze telt een antwoord als fout.") : null,
      todo(r) ? h("p", { class: "warn" }, "Nog niet alle vragen van deze ronde zijn gespeeld.") : null, c.phase === "answers" ? h("p", { class: "muted" }, "Corrigeren kan nog: de tv en de stand passen zich direct aan.") : null,
      r.questions.map(x => h("section", { class: "round" }, judge(r, x, false), h("button", { onclick: () => { if (c.phase !== "answers" || confirm("De teams hebben de goede antwoorden al gezien. Toch opnieuw laten beantwoorden?")) reopen(r, x); } }, "Vraag opnieuw beantwoorden"))));
    const list = rs.flatMap(x => x.questions.map((y, i) => [x, y, i]));
    const t = table();
    out.push(h("h3", {}, "Stand (alleen voor jou, telt rondes mee waarvan de antwoorden zijn getoond)"), h("ol", { class: "scores" }, t.map(x => h("li", {}, h("span", {}, `${x.rank}. ${x.name}`), h("b", {}, Quiz.score(x.pts)), h("button", { onclick: () => penalty(x, -1), "aria-label": "Strafpunt voor " + x.name }, "−1"), h("button", { onclick: () => penalty(x, 1), "aria-label": "Bonuspunt voor " + x.name }, "+1")))));
    const adj = Object.entries(S.adjust).sort((a, b) => b[0].localeCompare(a[0]));
    if (adj.length) out.push(h("h3", {}, "Straf- en bonuspunten"), h("ul", { class: "adj" }, adj.map(([k, a]) => h("li", {}, h("span", {}, `${Quiz.pts(a.pts)} ${(S.teams[a.team] || {}).name || "verwijderd team"}${a.reason ? ": " + a.reason : ""}`), h("button", { onclick: () => act({ ["adjust/" + k]: null }) }, "Ongedaan maken")))));
    if (list.length) out.push(h("h3", {}, "Ga naar"), h("select", { "aria-label": "Ga naar een vraag", onchange: e => { const [x, y] = list[+e.target.value] || []; if (x) openQ(x, y); } }, h("option", { value: "" }, "Kies een vraag"), list.map(([x, y, i], n) => h("option", { value: n }, `${x.title || "Ronde"} ${i + 1}: ${y.text.slice(0, 45)}${S.played[y.id] ? " (gespeeld)" : ""}`))));
    const begun = rs.filter(x => x.id === c.r || x.questions.some(y => S.played[y.id] || S.answers[y.id]));
    if (begun.length) out.push(h("h3", {}, "Ronde herstarten"), h("div", { class: "row" }, begun.map(x => h("button", { class: "danger", onclick: () => restart(x) }, `Herstart ronde ${rs.indexOf(x) + 1}: ${x.title || "zonder titel"}`))));
    if (c.phase !== "standings" && c.phase !== "lobby" && r) out.push(h("button", { onclick: () => go({ phase: "standings", r: r.id }) }, "Toon nu de tussenstand"));
    return [h("div", { class: "pad" }, out), h("nav", { class: "bar" }, h("button", { onclick: back, disabled: !S.nav.hist.length }, "Stap terug"), h("button", { class: "primary", id: "next", disabled: !st, onclick: () => st[1]() }, st ? st[0] : c.phase === "final" ? "Klaar" : "Nog geen vragen"))];
  }
  function penalty(t, pts) {
    const inp = h("input", { id: "reden", maxlength: 60, placeholder: "Bijvoorbeeld: gegoogeld" }), n = h("input", { id: "aantal", type: "number", min: 1, max: 20, value: "1" });
    dialog((pts < 0 ? "Strafpunt" : "Bonuspunt") + " voor " + t.name, [h("label", { for: "aantal" }, "Aantal punten"), n, h("label", { for: "reden" }, "Reden (optioneel, komt op tv)"), inp], pts < 0 ? "Straf geven" : "Bonus geven", () => {
      const p = Math.max(1, Math.min(20, Math.round(+n.value) || 1)) * pts, k = newId(), reason = inp.value.trim();
      act({ ["adjust/" + k]: { team: t.id, pts: p, reason }, "public/flash": { id: k, team: t.id, name: t.name, pts: p, reason } }); });
  }
  function dialog(title, body, ok, fn) {
    const d = h("dialog", {}, h("form", { method: "dialog", onsubmit: () => fn() }, h("h2", {}, title), body, h("div", { class: "row" }, h("button", { type: "button", onclick: () => d.close() }, "Annuleren"), h("button", { class: "primary" }, ok))));
    d.addEventListener("close", () => d.remove()); document.body.append(d); d.showModal();
  }
  function checks() {
    const bad = S.quiz.rounds.flatMap(r => r.questions.map((q, i) => [r, i, problem(r, q)])).filter(x => x[2]);
    const pers = S.quiz.rounds.some(r => r.type === "personal" && r.questions.length), miss = pers ? S.quiz.people.filter(p => p.name && !S.assign[p.id]) : [];
    return [bad.length ? h("p", { class: "warn" }, `${bad.length} ${bad.length === 1 ? "vraag is" : "vragen zijn"} niet compleet: ` + bad.slice(0, 4).map(([r, i, p]) => `${r.title || "ronde"} ${i + 1} (${p})`).join(", ")) : null,
      miss.length ? h("p", { class: "warn" }, "Nog niet in een team ingedeeld: " + miss.map(p => p.name).join(", ") + ". Doe dit op het tabblad Teams.") : null];
  }

  // ---------- tab Vragen ----------
  const thing = (name, price) => ({ id: Math.random().toString(36).slice(2, 8).padEnd(6, "0"), name: name || "", price: price || "", img: "" });
  const blank = r => ({ id: newId(), type: "open", text: "", answer: "", options: ["", "", "", ""], correct: -1, quote: "", person: "", img: "", ...(r.type === "price" ? { text: "Zet op volgorde van goedkoop naar duur", score: "each", items: [thing(), thing(), thing(), thing(), thing()] } : r.type === "match" ? { text: "Welke naam hoort bij welke foto?", score: "each", items: [] } : {}) });
  const pair = (name, img) => ({ ...thing(name), nid: thing().id, img: img || "" }), MAXPAIR = 10;
  async function addPairs(q, files) {
    files = [...files]; const room = MAXPAIR - q.items.length, bad = [];
    for (const f of files.slice(0, room)) { try { const im = await readImage(f), z = Math.min(1, 800 / Math.max(im.width, im.height)); q.items.push(pair(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim(), jpeg(im.width * z, im.height * z, (x, c) => x.drawImage(im, 0, 0, c.width, c.height), .74))); } catch { bad.push(f.name); } }
    change(); const m = [bad.length ? "Niet leesbaar, gebruik JPG of PNG: " + bad.join(", ") + "." : "", files.length > room ? `Een vraag heeft maximaal ${MAXPAIR} foto's; de rest is niet toegevoegd.` : ""].filter(Boolean).join("\n"); if (m) alert(m);
  }
  const saved = () => { const e = document.getElementById("saved"); if (e) e.textContent = dirty ? "Opslaan…" : "Alles is opgeslagen"; };
  const save = now => { dirty = true; saved(); clearTimeout(saveT); saveT = setTimeout(flush, now ? 0 : 500); };
  const flush = () => { clearTimeout(saveT); if (!dirty) return; dirty = false; const keep = tab === "edit"; const up = {}; const s = JSON.stringify(S.quiz); lastQuiz = s; up["host/quiz"] = s; Object.assign(up, publicState());
    return store.update(up).then(saved, e => { dirty = true; msg = "Opslaan mislukt: " + e.message; const x = document.getElementById("saved"); if (x) x.textContent = msg; }); };
  addEventListener("beforeunload", e => { if (dirty) { flush(); if (!Quiz.demo) e.preventDefault(); } });
  const change = () => { save(true); render(true); };
  const move = (l, i, d) => { const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; change(); };
  const field = (label, o, k, ph, area) => { const i = newId(); return h("div", { class: "f" }, h("label", { for: i }, label), h(area ? "textarea" : "input", { id: i, value: o[k], rows: area ? 2 : null, placeholder: ph, oninput: e => { o[k] = e.target.value; save(); } })); };
  function photo(q, file, size) { if (!file) return; const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const s = Math.min(1, (size || 1100) / Math.max(im.width, im.height)), c = h("canvas", { width: Math.round(im.width * s), height: Math.round(im.height * s) }), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); q.img = c.toDataURL("image/jpeg", .8); URL.revokeObjectURL(u); change(); }; im.onerror = () => alert("Deze foto kan de browser niet lezen. Gebruik een JPG of PNG."); im.src = u; }
  const answerFields = (q, k) => k === "open" ? field("Goed antwoord (varianten scheiden met |)", q, "answer", "Bijvoorbeeld: Verenigde Staten | VS | Amerika")
        : h("fieldset", {}, h("legend", {}, "Opties, vink het goede antwoord aan"), q.options.map((o, n) => h("div", { class: "row" }, h("input", { type: "radio", name: "c" + q.id, "aria-label": "Optie " + (n + 1) + " is goed", checked: q.correct === n, onchange: () => { q.correct = n; save(); } }), h("input", { "aria-label": "Optie " + (n + 1), value: o, oninput: e => { q.options[n] = e.target.value; save(); } }))));
  const FORMS = [["quote", "Wie gaf dit antwoord? (antwoord in beeld)", "Wat was je slechtste aankoop van 2026?"], ["who", "Kies de juiste persoon", "Wie heeft een broodbakmachine gekocht in 2026?"], ["open", "Open vraag over een persoon", "Van welk apparaat heeft Anna spijt?"], ["mc", "Meerkeuzevraag over een persoon", "Van welk apparaat heeft Anna spijt?"]];
  function setForm(q, f) { // een al ingevuld antwoord gaat mee naar de nieuwe vorm
    const old = (form(q) === "quote" ? q.quote : form(q) === "open" ? q.answer.split("|")[0] : form(q) === "mc" ? q.options[q.correct] || "" : "").trim(); q.form = f;
    if (old && f === "quote" && !q.quote.trim()) q.quote = old; if (old && f === "open" && !q.answer.trim()) q.answer = old;
    if (old && f === "mc" && !q.options.some(o => o.trim())) { q.options[0] = old; q.correct = 0; }
    change();
  }
  function qCard(r, q, i) {
    const k = kind(r, q);
    return h("article", { class: "qcard" }, h("div", { class: "row" }, h("b", {}, "Vraag " + (i + 1)), h("span", { class: "sp" }),
        h("button", { "aria-label": "Omhoog", disabled: !i, onclick: () => move(r.questions, i, -1) }, "↑"), h("button", { "aria-label": "Omlaag", disabled: i === r.questions.length - 1, onclick: () => move(r.questions, i, 1) }, "↓"),
        h("button", { onclick: () => { if (!(q.text || q.quote || q.answer) || confirm("Deze vraag verwijderen?")) { r.questions.splice(i, 1); change(); } } }, "Verwijder")),
      r.type === "personal" ? h("div", { class: "f" }, h("label", { for: "v" + q.id }, "Soort vraag"), h("select", { id: "v" + q.id, onchange: e => setForm(q, e.target.value) }, FORMS.map(([f, l]) => h("option", { value: f, selected: form(q) === f }, l)))) : null,
      field("Vraag", q, "text", r.type === "personal" ? "Bijvoorbeeld: " + FORMS.find(f => f[0] === form(q))[2] : "", true),
      r.type === "personal" ? [form(q) === "quote" ? field("Gegeven antwoord (dit komt in beeld)", q, "quote", "", false) : k !== "personal" ? answerFields(q, k) : null, h("div", { class: "f" }, h("label", { for: "p" + q.id }, ({ quote: "Van wie is dit antwoord?", who: "Wie is het goede antwoord?" })[form(q)] || "Over wie gaat deze vraag? (dit team krijgt geen punt)"), h("select", { id: "p" + q.id, onchange: e => { q.person = e.target.value; save(); } }, h("option", { value: "" }, "Kies een persoon"), S.quiz.people.map(p => h("option", { value: p.id, selected: p.id === q.person }, p.name || "(zonder naam)"))))]
      : r.type === "match" ? [h("p", { class: "muted" }, "Voeg de foto's toe en zet bij elke foto de juiste naam. De bestandsnaam wordt alvast ingevuld. De quiz schudt zelf."),
        q.items.length ? h("ul", { class: "thumbs pairs" }, q.items.map((x, n) => h("li", {}, x.img ? h("img", { src: x.img, alt: "Foto " + (n + 1) }) : null, h("div", { class: "row" }, h("input", { "aria-label": "Naam bij foto " + (n + 1), placeholder: "Naam", value: x.name, oninput: e => { x.name = e.target.value; save(); } }), h("button", { "aria-label": "Verwijder foto " + (n + 1), onclick: () => { q.items.splice(n, 1); change(); } }, "×"))))) : null,
        h("div", { class: "row" }, q.items.length < MAXPAIR ? h("label", { class: "file" }, "Foto's toevoegen", h("input", { type: "file", accept: "image/*", multiple: true, "aria-label": "Foto's toevoegen aan vraag " + (i + 1), onchange: e => addPairs(q, e.target.files) })) : null, h("span", { class: "muted" }, `${q.items.length} van maximaal ${MAXPAIR}`)),
        h("div", { class: "f" }, h("label", { for: "s" + q.id }, "Punten"), h("select", { id: "s" + q.id, onchange: e => { q.score = e.target.value; save(); } }, h("option", { value: "each", selected: q.score !== "all" }, "1 punt per goede combinatie"), h("option", { value: "all", selected: q.score === "all" }, "1 punt als alles klopt")))]
      : r.type === "price" ? [h("fieldset", {}, h("legend", {}, "Voorwerpen, in willekeurige volgorde (de quiz sorteert en schudt zelf)"), q.items.map((x, n) => { const bad = () => x.price.trim() && Quiz.price(x.price) == null; return h("div", { class: "row thing" },
          h("input", { "aria-label": "Voorwerp " + (n + 1), placeholder: "Voorwerp " + (n + 1), value: x.name, oninput: e => { x.name = e.target.value; save(); } }),
          h("input", { class: "price", inputmode: "decimal", "aria-label": "Prijs van voorwerp " + (n + 1), placeholder: "Prijs in €", value: x.price, "aria-invalid": bad() ? "true" : null, oninput: e => { x.price = e.target.value; e.target.setAttribute("aria-invalid", String(!!bad())); save(); } }),
          x.img ? [h("img", { src: x.img, alt: "Foto van " + x.name }), h("button", { onclick: () => { x.img = ""; change(); } }, "Foto weg")] : h("label", { class: "file" }, "Foto", h("input", { type: "file", accept: "image/*", "aria-label": "Foto van voorwerp " + (n + 1), onchange: e => photo(x, e.target.files[0], 500) })),
          h("button", { "aria-label": "Verwijder voorwerp " + (n + 1), onclick: () => { q.items.splice(n, 1); change(); } }, "×")); }),
          q.items.length < 8 ? h("button", { onclick: () => { q.items.push(thing()); change(); } }, "Voorwerp toevoegen") : null),
        h("div", { class: "f" }, h("label", { for: "s" + q.id }, "Punten"), h("select", { id: "s" + q.id, onchange: e => { q.score = e.target.value; save(); } }, h("option", { value: "each", selected: q.score !== "all" }, "1 punt per voorwerp op de juiste plek"), h("option", { value: "all", selected: q.score === "all" }, "1 punt als de hele volgorde klopt")))]
      : [h("div", { class: "f" }, h("label", { for: "t" + q.id }, "Soort"), h("select", { id: "t" + q.id, onchange: e => { q.type = e.target.value; change(); } }, h("option", { value: "open", selected: k === "open" }, "Open vraag"), h("option", { value: "mc", selected: k === "mc" }, "Meerkeuze"))),
        answerFields(q, k),
        q.img ? h("div", { class: "row" }, h("img", { src: q.img, alt: "Foto bij deze vraag" }), h("button", { onclick: () => { q.img = ""; change(); } }, "Foto verwijderen")) : h("div", { class: "f" }, h("label", { for: "i" + q.id }, "Foto (optioneel)"), h("input", { id: "i" + q.id, type: "file", accept: "image/*", onchange: e => photo(q, e.target.files[0]) }))]);
  }
  const readImage = file => new Promise((ok, no) => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); ok(im); }; im.onerror = () => { URL.revokeObjectURL(u); no(new Error("onleesbaar")); }; im.src = u; });
  const jpeg = (w, hh, draw, q) => { const c = h("canvas", { width: Math.round(w), height: Math.round(hh) }), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); draw(x, c); return c.toDataURL("image/jpeg", q); };
  const setBusy = t => { busy = t; const e = document.getElementById("busy"); if (e) e.textContent = t; };
  async function addPhotos(files) {
    files = [...files]; const room = 40 - Object.keys(S.photos).length, bad = [], over = files.length - room; let error = "";
    if (over > 0) files = files.slice(0, Math.max(0, room));
    for (let i = 0; i < files.length; i++) { setBusy(`Foto ${i + 1} van ${files.length} uploaden…`);
      let data; try { const im = await readImage(files[i]), z = Math.min(1, 1280 / Math.max(im.width, im.height)); data = jpeg(im.width * z, im.height * z, (x, c) => x.drawImage(im, 0, 0, c.width, c.height), .76); } catch { bad.push(files[i].name); continue; }
      const k = newId(); try { await store.update({ ["host/photos/" + k]: data }); S.photos[k] = data; } catch (e) { error = "Uploaden mislukt: " + (Quiz.demo ? "in demomodus passen er maar weinig foto's." : e.message); break; } }
    busy = [error, bad.length ? `Niet leesbaar, gebruik JPG of PNG: ${bad.join(", ")}.` : "", over > 0 ? `Het maximum is 40 foto's; ${over} niet toegevoegd.` : ""].filter(Boolean).join(" ") || "Alle foto's zijn opgeslagen."; render(true);
  }
  async function addFace(p, file) {
    if (!file) return; let im; try { im = await readImage(file); } catch { return alert("Deze foto kan de browser niet lezen. Gebruik een JPG of PNG."); }
    const slider = (label, min, max, val) => { const i = newId(), e = h("input", { id: i, type: "range", min, max, step: "any", value: String(val) }); return [e, h("label", { for: i }, label)]; };
    const [zoom, l1] = slider("Inzoomen", 1, 6, 1), [px, l2] = slider("Links / rechts", 0, 1, .5), [py, l3] = slider("Omhoog / omlaag", 0, 1, im.height > im.width ? .25 : .5);
    const draw = x => { const n = x.canvas.width, z = Math.min(im.width, im.height) / zoom.value; x.drawImage(im, (im.width - z) * px.value, (im.height - z) * py.value, z, z, 0, 0, n, n); };
    const pre = h("canvas", { width: 280, height: 280, class: "crop" }), upd = () => draw(pre.getContext("2d")); [zoom, px, py].forEach(e => e.addEventListener("input", upd)); upd();
    dialog("Portret van " + (p.name || "deelnemer"), [pre, l1, zoom, l2, px, l3, py], "Opslaan", () => { act({ ["faces/" + p.id]: jpeg(280, 280, draw, .82) }).then(() => { if (!msg) render(true); }); render(true); });
  }
  function photoPart() {
    const l = Object.entries(S.photos).sort((a, b) => a[0] < b[0] ? -1 : 1);
    return h("section", { class: "round", id: "sfeer" }, h("h2", {}, "Sfeerfoto's"), h("p", { class: "muted" }, "Te zien op de tv: op het wachtscherm, bij de start van een ronde en tijdens het nakijken."),
      h("div", { class: "row" }, h("label", { class: "file" }, "Foto's toevoegen", h("input", { type: "file", accept: "image/*", multiple: true, "aria-label": "Sfeerfoto's toevoegen", onchange: e => addPhotos(e.target.files) })), h("span", { class: "muted" }, `${l.length} van maximaal 40`)),
      h("p", { id: "busy", role: "status" }, busy),
      l.length ? h("ul", { class: "thumbs" }, l.map(([k, d], i) => h("li", {}, h("img", { src: d, alt: "Sfeerfoto " + (i + 1) }), h("div", { class: "row" }, h("span", {}, "Foto " + (i + 1)), h("span", { class: "sp" }), h("button", { "aria-label": "Verwijder foto " + (i + 1), onclick: () => { if (confirm(`Foto ${i + 1} verwijderen?`)) { busy = ""; act({ ["photos/" + k]: null }); render(true); } } }, "×"))))) : null);
  }
  const roundPhoto = r => { const l = Object.keys(S.photos).sort(); return l.length ? h("div", { class: "f" }, h("label", { for: "f" + r.id }, "Foto bij de start van deze ronde"), h("div", { class: "row" }, h("select", { id: "f" + r.id, onchange: e => { r.photo = e.target.value; change(); } }, h("option", { value: "" }, "Willekeurig"), l.map((k, i) => h("option", { value: k, selected: r.photo === k }, "Foto " + (i + 1))), h("option", { value: "-", selected: r.photo === "-" }, "Geen foto")), S.photos[r.photo] ? h("img", { src: S.photos[r.photo], alt: "Gekozen foto" }) : null)) : null; };
  const mix = l => { const o = [...l]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; };
  function paste(r) {
    const ta = h("textarea", { id: "plak", rows: 8 }), pers = r.type === "personal";
    dialog("Meerdere vragen plakken", [h("label", { for: "plak" }, "Eén vraag per regel, onderdelen gescheiden door een tab of puntkomma"), ta, h("p", { class: "muted" }, r.type === "price" ? "Vraag ; voorwerp = prijs ; voorwerp = prijs ; voorwerp = prijs" : pers ? "Wie gaf dit antwoord: vraag ; gegeven antwoord ; naam. Kies de persoon: vraag ; ; naam. Open: vraag ; antwoord ; naam ; open. Meerkeuze: vraag ; goede antwoord ; naam ; fout ; fout ; fout." : "Open: vraag ; antwoord. Meerkeuze: vraag ; goede antwoord ; fout ; fout ; fout. De opties worden automatisch geschud.")], "Toevoegen", () => {
      ta.value.split("\n").map(l => l.split(l.includes("\t") ? "\t" : ";").map(s => s.trim())).filter(p => p[0]).forEach(p => { const q = blank(r); q.text = p[0];
        if (r.type === "price") q.items = p.slice(1, 9).filter(Boolean).map(x => { const i = x.lastIndexOf("="); return i < 0 ? thing(x) : thing(x.slice(0, i).trim(), x.slice(i + 1).trim()); });
        else if (pers) { const extra = p.slice(3).filter(Boolean); q.form = extra.length ? (extra.length === 1 && norm(extra[0]) === "open" ? "open" : "mc") : p[1] ? "quote" : "who"; if (q.form === "open") q.answer = p[1]; if (q.form === "mc") { q.options = mix([p[1], ...extra]); q.correct = q.options.indexOf(p[1]); } if (q.form === "quote") q.quote = p[1] || ""; if (p[2]) { let x = S.quiz.people.find(y => norm(y.name) === norm(p[2])); if (!x) S.quiz.people.push(x = { id: newId(), name: p[2] }); q.person = x.id; } }
        else if (p.filter(Boolean).length > 2) { q.type = "mc"; const o = p.slice(1).filter(Boolean); q.options = mix(o); q.correct = q.options.indexOf(o[0]); }
        else q.answer = p[1] || ""; r.questions.push(q); }); change(); });
  }
  const addRound = type => { S.quiz.rounds.push({ id: newId(), type, title: type === "personal" ? "Wie zei dat?" : type === "price" ? "Van goedkoop naar duur" : type === "match" ? "Welke kroeg is dit?" : "Pubquiz", questions: [] }); change(); };
  function edit() {
    const Z = S.quiz;
    return h("div", { class: "pad" }, h("p", { id: "saved", class: "muted", role: "status" }, dirty ? "Opslaan…" : "Alles is opgeslagen"),
      h("section", { class: "round" }, h("h2", {}, "Deelnemers"), h("p", { class: "muted" }, "Deze namen zijn de antwoordopties in de persoonlijke ronde. Een portret is optioneel."),
        h("div", { class: "people" }, Z.people.map((p, i) => h("div", { class: "row" }, h("label", { class: "file" + (S.faces[p.id] ? " has" : "") }, S.faces[p.id] ? h("img", { src: S.faces[p.id], alt: "Portret van " + p.name }) : "Foto", h("input", { type: "file", accept: "image/*", "aria-label": "Portret voor " + (p.name || "deelnemer " + (i + 1)), onchange: e => addFace(p, e.target.files[0]) })), S.faces[p.id] ? h("button", { "aria-label": "Verwijder portret van " + p.name, onclick: () => { act({ ["faces/" + p.id]: null }); render(true); } }, "Foto weg") : null, h("input", { "aria-label": "Naam " + (i + 1), value: p.name, oninput: e => { p.name = e.target.value; save(); } }), h("button", { "aria-label": "Verwijder " + p.name, onclick: () => { if (confirm("Deelnemer verwijderen?")) { Z.people.splice(i, 1); if (S.faces[p.id]) act({ ["faces/" + p.id]: null }); change(); } } }, "×")))),
        h("button", { onclick: () => { Z.people.push({ id: newId(), name: "" }); change(); const a = root.querySelectorAll(".people input"); a[a.length - 1].focus(); } }, "Deelnemer toevoegen")),
      photoPart(),
      Z.rounds.map((r, i) => h("section", { class: "round" }, h("div", { class: "row" }, h("h2", {}, `Ronde ${i + 1}: ${r.type === "personal" ? "persoonlijk" : r.type === "price" ? "prijsvolgorde" : r.type === "match" ? "foto's matchen" : "pubquiz"}`), h("span", { class: "sp" }),
          h("button", { "aria-label": "Ronde omhoog", disabled: !i, onclick: () => move(Z.rounds, i, -1) }, "↑"), h("button", { "aria-label": "Ronde omlaag", disabled: i === Z.rounds.length - 1, onclick: () => move(Z.rounds, i, 1) }, "↓"),
          h("button", { onclick: () => { if (confirm(`Ronde ${i + 1} met ${r.questions.length} vragen verwijderen?`)) { Z.rounds.splice(i, 1); change(); } } }, "Verwijder")),
        field("Titel", r, "title"), roundPhoto(r), r.questions.map((q, n) => qCard(r, q, n)), h("div", { class: "row" }, h("button", { onclick: () => { r.questions.push(blank(r)); change(); const a = [...root.querySelectorAll(".round:not(#sfeer)")][i + 1].querySelectorAll(".qcard textarea"); a[a.length - 1].focus(); } }, "Vraag toevoegen"), r.type === "match" ? null : h("button", { onclick: () => paste(r) }, "Meerdere plakken")))),
      h("div", { class: "row" }, h("button", { class: "primary", onclick: () => addRound("quiz") }, "Pubquizronde toevoegen"), h("button", { class: "primary", onclick: () => addRound("personal") }, "Persoonlijke ronde toevoegen"), h("button", { class: "primary", onclick: () => addRound("price") }, "Prijsronde toevoegen"), h("button", { class: "primary", onclick: () => addRound("match") }, "Matchronde toevoegen")),
      h("h3", {}, "Back-up en papier"), h("div", { class: "row" }, h("button", { onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify({ ...Z, photos: S.photos, faces: S.faces })], { type: "application/json" })), download: "quizvragen.json" }); a.click(); } }, "Back-up downloaden"),
        h("button", { onclick: () => { const f = h("input", { type: "file", accept: ".json" }); f.onchange = async () => { try { const z = JSON.parse(await f.files[0].text()); if (!Array.isArray(z.rounds) || !Array.isArray(z.people)) throw 0; if (confirm("Dit vervangt alle huidige vragen. Foto's uit de back-up worden toegevoegd. Doorgaan?")) { const { photos, faces, ...rest } = z; S.quiz = rest; change(); for (const [p, l] of [["photos", photos], ["faces", faces]]) for (const [k, d] of Object.entries(l || {})) await act({ [p + "/" + k]: d }); render(true); } } catch { alert("Dit is geen geldige back-up."); } }; f.click(); } }, "Back-up terugzetten"), h("button", { onclick: print }, "Printen met antwoorden")));
  }
  function print() {
    show(document.getElementById("print"), h("h1", {}, Quiz.titel), S.quiz.rounds.map((r, i) => [h("h2", {}, `Ronde ${i + 1}: ${r.title}`), h("ol", {}, r.questions.map(q => h("li", {}, h("p", {}, q.text), quoteOf(r, q) ? h("p", {}, `"${q.quote}"`) : null, optionsOf(r, q) && kind(r, q) === "mc" ? h("p", {}, "Opties: " + optionsOf(r, q).join(" / ")) : null, h("p", {}, h("b", {}, "Antwoord: " + answerOf(r, q))))))])); window.print();
  }

  // ---------- tab Teams ----------
  function teams() {
    const T = Object.entries(S.teams), count = t => S.quiz.rounds.filter(r => r.type === "personal").flatMap(r => r.questions).filter(q => S.assign[q.person] === t).length, any = S.quiz.rounds.some(r => r.type === "personal" && r.questions.length);
    const drop = t => { const u = { ["teams/" + t]: null }; for (const [m, x] of Object.entries(S.members)) if (x === t || m === t) u["members/" + m] = null; for (const [p, x] of Object.entries(S.assign)) if (x === t) u["assign/" + p] = null; return u; };
    return h("div", { class: "pad" }, h("h2", {}, "Teams"), T.length ? null : h("p", { class: "muted" }, "Nog geen teams aangemeld."),
      T.map(([t, x]) => h("section", { class: "round" }, h("div", { class: "row" }, h("b", {}, x.name), h("span", { class: "sp" }),
        h("button", { onclick: () => { const n = prompt("Nieuwe teamnaam", x.name); if (n && n.trim()) act({ ["teams/" + t + "/name"]: n.trim().slice(0, 24) }); } }, "Hernoem"),
        h("button", { onclick: () => { if (confirm(`${x.name} verwijderen? De score van dit team vervalt.`)) act(drop(t)); } }, "Verwijder")),
        T.length > 1 ? h("div", { class: "f" }, h("label", { for: "o" + t }, "Is dit een nieuwe telefoon van een bestaand team?"), h("select", { id: "o" + t, onchange: e => { const to = e.target.value; if (to && confirm(`Deze telefoon koppelen aan ${S.teams[to].name}? "${x.name}" verdwijnt als los team.`)) { const u = drop(t); u["members/" + t] = to; act(u); } else e.target.value = ""; } }, h("option", { value: "" }, "Nee"), T.filter(([y]) => y !== t).map(([y, z]) => h("option", { value: y }, "Ja, van " + z.name)))) : null)),
      h("h2", {}, "Wie zit in welk team?"), h("p", { class: "muted" }, "Nodig voor de persoonlijke ronde: het eigen team krijgt geen punten."),
      S.quiz.people.length ? h("div", { class: "assign" }, S.quiz.people.filter(p => p.name).map(p => h("div", { class: "row" }, h("label", { for: "a" + p.id }, p.name), h("select", { id: "a" + p.id, onchange: e => act({ ["assign/" + p.id]: e.target.value || null }) }, h("option", { value: "" }, "Geen team"), T.map(([t, x]) => h("option", { value: t, selected: S.assign[p.id] === t }, x.name)))))) : h("p", { class: "muted" }, "Voeg eerst deelnemers toe op het tabblad Vragen."),
      any && T.length ? h("p", {}, "Persoonlijke vragen per team: " + T.map(([t, x]) => `${x.name} ${count(t)}`).join(", ") + ". Gelijke aantallen zijn het eerlijkst.") : null,
      h("h2", {}, "Opnieuw beginnen"), h("p", { class: "muted" }, "Handig na de generale repetitie. Je vragen en deelnemers blijven staan."),
      h("button", { class: "danger", onclick: () => { if (confirm("Alle teams, antwoorden en scores wissen? Dit kan niet ongedaan worden gemaakt.")) { lastImg = null; act({ teams: null, members: null, answers: null, marks: null, revealed: null, played: null, assign: null, adjust: null, "public/flash": null, nav: { cur: { phase: "lobby" }, hist: [] } }); } } }, "Teams en scores wissen"));
  }

  // ---------- weergave ----------
  function render(force) {
    if (!started) return;
    const a = document.activeElement, y = scrollY;
    if (!force && tab !== "play" && root.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && tab === "edit") return;
    const tabs = [["play", "Spelen"], ["edit", "Vragen"], ["teams", "Teams"]];
    show(root, h("header", { class: "hosttop" }, h("div", { role: "tablist", class: "tabs" }, tabs.map(([k, l]) => h("button", { role: "tab", "aria-selected": String(tab === k), onclick: () => { flush(); tab = k; render(true); scrollTo(0, 0); } }, l))), h("a", { href: "tv.html", target: "quiztv" }, "Open tv-scherm")),
      Quiz.demo ? h("p", { class: "strip" }, "Demomodus: werkt alleen tussen tabbladen in deze browser. Vul config.js in voor telefoons.") : null, !online ? h("p", { class: "strip bad" }, "Geen verbinding met de database.") : null, msg ? h("p", { class: "strip bad", role: "alert" }, msg) : null,
      tab === "play" ? play() : tab === "edit" ? edit() : teams());
    scrollTo(0, y);
  }
  function start() {
    Quiz.wake();
    const sync = { nav: v => { S.nav = parse(v, { cur: { phase: "lobby" }, hist: [] }); [S.nav.cur, ...S.nav.hist].forEach(x => { if (x.phase === "reveal") x.phase = "locked"; }); }, quiz: v => { if (v === lastQuiz || dirty) return true; lastQuiz = v; S.quiz = parse(v, { rounds: [], people: [] }); } };
    let wait; const names = ["quiz", "nav", "marks", "revealed", "played", "assign", "adjust", "teams", "members", "answers"], seen = new Set();
    const later = () => { clearTimeout(wait); wait = setTimeout(() => { render(); }, 30); };
    names.forEach(n => store.on(paths[n] || n, v => { if (sync[n]) { if (sync[n](v) && seen.has(n)) return; } else S[n] = v || {}; seen.add(n);
      if (seen.size === names.length) { later(); if (n === "answers" || n === "teams") answered(); } }));
    // Foto's laden los van de rest, zodat het hostscherm er niet op hoeft te wachten.
    for (const n of ["photos", "faces"]) store.on(paths[n], v => { S[n] = v || {}; if (tab === "edit") later(); if (n === "faces" && seen.size === names.length) { const p = publicState(); if ("public/faces" in p) store.update({ "public/faces": p["public/faces"], "public/view": p["public/view"] }).catch(() => {}); } });
    store.online(o => { online = o; later(); });
    if (Quiz.demo) render();
  }
  let lastAns = ""; function answered() { const keep = [lastImg, lastFaces], p = publicState(), a = p["public/answered"] + p["public/view"]; [lastImg, lastFaces] = keep; if (a === lastAns) return; lastAns = a; store.update({ "public/answered": p["public/answered"], "public/view": p["public/view"] }).catch(() => {}); }

  store.host(r => {
    if (r.ok) { if (!started) { started = true; start(); } return; }
    show(root, h("div", { class: "pad login" }, h("h1", {}, "Hostscherm"), r.wrong ? h("p", { class: "err" }, `${r.wrong} heeft geen hostrechten. Controleer het adres in de databaseregels.`) : h("p", {}, "Log in met het Google-account dat in de databaseregels staat."),
      h("button", { class: "primary", onclick: e => store.login().catch(x => { root.querySelector(".fout").textContent = "Inloggen lukt niet: " + x.message; }) }, "Inloggen met Google"), h("p", { class: "err fout", role: "alert" })));
  });
})();
