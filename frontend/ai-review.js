// AI check-ins, for the parent dashboard and the teacher page. Children take
// check-ins in their own learner space. Parents see each result here; the
// learner's assigned teacher can change any mark the AI gave and approves it
// (it then becomes an assessment record) or discards it.
// All text from the AI or a child is set with textContent.
(function () {
  const LEVEL_AGES = { A: "5-6", B: "6-7", C: "7-8", D: "8-9", E: "9-10", F: "10-11", G: "11-12", H: "12-13" };
  const MARKS = [["correct", "✓ on their own"], ["supported", "S with a hint"], ["not_yet", "✗ not yet"]];
  const SIGN = { correct: "✓", supported: "S", not_yet: "✗" };
  const RESULT_TEXT = { correct: "Correct", partially_correct: "Partly correct", incorrect: "Incorrect", not_attempted: "Not attempted" };
  const SUPPORT_TEXT = { independent: "independent", prompt: "after a prompt", hint: "with a hint", explanation: "after an explanation", not_yet_able: "not yet able" };
  const PARTS = [["current_level", "Current level"], ["strengths", "Strengths"], ["weaknesses", "Weaknesses"], ["knowledge_gaps", "Knowledge gaps"],
    ["independent_learning", "Independent learning"], ["recommended_start", "Recommended starting level"], ["targets", "Targets for the next 6 weeks"]];
  const STATUS = { in_progress: "In progress", awaiting_review: "Waiting for the teacher's review", approved: "Approved by the teacher", discarded: "Discarded by the teacher" };
  const level = l => (l ? `Level ${l} (about age ${LEVEL_AGES[l]})` : "Not yet secure at Level A");

  function el(tag, cls, text, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    return n;
  }
  let getToken = null;   // the teacher page passes its own sign-in; the dashboard's fetch adds the parent's
  async function api(method, path, body) {
    const headers = { "Content-Type": "application/json" };
    if (getToken) { const t = await getToken(); if (t) headers.Authorization = "Bearer " + t; }
    const r = await fetch("/api/assessments" + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }
  const when = t => (t ? new Date(t).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

  let box = null, target = null;
  function container() {
    if (box) return box;
    const host = target || document.getElementById("assessments");
    if (!host) return null;
    const card = el("section", "card", null, { id: "aiCheckInsCard", style: "margin-bottom:14px" });
    const head = el("div", "sectionhead");
    head.append(el("h2", null, "AI check-ins"), el("span", "tagline", "Every assessment is run by Zivora's AI"));
    const refresh = el("button", "btn light", "Refresh", { type: "button" });
    refresh.addEventListener("click", load);
    head.append(refresh);
    box = el("div", null, null, { id: "aiCheckIns" });
    card.append(head, el("p", "empty", "Children take check-ins in their own learner space (they sign in at /learner.html). The AI asks the questions, adjusts the level and marks each answer. Children never see marks or results. The learner's teacher checks the marks and approves each result."),
      el("p", "sub", "Check-ins cover Mathematics, English, Logical reasoning, Science, Coding & technology, Creativity, Life skills, Urdu, Pakistan Studies and (if you choose it) Islamic studies, typed or spoken (English or Urdu; spoken answers are marked \u201cspoken\u201d). Reading aloud, recitation and hands-on tasks come later."), box);
    host.prepend(card);
    return box;
  }

  function msgLine() { return el("p", null, null, { style: "min-height:1.3em;color:#a33;margin:6px 0 0" }); }

  function birthDateRow(learner) {
    const row = el("div", "task", null, { "data-learner": learner.name });
    const text = el("span", "tasktext");
    text.append(el("strong", null, learner.name), el("small", null, "Add a birth date so check-ins start at the right level."));
    const input = el("input", "field", null, { type: "date", style: "width:170px;flex:0 0 170px;margin:0 8px", "aria-label": "Birth date for " + learner.name });
    const save = el("button", "btn light", "Save", { type: "button" });
    const msg = msgLine();
    save.addEventListener("click", async () => {
      try { await api("POST", "/learners/" + learner.id + "/birth-date", { date_of_birth: input.value }); load(); }
      catch (e) { msg.textContent = e.message; }
    });
    row.append(text, input, save, msg);
    return row;
  }

  // Optional subjects (Islamic studies): the learner's teacher chooses, after asking the family.
  function optionalSubjectsBlock(learners, subjects) {
    const wrap = el("div", null, null, { id: "optionalSubjects", style: "margin:8px 0 12px" });
    wrap.append(el("p", "sub", "Optional subjects: Islamic studies is offered in the tutor, check-ins and pathways only for the children ticked here. It teaches and checks knowledge and understanding, never a child's faith or practice."));
    for (const l of learners) for (const subject of subjects) {
      const label = el("label", null, null, { style: "display:inline-flex;align-items:center;gap:6px;margin:4px 16px 4px 0" });
      const box = el("input", null, null, { type: "checkbox", "data-optional": l.name + "|" + subject, "aria-label": subject + " for " + l.name });
      box.checked = (l.optional_subjects || []).includes(subject);
      const msg = el("span", "sub");
      box.addEventListener("change", async () => {
        box.disabled = true;
        try { await api("POST", "/learners/" + l.id + "/optional-subjects", { subject, on: box.checked }); msg.textContent = box.checked ? "On" : "Off"; }
        catch (e) { box.checked = !box.checked; msg.textContent = e.message; }
        box.disabled = false;
      });
      label.append(box, document.createTextNode(`${l.name}: ${subject}`), msg);
      wrap.append(label);
    }
    return wrap;
  }

  function checkInCard(c, names, autoApprove) {
    const s = (c.result && c.result.summary) || null;
    const report = (c.result && c.result.report) || null;
    const card = el("div", "card", null, { "data-checkin": c.id, style: "margin:12px 0;padding:16px" });
    const head = el("div", "sectionhead");
    head.append(el("h3", null, `${names[c.student_id] || "Learner"} · ${c.subject}`, { style: "margin:0;font-size:16px" }),
      el("span", "tagline", `${c.status === "awaiting_review" && c.canReview ? "Waiting for your review" : STATUS[c.status] || c.status} · ${when(c.finished_at || c.started_at)}`));
    card.append(head);
    if (c.wellbeing_flag) card.append(el("div", "note", "⚠ Stopped early because the child seemed upset: " + c.wellbeing_flag, { style: "border-color:#d9a; background:#fff4f4" }));
    if (c.status === "in_progress") {
      card.append(el("p", "empty", `In progress: ${c.items.length} question(s) answered so far.`));
      return card;
    }
    if (s) {
      card.append(el("p", null, `Secure: ${level(s.secureLevel)}.` + (s.supportedLevel && s.supportedLevel !== s.secureLevel ? ` With support: ${level(s.supportedLevel)}.` : "") +
        ` ${s.questions} questions: ${s.counts.correct} ✓, ${s.counts.supported} S, ${s.counts.not_yet} ✗` + (s.score != null ? ` (${s.score}%)` : "") + `. ${s.confidence}.`));
    }
    if (c.end_reason) card.append(el("p", "sub", "Ended: " + c.end_reason + "."));
    if (report) {
      const list = el("div");
      for (const [k, label] of PARTS) if (report[k]) {
        const p = el("p", null, null, { style: "margin:4px 0" });
        p.append(el("strong", null, label + ": "), document.createTextNode(report[k]));
        list.append(p);
      }
      card.append(list);
    }
    const editable = c.status === "awaiting_review" && c.canReview;
    const selects = {};
    if (c.items.length) {
      const wrap = el("div", "tablewrap");
      const table = el("table");
      const hr = el("tr");
      for (const h of ["#", "Level", "Question", "Answer", "Result and help", "AI note", "Mark"]) hr.append(el("th", null, h));
      table.append(el("thead"), el("tbody"));
      table.tHead.append(hr);
      for (const i of c.items) {
        const tr = el("tr");
        tr.append(el("td", null, String(i.n)), el("td", null, i.level), el("td", null, i.question, { style: "white-space:pre-wrap" }),
          el("td", null, (i.answers || []).join(" / ") + (i.spoken ? " (spoken" + (i.lang === "ur" ? ", Urdu" : "") + ")" : "")),
          el("td", null, [RESULT_TEXT[i.result], SUPPORT_TEXT[i.support]].filter(Boolean).join(", ")),
          el("td", null, (i.recheck_of ? "Recheck of question " + i.recheck_of + ". " : "") + (i.objective ? i.objective + ". " : "") + (i.note || "")
            + (i.explanation ? " Zivora then explained: \u201c" + i.explanation + "\u201d" : "")));
        const td = el("td");
        if (editable) {
          const sel = el("select", "field", null, { "aria-label": "Mark for question " + i.n, "data-n": String(i.n) });
          for (const [v, label] of MARKS) { const o = el("option", null, label, { value: v }); if (v === i.mark) o.selected = true; sel.append(o); }
          selects[i.n] = sel;
          td.append(sel);
        } else td.textContent = SIGN[i.mark] + (i.ai_mark ? ` (AI said ${SIGN[i.ai_mark]})` : "");
        tr.append(td);
        table.tBodies[0].append(tr);
      }
      wrap.append(table);
      card.append(wrap);
    }
    if (c.review_note) card.append(el("p", "sub", "Teacher's note: " + c.review_note));
    if (c.canReview && (c.status === "approved" || c.status === "discarded") && !openAsk(c.student_id, c.subject)) {
      const again = el("button", "btn light", "Ask for a re-check", { type: "button", "data-recheck": c.id });
      const msg = msgLine();
      again.addEventListener("click", async () => {
        again.disabled = true;
        try { await api("POST", "/requests", { student_id: c.student_id, subject: c.subject, after_assessment_id: c.id }); load(); }
        catch (e) { msg.textContent = e.message; again.disabled = false; }
      });
      card.append(el("p", "sub", "Not sure the result shows what they can do on their own? Ask for a fresh check-in in this subject."), again, msg);
    }
    const nothingToCount = !s || !s.questions;
    if (editable) {
      const note = el("textarea", "field", null, { rows: "2", placeholder: "Optional note (added to the record)", "aria-label": "Review note" });
      const approve = el("button", "btn", "Approve result", { type: "button" });
      const discard = el("button", "btn ghost", nothingToCount ? "Mark as seen" : "Discard", { type: "button" });
      if (nothingToCount) approve.hidden = true;   // no answers: nothing to count as an assessment
      const msg = msgLine();
      const go = async action => {
        approve.disabled = discard.disabled = true;
        const marks = {};
        for (const [n, sel] of Object.entries(selects)) marks[n] = sel.value;
        try {
          await api("POST", "/" + c.id + "/review", { action, marks, note: note.value });
          if (action === "approve" && window.ZivoraCloud) window.ZivoraCloud.refresh();
          load();
        } catch (e) { msg.textContent = e.message; approve.disabled = discard.disabled = false; }
      };
      approve.addEventListener("click", () => go("approve"));
      discard.addEventListener("click", () => { if (nothingToCount || confirm("Discard this check-in? It will not count as an assessment.")) go("discard"); });
      const actions = el("div", "formactions");
      actions.append(approve, discard);
      card.append(el("p", "sub", nothingToCount ? "No questions were answered, so there is nothing to count." : "Change any mark you disagree with, then approve. Approved results are saved as assessment records and used for plans."), note, actions, msg);
    }
    return card;
  }

  // Check-in requests (026): the teacher asks a learner for a check-in or a
  // re-check; the child sees only the subject in their learner space.
  let requests = [];
  const openAsk = (sid, subject) => requests.some(r => r.student_id === sid && r.subject === subject && r.status === "open");
  const REQ = { open: "waiting for the learner", done: "started", cancelled: "cancelled" };
  function requestsBlock(data, names) {
    const teaching = data.learners.filter(l => l.canReview);
    const shown = requests.filter(r => r.status === "open" || (r.closed_at && Date.now() - Date.parse(r.closed_at) < 14 * 86400000));
    if (!teaching.length && !shown.length) return null;
    const wrap = el("div", "note", null, { id: "checkInRequests", style: "margin:8px 0 12px" });
    wrap.append(el("strong", null, "Check-in requests"));
    for (const r of shown) {
      const row = el("p", null, `${names[r.student_id] || "Learner"} · ${r.subject} · ${r.kind === "re-check" ? "re-check" : "check-in"} · ${REQ[r.status] || r.status}` + (r.note ? ` · ${r.note}` : ""), { "data-request": r.status, style: "margin:4px 0" });
      if (r.status === "open" && teaching.some(l => l.id === r.student_id)) {
        const x = el("button", "btn ghost", "Cancel", { type: "button", style: "margin-left:8px;padding:3px 10px" });
        x.addEventListener("click", async () => { x.disabled = true; try { await api("POST", "/requests/" + r.id + "/cancel"); load(); } catch { x.disabled = false; } });
        row.append(x);
      }
      wrap.append(row);
    }
    if (!shown.length) wrap.append(el("p", "sub", "None open.", { style: "margin:4px 0" }));
    if (teaching.length) {
      const f = el("form", null, null, { "data-ask-checkin": "", style: "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:6px" });
      const who = el("select", "field", null, { "aria-label": "Learner", style: "max-width:180px" });
      for (const l of teaching) who.append(el("option", null, l.name, { value: l.id }));
      const subject = el("select", "field", null, { "aria-label": "Subject", style: "max-width:200px" });
      for (const x of data.subjects || []) subject.append(el("option", null, x, { value: x }));
      const note = el("input", "field", null, { maxlength: "500", placeholder: "Note for you and the parents (the child doesn't see it)", "aria-label": "Note", style: "flex:1;min-width:200px" });
      const go = el("button", "btn light", "Ask for a check-in", { type: "submit" });
      const msg = msgLine();
      f.append(who, subject, note, go);
      f.addEventListener("submit", async e => {
        e.preventDefault(); go.disabled = true; msg.textContent = "";
        try { await api("POST", "/requests", { student_id: who.value, subject: subject.value, note: note.value }); load(); }
        catch (err) { msg.textContent = err.message; go.disabled = false; }
      });
      wrap.append(f, msg, el("p", "sub", "The learner sees \u201cYour teacher asked for this one\u201d on that subject. The request closes when they start it.", { style: "margin:4px 0 0" }));
    }
    return wrap;
  }

  async function load() {
    const target = container();
    if (!target) return;
    if (!(window.ZIVORA_CONFIG && window.ZIVORA_CONFIG.supabaseUrl)) {
      target.replaceChildren(el("p", "empty", "AI check-ins need the family account (open Zivora from its web address)."));
      return;
    }
    try {
      const data = await api("GET", "/review");
      const names = Object.fromEntries(data.learners.map(l => [l.id, l.name]));
      requests = data.requests || [];
      const parts = [];
      if (!data.ready) parts.push(el("div", "note", "Check-ins are not switched on for this server yet (it needs the AI key and the server key)."));
      if (data.isParent) {
        const noLogin = data.learners.filter(l => !l.hasLogin).map(l => l.name);
        if (noLogin.length) parts.push(el("p", "sub", `No login yet: ${noLogin.join(", ")}. Use "Learner logins" at the bottom right to make one.`));
        const noTeacher = data.learners.filter(l => !l.canReview).length && data.checkIns.some(c => c.status === "awaiting_review" && !c.canReview);
        if (noTeacher) parts.push(el("p", "sub", "Results are approved by each learner's teacher. They wait here until the teacher reviews them."));
        const missing = data.learners.filter(l => !l.date_of_birth && !l.canReview).map(l => l.name);
        if (missing.length) parts.push(el("p", "sub", `No birth date yet: ${missing.join(", ")}. The teacher adds it.`));
      } else if (!data.learners.length) parts.push(el("p", "empty", "No learners are assigned to you yet."));
      // Child details (birth date, optional subjects) are set by the learner's teacher or an admin, never by parents.
      const teaching = data.learners.filter(l => l.canReview);
      for (const l of teaching.filter(l => !l.date_of_birth)) parts.push(birthDateRow(l));
      if (teaching.length && (data.optionalSubjects || []).length) parts.push(optionalSubjectsBlock(teaching, data.optionalSubjects));
      const asks = requestsBlock(data, names);
      if (asks) parts.push(asks);
      const order = { awaiting_review: 0, in_progress: 1, approved: 2, discarded: 3 };
      const list = data.checkIns.slice().sort((a, b) => (order[a.status] - order[b.status]) || (b.started_at > a.started_at ? 1 : -1));
      if (!list.length) parts.push(el("p", "empty", "No check-ins yet."));
      for (const c of list) parts.push(checkInCard(c, names, data.autoApprove));
      target.replaceChildren(...parts);
    } catch (e) {
      target.replaceChildren(el("p", "empty", e.message));
    }
  }

  // Teacher page: show the check-ins inside `element`, signing requests with getToken().
  function mount(element, tokenGetter) {
    target = element; getToken = tokenGetter; box = null;
    return load();
  }

  // Parent dashboard: load when the Assessments page opens.
  const original = window.show;
  if (typeof original === "function") {
    window.show = function (id) { const r = original.apply(this, arguments); if (id === "assessments") load(); return r; };
  }
  window.ZivoraAiReview = { load, mount };
})();
