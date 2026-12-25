// Stage levels and O Level readiness (server/levels-core.js, migration 046).
// - mount(): for a parent (My children), the learner's teacher (My students)
//   and admins (admin page): each subject's stage, how many of the stage's
//   goals are secure, the rough school-year match, the goals still to secure
//   and the way to the O Level course. The learner's teacher or an owner or
//   academic admin asks Zivora to suggest starting stages from the learner's
//   assessments, approves each suggestion (or chooses another stage, with a
//   reason) and confirms a move up once the server allows it.
// - mountLearner(): for the child: their stage in each subject, a progress
//   bar and the stage's goals as done or still growing. No mastery labels.
// One learner at a time; learners are never compared; adults see counts, not
// percentages (owner's decision of 23 Dec 2026). Text is set with textContent.
(function (root) {
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === "text") n.textContent = v; else if (k === "class") n.className = v; else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of [].concat(kids)) if (c) n.append(typeof c === "string" ? document.createTextNode(c) : c);
    return n;
  }
  const day = d => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const SHORT = { "Not assessed": "not checked yet", "Introduced": "just started", "Developing": "developing", "Supported understanding": "right with help", "Demonstrated independently": "right on their own" };

  async function api(getToken, method, path, body) {
    const headers = { "Content-Type": "application/json" };
    const t = getToken ? await getToken() : null;
    if (t) headers.Authorization = "Bearer " + t;
    const r = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }

  function bar(have, need, label, colour) {
    const charts = root.ZivoraCharts;
    if (charts && charts.progress) return charts.progress(have, need, { label, colour });
    const box = el("div", { class: "zprogress", role: "progressbar", "aria-label": label, "aria-valuemin": "0", "aria-valuemax": String(need), "aria-valuenow": String(have), style: "height:10px;border-radius:6px;background:#eef3fb;overflow:hidden;margin:4px 0" });
    const fill = el("span", { style: "display:block;height:100%" });
    fill.style.width = (need > 0 ? Math.min(100, Math.round(100 * have / need)) : 0) + "%";
    fill.style.background = colour || "#2fa588";
    box.append(fill);
    return box;
  }

  // Pure: the headline for one subject, for adults.
  function headline(s) {
    if (!s.stage && s.zivora_suggestion) return `Zivora suggests Stage ${s.zivora_suggestion.stage} (${s.zivora_suggestion.stage_name}). Waiting for the teacher or an admin to approve it.`;
    if (!s.stage) return s.suggested ? "No stage yet. Ask Zivora to suggest one from the assessments." : "No stage yet, and no assessment in this subject yet. A check-in gives Zivora something to go on.";
    if (s.stage >= 6) return "Stage 6: O Level year 2, the exam year.";
    return `Stage ${s.stage} ${s.stage_name}: ${s.secure} of ${s.total} goals secure.`;
  }

  async function mount(host, { getToken, studentId, name = "" } = {}) {
    if (!host || !studentId) return;
    const card = el("div", { class: "card", "data-levels": name, style: "margin:10px 0;padding:14px" });
    host.replaceChildren(card);
    card.append(el("p", { class: "empty", text: "Loading stages…" }));
    let d;
    try { d = await api(getToken, "GET", `/api/levels/${encodeURIComponent(studentId)}`); }
    catch (e) { card.replaceChildren(el("p", { class: "empty", text: "Stages couldn't load: " + e.message })); return; }
    const share = d.ready_share === 0.8 ? "4 in every 5" : `${Math.round((d.ready_share || 0.8) * 10)} in every 10`;
    card.replaceChildren(
      el("h3", { style: "margin:0 0 4px;font-size:16px", text: "📈 Stages and the way to O Level" }),
      el("p", { class: "sub", style: "margin:0 0 8px", text: `Each subject has a stage from 1 to 5 on Zivora's Cambridge-style path. A stage's progress is how many of its goals are at Secure mastery or better. Moving up is offered once at least ${share} are secure, and the teacher or an admin confirms it. The O Level course starts after Stage 4: Stage 5 is O Level year 1 and Stage 6 is year 2, the exam year.` }));
    const reload = () => mount(host, { getToken, studentId, name });
    if (d.can_suggest) {
      const ask = el("button", { type: "button", "data-level-suggest": name, text: d.subjects.some(s => s.zivora_suggestion || s.stage) ? "Ask Zivora to suggest stages again" : "Ask Zivora to suggest stages" });
      const said = el("p", { class: "sub", style: "margin:4px 0;min-height:1em", "data-level-suggest-msg": name });
      ask.addEventListener("click", async () => {
        ask.disabled = true; said.textContent = "Zivora is reading the assessments…";
        try {
          const r = await api(getToken, "POST", `/api/levels/${encodeURIComponent(studentId)}/suggest`);
          said.textContent = `Zivora suggested a stage for ${r.suggestions.length} subject${r.suggestions.length === 1 ? "" : "s"}.`;
          await reload();
        } catch (e) { said.textContent = e.message; ask.disabled = false; }
      });
      card.append(el("p", { class: "sub", style: "margin:0 0 4px", text: "Zivora reads the baseline reports, approved check-ins and skills, and suggests where to start in each subject. Nothing changes until you approve it. Pathways and check-ins then start from the approved stage." }), ask, said);
    }
    for (const s of d.subjects) card.append(subjectRow(s, d, { getToken, studentId, name, reload }));
    card.append(el("p", { class: "sub", style: "margin:10px 0 0", "data-exam-note": "", text: d.exam_note }));
  }

  function subjectRow(s, d, ctx) {
    const row = el("div", { "data-level-subject": s.subject, style: "padding:8px 0;border-top:1px solid var(--line, #eee)" });
    row.append(el("div", { style: "display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap" }, [
      el("strong", { text: s.subject }), el("span", { "data-level-stage": s.stage || "", text: headline(s) })]));
    if (s.stage && s.stage <= 5) row.append(bar(s.secure, s.total, `${s.subject}, Stage ${s.stage}: ${s.secure} of ${s.total} goals secure`));
    const facts = [];
    if (s.match) facts.push(`Matches about ${s.match.cambridge} (Pakistan ${s.match.pakistan_class}, usually ages ${s.match.ages}). A guide only: the evidence decides.`);
    if (s.o_level.has_o_level) facts.push(`O Level: ${s.o_level.text} (${s.o_level.courses.join(", ")})`);
    else facts.push(s.o_level.note + ".");
    if (s.ready && s.stage < 6) facts.push(s.stage === 4 ? "Ready to move up: Stage 4 is secure, so the O Level course can start with Stage 5 once the teacher confirms."
      : s.stage === 5 ? "Ready to move up to O Level year 2, the exam year, once the teacher confirms." : `Ready to move up to Stage ${s.stage + 1} once the teacher confirms.`);
    if (s.zivora_suggestion) {
      const z = s.zivora_suggestion;
      row.append(el("div", { "data-level-suggestion": s.subject, style: "margin:6px 0;padding:8px;border-radius:8px;background:#f3f7fd" }, [
        el("strong", { text: `Zivora suggests Stage ${z.stage} ${z.stage_name}${z.confidence ? " (" + z.confidence + " confidence)" : ""}` }),
        el("p", { style: "margin:3px 0", text: z.reason }),
        z.check_next ? el("p", { class: "sub", style: "margin:3px 0", text: "To check first: " + z.check_next }) : null,
        z.sources && z.sources.length ? el("p", { class: "sub", style: "margin:3px 0", text: "From: " + z.sources.join("; ") }) : null]));
    }
    if (s.set_by) facts.push(`${s.set_by.kind === "placed" ? "Starting stage set" : "Moved up"} ${day(s.set_by.at)}${s.set_by.by ? " by " + s.set_by.by : ""}${s.set_by.reason ? ": " + s.set_by.reason : ""}.`);
    for (const f of facts) row.append(el("p", { class: "sub", style: "margin:3px 0", text: f }));
    if (s.holding.length) {
      const det = el("details", { "data-level-holding": s.subject }, [el("summary", { text: `Goals still to secure in Stage ${s.stage} (${s.holding.length + s.more_holding})` })]);
      for (const g of s.holding) det.append(el("p", { style: "margin:2px 0", text: `${g.strand}: ${g.text.replace(/[.]$/, "")} (${SHORT[g.status] || g.status.toLowerCase()})` }));
      if (s.more_holding) det.append(el("p", { class: "sub", style: "margin:2px 0", text: `and ${s.more_holding} more.` }));
      row.append(det);
    }
    if (d.can_set) row.append(controls(s, ctx));
    return row;
  }

  function controls(s, ctx) {
    const box = el("div", { style: "display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px" });
    const msg = el("p", { class: "sub", style: "margin:4px 0;min-height:1em", "data-level-msg": s.subject });
    async function send(body, button) {
      button.disabled = true; msg.textContent = "";
      try { await api(ctx.getToken, "POST", `/api/levels/${encodeURIComponent(ctx.studentId)}/stages`, { subject: s.subject, ...body }); await ctx.reload(); }
      catch (e) { msg.textContent = e.message; button.disabled = false; }
    }
    if (s.zivora_suggestion) {
      const ok = el("button", { type: "button", "data-level-approve": s.subject, text: `Approve Stage ${s.zivora_suggestion.stage}` });
      ok.addEventListener("click", () => send({ action: "approve", suggestion_id: s.zivora_suggestion.id }, ok));
      box.append(ok);
    }
    if (s.stage && s.stage < 6 && s.ready) {
      const up = el("button", { type: "button", "data-level-move-up": s.subject, text: s.stage === 4 ? "Confirm: start the O Level course (Stage 5)" : s.stage === 5 ? "Confirm move up to O Level year 2" : `Confirm move up to Stage ${s.stage + 1}` });
      up.addEventListener("click", () => send({ action: "move_up" }, up));
      box.append(up);
    }
    const open = el("button", { type: "button", class: "light secondary", "data-level-place-open": s.subject, text: s.zivora_suggestion ? "Choose another stage" : s.stage ? "Change the starting stage" : "Set a stage myself" });
    open.addEventListener("click", () => {
      const pick = el("select", { class: "field", "aria-label": "Stage", "data-level-place-stage": s.subject },
        [1, 2, 3, 4, 5].map(n => el("option", { value: String(n), text: `Stage ${n}`, selected: n === (s.zivora_suggestion ? s.zivora_suggestion.stage : s.stage || 1) })));
      const why = el("input", { class: "field", maxlength: "500", "aria-label": "Why this stage", placeholder: "Why this stage (for example school report or what you've seen)", "data-level-place-reason": s.subject });
      const save = el("button", { type: "button", "data-level-place-save": s.subject, text: "Save stage" });
      save.addEventListener("click", () => send({ action: "place", stage: Number(pick.value), reason: why.value }, save));
      open.replaceWith(pick, why, save);
    });
    box.append(open);
    return el("div", {}, [box, msg]);
  }

  // The child's own view.
  async function mountLearner(host, getToken) {
    if (!host) return;
    let d;
    try { d = await api(getToken, "GET", "/api/learner/levels"); }
    catch { host.replaceChildren(); return; }
    const card = el("section", { class: "card", id: "myStages", "data-my-stages": "" }, [
      el("h2", { text: "🌟 My stages" }),
      el("p", { class: "sub", text: "Each goal gets a ✅ when you can do it on your own, again and again on different days. Fill your bar and your teacher helps you move up to the next stage!" })]);
    for (const s of d.subjects) {
      const row = el("div", { "data-my-stage": s.subject, style: "margin:10px 0" });
      const label = !s.stage ? "Your teacher will choose your stage soon" : s.stage >= 6 ? "O Level year 2 🎓" : `Stage ${s.stage} · ${s.stage_name}`;
      row.append(el("div", { style: "display:flex;justify-content:space-between;gap:8px" }, [el("strong", { text: s.subject }), el("span", { text: label })]));
      if (s.stage && s.stage <= 5) {
        row.append(bar(s.done || 0, s.total || 0, `${s.subject}, Stage ${s.stage}: ${s.done} of ${s.total} goals done`, "#f4b740"));
        row.append(el("p", { class: "sub", style: "margin:2px 0", "data-my-stage-count": s.subject,
          text: `${s.done} of ${s.total} goals done` + (s.to_move_up > 0 ? ` · ${s.to_move_up} more to move up` : " · ready to move up when your teacher says so! 🎉") }));
        const det = el("details", { "data-my-goals": s.subject }, [el("summary", { text: "My goals in this stage" })]);
        for (const g of s.goals || []) det.append(el("p", { style: "margin:2px 0", "data-my-goal": g.done ? "done" : "growing", text: (g.done ? "✅ " : "🌱 ") + g.text }));
        row.append(det);
      }
      card.append(row);
    }
    host.replaceChildren(card);
  }

  root.ZivoraLevels = { mount, mountLearner, headline };
})(typeof window !== "undefined" ? window : globalThis);
