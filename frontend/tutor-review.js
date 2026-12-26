// Tutor sessions, for the parent dashboard and the teacher page: what each
// child learned with the AI tutor, what they did on their own and with help,
// and where the next session will start. Read-only.
// All text from the AI or a child is set with textContent.
(function () {
  const PARTS = [["worked_on", "What we worked on"], ["independent", "Done on their own"], ["with_help", "Done with help"],
    ["misconceptions", "Misconceptions or gaps"], ["engagement", "Engagement and wellbeing"], ["next_step", "Recommended next step"],
    ["evidence_strength", "How much evidence"]];
  const RESULT = { correct: "Correct", partially_correct: "Partly correct", incorrect: "Incorrect", not_attempted: "Not attempted", unclear: "Unclear" };
  const SUPPORT = { independent: "independent", prompt: "after a prompt", hint: "with a hint", explanation: "after an explanation", worked_example: "after a worked example" };

  function el(tag, cls, text, attrs) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    return n;
  }
  const num = v => (Number.isFinite(Number(v)) ? String(Math.round(Number(v))) : "-");
  function pronLine(p) {
    if (p.status !== "Success") return "Pronunciation check of \"" + (p.ref || "") + "\": not heard clearly";
    const words = Array.isArray(p.practise) && p.practise.length ? "; to practise: " + p.practise.join(", ") : "; all words clear";
    return "Pronunciation check of \"" + (p.ref || "") + "\": overall " + num(p.overall) + ", accuracy " + num(p.accuracy) + ", fluency " + num(p.fluency) + ", completeness " + num(p.completeness) + " (out of 100)" + words;
  }
  const when = t => (t ? new Date(t).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  let getToken = null, box = null, target = null;
  async function api(path) {
    const headers = {};
    if (getToken) { const t = await getToken(); if (t) headers.Authorization = "Bearer " + t; }
    const r = await fetch("/api/tutor-sessions" + path, { headers });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || "Something went wrong. Please try again.");
    return data;
  }

  function container() {
    if (box) return box;
    const host = target || document.getElementById("assessments");
    if (!host) return null;
    const card = el("section", "card", null, { id: "tutorSessionsCard", style: "margin-bottom:14px" });
    const head = el("div", "sectionhead");
    head.append(el("h2", null, "Tutor sessions"), el("span", "tagline", "What each child learned with Zivora's AI tutor"));
    const refresh = el("button", "btn light", "Refresh", { type: "button" });
    refresh.addEventListener("click", load);
    head.append(refresh);
    box = el("div", null, null, { id: "tutorSessions" });
    card.append(head, el("p", "empty", "Children learn with the tutor in their own learner space. The tutor starts from the last session's next step, records each attempt with the help it gave, and writes a summary at the end. These sessions are teaching, not assessments: help that worked is shown as supported learning."), box);
    const checkIns = host.querySelector("#aiCheckInsCard");
    if (checkIns) checkIns.after(card); else host.prepend(card);
    return box;
  }

  function sessionCard(s, names) {
    const card = el("div", "card", null, { "data-tutor-session": s.id, style: "margin:12px 0;padding:16px" });
    const head = el("div", "sectionhead");
    head.append(el("h3", null, `${names[s.student_id] || "Learner"} · ${s.subject}`, { style: "margin:0;font-size:16px" }),
      el("span", "tagline", `${s.status === "open" ? "In progress" : "Finished"} · ${when(s.started_at)}`));
    card.append(head);
    if (s.wellbeing_flag) card.append(el("div", "note", "⚠ Wellbeing: " + s.wellbeing_flag, { style: "border-color:#d9a; background:#fff4f4" }));
    if (s.goal) { const p = el("p", null, null, { style: "margin:4px 0" }); p.append(el("strong", null, "Goal: "), document.createTextNode(s.goal)); card.append(p); }
    const c = s.summary && s.summary.counts;
    const ev = s.evidence || [];
    const ind = c ? c.independent : ev.filter(e => e.result === "correct" && e.support === "independent").length;
    const sup = c ? c.supported : ev.filter(e => e.result === "correct" && e.support !== "independent").length;
    card.append(el("p", "sub", `${ev.length} attempt(s): ${ind} right on their own, ${sup} right with help, ${ev.length - ind - sup} not yet. ${s.learner_messages} message(s).` + (s.end_reason ? ` Ended: ${s.end_reason}.` : "")));
    for (const [k, label] of PARTS) if (s.summary && s.summary[k]) {
      const p = el("p", null, null, { style: "margin:4px 0" });
      p.append(el("strong", null, label + ": "), document.createTextNode(s.summary[k]));
      card.append(p);
    }
    if (s.continuation_point) {
      const p = el("p", null, null, { style: "margin:4px 0" });
      p.append(el("strong", null, "Next session starts with: "), document.createTextNode(s.continuation_point));
      card.append(p);
    }
    if (ev.length) {
      const d = el("details");
      d.append(el("summary", null, "Attempts"));
      const wrap = el("div", "tablewrap");
      const table = el("table");
      const hr = el("tr");
      for (const h of ["Skill", "Task", "Answer", "Result", "Help", "Note"]) hr.append(el("th", null, h));
      table.append(el("thead"), el("tbody"));
      table.tHead.append(hr);
      for (const e of ev) {
        const tr = el("tr");
        for (const v of [e.objective, e.task, e.response, RESULT[e.result] || e.result, SUPPORT[e.support] || e.support, e.note]) tr.append(el("td", null, v || "", { style: "white-space:pre-wrap" }));
        table.tBodies[0].append(tr);
      }
      wrap.append(table);
      d.append(wrap);
      card.append(d);
    }
    if ((s.transcript || []).length) {
      const d = el("details");
      d.append(el("summary", null, "Conversation"));
      for (const m of s.transcript) {
        const p = el("p", null, null, { style: "margin:4px 0;white-space:pre-wrap" });
        p.append(el("strong", null, (m.role === "assistant" ? "Zivora" : (names[s.student_id] || "Learner") + (m.via === "voice" ? " (spoken)" : "")) + ": "), document.createTextNode(m.text));
        d.append(p);
        // Spoken English: the sentence the child was asked to say back, and
        // Azure's pronunciation scores (for parents and teachers only).
        if (typeof m.say_it === "string" && m.say_it) d.append(el("p", "sub", "Say it like me: " + m.say_it, { style: "margin:0 0 4px 16px" }));
        if (m.pron && typeof m.pron === "object") d.append(el("p", "sub", pronLine(m.pron), { style: "margin:0 0 4px 16px", "data-pronunciation": "" }));
        // An outside resource the tutor offered (Curriculum Map). Offered only:
        // Zivora can't see whether the learner used it.
        if (m.resource && m.resource.title) {
          const r = el("p", null, null, { style: "margin:0 0 4px 16px", "data-offered-resource": m.resource.id || "" });
          r.append(document.createTextNode("Offered: " + (m.resource.provider ? m.resource.provider + ", " : "") + m.resource.title + " "));
          if (typeof m.resource.url === "string" && /^https:\/\/[^\s<>"]+$/.test(m.resource.url)) r.append(el("a", null, "(open)", { href: m.resource.url, target: "_blank", rel: "noopener noreferrer" }));
          d.append(r);
        }
      }
      card.append(d);
    }
    return card;
  }

  async function load() {
    const t = container();
    if (!t) return;
    if (!(window.ZIVORA_CONFIG && window.ZIVORA_CONFIG.supabaseUrl)) {
      t.replaceChildren(el("p", "empty", "Tutor sessions need the family account (open Zivora from its web address)."));
      return;
    }
    try {
      const data = await api("/review");
      const names = Object.fromEntries(data.learners.map(l => [l.id, l.name]));
      const parts = [];
      if (!data.ready) parts.push(el("div", "note", "The tutor is not switched on for this server yet (it needs the AI key and the server key)."));
      if (!data.sessions.length) parts.push(el("p", "empty", "No tutor sessions yet."));
      for (const s of data.sessions) parts.push(sessionCard(s, names));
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
  window.ZivoraTutorReview = { load, mount };
})();
