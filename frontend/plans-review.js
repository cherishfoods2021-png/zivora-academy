// Learning pathways (syllabi), lesson plans and weekly reports, for the parent
// dashboard and the teacher page. The AI drafts each from the learner's
// recorded evidence; the learner's teacher approves a pathway before it
// becomes the active programme (parents read it and can ask for a new draft),
// and a parent or teacher records what each lesson actually covered. All text from the AI is set with textContent.
(function () {
  const STATUS = { draft: "Draft, waiting for review", approved: "Active programme", superseded: "Earlier version", rejected: "Rejected" };
  const LESSON_STATUS = { planned: "Planned", delivered: "Taught", partly_delivered: "Partly taught", not_delivered: "Not taught" };

  function el(tag, cls, text, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    return n;
  }
  const day = d => (d ? new Date(String(d).length === 10 ? d + "T12:00:00" : d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "");
  let getToken = null, pathBox = null, reportBox = null, pathHost = null, reportHost = null, data = null;
  async function api(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (getToken) { const t = await getToken(); if (t) headers.Authorization = "Bearer " + t; }
    const r = await fetch("/api/plans" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Something went wrong. Please try again.");
    return d;
  }
  const msgLine = () => el("p", null, null, { style: "min-height:1.3em;color:#a33;margin:6px 0 0" });
  function para(label, text) {
    if (!text) return null;
    const p = el("p", null, null, { style: "margin:4px 0;white-space:pre-wrap" });
    p.append(el("strong", null, label + ": "), document.createTextNode(text));
    return p;
  }
  function list(label, items) {
    if (!items || !items.length) return null;
    const wrap = el("div", null, null, { style: "margin:6px 0" });
    wrap.append(el("strong", null, label));
    const ul = el("ul", null, null, { style: "margin:4px 0 4px 18px" });
    for (const i of items) ul.append(el("li", null, i));
    wrap.append(ul);
    return wrap;
  }
  const add = (node, ...kids) => { for (const k of kids) if (k) node.append(k); return node; };
  async function busy(button, msg, fn) {
    button.disabled = true; msg.textContent = "";
    const old = button.textContent;
    if (button.dataset.busy) button.textContent = button.dataset.busy;
    try { await fn(); await load(); }
    catch (e) { msg.textContent = e.message; }
    finally { button.disabled = false; button.textContent = old; }
  }

  // Teacher edits (026): open the editor in place of `button`; saving reloads.
  function editButton(label, schemaKey, content, path, field, holder) {
    const b = el("button", "btn light", label, { type: "button", "data-edit": schemaKey });
    b.addEventListener("click", () => {
      if (!window.ZivoraPlanEditor || !data.schemas) return;
      const f = window.ZivoraPlanEditor.form(data.schemas[schemaKey], content, {
        title: label,
        save: async value => { await api("POST", path, { [field]: value }); await load(); },
        cancel: () => f.replaceWith(b)
      });
      b.replaceWith(f);
    });
    return b;
  }
  const editedNote = (r, what) => (r.edited_at ? el("p", "sub", `Edited by the teacher on ${day(r.edited_at)}. The AI's first version is kept.`, { "data-edited": what }) : null);

  // ---------- containers ----------
  function card(id, title, tagline, intro) {
    const c = el("section", "card", null, { id, style: "margin-bottom:14px" });
    const head = el("div", "sectionhead");
    head.append(el("h2", null, title), el("span", "tagline", tagline));
    const box = el("div");
    c.append(head, el("p", "empty", intro), box);
    return [c, box];
  }
  function containers() {
    if (!pathBox) {
      const host = pathHost || document.getElementById("pathway");
      if (host) {
        const [c, box] = card("pathwaysCard", "Learning pathways", "AI-drafted, approved by the teacher",
          "Zivora drafts each learner's pathway from their evidence: assessments, skills, tutor sessions and your notes. A draft becomes the active programme only when the learner's teacher approves it. Earlier versions are kept with the reason for each change. The tutor teaches toward the active pathway, and lessons are planned from it.");
        if (pathHost) host.append(c); else host.prepend(c);   // teacher page: after the reviews
        pathBox = box;
      }
    }
    if (!reportBox) {
      const host = reportHost || document.getElementById("reports");
      if (host) {
        const [c, box] = card("progressReportsCard", "Weekly progress reports", "Written from recorded evidence only",
          "Each report keeps apart what was seen, what it probably means, next steps and what is still unknown. It never compares siblings.");
        if (reportHost) host.append(c); else host.prepend(c);
        reportBox = box;
      }
    }
  }

  // ---------- pathways ----------
  function draftForm(learner) {
    const form = el("form", null, null, { "data-draft-for": learner.name, style: "margin:8px 0" });
    const row = el("div", null, null, { style: "display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end" });
    const subject = el("select", "field", null, { "aria-label": "Subject for " + learner.name, style: "max-width:220px" });
    for (const s of data.subjects) subject.append(el("option", null, s, { value: s }));
    const minutes = el("input", "field", null, { type: "number", min: "15", max: "1200", value: "150", "aria-label": "Minutes a week", style: "width:110px" });
    const weeks = el("input", "field", null, { type: "number", min: "2", max: "16", value: "6", "aria-label": "Weeks", style: "width:90px" });
    const labelled = (text, input) => { const l = el("label", null, null, { style: "display:grid;gap:2px;font-size:13px" }); l.append(document.createTextNode(text), input); return l; };
    row.append(labelled("Subject", subject), labelled("Minutes a week", minutes), labelled("Weeks", weeks));
    const goals = el("textarea", "field", null, { rows: "2", placeholder: "Goals (optional), e.g. confident with fractions and money by March", "aria-label": "Goals" });
    const reason = el("input", "field", null, { placeholder: "Reason for a new version (optional)", "aria-label": "Reason" });
    const go = el("button", "btn", "Draft pathway with AI", { type: "submit" });
    go.dataset.busy = "Drafting… (about a minute)";
    const msg = msgLine();
    form.append(row, goals, reason, go, msg);
    form.addEventListener("submit", e => {
      e.preventDefault();
      busy(go, msg, () => api("POST", "/pathways", { student_id: learner.id, subject: subject.value, goals: goals.value, weekly_minutes: Number(minutes.value), weeks: Number(weeks.value), change_reason: reason.value }));
    });
    return form;
  }

  function pathwayBody(p) {
    const c = p.content || {};
    const body = el("div");
    add(body, para("Overview", c.overview), list("Long-term outcomes", c.long_term_outcomes), list("Term goals", c.term_goals));
    (c.units || []).forEach((u, i) => {
      const d = el("details", null, null, { style: "margin:6px 0" });
      d.append(el("summary", null, `Unit ${i + 1}: ${u.title}` + (u.weeks ? ` (${u.weeks} week${u.weeks === 1 ? "" : "s"})` : "")));
      add(d, list("Outcomes", u.outcomes), list("Prerequisites", u.prerequisites), para("Mastery criteria", u.mastery_criteria), para("Teaching methods", u.teaching_methods),
        list("Activities", u.activities), list("Resources", u.resources), para("Evidence of progress", u.assessment_evidence), para("Support and extension", u.support_and_extension));
      body.append(d);
    });
    add(body, para("Weekly rhythm", c.weekly_rhythm), para("Balance", c.balance_check), para("Why this plan", c.rationale),
      para("Changes from the previous version", c.changes_from_previous), para("Evidence used", c.evidence_used));
    if (c.unknowns) body.append(el("div", "note", "Still unknown: " + c.unknowns));
    return body;
  }

  function lessonCard(l, canReview) {
    const p = l.plan || {};
    const d = el("details", null, null, { "data-lesson": l.id, style: "margin:6px 0;border:1px solid #dbe4f1;border-radius:10px;padding:8px 10px" });
    d.append(el("summary", null, `${day(l.created_at)} · ${l.unit || "Lesson"} · ${LESSON_STATUS[l.status] || l.status}`));
    add(d, para("Objective", p.objective), para("Length", p.duration_minutes ? `${p.duration_minutes} minutes. ${p.breaks || ""}` : p.breaks),
      para("Starter", p.starter_question), para("Retrieval practice", p.retrieval_practice), para("Links to earlier learning", p.links_to_prior_learning),
      list("Teaching steps", p.teaching_steps), para("Guided practice", p.guided_practice));
    if (p.independent_tasks) add(d, para("Support task", p.independent_tasks.support), para("Core task", p.independent_tasks.core), para("Extension", p.independent_tasks.extension));
    add(d, para("Exit check", p.exit_check), para("Real-life link", p.real_life_link), list("Resources", p.resources), para("Notes", p.notes_for_adult));
    add(d, editedNote(l, "lesson"));
    if (l.status === "planned" && canReview) d.append(editButton("Edit this lesson plan", "lesson", l.plan, "/lessons/" + l.id + "/edit", "plan"));
    if (l.status !== "planned") {
      add(d, para("What was taught", l.delivery?.taught), para("Not finished", l.delivery?.unfinished), para("Notes", l.delivery?.notes));
    } else {
      const f = el("form", null, null, { style: "margin-top:8px" });
      const st = el("select", "field", null, { "aria-label": "Was it taught?", style: "max-width:200px" });
      for (const [v, t] of [["delivered", "Taught"], ["partly_delivered", "Partly taught"], ["not_delivered", "Not taught"]]) st.append(el("option", null, t, { value: v }));
      const taught = el("textarea", "field", null, { rows: "2", placeholder: "What was actually taught", "aria-label": "What was taught" });
      const unfinished = el("textarea", "field", null, { rows: "2", placeholder: "What is unfinished (the next lesson starts here)", "aria-label": "Unfinished" });
      const save = el("button", "btn light", "Record lesson", { type: "submit" });
      const msg = msgLine();
      f.append(st, taught, unfinished, save, msg);
      f.addEventListener("submit", e => { e.preventDefault(); busy(save, msg, () => api("POST", "/lessons/" + l.id + "/delivery", { status: st.value, taught: taught.value, unfinished: unfinished.value })); });
      d.append(f);
    }
    return d;
  }

  function pathwayCard(p, history, lessons, canReview) {
    const c = el("div", "card", null, { "data-pathway": p.id, style: "margin:10px 0;padding:14px" });
    const head = el("div", "sectionhead");
    head.append(el("h3", null, `${p.subject} · version ${p.version}`, { style: "margin:0;font-size:16px" }), el("span", "tagline", `${STATUS[p.status]} · ${day(p.created_at)}`));
    c.append(head);
    if (p.change_reason) c.append(el("p", "sub", "Reason: " + p.change_reason));
    if (p.review_note) c.append(el("p", "sub", "Review note: " + p.review_note));
    add(c, editedNote(p, "pathway"));
    c.append(pathwayBody(p));
    if (p.status === "draft" && !canReview) {
      c.append(el("p", "sub", "Waiting for the teacher's review. If something doesn't fit your child, draft a new version above with a note on what to change.", { "data-waiting-teacher": "" }));
    }
    if (p.status === "draft" && canReview) {
      const note = el("textarea", "field", null, { rows: "2", placeholder: "Optional note", "aria-label": "Review note" });
      const ok = el("button", "btn", "Approve as active programme", { type: "button" });
      const no = el("button", "btn ghost", "Reject", { type: "button" });
      const msg = msgLine();
      ok.addEventListener("click", () => busy(ok, msg, () => api("POST", "/pathways/" + p.id + "/review", { action: "approve", note: note.value })));
      no.addEventListener("click", () => busy(no, msg, () => api("POST", "/pathways/" + p.id + "/review", { action: "reject", note: note.value })));
      const actions = el("div", "formactions");
      actions.append(ok, no, editButton("Edit before approving", "pathway", p.content, "/pathways/" + p.id + "/edit", "content"));
      c.append(el("p", "sub", "Check the plan fits the learner. Edit anything that doesn't fit, then approve to make it the active programme; the current one is kept as an earlier version."), note, actions, msg);
    }
    if (p.status === "approved") {
      const lh = el("div", null, null, { style: "margin-top:10px" });
      lh.append(el("strong", null, "Lessons"));
      const plan = el("button", "btn light", "Plan next lesson with AI", { type: "button", style: "margin-left:8px" });
      plan.dataset.busy = "Planning…";
      const msg = msgLine();
      plan.addEventListener("click", () => busy(plan, msg, () => api("POST", "/lessons", { pathway_id: p.id })));
      lh.append(plan, msg);
      if (!lessons.length) lh.append(el("p", "empty", "No lessons planned yet."));
      for (const l of lessons) lh.append(lessonCard(l, canReview));
      c.append(lh);
    }
    if (history.length) {
      const d = el("details", null, null, { style: "margin-top:8px" });
      d.append(el("summary", null, `${history.length} earlier version(s)`));
      for (const h of history) {
        const hd = el("details", null, null, { style: "margin:4px 0 4px 12px" });
        hd.append(el("summary", null, `Version ${h.version} · ${STATUS[h.status]} · ${day(h.created_at)}` + (h.change_reason ? ` · ${h.change_reason}` : "")));
        hd.append(pathwayBody(h));
        d.append(hd);
      }
      c.append(d);
    }
    return c;
  }

  function renderPathways() {
    const parts = [];
    if (!data.ready) parts.push(el("div", "note", "The AI is not switched on for this server yet."));
    for (const learner of data.learners) {
      const block = el("div", null, null, { "data-pathways-learner": learner.name, style: "margin:14px 0" });
      block.append(el("h3", null, learner.name, { style: "margin:0 0 4px" }), draftForm(learner));
      const mine = data.pathways.filter(p => p.student_id === learner.id);
      const subjects = [...new Set(mine.map(p => p.subject))];
      if (!subjects.length) block.append(el("p", "empty", "No pathway yet. Draft one above once there is some evidence (a check-in or a few tutor sessions)."));
      for (const s of subjects) {
        const rows = mine.filter(p => p.subject === s).sort((a, b) => b.version - a.version);
        const active = rows.filter(p => p.status === "approved" || p.status === "draft");
        const history = rows.filter(p => p.status === "superseded" || p.status === "rejected");
        const shown = active.length ? active : [rows[0]];
        shown.forEach((p, i) => block.append(pathwayCard(p, i === shown.length - 1 ? history.filter(h => !shown.includes(h)) : [], data.lessons.filter(l => l.pathway_id === p.id), learner.canReview)));
      }
      parts.push(block);
    }
    pathBox.replaceChildren(...parts);
  }

  // ---------- reports ----------
  function reportCard(r, name, canReview) {
    const monthly = r.kind === "monthly";
    const c = el("div", "card", null, { "data-report": r.id, "data-report-kind": r.kind || "weekly", style: "margin:10px 0;padding:14px" });
    const head = el("div", "sectionhead");
    const title = monthly ? `${name} · ${new Date(r.period_start + "T12:00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" })} (monthly)` : `${name} · week of ${day(r.period_start)}`;
    const RSTATUS = { draft: "Draft: parents see it once the teacher approves it", approved: "Approved by the teacher", rejected: "Sent back by the teacher" };
    head.append(el("h3", null, title, { style: "margin:0;font-size:16px" }), el("span", "tagline", `${day(r.period_start)} to ${day(r.period_end)}`));
    c.append(head);
    if (r.status && r.status !== "approved") c.append(el("p", "sub", RSTATUS[r.status] + (r.review_note ? ". Note: " + r.review_note : ""), { "data-report-status": r.status, style: "font-weight:600" }));
    add(c, editedNote(r, "report"));
    const f = r.facts || {}, t = f.tutor || {}, ci = f.check_ins || {};
    c.append(el("p", "sub", (r.edited_at ? "Written by the AI from Zivora's records and edited by the teacher." : "Written by the AI from Zivora's records.") + " Only results the teacher approved count as assessed. The teacher's own comment, when there is one, is shown separately below.", { "data-ai-written": "" }));
    c.append(el("p", "sub", `Evidence this ${monthly ? "month" : "week"}: ${t.sessions || 0} tutor session(s), ${t.attempts || 0} attempt(s) (${t.right_on_own || 0} right on their own, ${t.right_with_help || 0} with help), ${ci.finished || 0} check-in(s), ${f.reflections || 0} reflection(s), ${(f.lessons || {}).delivered || 0} lesson(s) taught.`));
    if (f.evidence_is_thin) c.append(el("div", "note", `There is little evidence this ${monthly ? "month" : "week"}, so this report is provisional.`));
    const x = r.content || {};
    add(c, para("Summary", x.summary), list("What we saw", x.facts_observed), list("Strengths", x.strengths), list("Difficulties", x.difficulties),
      list("What it probably means", x.interpretations), list("Next steps", x.next_steps), list("How you can help at home", x.how_parents_can_help),
      list("Examples of work", x.examples_of_work), list("Needs attention", x.flags_for_attention));
    if (x.unknowns_and_missing_evidence) c.append(el("div", "note", "Unknown or missing: " + x.unknowns_and_missing_evidence));
    add(c, para("For the child", x.for_child));
    const tc = el("div", null, null, { "data-teacher-comment": "", style: "margin-top:10px;padding:10px;border-left:3px solid #5b8fe0;background:#f3f8ff" });
    tc.append(el("strong", null, "Teacher's comment"));
    tc.append(el("p", r.teacher_comment ? null : "sub", r.teacher_comment || "No comment from the teacher yet.", { style: "margin:4px 0;white-space:pre-wrap" }));
    if (canReview) {
      const box = el("textarea", "field", null, { rows: "2", maxlength: "4000", "aria-label": "Teacher's comment", placeholder: "Your own conclusions and recommendations, shown apart from the AI's report" });
      box.value = r.teacher_comment || "";
      const save = el("button", "btn light", "Save comment", { type: "button" });
      const msg = msgLine();
      save.addEventListener("click", () => busy(save, msg, () => api("POST", "/reports/" + r.id + "/comment", { comment: box.value })));
      tc.append(box, save, msg);
    }
    c.append(tc);
    if (canReview && r.status === "draft") {
      const note = el("textarea", "field", null, { rows: "2", maxlength: "2000", "aria-label": "Note on this report", placeholder: "Optional note (shown with the report if you send it back)" });
      const ok = el("button", "btn", "Approve for parents", { type: "button", "data-report-approve": "" });
      const back = el("button", "btn ghost", "Send back", { type: "button" });
      const msg = msgLine();
      ok.addEventListener("click", () => busy(ok, msg, () => api("POST", "/reports/" + r.id + "/review", { action: "approve", note: note.value })));
      back.addEventListener("click", () => busy(back, msg, () => api("POST", "/reports/" + r.id + "/review", { action: "reject", note: note.value })));
      const actions = el("div", "formactions");
      actions.append(ok, back, editButton("Edit before approving", "report", r.content, "/reports/" + r.id + "/edit", "content"));
      const box = el("div", null, null, { "data-report-review": "", style: "margin-top:10px" });
      box.append(el("strong", null, "Your review"),
        el("p", "sub", "Parents see this report only after you approve it. Edit anything the evidence doesn't support, or send it back and write a new one."),
        note, actions, msg);
      c.append(box);
    }
    return c;
  }
  function renderReports() {
    const names = Object.fromEntries(data.learners.map(l => [l.id, l.name]));
    const form = el("form", null, null, { style: "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0" });
    const who = el("select", "field", null, { "aria-label": "Learner", style: "max-width:200px" });
    for (const l of data.learners) who.append(el("option", null, l.name, { value: l.id }));
    const kind = el("select", "field", null, { "aria-label": "Report for a week or a month", style: "max-width:150px" });
    kind.append(el("option", null, "Weekly", { value: "weekly" }), el("option", null, "Monthly", { value: "monthly" }));
    const week = el("input", "field", null, { type: "date", value: data.thisWeek.start, "aria-label": "Week or month of", style: "width:170px" });
    const go = el("button", "btn", "Write this week's report", { type: "submit" });
    kind.addEventListener("change", () => { go.textContent = kind.value === "monthly" ? "Write this month's report" : "Write this week's report"; });
    go.dataset.busy = "Writing…";
    const msg = msgLine();
    form.append(who, kind, week, go, msg);
    form.addEventListener("submit", e => { e.preventDefault(); busy(go, msg, () => api("POST", "/reports", { student_id: who.value, kind: kind.value, week_of: week.value })); });
    const parts = [form];
    for (const w of data.waitingReports || []) {
      parts.push(el("p", "note", `A ${w.kind === "monthly" ? "monthly" : "weekly"} report for ${names[w.student_id] || "your child"} (${day(w.period_start)} to ${day(w.period_end)}) is waiting for the teacher's review. You'll see it here once it is approved.`, { "data-report-waiting": "" }));
    }
    if (!data.reports.length && !(data.waitingReports || []).length) parts.push(el("p", "empty", "No reports yet."));
    const reviews = Object.fromEntries(data.learners.map(l => [l.id, l.canReview]));
    for (const r of data.reports) parts.push(reportCard(r, names[r.student_id] || "Learner", reviews[r.student_id]));
    reportBox.replaceChildren(...parts);
  }

  async function load() {
    containers();
    if (!pathBox && !reportBox) return;
    if (!(window.ZIVORA_CONFIG && window.ZIVORA_CONFIG.supabaseUrl)) {
      for (const b of [pathBox, reportBox]) if (b) b.replaceChildren(el("p", "empty", "This needs the family account (open Zivora from its web address)."));
      return;
    }
    try {
      data = await api("GET", "/review");
      if (pathBox) renderPathways();
      if (reportBox) renderReports();
    } catch (e) {
      for (const b of [pathBox, reportBox]) if (b) b.replaceChildren(el("p", "empty", e.message));
    }
  }

  // Teacher page: both cards inside `element`.
  function mount(element, tokenGetter) {
    pathHost = reportHost = element; getToken = tokenGetter; pathBox = reportBox = null;
    return load();
  }
  const original = window.show;
  if (typeof original === "function") {
    window.show = function (id) { const r = original.apply(this, arguments); if (id === "pathway" || id === "reports") load(); return r; };
  }
  window.ZivoraPlans = { load, mount };
})();
