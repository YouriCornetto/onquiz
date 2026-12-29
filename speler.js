(async function () {
  const { h, show, store } = Quiz, app = document.getElementById("app"), top = document.getElementById("top"), flash = document.getElementById("flash");
  document.title = Quiz.titel; Quiz.wake();
  let team, teams = {}, view = null, img = null, faces = {}, mine = null, offMine, qid, screen = "", online = true, note = "", timer, draft = null;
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
  const strip = (l, pics) => l.some(o => pics[o.k]) ? h("ul", { class: "pics" }, l.filter(o => pics[o.k]).map(o => h("li", {}, h("img", { src: pics[o.k], alt: "" }), h("span", {}, o.name), o.price ? h("b", {}, o.price) : null))) : null;
  function order(q, cur) { // slepen aan de greep of met de pijltjes
    const known = cur.split(",").filter(k => q.order.some(o => o.k === k)), keys = known.length === q.order.length ? known : q.order.map(o => o.k), pics = img && img.qid === q.id && img.items || {};
    const list = h("ol", { class: "sort" }), now = () => [...list.children].map(e => e.dataset.k).join(",");
    const changed = () => { [...list.children].forEach((e, i, a) => { e.querySelector("i").textContent = i + 1; e.querySelector(".up").disabled = !i; e.querySelector(".dn").disabled = i === a.length - 1; }); };
    const later = () => { changed(); draft = now(); note = "Nog niet opgeslagen…"; status(); clearTimeout(timer); timer = setTimeout(() => send(now()), 700); };
    keys.forEach(k => { const o = q.order.find(x => x.k === k), li = h("li", { "data-k": k });
      const grip = h("span", { class: "grip", "aria-hidden": "true" }, "⠿");
      grip.addEventListener("pointerdown", e => { e.preventDefault(); grip.setPointerCapture(e.pointerId); li.classList.add("drag"); const before = now();
        const mv = ev => { const r = li.getBoundingClientRect(), p = li.previousElementSibling, n = li.nextElementSibling;
          if (p && ev.clientY < p.getBoundingClientRect().top + p.offsetHeight / 2) p.before(li); else if (n && ev.clientY > n.getBoundingClientRect().top + n.offsetHeight / 2) n.after(li); if (r.top !== li.getBoundingClientRect().top) { try { grip.setPointerCapture(ev.pointerId); } catch {} changed(); } };
        const up = () => { removeEventListener("pointermove", mv); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); li.classList.remove("drag"); if (now() !== before) later(); };
        addEventListener("pointermove", mv); addEventListener("pointerup", up); addEventListener("pointercancel", up); });
      li.append(h("i", {}, ""), pics[k] ? h("img", { src: pics[k], alt: "" }) : "", h("span", { class: "nm" }, o.name), h("button", { type: "button", class: "up", "aria-label": o.name + " omhoog", onclick: () => { if (li.previousElementSibling) { li.previousElementSibling.before(li); later(); } } }, "↑"), h("button", { type: "button", class: "dn", "aria-label": o.name + " omlaag", onclick: () => { if (li.nextElementSibling) { li.nextElementSibling.after(li); later(); } } }, "↓"), grip); list.append(li); });
    changed();
    return h("div", {}, h("p", { class: "muted end" }, "Goedkoopste bovenaan"), list, h("p", { class: "muted end" }, "Duurste onderaan"), h("button", { class: "big", onclick: () => send(now()) }, "Verstuur"));
  }
  const picks = a => Object.fromEntries((a || "").split(",").filter(Boolean).map(p => p.split(":")));
  function match(q, cur) { // bij elke foto een naam kiezen; een naam kan maar één keer gebruikt worden
    const p = picks(cur), pics = img && img.qid === q.id && img.items || {}, left = h("p", { class: "again" }), sel = {};
    const now = () => q.match.photos.filter(k => p[k]).map(k => k + ":" + p[k]).join(",");
    const upd = () => { q.match.photos.forEach(k => { sel[k].value = p[k] || ""; [...sel[k].options].forEach(o => { const by = q.match.photos.findIndex(x => x !== k && p[x] === o.value), n = q.match.names.find(x => x.k === o.value); if (n) o.textContent = n.name + (by >= 0 ? ` (nu bij foto ${by + 1})` : ""); }); }); const n = q.match.photos.filter(k => !p[k]).length; left.textContent = n ? `Nog ${n} van ${q.match.photos.length} foto's zonder naam.` : "Alle foto's hebben een naam."; };
    const list = h("ol", { class: "matches" }, q.match.photos.map((k, i) => { const id = "m" + k;
      sel[k] = h("select", { id, onchange: e => { const v = e.target.value; for (const x of q.match.photos) if (x !== k && v && p[x] === v) delete p[x]; if (v) p[k] = v; else delete p[k]; upd(); if (now()) send(now()); } }, h("option", { value: "" }, "Kies een naam"), q.match.names.map(n => h("option", { value: n.k }, n.name)));
      return h("li", {}, h("label", { for: id }, "Foto " + (i + 1)), pics[k] ? h("img", { src: pics[k], alt: "Foto " + (i + 1) }) : null, sel[k]); }));
    upd(); return h("div", {}, list, left);
  }
  function question(v, open) {
    const q = v.q, cur = draft ?? mine ?? "";
    const parts = [h("p", { class: "kick" }, `Vraag ${q.num} van ${q.total}`), h("h1", {}, q.text), q.quote ? h("blockquote", {}, q.quote) : null,
      q.img && img && img.qid === q.id && img.data ? h("img", { src: img.data, alt: "Foto bij de vraag" }) : null];
    const names = a => q.match ? q.match.photos.map((k, i) => `${i + 1}: ${(q.match.names.find(n => n.k === picks(a)[k]) || { name: "niets" }).name}`).join(", ") : q.order ? a.split(",").map(k => (q.order.find(o => o.k === k) || {}).name).join(" → ") : a;
    const pics = q.order && img && img.qid === q.id && img.items || {};
    if (!open) return show(app, parts, h("p", { class: "timeup" }, "De tijd is op!"), h("p", { class: "mine" }, mine ? "Jullie antwoord: " + names(mine) : "Jullie hebben niets ingestuurd."), q.order ? strip((mine ? mine.split(",") : q.order.map(o => o.k)).map(k => ({ k, name: (q.order.find(o => o.k === k) || {}).name })), pics) : null);
    if (q.again) parts.push(h("p", { class: "again" }, "Jullie mogen deze vraag opnieuw beantwoorden."));
    if (q.match) parts.push(match(q, cur)); else if (q.order) parts.push(order(q, cur)); else if (q.options) parts.push(q.quote ? h("p", { class: "muted" }, "Van wie is dit antwoord?") : null, h("div", { class: "opts" + (q.who ? " names" : "") }, q.options.map((o, n) =>
      h("button", { class: "opt", "aria-pressed": String(o === cur), onclick: e => { app.querySelectorAll(".opt").forEach(b => b.setAttribute("aria-pressed", String(b === e.currentTarget))); send(o); } }, q.who ? Quiz.face(faces, q.who[n]) : null, h("span", {}, o)))));
    else { const inp = h("input", { id: "ant", maxlength: 200, autocomplete: "off", value: cur, oninput: () => { draft = inp.value; note = "Nog niet opgeslagen…"; status(); clearTimeout(timer); timer = setTimeout(() => send(inp.value), 900); } });
      parts.push(h("form", { onsubmit: e => { e.preventDefault(); inp.blur(); send(inp.value); } }, h("label", { for: "ant" }, "Jullie antwoord"), inp, h("button", { class: "big" }, "Verstuur"))); }
    show(app, parts, h("p", { id: "status", class: "status", role: "status" })); status();
  }
  function render(force) {
    header();
    const joined = team && teams[team], v = view || { phase: "lobby" };
    const key = !joined ? "join" : JSON.stringify([v, img && (img.rev || img.qid), Object.keys(faces).length, v.phase === "question" ? 0 : mine]);
    if (key === screen && !force) return status(); screen = key;
    if (!joined) return join();
    if (v.phase === "question" || v.phase === "locked") return question(v, v.phase === "question");
    if (v.phase === "review") return show(app, h("h1", {}, "Alle vragen gehad!"), h("p", {}, "De antwoorden worden nagekeken."));
    if (v.phase === "answers") { const i = v.teams.findIndex(t => t.id === team);
      return show(app, h("p", { class: "kick" }, v.round.title), h("h1", {}, i < 0 ? "De antwoorden" : v.sum[i] === 1 ? "Jullie hebben 1 punt" : `Jullie hebben ${v.sum[i]} punten`), h("ol", { class: "review" }, v.list.map((x, n) => { const r = x.res[i] || {};
        return h("li", { class: r.pts ? "ok" : null }, h("small", {}, `${n + 1}. ${x.text}${x.quote ? " · " + x.quote : ""}`), h("b", {}, x.who ? Quiz.face(faces, x.who) : null, x.answer), x.items ? strip(x.items, img && img.items || {}) : null, h("span", {}, r.ans ? "Jullie: " + r.ans : "Niets ingestuurd"), h("em", {}, r.excl ? "eigen team" : r.max > 1 ? `${r.pts} van ${r.max}` : r.pts ? "+1" : "0")); }))); }
    if (v.phase === "intro") return show(app, h("p", { class: "kick" }, `Ronde ${v.round.n} van ${v.round.of}`), h("h1", {}, v.round.title), h("p", {}, v.round.type === "personal" ? "Hoe goed kennen jullie elkaar? Gaat het om iemand uit jullie eigen team, dan krijgen jullie geen punt." : v.round.type === "match" ? "Kies bij elke foto de juiste naam." : v.round.type === "price" ? "Zet de voorwerpen op volgorde van prijs. Het goedkoopste komt bovenaan." : "De eerste vraag komt eraan."));
    if (v.phase === "standings") return show(app, h("h1", {}, "Tussenstand"), h("ol", { class: "mini" }, (v.table || []).map(t => h("li", { class: t.id === team ? "me" : null }, h("span", {}, t.rank + ". " + t.name, t.extra ? h("small", {}, t.extra) : null), h("b", {}, Quiz.score(t.pts))))));
    if (v.phase === "final") { const w = v.table || []; return show(app, !w.length ? [h("h1", {}, "En de winnaar is…"), h("p", { class: "muted" }, "Kijk naar de tv.")] : [h("h1", {}, w.some(t => t.id === team) ? "Gewonnen! Gefeliciteerd!" : "De winnaar: " + w.map(t => t.name).join(" en ")), h("p", {}, `${Quiz.score(w[0].pts)} ${w[0].pts === 1 ? "punt" : "punten"}`)]); }
    show(app, h("h1", {}, "Jullie doen mee!"), h("p", {}, "Laat dit scherm openstaan. We beginnen zo."));
  }
  store.online(o => { online = o; header(); status(); });
  store.on("teams", t => { teams = t || {}; render(); });
  store.on("members/" + uid, m => { team = m; bind(true); render(); });
  function bind(force) {
    const n = view && view.q && view.q.id; if (n === qid && !force) return;
    clearTimeout(timer); if (offMine) offMine(); offMine = null; qid = n; mine = draft = null; note = "";
    if (qid && team) offMine = store.on("answers/" + qid + "/" + team, a => { mine = a; status(); if (view.phase !== "question") render(); else if (draft == null && document.activeElement.id !== "ant") { render(true); } });
  }
  store.on("public/faces", f => { faces = f || {}; render(); });
  store.on("public/img", i => { img = i; render(); });
  store.on("public/view", s => { view = Quiz.parse(s, null); Quiz.check(view); bind(); render(); });
  let seen; store.on("public/flash", f => { const id = f ? f.id : null; if (seen !== undefined && f && id !== seen && f.team === team) {
    show(flash, h("b", {}, Quiz.pts(f.pts)), " " + (f.reason || (f.pts < 0 ? "strafpunt" : "bonuspunt"))); flash.className = "on"; setTimeout(() => flash.className = "", 6000); } seen = id; });
})();
