// Skills and mastery, for the parent dashboard and the teacher page. Zivora
// works out each skill's status from the evidence (approved check-ins and tutor
// attempts) and says when to check it again. Read-only, with the evidence shown.
// All text from the AI or a child is set with textContent.
(function () {
  const SUPPORT = { independent: "on their own", prompt: "after a prompt", hint: "with a hint", explanation: "after an explanation", worked_example: "after a worked example" };
  const RESULT = { correct: "right", partially_correct: "partly right", incorrect: "not yet", not_attempted: "not attempted", unclear: "unclear" };
  const SOURCE = { tutor: "tutor session", "check-in": "approved check-in", observation: "seen by a parent or teacher" };
  const RESULT_CHOICES = [["correct", "Did it correctly"], ["partially_correct", "Partly"], ["incorrect", "Not yet"], ["not_attempted", "Did not try"]];
  const SUPPORT_CHOICES = [["independent", "On their own"], ["prompt", "After a prompt"], ["hint", "With a hint"], ["explanation", "After I explained or showed how"], ["not_yet_able", "Not yet able, even with help"]];
  let framework = null;
  const COLOURS = { "Not assessed": "#eee", "Introduced": "#fde8e8", "Developing": "#fff4d6", "Supported understanding": "#fdf0c8", "Demonstrated independently": "#e3f0fb", "Secure mastery": "#dff3e4", "Retention confirmed": "#c9ead3" };

  function el(tag, cls, text, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    return n;
  }
  const day = d => (d ? new Date(d + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "");
  const today = () => new Date().toISOString().slice(0, 10);
  let getToken = null, box = null, target = null;
  async function api(method, path, body, base = "/api/mastery") {
    const headers = { "Content-Type": "application/json" };
    if (getToken) { const t = await getToken(); if (t) headers.Authorization = "Bearer " + t; }
    const r = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }

  function container() {
    if (box) return box;
    const host = target || document.getElementById("assessments");
    if (!host) return null;
    const card = el("section", "card", null, { id: "masteryCard", style: "margin-bottom:14px" });
    const head = el("div", "sectionhead");
    head.append(el("h2", null, "Skills and mastery"), el("span", "tagline", "Worked out from the evidence, never from one answer"));
    const refresh = el("button", "btn light", "Refresh", { type: "button" });
    refresh.addEventListener("click", load);
    head.append(refresh);
    box = el("div", null, null, { id: "masterySkills" });
    card.append(head, box);
    const after = host.querySelector("#tutorSessionsCard") || host.querySelector("#aiCheckInsCard");
    if (after) after.after(card); else host.prepend(card);
    return box;
  }

  function legend(statuses, meaning) {
    const d = el("details");
    d.append(el("summary", null, "What the labels mean"));
    for (const s of statuses) {
      const p = el("p", null, null, { style: "margin:4px 0" });
      p.append(el("span", "pill", s, { style: `background:${COLOURS[s]};padding:2px 8px;border-radius:12px;margin-right:6px` }), document.createTextNode(meaning[s]));
      d.append(p);
    }
    d.append(el("p", "sub", "A right answer after a hint or explanation counts as learning with help, not independent mastery. Mastery needs several independent answers, on different days at least a week apart. Each skill gets a recall check: 2, 7, 21 and then 60 days after it was last shown on their own, or the next day after a miss."));
    return d;
  }

  // Mastery Framework: where the learner is in each strand (docs/MASTERY_FRAMEWORK.md).
  const EVIDENCE = { none: "no evidence yet", partial: "partial evidence", full: "evidence for every objective at this stage" };
  function strandBlock(subjects, stages) {
    const wrap = el("div", null, null, { "data-mastery-strands": "1", style: "margin:8px 0 12px" });
    wrap.append(el("p", "sub", "Mastery Framework: the stage each strand is working at. A stage is secure when every objective in it is at least demonstrated independently and half are at secure mastery or above. Stages are not school grades."));
    const stageName = n => { const st = (stages || []).find(x => x.n === n); return st ? `Stage ${n} ${st.name}` : `Stage ${n}`; };
    for (const sub of subjects) {
      const seen = sub.strands.filter(x => x.evidence !== "none");
      const tw = el("div", "tablewrap");
      const table = el("table");
      const hr = el("tr");
      for (const h of [sub.subject + ": strand", "Working at", "Secure", "Evidence"]) hr.append(el("th", null, h));
      table.append(el("thead"), el("tbody"));
      table.tHead.append(hr);
      for (const x of seen) {
        const tr = el("tr", null, null, { "data-strand": x.strand });
        tr.append(el("td", null, x.strand), el("td", null, x.working_stage ? stageName(x.working_stage) : "All four stages secure"),
          el("td", null, x.secure_stages.length ? x.secure_stages.map(stageName).join(", ") : "None yet"), el("td", null, EVIDENCE[x.evidence] || x.evidence));
        table.tBodies[0].append(tr);
      }
      tw.append(table);
      wrap.append(tw);
      const missing = sub.strands.length - seen.length;
      if (missing) wrap.append(el("p", "sub", `${missing} other ${sub.subject} strand(s) not assessed yet.`));
    }
    return wrap;
  }

  // Recording what a parent or teacher saw away from the screen (migration 015).
  function observationBlock(learner, observations) {
    const d = el("details", null, null, { "data-observations": learner.name, style: "margin:6px 0 10px" });
    d.append(el("summary", null, `Observations (${observations.length}): record what you saw ${learner.name} do away from the screen`));
    d.append(el("p", "sub", "For things a typed check-in cannot show, such as reading aloud, a practical task or explaining out loud. Say how much help you gave. An observation counts toward a skill, but Secure mastery also needs at least one success on their own in an AI check-in or tutor session. Observations cannot be edited: if one is wrong, add a new one."));
    const form = el("form", null, null, { "data-observation-form": learner.id, style: "display:grid;gap:6px;max-width:640px" });
    const subject = el("select", null, null, { "aria-label": "Subject" });
    const objective = el("select", null, null, { "aria-label": "Skill" });
    const date = el("input", null, null, { type: "date", "aria-label": "Date seen", value: today(), max: today() });
    const result = el("select", null, null, { "aria-label": "How it went" });
    const support = el("select", null, null, { "aria-label": "Help given" });
    const note = el("textarea", null, null, { rows: "2", maxlength: "1000", placeholder: "What did you see? (for example: read the page aloud, stopped at two long words)", "aria-label": "Note" });
    for (const [v, t] of RESULT_CHOICES) result.append(el("option", null, t, { value: v }));
    for (const [v, t] of SUPPORT_CHOICES) support.append(el("option", null, t, { value: v }));
    const fill = () => {
      objective.replaceChildren();
      for (const o of (framework?.objectives || []).filter(o => o.subject === subject.value))
        objective.append(el("option", null, `Stage ${o.stage} · ${o.strand}: ${o.text}`, { value: o.id }));
    };
    for (const sub of framework?.subjects || []) subject.append(el("option", null, sub.name, { value: sub.name }));
    subject.addEventListener("change", fill);
    fill();
    const save = el("button", "btn", "Save observation", { type: "submit" });
    const msg = el("span", "sub", null, { role: "status" });
    form.append(subject, objective, el("label", "sub", "Date seen"), date, result, support, note, el("div", null, null), msg);
    form.lastChild.previousSibling.append(save);
    form.addEventListener("submit", async e => {
      e.preventDefault();
      save.disabled = true; msg.textContent = "";
      try {
        await api("POST", "/" + learner.id + "/observations", { objective_id: objective.value, observed_on: date.value, result: result.value, support: support.value, note: note.value });
        load();
      } catch (err) { msg.textContent = err.message; save.disabled = false; }
    });
    d.append(form);
    if (observations.length) {
      const list = el("div", null, null, { style: "margin-top:8px" });
      for (const o of observations) {
        const row = el("div", "sub", null, { "data-observation": o.id, style: "margin:4px 0" });
        row.append(el("strong", null, `${day(o.observed_on)} · ${o.subject}: `), document.createTextNode(`${o.objective} · ${(RESULT_CHOICES.find(x => x[0] === o.result) || [, o.result])[1].toLowerCase()}, ${(SUPPORT_CHOICES.find(x => x[0] === o.support) || [, o.support])[1].toLowerCase()} · recorded by the ${o.recorder_role}` + (o.note ? ` · "${o.note}"` : "")));
        list.append(row);
      }
      d.append(list);
    }
    return d;
  }

  // The teacher's decision on a skill (027): confirm the evidence's level,
  // lower it with a reason, ask for more practice, or ask for a re-check.
  // A level can't be raised by hand. Parents read decisions; they don't make them.
  const STATUS_ORDER = ["Not assessed", "Introduced", "Developing", "Supported understanding", "Demonstrated independently", "Secure mastery", "Retention confirmed"];
  function decisionLine(s) {
    const d = s.teacher_decision;
    if (!d) return null;
    if (d.stale) return el("div", "sub", `New evidence since the teacher's decision on ${day(String(d.at).slice(0, 10))}, so the evidence's level shows again.`, { "data-decision": "stale" });
    const text = d.kind === "lower" ? `The teacher set this to ${d.teacher_status} (the evidence shows ${s.ai_status}): ${d.reason}`
      : d.kind === "more_practice" ? `The teacher asked for more practice: ${d.reason}` : "Confirmed by the teacher" + (d.reason ? `: ${d.reason}` : ".");
    return el("div", "sub", text, { "data-decision": d.kind, style: "font-weight:600;margin-top:4px" });
  }
  function decideBlock(learner, s, history) {
    const d = el("details", null, null, { "data-decide": s.subject + "|" + s.skill_key });
    d.append(el("summary", null, "Decide"));
    const evidenceLevel = s.ai_status || s.status;
    const msg = el("p", "sub", null, { role: "status", style: "min-height:1.2em;margin:4px 0;color:#a33" });
    const send = async (btn, body) => {
      btn.disabled = true; msg.textContent = "";
      try { await api("POST", "/" + learner.id + "/decisions", { subject: s.subject, skill_key: s.skill_key, ...body }); load(); }
      catch (e) { msg.textContent = e.message; btn.disabled = false; }
    };
    const reason = el("input", "field", null, { maxlength: "1000", placeholder: "Reason or what to practise", "aria-label": "Reason" });
    const ok = el("button", "btn light", "Confirm level", { type: "button", "data-decide-confirm": "" });
    ok.addEventListener("click", () => send(ok, { decision: "confirm", reason: reason.value }));
    const below = STATUS_ORDER.slice(1, STATUS_ORDER.indexOf(evidenceLevel));
    const lowerTo = el("select", "field", null, { "aria-label": "Lower to", style: "max-width:180px" });
    for (const x of below) lowerTo.append(el("option", null, x, { value: x }));
    const lower = el("button", "btn ghost", "Lower the level", { type: "button", "data-decide-lower": "" });
    lower.addEventListener("click", () => send(lower, { decision: "lower", teacher_status: lowerTo.value, reason: reason.value }));
    const more = el("button", "btn ghost", "Ask for more practice", { type: "button", "data-decide-more": "" });
    more.addEventListener("click", () => send(more, { decision: "more_practice", reason: reason.value }));
    const recheck = el("button", "btn ghost", "Ask for a re-check", { type: "button", "data-decide-recheck": "" });
    recheck.addEventListener("click", async () => {
      recheck.disabled = true; msg.textContent = "";
      try { await api("POST", "/requests", { student_id: learner.id, subject: s.subject, note: "Re-check: " + s.skill }, "/api/assessments"); msg.style.color = ""; msg.textContent = "Asked. " + learner.name + " sees it on their check-ins."; }
      catch (e) { msg.textContent = e.message; recheck.disabled = false; }
    });
    const row = el("div", "formactions", null, { style: "flex-wrap:wrap" });
    row.append(ok);
    if (below.length) row.append(lowerTo, lower);
    row.append(more, recheck);
    d.append(el("p", "sub", `The evidence shows ${evidenceLevel}. You can confirm it, lower it (say why), or ask for more practice or a re-check. A level can't be raised by hand: record an observation or ask for a re-check instead.`), reason, row, msg);
    if (history.length) {
      const h = el("div", "sub", null, { style: "margin-top:6px" });
      h.append(el("strong", null, "Earlier decisions"));
      for (const x of history) h.append(el("div", null, `${day(String(x.created_at).slice(0, 10))} · ${x.decision === "lower" ? "lowered to " + x.teacher_status : x.decision === "more_practice" ? "more practice" : "confirmed " + x.ai_status}${x.reason ? ": " + x.reason : ""}`));
      d.append(h);
    }
    return d;
  }

  function learnerBlock(learner, skills, strands, stages, observations, decisions = []) {
    const wrap = el("div", null, null, { "data-mastery-learner": learner.name, style: "margin:14px 0" });
    const head = el("div", "sectionhead");
    head.append(el("h3", null, learner.name, { style: "margin:0;font-size:16px" }));
    const recalc = el("button", "btn ghost", "Recalculate", { type: "button" });
    const msg = el("span", "sub");
    recalc.addEventListener("click", async () => {
      recalc.disabled = true;
      try { await api("POST", "/" + learner.id + "/refresh"); load(); }
      catch (e) { msg.textContent = e.message; recalc.disabled = false; }
    });
    head.append(recalc, msg);
    wrap.append(head);
    if (framework) wrap.append(observationBlock(learner, observations || []));
    if (!skills.length) { wrap.append(el("p", "empty", "No evidence yet. Skills appear here after an approved check-in, a tutor session or an observation.")); return wrap; }
    const due = skills.filter(s => s.next_review && s.next_review <= today()).length;
    const counts = {};
    for (const s of skills) counts[s.status] = (counts[s.status] || 0) + 1;
    if (strands && strands.length) wrap.append(strandBlock(strands, stages));
    wrap.append(el("p", "sub", Object.entries(counts).map(([k, v]) => `${v} ${k.toLowerCase()}`).join(", ") + (due ? `. ${due} due for a recall check.` : ".")));
    const tw = el("div", "tablewrap");
    const table = el("table");
    const hr = el("tr");
    for (const h of ["Subject", "Skill", "Status", "On own / with help / not yet", "Last checked", "Recall check", "Why"]) hr.append(el("th", null, h));
    table.append(el("thead"), el("tbody"));
    table.tHead.append(hr);
    for (const s of skills) {
      const tr = el("tr", null, null, { "data-skill": s.skill });
      const status = el("td");
      status.append(el("span", null, s.status, { style: `background:${COLOURS[s.status] || "#eee"};padding:2px 8px;border-radius:12px;white-space:nowrap` }));
      const dl = decisionLine(s);
      if (dl) status.append(dl);
      if (learner.canDecide && s.status !== "Not assessed" && (s.ai_status || s.status) !== "Not assessed") {
        status.append(decideBlock(learner, s, decisions.filter(x => x.subject === s.subject && x.skill_key === s.skill_key)));
      }
      const why = el("td");
      why.append(document.createTextNode(s.reason || ""));
      if ((s.evidence || []).length) {
        const d = el("details");
        d.append(el("summary", null, `${s.evidence.length} attempt(s)`));
        for (const e of s.evidence) d.append(el("div", "sub", `${day(e.date)} · ${SOURCE[e.source] || "approved check-in"} · ${RESULT[e.result] || e.result} ${SUPPORT[e.support] || e.support || ""}`));
        why.append(d);
      }
      const isDue = s.next_review && s.next_review <= today();
      const skillCell = el("td", null, s.skill);
      if (/^[a-z_]+\.[a-z_]+\.\d+\.\d+$/.test(s.skill_key || "")) skillCell.append(el("div", "sub", s.skill_key));
      tr.append(el("td", null, s.subject), skillCell, status,
        el("td", null, `${s.independent_count} / ${s.supported_count} / ${s.not_yet_count}`),
        el("td", null, day(s.last_checked)), el("td", null, isDue ? "Due now" : day(s.next_review), isDue ? { style: "font-weight:650" } : {}), why);
      table.tBodies[0].append(tr);
    }
    tw.append(table);
    wrap.append(tw);
    return wrap;
  }

  async function load() {
    const t = container();
    if (!t) return;
    if (!(window.ZIVORA_CONFIG && window.ZIVORA_CONFIG.supabaseUrl)) {
      t.replaceChildren(el("p", "empty", "Skills and mastery need the family account (open Zivora from its web address)."));
      return;
    }
    try {
      const [data, fw] = await Promise.all([api("GET", "/review"), framework ? Promise.resolve(framework) : api("GET", "/framework").catch(() => null)]);
      framework = fw;
      const parts = [legend(data.statuses, data.meaning)];
      if (!data.learners.length) parts.push(el("p", "empty", "No learners yet."));
      for (const l of data.learners) parts.push(learnerBlock(l, data.skills.filter(s => s.student_id === l.id), ((data.strands || []).find(x => x.student_id === l.id) || {}).subjects, data.stages, (data.observations || []).filter(o => o.student_id === l.id), (data.decisions || []).filter(x => x.student_id === l.id)));
      t.replaceChildren(...parts);
    } catch (e) {
      t.replaceChildren(el("p", "empty", e.message));
    }
  }

  function mount(element, tokenGetter) {
    target = element; getToken = tokenGetter; box = null;
    return load();
  }
  const original = window.show;
  if (typeof original === "function") {
    window.show = function (id) { const r = original.apply(this, arguments); if (id === "assessments") load(); return r; };
  }
  window.ZivoraMasteryReview = { load, mount };
})();
