// Quran progress (migration 042).
// The children learn Quran with an outside teacher (today over WhatsApp): a
// together class for all of them (Namaz, duas and the like) and reading
// classes. Each week a parent, or the learner's assigned teacher, writes a
// short note: what was read, the main mistakes and the next target; the
// together class once for every child in it; and, if they like, what each
// child recited at home on Friday. Surahs and duas learned by heart are kept
// in a list, with a tick when the child knows the meaning too.
// - Parent dashboard (Overview): a "Quran" card under My children, one child
//   at a time, with "Write this week's notes" for the whole family.
// - Teacher page: a "Quran" section for the learners they teach.
// It is a family log, not an assessment: it never changes a mastery level.
// Children don't see it. The database decides who reads and writes.
(function (root) {
  const SESSIONS = [["together", "Together class"], ["reading", "Reading"], ["family", "Friday at home"]];
  const sessionLabel = s => (SESSIONS.find(x => x[0] === s) || [s, s])[1];
  const LIMITS = { read_text: 500, mistakes: 500, next_target: 300, note: 500 };

  // ---------- pure helpers (tested in quran-view.test.js) ----------
  const iso = ms => new Date(ms).toISOString().slice(0, 10);
  // The Monday that starts the week of a YYYY-MM-DD day.
  function weekStart(d) {
    const t = Date.parse(d + "T12:00:00Z");
    const w = new Date(t).getUTCDay();   // 0 Sunday
    return iso(t - ((w + 6) % 7) * 86400000);
  }
  // The last n week starts, this week first.
  function recentWeeks(today, n = 8) {
    const first = Date.parse(weekStart(today) + "T12:00:00Z");
    return Array.from({ length: n }, (_, i) => iso(first - i * 7 * 86400000));
  }
  const shortDay = d => new Date(d + "T12:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  function weekName(ws, today) {
    const now = weekStart(today);
    const last = recentWeeks(today, 2)[1];
    return ws === now ? `This week (from Mon ${shortDay(ws)})` : ws === last ? `Last week (from Mon ${shortDay(ws)})` : `Week of Mon ${shortDay(ws)}`;
  }
  const clean = (v, max) => { const s = String(v == null ? "" : v).trim(); return s ? s.slice(0, max) : null; };
  const hasText = r => ["read_text", "mistakes", "next_target", "note"].some(k => r[k]);

  // One child's page: where they are now, the last weeks with notes, and what
  // they've learned by heart. Never compared with anyone.
  function childView(notes, memorised, today, weeks = 8) {
    const mine = (notes || []).slice().sort((a, b) => String(b.week_start).localeCompare(String(a.week_start)));
    const reading = mine.find(n => n.session === "reading" && (n.read_text || n.next_target));
    const together = mine.find(n => n.session === "together" && (n.read_text || n.next_target));
    const recent = recentWeeks(today, weeks);
    const order = { together: 0, reading: 1, family: 2 };
    const byWeek = recent.map(w => ({ week: w, name: weekName(w, today), items: mine.filter(n => n.week_start === w).sort((a, b) => order[a.session] - order[b.session]) }));
    const sort = list => list.slice().sort((a, b) => String(b.learned_on).localeCompare(String(a.learned_on)) || String(a.name).localeCompare(String(b.name)));
    const surahs = sort((memorised || []).filter(m => m.kind === "surah"));
    const duas = sort((memorised || []).filter(m => m.kind === "dua"));
    return {
      now: reading ? { read: reading.read_text || "", next: reading.next_target || "", week: reading.week_start } : null,
      together: together ? { read: together.read_text || "", next: together.next_target || "", week: together.week_start } : null,
      weeks: byWeek.filter(w => w.items.length),
      weeksWithNotes: byWeek.filter(w => w.items.length).length,
      strip: byWeek.slice().reverse().map(w => ({ week: w.week, written: w.items.length > 0 })),
      surahs, duas,
      withMeaning: surahs.filter(s => s.with_meaning).length
    };
  }

  // One line per note, as a parent reads it.
  function noteLine(n) {
    const bits = [];
    if (n.session === "family") { if (n.read_text) bits.push(n.read_text); }
    else if (n.read_text) bits.push((n.session === "together" ? "Practised: " : "Read: ") + n.read_text);
    if (n.mistakes) bits.push("Main mistakes: " + n.mistakes);
    if (n.next_target) bits.push("Next target: " + n.next_target);
    if (n.note) bits.push(n.note);
    return `${sessionLabel(n.session)}: ${bits.map(b => b.replace(/[.\s]+$/, "")).join(". ")}`;
  }

  // The week's form as rows to save. `form` = { week, together: { ids, read_text,
  // next_target, note }, reading: { [id]: { read_text, mistakes, next_target } },
  // family: { [id]: text } }. Empty parts are left out.
  function rowsFromForm(form) {
    const rows = [];
    const t = form.together || {};
    const tr = { read_text: clean(t.read_text, LIMITS.read_text), mistakes: null, next_target: clean(t.next_target, LIMITS.next_target), note: clean(t.note, LIMITS.note) };
    if (hasText(tr)) for (const id of t.ids || []) rows.push({ student_id: id, week_start: form.week, session: "together", ...tr });
    for (const [id, r] of Object.entries(form.reading || {})) {
      const row = { student_id: id, week_start: form.week, session: "reading", read_text: clean(r.read_text, LIMITS.read_text), mistakes: clean(r.mistakes, LIMITS.mistakes), next_target: clean(r.next_target, LIMITS.next_target), note: null };
      if (hasText(row)) rows.push(row);
    }
    for (const [id, text] of Object.entries(form.family || {})) {
      const row = { student_id: id, week_start: form.week, session: "family", read_text: clean(text, LIMITS.read_text), mistakes: null, next_target: null, note: null };
      if (hasText(row)) rows.push(row);
    }
    return rows;
  }

  // What to save: new rows to insert, changed rows to update (by id), and
  // notes that would be emptied, which the database keeps (a note isn't deleted).
  function plan(rows, existing, ids, week) {
    const key = r => r.student_id + "|" + r.session;
    const have = new Map((existing || []).filter(e => e.week_start === week).map(e => [key(e), e]));
    const insert = [], update = [], keep = [];
    const fields = ["read_text", "mistakes", "next_target", "note"];
    for (const r of rows) {
      const old = have.get(key(r));
      if (!old) insert.push(r);
      else if (fields.some(f => (old[f] || null) !== r[f])) update.push({ id: old.id, changes: Object.fromEntries(fields.map(f => [f, r[f]])) });
    }
    const wanted = new Set(rows.map(key));
    for (const [k, e] of have) if (!wanted.has(k) && ids.includes(e.student_id) && hasText(e)) keep.push(e);
    return { insert, update, keep };
  }

  // ---------- page ----------
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "text") n.textContent = v; else if (k === "class") n.className = v; else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(kids)) if (c) n.append(c);
    return n;
  }
  const karachiToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const line = (text, attrs = {}) => el("p", { style: "margin:3px 0", text, ...attrs });
  const empty = text => el("p", { class: "empty", style: "margin:3px 0", text });
  const small = (title, kids) => el("div", { style: "margin:10px 0" }, [el("h3", { style: "margin:0 0 6px;font-size:15px", text: title }), ...kids]);
  const field = (attrs) => el("input", { class: "field", ...attrs });
  const area = (attrs, value) => { const a = el("textarea", { class: "field", rows: "2", ...attrs }); a.value = value || ""; return a; };

  // learners: [{ id, name }]. who: "parent" or "teacher" (only the words differ).
  async function mount(host, sb, learners, who) {
    learners = (learners || []).filter(l => l && l.id);
    const card = el("section", { class: "card", id: "quranCard", style: "margin-bottom:14px" }, [
      el("h2", { style: "margin:0 0 4px", text: "📖 Quran" }),
      el("p", { class: "sub", style: "margin:0", text: who === "teacher"
        ? "Weekly Quran notes for the learners you teach: the together class (Namaz, duas), their reading and what they recite at home. Parents write here too. Children don't see this page, and it never changes a mastery level."
        : "A short note each week from the Quran classes: the together class (Namaz, duas), each child's reading, and what they recite to you on Friday. You or the teacher write it. Children don't see this page." })]);
    // On the parent dashboard it goes straight after My children, wherever other
    // cards (wellbeing alerts, notices) were added; without My children, at the top.
    const anchor = who === "teacher" ? null : host.querySelector("#myChildren");
    if (who === "teacher") host.append(card); else if (anchor) anchor.after(card); else host.prepend(card);
    if (!learners.length) { card.append(empty(who === "teacher" ? "No learners assigned to you yet." : "No children yet.")); return; }
    let picked = learners[0].id;
    let notes = [], memorised = [];
    const tabs = el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;margin:8px 0", role: "tablist", "aria-label": "Choose a child" });
    const panel = el("div", { "data-quran-child": "" });
    const writeBtn = el("button", { class: "btn", type: "button", text: "✏️ Write this week's notes", "data-quran-write": "" });
    const formBox = el("div");
    const msg = el("p", { class: "sub", role: "status", style: "min-height:1.2em;margin:4px 0" });
    card.append(tabs, panel, el("div", { style: "margin-top:8px" }, [writeBtn]), formBox, msg);
    for (const l of learners) {
      const b = el("button", { type: "button", role: "tab", class: "btn light", "data-quran-tab": l.name, text: l.name });
      b.addEventListener("click", () => { picked = l.id; draw(); });
      tabs.append(b);
    }
    writeBtn.addEventListener("click", () => openForm(recentWeeks(karachiToday(), 1)[0]));

    async function load() {
      const ids = learners.map(l => l.id);
      const since = recentWeeks(karachiToday(), 12)[11];
      const [n, m] = await Promise.all([
        sb.from("quran_notes").select("id,student_id,week_start,session,read_text,mistakes,next_target,note,written_by_name,updated_at").in("student_id", ids).gte("week_start", since).order("week_start", { ascending: false }),
        sb.from("quran_memorised").select("id,student_id,kind,name,with_meaning,learned_on,note").in("student_id", ids).order("learned_on", { ascending: false })
      ]);
      if (n.error || m.error) { panel.replaceChildren(empty("The Quran notes couldn't load. Please try again.")); return false; }
      notes = n.data || []; memorised = m.data || [];
      return true;
    }

    function draw() {
      for (const b of tabs.children) {
        const on = b.dataset.quranTab === (learners.find(l => l.id === picked) || {}).name;
        b.setAttribute("aria-selected", String(on)); b.className = on ? "btn" : "btn light";
      }
      const child = learners.find(l => l.id === picked);
      const today = karachiToday();
      const v = childView(notes.filter(n => n.student_id === picked), memorised.filter(m => m.student_id === picked), today);
      const parts = [];
      parts.push(small("Where " + child.name + " is now", v.now || v.together ? [
        v.now ? line(`Reading: ${v.now.read || "(not written)"}` + (v.now.next ? `. Next target: ${v.now.next}` : ""), { "data-quran-now": "" }) : empty("No reading note yet."),
        v.together ? line(`Together class: ${v.together.read || "(not written)"}` + (v.together.next ? `. Next: ${v.together.next}` : "")) : null,
        el("p", { class: "sub", style: "margin:2px 0", text: `Last written for the week from Mon ${shortDay((v.now || v.together).week)}.` })
      ] : [empty("Nothing written yet. Tap \"Write this week's notes\" after this week's classes.")]));
      // Eight weeks, oldest first: a filled square for each week with notes.
      if (root.ZivoraCharts) {
        const sq = root.ZivoraCharts.squares(v.strip.map(w => ({ colour: w.written ? "#2b63c6" : "#dbe4f1", title: `Week of ${shortDay(w.week)}: ${w.written ? "notes written" : "no notes"}` })),
          { label: `Quran notes written in ${v.weeksWithNotes} of the last 8 weeks` });
        parts.push(small("Last 8 weeks", [sq, el("p", { class: "sub", style: "margin:2px 0", text: `Notes written in ${v.weeksWithNotes} of the last 8 weeks (oldest on the left).` })]));
      }
      parts.push(small(`Learned by heart`, memorisedBlock(child, v)));
      parts.push(small("Week by week", v.weeks.length ? v.weeks.map(w => el("div", { class: "note", "data-quran-week": w.week }, [
        el("strong", { text: w.name }),
        ...w.items.map(n => line(noteLine(n), { "data-quran-note": n.session })),
        el("p", { class: "sub", style: "margin:2px 0", text: "Written by " + [...new Set(w.items.map(n => n.written_by_name).filter(Boolean))].join(", ") }),
        editButton(w.week)
      ])) : [empty("The last 8 weeks' notes appear here.")]));
      panel.replaceChildren(...parts);
    }

    function editButton(week) {
      const b = el("button", { class: "btn light", type: "button", text: "Change this week", style: "margin-top:4px" });
      b.addEventListener("click", () => openForm(week));
      return b;
    }

    function memorisedBlock(child, v) {
      const out = [];
      const item = m => {
        const tick = el("input", { type: "checkbox", "aria-label": `${child.name} knows the meaning of ${m.name}`, "data-quran-meaning": m.name });
        tick.checked = !!m.with_meaning;
        tick.addEventListener("change", async () => {
          const { error } = await sb.from("quran_memorised").update({ with_meaning: tick.checked }).eq("id", m.id);
          if (error) { tick.checked = !tick.checked; msg.textContent = "That wasn't saved. Please try again."; return; }
          m.with_meaning = tick.checked; msg.textContent = `${m.name}: ${tick.checked ? "knows the meaning" : "meaning not yet"}.`; draw();
        });
        return el("label", { style: "display:flex;gap:6px;align-items:center;margin:2px 0", "data-quran-memorised": m.kind + "|" + m.name }, [
          tick, document.createTextNode(`${m.name}`), el("span", { class: "sub", text: ` · ${shortDay(m.learned_on)}${m.with_meaning ? " · knows the meaning" : ""}` })]);
      };
      out.push(el("p", { style: "margin:3px 0", text: `Surahs: ${v.surahs.length}` + (v.surahs.length ? `, ${v.withMeaning} with the meaning` : "") + ` · Duas: ${v.duas.length}`, "data-quran-counts": "" }));
      if (v.surahs.length) out.push(el("div", {}, [el("strong", { text: "Surahs" }), ...v.surahs.map(item)]));
      if (v.duas.length) out.push(el("div", {}, [el("strong", { text: "Duas" }), ...v.duas.map(item)]));
      if (v.surahs.length || v.duas.length) out.push(el("p", { class: "sub", style: "margin:2px 0", text: "Tick when " + child.name + " knows the meaning too." }));
      // Add one.
      const kind = el("select", { class: "field", "aria-label": "Surah or dua", "data-quran-kind": "", style: "width:auto" }, [el("option", { value: "surah", text: "Surah" }), el("option", { value: "dua", text: "Dua" })]);
      const name = field({ maxlength: "120", placeholder: "e.g. Al-Ikhlas, or Dua before sleeping", "aria-label": "Name", "data-quran-name": "" });
      const meaning = el("input", { type: "checkbox", "data-quran-new-meaning": "" });
      const add = el("button", { class: "btn light", type: "button", text: "Add", "data-quran-add": "" });
      add.addEventListener("click", async () => {
        const n = clean(name.value, 120);
        if (!n) { msg.textContent = "Write the name of the surah or dua first."; return; }
        add.disabled = true;
        const { error } = await sb.from("quran_memorised").insert({ student_id: child.id, kind: kind.value, name: n, with_meaning: meaning.checked });
        add.disabled = false;
        if (error) { msg.textContent = /duplicate|unique/i.test(error.message || "") ? `${n} is already in ${child.name}'s list.` : "That wasn't saved. Please try again."; return; }
        msg.textContent = `Added ${n} to ${child.name}'s list.`;
        if (await load()) draw();
      });
      out.push(el("div", { style: "display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-top:6px" }, [
        kind, el("span", { style: "flex:1;min-width:180px" }, [name]),
        el("label", { class: "sub", style: "display:flex;gap:4px;align-items:center" }, [meaning, document.createTextNode("knows the meaning")]), add]));
      return out;
    }

    function openForm(week) {
      const today = karachiToday();
      const weeks = recentWeeks(today, 8);
      if (!weeks.includes(week)) week = weeks[0];
      const pick = el("select", { class: "field", "aria-label": "Week", "data-quran-week-pick": "", style: "width:auto" }, weeks.map(w => el("option", { value: w, text: weekName(w, today) })));
      pick.value = week;
      const body = el("div");
      const save = el("button", { class: "btn", type: "button", text: "Save the notes", "data-quran-save": "" });
      const cancel = el("button", { class: "btn ghost", type: "button", text: "Cancel" });
      const box = el("div", { class: "card", style: "margin:10px 0;padding:14px", "data-quran-form": "" }, [
        el("h3", { style: "margin:0 0 6px;font-size:16px", text: "This week's Quran notes" }),
        el("p", { class: "sub", style: "margin:0 0 6px", text: "Write only what you know; anything left empty is skipped. You can change it later." }),
        el("label", { class: "formlabel sub", style: "display:block;margin-top:6px", text: "Week" }), pick, body,
        el("div", { class: "formactions" }, [save, cancel])]);
      formBox.replaceChildren(box);
      writeBtn.hidden = true;
      cancel.addEventListener("click", close);
      pick.addEventListener("change", () => fill(pick.value));
      let inputs = null;
      fill(week);
      box.scrollIntoView && box.scrollIntoView({ behavior: "smooth", block: "start" });

      function fill(w) {
        const have = (id, s) => notes.find(n => n.student_id === id && n.week_start === w && n.session === s) || {};
        const firstTogether = learners.map(l => have(l.id, "together")).find(n => n.id) || {};
        const together = {
          // Ticked: the children with a together note this week, or everyone for a new week.
          ids: learners.map(l => { const c = el("input", { type: "checkbox", "data-quran-together-child": l.name }); c.checked = firstTogether.id ? !!have(l.id, "together").id : true; return [l, c]; }),
          read_text: area({ maxlength: "500", "aria-label": "What they practised together", placeholder: "e.g. Namaz steps, Dua Qunoot, the Kalimas", "data-quran-together": "read" }, firstTogether.read_text),
          next_target: field({ maxlength: "300", "aria-label": "Next target for the together class", placeholder: "Next target (optional)", "data-quran-together": "next", value: firstTogether.next_target || "" }),
          note: field({ maxlength: "500", "aria-label": "Note on the together class", placeholder: "How it went (optional)", "data-quran-together": "note", value: firstTogether.note || "" })
        };
        const reading = learners.map(l => {
          const h = have(l.id, "reading");
          return [l, {
            read_text: area({ maxlength: "500", "aria-label": `${l.name}: read this week`, placeholder: "Read this week, e.g. Qaida page 14, or Surah Al-Mulk ayat 1 to 10", "data-quran-reading": l.name + "|read" }, h.read_text),
            mistakes: area({ maxlength: "500", "aria-label": `${l.name}: main mistakes`, placeholder: "Main mistakes, e.g. heavy letters, stopping signs", "data-quran-reading": l.name + "|mistakes" }, h.mistakes),
            next_target: field({ maxlength: "300", "aria-label": `${l.name}: next target`, placeholder: "Next target", "data-quran-reading": l.name + "|next", value: h.next_target || "" })
          }];
        });
        const family = learners.map(l => [l, field({ maxlength: "500", "aria-label": `${l.name}: Friday at home`, placeholder: `What ${l.name} recited to you, and how it went (optional)`, "data-quran-family": l.name, value: have(l.id, "family").read_text || "" })]);
        inputs = { together, reading, family };
        body.replaceChildren(
          small("Together class (Namaz, duas and more)", [
            el("p", { class: "sub", style: "margin:0", text: "Written once, saved for each child ticked here." }),
            el("div", { style: "display:flex;gap:12px;flex-wrap:wrap;margin:4px 0" }, together.ids.map(([l, c]) => el("label", { style: "display:flex;gap:4px;align-items:center" }, [c, document.createTextNode(l.name)]))),
            together.read_text, together.next_target, together.note]),
          small("Reading", reading.map(([l, f]) => el("div", { class: "note", "data-quran-reading-child": l.name }, [el("strong", { text: l.name }), f.read_text, f.mistakes, f.next_target]))),
          small("Friday at home (optional)", family.map(([l, f]) => el("div", {}, [el("label", { class: "formlabel sub", style: "display:block;margin-top:6px", text: l.name }), f]))));
      }

      save.addEventListener("click", async () => {
        const w = pick.value;
        const form = {
          week: w,
          together: { ids: inputs.together.ids.filter(([, c]) => c.checked).map(([l]) => l.id), read_text: inputs.together.read_text.value, next_target: inputs.together.next_target.value, note: inputs.together.note.value },
          reading: Object.fromEntries(inputs.reading.map(([l, f]) => [l.id, { read_text: f.read_text.value, mistakes: f.mistakes.value, next_target: f.next_target.value }])),
          family: Object.fromEntries(inputs.family.map(([l, f]) => [l.id, f.value]))
        };
        const rows = rowsFromForm(form);
        const p = plan(rows, notes, learners.map(l => l.id), w);
        if (!p.insert.length && !p.update.length) {
          msg.textContent = p.keep.length ? "Nothing changed. A note that's already saved can't be emptied; write \"No class this week\" instead." : "Nothing to save yet. Write at least one part.";
          return;
        }
        save.disabled = true;
        msg.textContent = "Saving…";
        const results = [];
        if (p.insert.length) results.push(await sb.from("quran_notes").insert(p.insert));
        for (const u of p.update) results.push(await sb.from("quran_notes").update(u.changes).eq("id", u.id));
        save.disabled = false;
        const failed = results.filter(r => r && r.error).length;
        await load();
        if (failed) { msg.textContent = "Some notes weren't saved. Please check them and try again."; draw(); return; }
        msg.textContent = `Saved the Quran notes for the week from Mon ${shortDay(w)}.` + (p.keep.length ? " Notes you emptied were kept as they were." : "");
        close();
      });
      function close() { formBox.replaceChildren(); writeBtn.hidden = false; draw(); }
    }

    if (await load()) draw();
  }

  async function mountParent(host, sb, familyId) {
    if (!host || !sb) return;
    let q = sb.from("students").select("id,display_name,enrolment_status").order("created_at");
    if (familyId) q = q.eq("family_id", familyId);
    const { data, error } = await q;
    if (error) return;
    const kids = (data || []).filter(s => s.enrolment_status !== "withdrawn").map(s => ({ id: s.id, name: s.display_name }));
    if (!kids.length) return;
    const old = host.querySelector("#quranCard");
    if (old) old.remove();
    await mount(host, sb, kids, "parent");
  }
  async function mountTeacher(host, sb, opts = {}) {
    if (!host || !sb) return;
    const learners = (opts.learners || []).filter(l => l && l.id && l.canReview !== false).map(l => ({ id: l.id, name: l.name }));
    await mount(host, sb, learners, "teacher");
  }

  const api = { SESSIONS, weekStart, recentWeeks, weekName, childView, noteLine, rowsFromForm, plan, mountParent, mountTeacher };
  root.ZivoraQuran = api;
})(typeof window !== "undefined" ? window : globalThis);
