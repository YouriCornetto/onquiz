(async function () {
  const { h, show, store } = Quiz, app = document.getElementById("app"), top = document.getElementById("top"), flash = document.getElementById("flash");
  document.title = Quiz.titel; Quiz.wake();
  let team, teams = {}, view = null, img = null, mine = null, offMine, qid, screen = "", online = true, note = "", timer, draft = null;
  const fail = m => show(app, h("h1", {}, "Dat lukt niet"), h("p", {}, m));
  try { await Quiz.ready; await store.player(); } catch (e) { return fail(e.message); }
  const uid = store.uid();

  const send = async val => {
    clearTimeout(timer); const q = qid; draft = val;
    if (!val.trim() || val === mine) return;
    note = "Opslaan…"; status();
    try { await store.update({ ["answers/" + q + "/" + team]: val.slice(0, 200) }); if (q === qid) { note = "saved"; draft = null; } }
    catch { note = "Niet opgeslagen. De vraag is waarschijnlijk al gesloten."; }
    status();
  };
  const status = () => {
    const s = document.getElementById("status"); if (!s) return;
    s.className = note === "saved" || (!note && mine) ? "status ok" : "status";
    s.textContent = !online ? "Geen verbinding. We proberen het opnieuw…" : note === "saved" || (!note && mine) ? "Opgeslagen. Je kunt nog wijzigen." : note || "Nog geen antwoord ingestuurd.";
  };
  function header() {
    const t = team && teams[team];
    show(top, h("strong", {}, t ? t.name : Quiz.titel), Quiz.demo ? h("span", { class: "tag" }, "demo") : null, !online ? h("span", { class: "tag" }, "offline") : null);
  }
  function join() {
    const inp = h("input", { id: "naam", maxlength: 24, autocomplete: "off", placeholder: "Bijvoorbeeld De Oliebollen" }), err = h("p", { class: "err", role: "alert" });
    const go = async e => { e.preventDefault(); const name = inp.value.trim().replace(/\s+/g, " ");
      if (!name) return err.textContent = "Vul eerst een teamnaam in.";
      if (Object.values(teams).some(t => t.name.toLowerCase() === name.toLowerCase())) return err.textContent = "Die naam is al bezet. Kies een andere.";
      try { await store.update({ ["teams/" + uid]: { name }, ["members/" + uid]: uid }); } catch { err.textContent = "Aanmelden lukt niet. Vraag de host om hulp."; } };
    show(app, h("h1", {}, "Hoe heet jullie team?"), h("p", { class: "muted" }, "Gebruik één telefoon per team."),
      h("form", { onsubmit: go }, h("label", { for: "naam" }, "Teamnaam"), inp, err, h("button", { class: "big" }, "Meedoen")));
  }
  function question(v, open) {
    const q = v.q, cur = draft ?? mine ?? "";
    const parts = [h("p", { class: "kick" }, `Vraag ${q.num} van ${q.total}`), h("h1", {}, q.text), q.quote ? h("blockquote", {}, q.quote) : null,
      q.img && img && img.qid === q.id ? h("img", { src: img.data, alt: "Foto bij de vraag" }) : null];
    if (!open) return show(app, parts, h("p", { class: "status" }, "Antwoorden gesloten."), h("p", { class: "mine" }, mine ? "Jullie antwoord: " + mine : "Jullie hebben niets ingestuurd."));
    if (q.options) parts.push(q.quote ? h("p", { class: "muted" }, "Van wie is dit antwoord?") : null, h("div", { class: "opts" + (q.quote ? " names" : "") }, q.options.map(o =>
      h("button", { class: "opt", "aria-pressed": String(o === cur), onclick: e => { app.querySelectorAll(".opt").forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); send(o); } }, o))));
    else { const inp = h("input", { id: "ant", maxlength: 200, autocomplete: "off", value: cur, oninput: () => { draft = inp.value; note = "Nog niet opgeslagen…"; status(); clearTimeout(timer); timer = setTimeout(() => send(inp.value), 900); } });
      parts.push(h("form", { onsubmit: e => { e.preventDefault(); inp.blur(); send(inp.value); } }, h("label", { for: "ant" }, "Jullie antwoord"), inp, h("button", { class: "big" }, "Verstuur"))); }
    show(app, parts, h("p", { id: "status", class: "status", role: "status" })); status();
  }
  function render(force) {
    header();
    const joined = team && teams[team], v = view || { phase: "lobby" };
    const key = !joined ? "join" : JSON.stringify([v, img && img.qid, v.phase === "question" ? 0 : mine]);
    if (key === screen && !force) return status(); screen = key;
    if (!joined) return join();
    if (v.phase === "question" || v.phase === "locked") return question(v, v.phase === "question");
    if (v.phase === "reveal") { const r = (v.results || []).find(x => x.id === team) || {};
      return show(app, h("p", { class: "kick" }, `Vraag ${v.q.num} van ${v.q.total}`), h("h1", {}, r.excl ? "Eigen teamgenoot: geen punten" : r.ok ? "Goed! +1" : "Helaas, geen punt"),
        h("p", { class: "ans" }, v.answer), h("p", { class: "mine" }, r.ans ? "Jullie antwoord: " + r.ans : "Jullie hebben niets ingestuurd.")); }
    if (v.phase === "intro") return show(app, h("p", { class: "kick" }, `Ronde ${v.round.n} van ${v.round.of}`), h("h1", {}, v.round.title), h("p", {}, v.round.type === "personal" ? "Raad wie welk antwoord gaf. Is het iemand uit jullie eigen team? Dan krijgen jullie geen punt." : "De eerste vraag komt eraan."));
    if (v.phase === "standings" || v.phase === "final") return show(app, h("h1", {}, v.phase === "final" ? "Eindstand" : "Tussenstand"), v.hidden ? h("p", { class: "muted" }, "Kijk naar de tv voor de onthulling.") : null,
      h("ol", { class: "mini" }, (v.table || []).map(t => h("li", { class: t.id === team ? "me" : null }, h("span", {}, t.rank + ". " + t.name), h("b", {}, Quiz.score(t.pts))))));
    show(app, h("h1", {}, "Jullie doen mee!"), h("p", {}, "Laat dit scherm openstaan. We beginnen zo."));
  }
  store.online(o => { online = o; header(); status(); });
  store.on("teams", t => { teams = t || {}; render(); });
  store.on("members/" + uid, m => { team = m; bind(true); render(); });
  function bind(force) {
    const n = view && view.q && view.q.id; if (n === qid && !force) return;
    clearTimeout(timer); if (offMine) offMine(); offMine = null; qid = n; mine = draft = null; note = "";
    if (qid && team) offMine = store.on("answers/" + qid + "/" + team, a => { mine = a; status(); if (view.phase !== "question") render(); else if (a && draft == null && document.activeElement.id !== "ant") { render(true); } });
  }
  store.on("public/img", i => { img = i; render(); });
  store.on("public/view", s => { view = Quiz.parse(s, null); bind(); render(); });
  let seen; store.on("public/flash", f => { const id = f ? f.id : null; if (seen !== undefined && f && id !== seen && f.team === team) {
    show(flash, h("b", {}, Quiz.pts(f.pts)), " " + (f.reason || (f.pts < 0 ? "strafpunt" : "bonuspunt"))); flash.className = "on"; setTimeout(() => flash.className = "", 6000); } seen = id; });
})();
