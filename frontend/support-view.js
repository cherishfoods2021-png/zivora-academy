// Support plans and the observation journal on the teacher page (teacher
// portal, part four; migration 028). The database decides who reads and
// writes (the learner's teacher or an admin writes; guardians read) and stamps
// who wrote each row. A gap is written as what the evidence shows, never as a
// label about the child. Text people typed is set with textContent.
(function () {
  const AREAS = ["academic", "reasoning", "creativity", "communication", "collaboration", "responsibility", "practical life skills"];
  const STEP = { practice: "Practice", "re-check": "Re-check", review: "Review", note: "Note" };
  const SUBJECTS = ["Mathematics", "English", "Science", "Logical reasoning", "Coding & technology", "Creativity", "Life skills", "Urdu", "Pakistan Studies", "Islamic studies"];
  const tz = "Asia/Karachi";
  const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const day = d => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "");
  function el(tag, attrs = {}, kids = []) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === "text") n.textContent = v; else n.setAttribute(k, v); }
    for (const c of kids) if (c) n.append(c);
    return n;
  }
  const field = (label, input) => el("label", { style: "display:block;margin:6px 0 0;font-weight:600" }, [document.createTextNode(label), input]);
  const msgLine = () => el("p", { class: "msg", role: "status" });
  const select = (label, options, value) => {
    const s = el("select", { class: "field", "aria-label": label });
    for (const [v, t] of options) { const o = el("option", { value: v, text: t }); if (v === value) o.selected = true; s.append(o); }
    return s;
  };

  let sb = null, getToken = null, plansBox = null, journalBox = null, learners = [], skills = [];

  async function askRecheck(studentId, subject, note) {
    const t = getToken ? await getToken() : null;
    const r = await fetch("/api/assessments/requests", { method: "POST", headers: { "Content-Type": "application/json", ...(t ? { Authorization: "Bearer " + t } : {}) },
      body: JSON.stringify({ student_id: studentId, subject, note }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Could not ask for a re-check.");
  }

  // ---------- support plans ----------
  function newPlanForm(prefill = {}) {
    const who = select("Learner", learners.map(l => [l.id, l.name]), prefill.student_id);
    const subject = select("Subject", SUBJECTS.map(x => [x, x]), prefill.subject || "Mathematics");
    const skill = el("input", { class: "field", maxlength: "200", "aria-label": "Skill", placeholder: "Skill or topic (optional)" });
    skill.value = prefill.skill || "";
    const gap = el("textarea", { class: "field", rows: "2", maxlength: "1000", "aria-label": "What the evidence shows", placeholder: "What the records or your teaching show, e.g. 3 tries at halves, none right on their own" });
    gap.value = prefill.gap || "";
    const plan = el("textarea", { class: "field", rows: "3", maxlength: "2000", "aria-label": "The plan", placeholder: "What you'll do: practice, a different explanation, a re-check" });
    const follow = el("input", { class: "field", type: "date", "aria-label": "Follow up on", min: today(), style: "max-width:180px" });
    const save = el("button", { type: "submit", text: "Start support plan" });
    const msg = msgLine();
    const form = el("form", { "data-new-plan": "", class: "note" }, [el("strong", { text: "New support plan" }),
      field("Learner", who), field("Subject", subject), field("Skill", skill), field("What the evidence shows", gap), field("The plan", plan), field("Follow up on", follow),
      el("p", { style: "margin:10px 0 0" }, [save]), msg,
      el("p", { class: "sub", text: "Describe the learning, not the child: what was tried and what happened. Parents of this learner can read the plan." })]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (!gap.value.trim()) { msg.textContent = "Say what the evidence shows."; return; }
      save.disabled = true; msg.textContent = "";
      const { error } = await sb.from("support_plans").insert({ student_id: who.value, subject: subject.value, skill: skill.value.trim() || null, gap: gap.value.trim(), plan: plan.value.trim() || null, follow_up_on: follow.value || null });
      save.disabled = false;
      if (error) { msg.textContent = "Could not save the plan. Please try again."; return; }
      await loadPlans();
    });
    return form;
  }

  function planCard(p, steps, name) {
    const c = el("div", { class: "card", "data-plan": p.id, style: "margin:10px 0;padding:14px" });
    c.append(el("div", { class: "sectionhead" }, [el("h3", { style: "margin:0;font-size:16px", text: `${name} · ${p.subject}${p.skill ? ": " + p.skill : ""}` }),
      el("span", { class: "tagline", text: p.status === "open" ? (p.follow_up_on ? "Follow up " + day(p.follow_up_on) : "Open") : "Closed " + day(p.closed_at) })]));
    c.append(el("p", { style: "margin:4px 0" }, [el("strong", { text: "What the evidence showed: " }), document.createTextNode(p.gap)]));
    if (p.plan) c.append(el("p", { style: "margin:4px 0;white-space:pre-wrap" }, [el("strong", { text: "Plan: " }), document.createTextNode(p.plan)]));
    for (const s of steps) c.append(el("p", { class: "sub", "data-plan-step": s.kind, style: "margin:3px 0", text: `${day(s.created_at)} · ${STEP[s.kind] || s.kind}: ${s.body}` }));
    if (p.status === "closed") { c.append(el("p", { style: "margin:6px 0 0" }, [el("strong", { text: "Outcome: " }), document.createTextNode(p.outcome || "")])); return c; }
    const kind = select("Step", Object.entries(STEP), "practice");
    const body = el("input", { class: "field", maxlength: "2000", "aria-label": "What was done", placeholder: "What was done or seen" });
    const add = el("button", { type: "button", class: "light", text: "Add step", "data-add-step": "" });
    const recheck = el("button", { type: "button", class: "light", text: "Ask for a re-check", "data-plan-recheck": "" });
    const outcome = el("input", { class: "field", maxlength: "2000", "aria-label": "Outcome", placeholder: "Outcome, to close the plan" });
    const close = el("button", { type: "button", class: "light", text: "Close plan", "data-close-plan": "" });
    const msg = msgLine();
    add.addEventListener("click", async () => {
      if (!body.value.trim()) { msg.textContent = "Say what was done."; return; }
      add.disabled = true;
      const { error } = await sb.from("support_plan_steps").insert({ plan_id: p.id, kind: kind.value, body: body.value.trim() });
      add.disabled = false;
      if (error) msg.textContent = "Could not add the step. Please try again."; else await loadPlans();
    });
    recheck.addEventListener("click", async () => {
      recheck.disabled = true; msg.textContent = "";
      try {
        await askRecheck(p.student_id, p.subject, "Support plan" + (p.skill ? ": " + p.skill : ""));
        await sb.from("support_plan_steps").insert({ plan_id: p.id, kind: "re-check", body: "Asked for a " + p.subject + " re-check" });
        await loadPlans();
      } catch (e) { msg.textContent = e.message; recheck.disabled = false; }
    });
    close.addEventListener("click", async () => {
      if (!outcome.value.trim()) { msg.textContent = "Say what the outcome was before closing."; return; }
      close.disabled = true;
      const { error } = await sb.from("support_plans").update({ status: "closed", outcome: outcome.value.trim() }).eq("id", p.id);
      close.disabled = false;
      if (error) msg.textContent = "Could not close the plan. Please try again."; else await loadPlans();
    });
    c.append(el("div", { class: "formactions", style: "flex-wrap:wrap;align-items:center" }, [kind, body, add, recheck]),
      el("div", { class: "formactions", style: "flex-wrap:wrap;align-items:center" }, [outcome, close]), msg);
    return c;
  }

  async function loadPlans() {
    if (!plansBox) return;
    const [{ data: plans, error }, { data: steps }] = await Promise.all([
      sb.from("support_plans").select("id,student_id,subject,skill,gap,plan,follow_up_on,status,outcome,created_at,closed_at").order("created_at", { ascending: false }).limit(200),
      sb.from("support_plan_steps").select("id,plan_id,kind,body,created_at").order("created_at").limit(1000)
    ]);
    if (error) { plansBox.replaceChildren(el("p", { class: "empty", text: "Could not load support plans. Please try again." })); return; }
    const names = Object.fromEntries(learners.map(l => [l.id, l.name]));
    const core = window.ZivoraTeacherHomeCore;
    const flags = core ? core.supportFlags({ learners: learners.map(l => ({ ...l, canReview: true })), skills, plans: plans || [] }) : [];
    const parts = [];
    let form = newPlanForm();
    const formHolder = el("div", {}, [form]);
    if (flags.length) {
      const box = el("div", { class: "note", "data-support-flags": "" }, [el("strong", { text: "Worth a support plan?" }),
        el("p", { class: "sub", style: "margin:2px 0 6px", text: "From the skill records: skills with several tries not right yet, or right only with help. You decide." })]);
      for (const f of flags) {
        const b = el("button", { type: "button", class: "light", text: "Start a plan", style: "margin-left:8px;padding:3px 10px" });
        b.addEventListener("click", () => { form = newPlanForm(f); formHolder.replaceChildren(form); form.scrollIntoView(); });
        box.append(el("p", { style: "margin:4px 0", "data-support-flag": f.skill }, [document.createTextNode(`${f.name} · ${f.subject}: ${f.skill}. ${f.gap}.`), b]));
      }
      parts.push(box);
    }
    if (learners.length) parts.push(formHolder);
    const open = (plans || []).filter(p => p.status === "open"), closed = (plans || []).filter(p => p.status === "closed");
    if (!open.length) parts.push(el("p", { class: "empty", text: "No open support plans." }));
    for (const p of open) parts.push(planCard(p, (steps || []).filter(s => s.plan_id === p.id), names[p.student_id] || "Learner"));
    if (closed.length) {
      const d = el("details", {}, [el("summary", { text: `${closed.length} closed plan(s)` })]);
      for (const p of closed) d.append(planCard(p, (steps || []).filter(s => s.plan_id === p.id), names[p.student_id] || "Learner"));
      parts.push(d);
    }
    plansBox.replaceChildren(...parts);
  }

  // ---------- journal ----------
  async function loadJournal() {
    if (!journalBox) return;
    const { data, error } = await sb.from("journal_entries").select("id,student_id,area,observed_on,what_happened,interpretation,author_name,created_at").order("observed_on", { ascending: false }).order("created_at", { ascending: false }).limit(100);
    const who = select("Learner", learners.map(l => [l.id, l.name]));
    const area = select("Area", AREAS.map(a => [a, a.charAt(0).toUpperCase() + a.slice(1)]), "academic");
    const date = el("input", { class: "field", type: "date", value: today(), max: today(), "aria-label": "Date seen", style: "max-width:180px" });
    const what = el("textarea", { class: "field", rows: "2", maxlength: "2000", "aria-label": "What happened", placeholder: "What you saw or heard, e.g. explained halves to her brother using a chapati" });
    const meaning = el("textarea", { class: "field", rows: "2", maxlength: "1000", "aria-label": "What you think it means", placeholder: "Optional: what you think it shows (kept apart from what happened)" });
    const save = el("button", { type: "submit", text: "Save note", "data-journal-save": "" });
    const msg = msgLine();
    const form = el("form", { "data-journal-form": "", class: "note" }, [field("Learner", who), field("Area", area), field("Date seen", date), field("What happened", what), field("What you think it means", meaning), el("p", { style: "margin:10px 0 0" }, [save]), msg,
      el("p", { class: "sub", text: "Notes are kept as written, with your name and the date, and this learner's parents can read them. Children don't see them." })]);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      if (!what.value.trim()) { msg.textContent = "Say what happened."; return; }
      save.disabled = true; msg.textContent = "";
      const { error: err } = await sb.from("journal_entries").insert({ student_id: who.value, area: area.value, observed_on: date.value, what_happened: what.value.trim(), interpretation: meaning.value.trim() || null });
      save.disabled = false;
      if (err) { msg.textContent = /future|last year/.test(err.message || "") ? err.message : "Could not save the note. Please try again."; return; }
      await loadJournal();
    });
    const names = Object.fromEntries(learners.map(l => [l.id, l.name]));
    const list = el("div", {});
    if (error) list.append(el("p", { class: "empty", text: "Could not load the journal. Please try again." }));
    else if (!(data || []).length) list.append(el("p", { class: "empty", text: "No notes yet." }));
    for (const j of data || []) {
      list.append(el("div", { class: "note", "data-journal": j.area }, [
        el("strong", { text: `${names[j.student_id] || "Learner"} · ${j.area} · ${day(j.observed_on)}` }),
        el("p", { style: "margin:4px 0;white-space:pre-wrap", text: "What happened: " + j.what_happened }),
        j.interpretation ? el("p", { class: "sub", style: "margin:2px 0;white-space:pre-wrap", text: "What it may mean: " + j.interpretation }) : null,
        el("p", { class: "sub", style: "margin:2px 0", text: "Written by " + (j.author_name || "the teacher") })
      ]));
    }
    journalBox.replaceChildren(...(learners.length ? [form] : []), list);
  }

  // Teacher page: both cards inside `host`.
  async function mount(host, supabase, tokenGetter, data) {
    sb = supabase; getToken = tokenGetter;
    learners = (data?.learners || []).filter(l => l.canReview).map(l => ({ id: l.id, name: l.name }));
    skills = data?.skills || [];
    if (!host || !sb || !learners.length) return;
    const card = (id, title, tagline, intro) => {
      const box = el("div");
      host.append(el("section", { class: "card", id, style: "margin-bottom:14px" }, [
        el("div", { class: "sectionhead" }, [el("h2", { text: title }), el("span", { class: "tagline", text: tagline })]),
        el("p", { class: "empty", text: intro }), box]));
      return box;
    };
    plansBox = card("supportPlansCard", "Support plans", "Gap, plan, practice, re-check, outcome",
      "When a learner needs more help with something, write down what the evidence shows, your plan and when to follow up, then record each step and close it with the outcome.");
    journalBox = card("journalCard", "Observation journal", "What you saw, kept apart from what it means",
      "Dated notes about what you see beyond check-ins: explaining an idea, curiosity, helping others, finishing a project, practical tasks.");
    await Promise.all([loadPlans(), loadJournal()]);
  }

  window.ZivoraSupport = { mount, AREAS };
})();
