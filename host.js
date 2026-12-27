(async function () {
  const { h, show, store, id: newId, norm, setPath, parse } = Quiz, root = document.getElementById("app");
  document.title = "Host: " + Quiz.titel;
  try { await Quiz.ready; } catch (e) { return show(root, h("p", { class: "pad" }, e.message)); }

  const S = { quiz: { rounds: [], people: [] }, nav: { cur: { phase: "lobby" }, hist: [] }, marks: {}, revealed: {}, played: {}, assign: {}, adjust: {}, teams: {}, members: {}, answers: {} };
  let tab = "play", online = true, started = false, lastQuiz = "", lastImg = null, saveT, msg = "", dirty = false;

  // ---------- spelregels ----------
  const rounds = () => S.quiz.rounds.filter(r => r.questions.length);
  const find = () => { const c = S.nav.cur, rs = rounds(), ri = rs.findIndex(r => r.id === c.r), r = rs[ri], qi = r ? r.questions.findIndex(q => q.id === c.q) : -1; return { c, rs, ri, r, qi, q: r && r.questions[qi] }; };
  const person = pid => S.quiz.people.find(p => p.id === pid);
  const kind = (r, q) => r.type === "personal" ? "personal" : q.type;
  const answerOf = (r, q) => kind(r, q) === "personal" ? (person(q.person) || {}).name || "" : kind(r, q) === "mc" ? (q.options[q.correct] || "").trim() : q.answer.split("|")[0].trim();
  const optionsOf = (r, q) => kind(r, q) === "personal" ? S.quiz.people.map(p => p.name).filter(Boolean) : kind(r, q) === "mc" ? q.options.map(o => o.trim()).filter(Boolean) : null;
  const problem = (r, q) => !q.text.trim() ? "vraag ontbreekt" : kind(r, q) === "personal" ? (!q.quote.trim() ? "antwoord ontbreekt" : !answerOf(r, q) ? "kies van wie het is" : "") : kind(r, q) === "mc" ? (optionsOf(r, q).length < 2 ? "te weinig opties" : !answerOf(r, q) ? "kies het goede antwoord" : "") : !answerOf(r, q) ? "antwoord ontbreekt" : "";
  const given = (q, t) => (S.answers[q.id] || {})[t] || "";
  function verdict(r, q, t) { // true, false of null (nog beoordelen)
    const a = given(q, t), k = kind(r, q);
    if (k === "personal" && S.assign[q.person] === t) return { ok: false, excl: true };
    const m = (S.marks[q.id] || {})[t]; if (m && m.a === a) return { ok: m.ok, hand: true };
    if (!a) return { ok: false };
    if (k !== "open") return { ok: a === answerOf(r, q) };
    return { ok: q.answer.split("|").some(x => norm(x) && norm(x) === norm(a)) ? true : null };
  }
  function table() {
    const s = {}; Object.keys(S.teams).forEach(t => s[t] = 0);
    S.quiz.rounds.forEach(r => r.questions.forEach(q => { if (S.revealed[q.id]) for (const t in s) if (verdict(r, q, t).ok) s[t]++; }));
    Object.values(S.adjust).forEach(a => { if (a.team in s) s[a.team] += a.pts; });
    const l = Object.entries(s).map(([id, pts]) => ({ id, name: S.teams[id].name, pts })).sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name));
    return l.map(x => ({ ...x, rank: 1 + l.filter(y => y.pts > x.pts).length }));
  }
  function publicState() {
    const { c, rs, ri, r, qi, q } = find(), all = rs.flatMap(x => x.questions), done = all.filter(x => S.revealed[x.id]).length;
    const v = { phase: c.phase, progress: c.phase === "final" ? 1 : all.length ? done / all.length * .97 : 0 }, out = {};
    let live = { qid: "-", open: false }, img = null, ans = [];
    if (r) v.round = { title: r.title || "Ronde " + (ri + 1), type: r.type, n: ri + 1, of: rs.length, count: r.questions.length };
    if (["question", "locked", "reveal"].includes(c.phase)) {
      if (!q) v.phase = "lobby"; else {
        v.q = { id: q.id, num: qi + 1, total: r.questions.length, text: q.text, options: optionsOf(r, q), quote: kind(r, q) === "personal" ? q.quote : null, img: !!q.img };
        live = { qid: q.id, open: c.phase === "question" }; if (q.img) img = { qid: q.id, data: q.img };
        ans = Object.keys(S.teams).filter(t => given(q, t));
        if (c.phase === "reveal") { v.answer = answerOf(r, q); v.results = Object.keys(S.teams).map(t => { const x = verdict(r, q, t); return { id: t, name: S.teams[t].name, ans: given(q, t), ok: x.ok === true, excl: !!x.excl }; }); }
      }
    }
    if (c.phase === "standings") v.table = table();
    if (c.phase === "final") { const t = table(), n = Math.min(c.step || 0, t.length); v.table = n ? t.slice(-n) : []; v.hidden = t.length - n; }
    out["public/view"] = JSON.stringify(v); out["public/live"] = live; out["public/answered"] = JSON.stringify(ans);
    const key = img ? img.qid + img.data.length : ""; if (key !== lastImg) { out["public/img"] = img; lastImg = key; }
    return out;
  }
  const paths = { quiz: "host/quiz", nav: "host/nav", marks: "host/marks", revealed: "host/revealed", played: "host/played", assign: "host/assign", adjust: "host/adjust" };
  function act(ch) { // ch gebruikt korte paden, zoals "marks/v1/t1"
    const up = {};
    for (const [k, v] of Object.entries(ch || {})) { setPath(S, k, v); const [a, ...b] = k.split("/");
      up[[paths[a] || a, ...b].join("/")] = a === "quiz" || a === "nav" ? JSON.stringify(v) : v; }
    for (const k of ["marks", "revealed", "played", "assign", "adjust", "teams", "members", "answers"]) if (S[k] == null) S[k] = {};
    if (ch && ch.quiz) lastQuiz = up["host/quiz"];
    Object.assign(up, publicState());
    msg = ""; render();
    return store.update(up).catch(e => { msg = "Opslaan mislukt: " + e.message; render(); });
  }
  // ---------- spelverloop ----------
  function go(cur, extra) { const hist = [...S.nav.hist, S.nav.cur].slice(-60); act({ ...extra, nav: { cur, hist } }); scrollTo(0, 0); }
  const openQ = (r, q) => S.revealed[q.id] ? go({ phase: "reveal", r: r.id, q: q.id }) : S.played[q.id] ? go({ phase: "locked", r: r.id, q: q.id }) : go({ phase: "question", r: r.id, q: q.id }, { ["played/" + q.id]: true });
  const nextOpen = (r, qi) => r.questions.find((q, i) => i > qi && !S.revealed[q.id]) || r.questions.find((q, i) => i !== qi && !S.revealed[q.id]);
  const skipTo = (r, qi) => r.questions.find((q, i) => i > qi && !S.played[q.id] && !S.revealed[q.id]) || r.questions.find((q, i) => i !== qi && !S.revealed[q.id]);
  function step() {
    const { c, rs, ri, r, qi, q } = find();
    if (c.phase === "lobby" || !r && c.phase !== "final") return rs[0] ? ["Start ronde 1", () => go({ phase: "intro", r: rs[0].id })] : null;
    if (c.phase === "intro") { const f = r.questions.find(x => !S.revealed[x.id]) || r.questions[0]; return ["Toon vraag " + (r.questions.indexOf(f) + 1), () => openQ(r, f)]; }
    if (c.phase === "question") return ["Sluit antwoorden", () => go({ ...c, phase: "locked" })];
    if (c.phase === "locked") return ["Toon het antwoord", () => go({ ...c, phase: "reveal" }, { ["revealed/" + q.id]: true })];
    if (c.phase === "reveal") { const n = nextOpen(r, qi); return n ? [(S.played[n.id] ? "Terug naar vraag " : "Volgende: vraag ") + (r.questions.indexOf(n) + 1), () => openQ(r, n)] : ["Toon tussenstand", () => go({ phase: "standings", r: r.id })]; }
    if (c.phase === "standings") return rs[ri + 1] ? ["Start ronde " + (ri + 2), () => go({ phase: "intro", r: rs[ri + 1].id })] : ["Naar de eindstand", () => go({ phase: "final", step: 0 })];
    if (c.phase === "final") { const t = table(), n = c.step || 0; return n < t.length ? ["Onthul " + (t[t.length - 1 - n].rank === 1 ? "de winnaar" : "plaats " + t[t.length - 1 - n].rank), () => go({ phase: "final", step: n + 1 })] : null; }
  }
  function back() { const hist = [...S.nav.hist], prev = hist.pop(); if (!prev) return; const c = S.nav.cur, ex = {};
    if (c.phase === "reveal" && prev.phase !== "reveal" && prev.q === c.q) ex["revealed/" + c.q] = null;
    act({ ...ex, nav: { cur: prev, hist } }); }

  // ---------- tab Spelen ----------
  const NAMES = { lobby: "Teams melden zich aan", intro: "Ronde-intro", question: "Vraag staat open", locked: "Antwoorden gesloten", reveal: "Antwoord getoond", standings: "Tussenstand in beeld", final: "Eindstand" };
  function play() {
    const { c, rs, r, qi, q } = find(), st = step(), out = [];
    out.push(h("p", { class: "phase" }, NAMES[c.phase], r ? ` · ${r.title || "ronde"}` : ""));
    if (c.phase === "lobby") out.push(h("p", {}, Object.keys(S.teams).length ? Object.values(S.teams).map(t => t.name).join(", ") : "Nog geen teams. Open het tv-scherm en laat de QR-code scannen."),
      rs.length ? null : h("p", { class: "warn" }, "Er zijn nog geen vragen. Vul ze in op het tabblad Vragen."), checks());
    if (c.phase === "intro" && r.type === "personal") out.push(checks());
    if (q && ["question", "locked", "reveal"].includes(c.phase)) {
      const alts = kind(r, q) === "open" ? q.answer.split("|").slice(1).map(s => s.trim()).filter(Boolean) : [];
      out.push(h("h2", {}, `${qi + 1}. ${q.text}`), q.quote && r.type === "personal" ? h("blockquote", {}, q.quote) : null,
        h("p", { class: "key" }, "Goed antwoord: ", h("b", {}, answerOf(r, q) || "niet ingevuld"), alts.length ? ` (ook: ${alts.join(", ")})` : ""),
        r.type === "personal" && !S.assign[q.person] ? h("p", { class: "warn" }, "Deze persoon zit nog niet in een team. Regel dat op het tabblad Teams, anders krijgt het eigen team wel punten.") : null,
        h("ul", { class: "judge" }, Object.entries(S.teams).map(([t, x]) => { const vd = verdict(r, q, t), a = given(q, t), mark = ok => act({ ["marks/" + q.id + "/" + t]: { ok, a } });
          return h("li", {}, h("div", {}, h("b", {}, x.name), h("span", {}, a || "nog geen antwoord")), vd.excl ? h("em", {}, "eigen team") : h("div", { class: "pair" },
            h("button", { "aria-pressed": String(vd.ok === true), "aria-label": "Goed voor " + x.name, class: "good", onclick: () => mark(true) }, "Goed"), h("button", { "aria-pressed": String(vd.ok === false && (!!a || !!vd.hand)), "aria-label": "Fout voor " + x.name, class: "bad", onclick: () => mark(false) }, "Fout"))); })),
        Object.keys(S.teams).some(t => verdict(r, q, t).ok === null) ? h("p", { class: "warn" }, "Nog te beoordelen. Zonder keuze telt een antwoord als fout.") : null);
      const s = c.phase !== "reveal" && skipTo(r, qi);
      if (s) out.push(h("button", { onclick: () => openQ(r, s) }, S.played[s.id] ? `Naar vraag ${r.questions.indexOf(s) + 1} (antwoord nog niet getoond)` : "Volgende vraag, antwoord later tonen"));
    }
    const list = rs.flatMap(x => x.questions.map((y, i) => [x, y, i]));
    const t = table();
    out.push(h("h3", {}, "Stand (alleen voor jou)"), h("ol", { class: "scores" }, t.map(x => h("li", {}, h("span", {}, `${x.rank}. ${x.name}`), h("b", {}, Quiz.score(x.pts)), h("button", { onclick: () => penalty(x, -1), "aria-label": "Strafpunt voor " + x.name }, "−1"), h("button", { onclick: () => penalty(x, 1), "aria-label": "Bonuspunt voor " + x.name }, "+1")))));
    const adj = Object.entries(S.adjust).sort((a, b) => b[0].localeCompare(a[0]));
    if (adj.length) out.push(h("h3", {}, "Straf- en bonuspunten"), h("ul", { class: "adj" }, adj.map(([k, a]) => h("li", {}, h("span", {}, `${Quiz.pts(a.pts)} ${(S.teams[a.team] || {}).name || "verwijderd team"}${a.reason ? ": " + a.reason : ""}`), h("button", { onclick: () => act({ ["adjust/" + k]: null }) }, "Ongedaan maken")))));
    if (list.length) out.push(h("h3", {}, "Ga naar"), h("select", { "aria-label": "Ga naar een vraag", onchange: e => { const [x, y] = list[+e.target.value] || []; if (x) openQ(x, y); } }, h("option", { value: "" }, "Kies een vraag"), list.map(([x, y, i], n) => h("option", { value: n }, `${x.title || "Ronde"} ${i + 1}: ${y.text.slice(0, 45)}${S.revealed[y.id] ? " ✓" : S.played[y.id] ? " (antwoord open)" : ""}`))));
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
  const blank = r => ({ id: newId(), type: "open", text: "", answer: "", options: ["", "", "", ""], correct: -1, quote: "", person: "", img: "" });
  const saved = () => { const e = document.getElementById("saved"); if (e) e.textContent = dirty ? "Opslaan…" : "Alles is opgeslagen"; };
  const save = now => { dirty = true; saved(); clearTimeout(saveT); saveT = setTimeout(flush, now ? 0 : 500); };
  const flush = () => { clearTimeout(saveT); if (!dirty) return; dirty = false; const keep = tab === "edit"; const up = {}; const s = JSON.stringify(S.quiz); lastQuiz = s; up["host/quiz"] = s; Object.assign(up, publicState());
    return store.update(up).then(saved, e => { dirty = true; msg = "Opslaan mislukt: " + e.message; const x = document.getElementById("saved"); if (x) x.textContent = msg; }); };
  addEventListener("beforeunload", e => { if (dirty) { flush(); if (!Quiz.demo) e.preventDefault(); } });
  const change = () => { save(true); render(true); };
  const move = (l, i, d) => { const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; change(); };
  const field = (label, o, k, ph, area) => { const i = newId(); return h("div", { class: "f" }, h("label", { for: i }, label), h(area ? "textarea" : "input", { id: i, value: o[k], rows: area ? 2 : null, placeholder: ph, oninput: e => { o[k] = e.target.value; save(); } })); };
  function photo(q, file) { if (!file) return; const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { const s = Math.min(1, 1100 / Math.max(im.width, im.height)), c = h("canvas", { width: Math.round(im.width * s), height: Math.round(im.height * s) }), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); q.img = c.toDataURL("image/jpeg", .8); URL.revokeObjectURL(u); change(); }; im.onerror = () => alert("Deze foto kan de browser niet lezen. Gebruik een JPG of PNG."); im.src = u; }
  function qCard(r, q, i) {
    const k = kind(r, q);
    return h("article", { class: "qcard" }, h("div", { class: "row" }, h("b", {}, "Vraag " + (i + 1)), h("span", { class: "sp" }),
        h("button", { "aria-label": "Omhoog", disabled: !i, onclick: () => move(r.questions, i, -1) }, "↑"), h("button", { "aria-label": "Omlaag", disabled: i === r.questions.length - 1, onclick: () => move(r.questions, i, 1) }, "↓"),
        h("button", { onclick: () => { if (!(q.text || q.quote || q.answer) || confirm("Deze vraag verwijderen?")) { r.questions.splice(i, 1); change(); } } }, "Verwijder")),
      field("Vraag", q, "text", r.type === "personal" ? "Wat was je slechtste aankoop van 2026?" : "", true),
      r.type === "personal" ? [field("Gegeven antwoord (dit komt in beeld)", q, "quote", "", false), h("div", { class: "f" }, h("label", { for: "p" + q.id }, "Van wie is dit antwoord?"), h("select", { id: "p" + q.id, onchange: e => { q.person = e.target.value; save(); } }, h("option", { value: "" }, "Kies een persoon"), S.quiz.people.map(p => h("option", { value: p.id, selected: p.id === q.person }, p.name || "(zonder naam)"))))]
      : [h("div", { class: "f" }, h("label", { for: "t" + q.id }, "Soort"), h("select", { id: "t" + q.id, onchange: e => { q.type = e.target.value; change(); } }, h("option", { value: "open", selected: k === "open" }, "Open vraag"), h("option", { value: "mc", selected: k === "mc" }, "Meerkeuze"))),
        k === "open" ? field("Goed antwoord (varianten scheiden met |)", q, "answer", "Bijvoorbeeld: Verenigde Staten | VS | Amerika")
        : h("fieldset", {}, h("legend", {}, "Opties, vink het goede antwoord aan"), q.options.map((o, n) => h("div", { class: "row" }, h("input", { type: "radio", name: "c" + q.id, "aria-label": "Optie " + (n + 1) + " is goed", checked: q.correct === n, onchange: () => { q.correct = n; save(); } }), h("input", { "aria-label": "Optie " + (n + 1), value: o, oninput: e => { q.options[n] = e.target.value; save(); } })))),
        q.img ? h("div", { class: "row" }, h("img", { src: q.img, alt: "Foto bij deze vraag" }), h("button", { onclick: () => { q.img = ""; change(); } }, "Foto verwijderen")) : h("div", { class: "f" }, h("label", { for: "i" + q.id }, "Foto (optioneel)"), h("input", { id: "i" + q.id, type: "file", accept: "image/*", onchange: e => photo(q, e.target.files[0]) }))]);
  }
  function paste(r) {
    const ta = h("textarea", { id: "plak", rows: 8 }), pers = r.type === "personal";
    dialog("Meerdere vragen plakken", [h("label", { for: "plak" }, "Eén vraag per regel, onderdelen gescheiden door een tab of puntkomma"), ta, h("p", { class: "muted" }, pers ? "Vraag ; gegeven antwoord ; naam" : "Open: vraag ; antwoord. Meerkeuze: vraag ; goede antwoord ; fout ; fout ; fout. De opties worden automatisch geschud.")], "Toevoegen", () => {
      ta.value.split("\n").map(l => l.split(l.includes("\t") ? "\t" : ";").map(s => s.trim())).filter(p => p[0]).forEach(p => { const q = blank(r); q.text = p[0];
        if (pers) { q.quote = p[1] || ""; if (p[2]) { let x = S.quiz.people.find(y => norm(y.name) === norm(p[2])); if (!x) S.quiz.people.push(x = { id: newId(), name: p[2] }); q.person = x.id; } }
        else if (p.filter(Boolean).length > 2) { q.type = "mc"; const o = p.slice(1).filter(Boolean), good = o[0]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } q.options = o; q.correct = o.indexOf(good); }
        else q.answer = p[1] || ""; r.questions.push(q); }); change(); });
  }
  const addRound = type => { S.quiz.rounds.push({ id: newId(), type, title: type === "personal" ? "Wie zei dat?" : "Pubquiz", questions: [] }); change(); };
  function edit() {
    const Z = S.quiz;
    return h("div", { class: "pad" }, h("p", { id: "saved", class: "muted", role: "status" }, dirty ? "Opslaan…" : "Alles is opgeslagen"),
      h("section", { class: "round" }, h("h2", {}, "Deelnemers"), h("p", { class: "muted" }, "Deze namen zijn de antwoordopties in de persoonlijke ronde."),
        h("div", { class: "people" }, Z.people.map((p, i) => h("div", { class: "row" }, h("input", { "aria-label": "Naam " + (i + 1), value: p.name, oninput: e => { p.name = e.target.value; save(); } }), h("button", { "aria-label": "Verwijder " + p.name, onclick: () => { if (confirm("Deelnemer verwijderen?")) { Z.people.splice(i, 1); change(); } } }, "×")))),
        h("button", { onclick: () => { Z.people.push({ id: newId(), name: "" }); change(); const a = root.querySelectorAll(".people input"); a[a.length - 1].focus(); } }, "Deelnemer toevoegen")),
      Z.rounds.map((r, i) => h("section", { class: "round" }, h("div", { class: "row" }, h("h2", {}, `Ronde ${i + 1}: ${r.type === "personal" ? "persoonlijk" : "pubquiz"}`), h("span", { class: "sp" }),
          h("button", { "aria-label": "Ronde omhoog", disabled: !i, onclick: () => move(Z.rounds, i, -1) }, "↑"), h("button", { "aria-label": "Ronde omlaag", disabled: i === Z.rounds.length - 1, onclick: () => move(Z.rounds, i, 1) }, "↓"),
          h("button", { onclick: () => { if (confirm(`Ronde ${i + 1} met ${r.questions.length} vragen verwijderen?`)) { Z.rounds.splice(i, 1); change(); } } }, "Verwijder")),
        field("Titel", r, "title"), r.questions.map((q, n) => qCard(r, q, n)), h("div", { class: "row" }, h("button", { onclick: () => { r.questions.push(blank(r)); change(); const a = [...root.querySelectorAll(".round")][i + 1].querySelectorAll(".qcard textarea"); a[a.length - 1].focus(); } }, "Vraag toevoegen"), h("button", { onclick: () => paste(r) }, "Meerdere plakken")))),
      h("div", { class: "row" }, h("button", { class: "primary", onclick: () => addRound("quiz") }, "Pubquizronde toevoegen"), h("button", { class: "primary", onclick: () => addRound("personal") }, "Persoonlijke ronde toevoegen")),
      h("h3", {}, "Back-up en papier"), h("div", { class: "row" }, h("button", { onclick: () => { const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(Z)], { type: "application/json" })), download: "quizvragen.json" }); a.click(); } }, "Back-up downloaden"),
        h("button", { onclick: () => { const f = h("input", { type: "file", accept: ".json" }); f.onchange = async () => { try { const z = JSON.parse(await f.files[0].text()); if (!Array.isArray(z.rounds) || !Array.isArray(z.people)) throw 0; if (confirm("Dit vervangt alle huidige vragen. Doorgaan?")) { S.quiz = z; change(); } } catch { alert("Dit is geen geldige back-up."); } }; f.click(); } }, "Back-up terugzetten"), h("button", { onclick: print }, "Printen met antwoorden")));
  }
  function print() {
    show(document.getElementById("print"), h("h1", {}, Quiz.titel), S.quiz.rounds.map((r, i) => [h("h2", {}, `Ronde ${i + 1}: ${r.title}`), h("ol", {}, r.questions.map(q => h("li", {}, h("p", {}, q.text), q.quote && r.type === "personal" ? h("p", {}, `"${q.quote}"`) : null, optionsOf(r, q) && r.type !== "personal" ? h("p", {}, "Opties: " + optionsOf(r, q).join(" / ")) : null, h("p", {}, h("b", {}, "Antwoord: " + answerOf(r, q))))))])); window.print();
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
    const sync = { nav: v => S.nav = parse(v, { cur: { phase: "lobby" }, hist: [] }), quiz: v => { if (v === lastQuiz || dirty) return true; lastQuiz = v; S.quiz = parse(v, { rounds: [], people: [] }); } };
    let ready = 0, todo; const names = ["quiz", "nav", "marks", "revealed", "played", "assign", "adjust", "teams", "members", "answers"], seen = new Set();
    const later = () => { clearTimeout(todo); todo = setTimeout(() => { render(); }, 30); };
    names.forEach(n => store.on(paths[n] || n, v => { if (sync[n]) { if (sync[n](v) && seen.has(n)) return; } else S[n] = v || {}; seen.add(n);
      if (seen.size === names.length) { later(); if (n === "answers" || n === "teams") answered(); } }));
    store.online(o => { online = o; later(); });
    if (Quiz.demo) render();
  }
  let lastAns = ""; function answered() { const p = publicState(), a = p["public/answered"] + p["public/view"]; lastImg = null; if (a === lastAns) return; lastAns = a; store.update({ "public/answered": p["public/answered"], "public/view": p["public/view"] }).catch(() => {}); }

  store.host(r => {
    if (r.ok) { if (!started) { started = true; start(); } return; }
    show(root, h("div", { class: "pad login" }, h("h1", {}, "Hostscherm"), r.wrong ? h("p", { class: "err" }, `${r.wrong} heeft geen hostrechten. Controleer het adres in de databaseregels.`) : h("p", {}, "Log in met het Google-account dat in de databaseregels staat."),
      h("button", { class: "primary", onclick: e => store.login().catch(x => { root.querySelector(".fout").textContent = "Inloggen lukt niet: " + x.message; }) }, "Inloggen met Google"), h("p", { class: "err fout", role: "alert" })));
  });
})();
