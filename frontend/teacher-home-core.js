// Teacher home on the teacher page: pure helpers that turn what the teacher
// may already read into "Today" (what is waiting for them) and one learner's
// profile. Rules only, no AI: every line points at a record that exists.
// Nothing here compares or ranks learners; lines are ordered by kind of work
// and date, never by how well a child is doing. No browser or network code,
// so it can be tested on its own.
(function (root) {
  const DAY_MS = 86400000;
  const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const hhmm = t => String(t || "").slice(0, 5);
  const addDays = (day, n) => new Date(Date.parse(day + "T12:00:00Z") + n * DAY_MS).toISOString().slice(0, 10);
  const dayOf = iso => String(iso || "").slice(0, 10);

  // ISO weekday (1 = Monday) of a YYYY-MM-DD day.
  function weekdayOf(day) {
    const w = new Date(day + "T12:00:00Z").getUTCDay();
    return w === 0 ? 7 : w;
  }

  // Whole years between a birth date and a day, or null.
  function ageOn(dob, today) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dob || "")) || !today) return null;
    const [y, m, d] = dob.split("-").map(Number), [ty, tm, td] = today.split("-").map(Number);
    let age = ty - y;
    if (tm < m || (tm === m && td < d)) age--;
    return age >= 0 ? age : null;
  }

  function until(start, minutes) {
    const [h, m] = hhmm(start).split(":").map(Number);
    const t = h * 60 + m + Number(minutes || 0);
    return String(Math.floor(t / 60) % 24).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
  }

  // This teacher's sessions on a day, unless the day is inside a holiday.
  function sessionsOn(day, slots, groups, holidays) {
    const off = (holidays || []).find(h => h.starts_on <= day && day <= h.ends_on);
    if (off) return { holiday: off.name, sessions: [] };
    const name = new Map((groups || []).map(g => [g.id, g.name]));
    const wd = weekdayOf(day);
    const sessions = (slots || []).filter(s => Number(s.weekday) === wd)
      .sort((a, b) => hhmm(a.starts_at).localeCompare(hhmm(b.starts_at)))
      .map(s => ({ id: s.id, time: hhmm(s.starts_at) + " to " + until(s.starts_at, s.minutes), subject: s.subject, group: name.get(s.group_id) || "a class" }));
    return { holiday: null, sessions };
  }

  // The order "Today" lists work in. A wellbeing stop comes first, then what
  // a family or a child is waiting on, then planning.
  const ORDER = ["wellbeing", "checkin", "message", "pathway", "report", "lesson", "support", "recall"];

  // What is waiting for this teacher. `learners` are the ones they teach
  // (the server's canReview); anything about another learner is left out.
  function todayList(d) {
    const today = d.today;
    const taught = new Map((d.learners || []).filter(l => l.canReview).map(l => [l.id, l.name]));
    const who = id => taught.get(id);
    const since = addDays(today, -14);
    const items = [];
    const add = (kind, section, student_id, text, at) => items.push({ kind, section, student_id, text, at: at || "" });

    for (const c of d.checkIns || []) {
      if (!who(c.student_id)) continue;
      if (c.wellbeing_flag && dayOf(c.started_at) >= since) add("wellbeing", "home", c.student_id, `Read the wellbeing note on ${who(c.student_id)}'s ${c.subject} check-in`, c.started_at);
      if (c.status === "awaiting_review") add("checkin", "checkins", c.student_id, `Review ${who(c.student_id)}'s ${c.subject} check-in`, c.finished_at || c.started_at);
    }
    for (const s of d.sessions || []) {
      if (who(s.student_id) && s.wellbeing_flag && dayOf(s.started_at) >= since) add("wellbeing", "home", s.student_id, `Read the wellbeing note on ${who(s.student_id)}'s ${s.subject} tutor session`, s.started_at);
    }
    // A conversation whose newest message came from the family.
    const latest = new Map();
    for (const m of d.messages || []) {
      if (!who(m.student_id)) continue;
      const cur = latest.get(m.student_id);
      if (!cur || String(m.created_at) > String(cur.created_at)) latest.set(m.student_id, m);
    }
    for (const m of latest.values()) {
      if (m.author_id === d.me || m.author_role !== "parent") continue;
      const from = m.author_name || "The family";
      add("message", "messages", m.student_id, m.kind === "meeting_request"
        ? `Answer ${from}'s meeting request about ${who(m.student_id)}`
        : `Reply to ${from}'s message about ${who(m.student_id)}`, m.created_at);
    }
    for (const p of d.pathways || []) {
      if (who(p.student_id) && p.status === "draft") add("pathway", "plans", p.student_id, `Approve or reject ${who(p.student_id)}'s ${p.subject} pathway draft (version ${p.version})`, p.created_at);
    }
    // A draft report reaches parents only once the teacher approves it (026).
    for (const r of d.reports || []) {
      if (who(r.student_id) && r.status === "draft") {
        add("report", "reports", r.student_id, `Approve or send back ${who(r.student_id)}'s ${r.kind === "monthly" ? "monthly" : "weekly"} report (${r.period_start} to ${r.period_end})`, r.created_at);
      }
    }
    for (const l of d.lessons || []) {
      if (who(l.student_id) && l.status === "planned" && dayOf(l.created_at) < today) add("lesson", "plans", l.student_id, `Record what was taught in ${who(l.student_id)}'s ${l.subject} lesson${l.unit ? ": " + l.unit : ""}`, l.created_at);
    }
    for (const p of d.plans || []) {
      if (who(p.student_id) && p.status === "open" && p.follow_up_on && p.follow_up_on <= today) add("support", "support", p.student_id, `Follow up ${who(p.student_id)}'s ${p.subject} support plan${p.skill ? ": " + p.skill : ""}`, p.follow_up_on);
    }
    const due = new Map();
    for (const k of d.skills || []) {
      if (who(k.student_id) && k.status && k.status !== "Not assessed" && k.next_review && k.next_review <= today) due.set(k.student_id, (due.get(k.student_id) || 0) + 1);
    }
    for (const [id, n] of due) add("recall", "skills", id, `${n} of ${who(id)}'s skills ${n === 1 ? "is" : "are"} due a short recall check`, today);

    return items.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || String(a.at).localeCompare(String(b.at)));
  }

  // One learner's page: who they are, what they're working on, and what is
  // waiting about them. Reads only what the teacher can already read.
  function profile(id, d) {
    const learner = (d.learners || []).find(l => l.id === id);
    if (!learner) return null;
    const mine = list => (list || []).filter(x => x.student_id === id);
    const byNewest = key => (a, b) => String(b[key] || "").localeCompare(String(a[key] || ""));
    const checkIns = mine(d.checkIns).sort(byNewest("started_at"));
    const sessions = mine(d.sessions).sort(byNewest("started_at"));
    const reports = mine(d.reports).sort(byNewest("created_at"));
    const observations = mine(d.observations).sort(byNewest("observed_on"));
    return {
      id, name: learner.name,
      age: ageOn(learner.date_of_birth, d.today),
      optional: learner.optional_subjects || [],
      skills: mine(d.skills),
      checkIns: checkIns.slice(0, 5),
      sessions: sessions.slice(0, 5).map(s => ({ subject: s.subject, started_at: s.started_at, status: s.status, next_step: s.summary?.next_step || s.continuation_point || "" })),
      pathways: mine(d.pathways).filter(p => p.status === "approved" || p.status === "draft").sort((a, b) => String(a.subject).localeCompare(String(b.subject))),
      lessons: mine(d.lessons).filter(l => l.status === "planned"),
      report: reports[0] || null,
      observations: observations.slice(0, 5),
      waiting: todayList(d).filter(x => x.student_id === id),
      plans: mine(d.plans).filter(p => p.status === "open"),
      journal: mine(d.journal).sort(byNewest("observed_on")).slice(0, 5),
      timeline: timeline(id, d)
    };
  }

  // Skills where the evidence suggests a support plan (part four). Described by
  // what the records show, never by a label about the child. Skills that
  // already have an open plan are left out.
  function supportFlags(d, max = 8) {
    const taught = new Map((d.learners || []).filter(l => l.canReview).map(l => [l.id, l.name]));
    const open = new Set((d.plans || []).filter(p => p.status === "open").map(p => p.student_id + "\u0000" + String(p.skill || "").toLowerCase()));
    const out = [];
    for (const k of d.skills || []) {
      if (!taught.has(k.student_id) || !["Introduced", "Developing", "Supported understanding"].includes(k.status)) continue;
      if (open.has(k.student_id + "\u0000" + String(k.skill || "").toLowerCase())) continue;
      const ny = Number(k.not_yet_count) || 0, sup = Number(k.supported_count) || 0, ind = Number(k.independent_count) || 0;
      let gap = null;
      if (ny >= 2 && ind === 0) gap = `${ny} tries not right yet, none right on their own`;
      else if (sup >= 3 && ind === 0) gap = `Right only with help so far (${sup} times), not yet on their own`;
      else if (ny >= 3) gap = `${ny} tries not right yet, ${ind} right on their own`;
      if (gap) out.push({ student_id: k.student_id, name: taught.get(k.student_id), subject: k.subject, skill: k.skill, gap, last: k.last_checked || "" });
    }
    return out.sort((a, b) => String(b.last).localeCompare(String(a.last))).slice(0, max);
  }

  // One learner's learning journey, newest first: what happened and when,
  // from the records that already exist. Nothing here is new evidence.
  function timeline(id, d, max = 60) {
    const ev = [];
    const add = (at, kind, text) => { if (at) ev.push({ at: String(at), kind, text }); };
    const mine = list => (list || []).filter(x => x.student_id === id);
    for (const c of mine(d.checkIns)) {
      add(c.started_at, "check-in", `${c.subject} check-in started`);
      if (c.status === "approved") add(c.reviewed_at || c.finished_at, "check-in", `${c.subject} check-in result approved`);
    }
    for (const s of mine(d.sessions)) add(s.started_at, "tutor", `${s.subject} tutor session` + (s.summary?.next_step ? `. Next step: ${s.summary.next_step}` : ""));
    for (const o of mine(d.observations)) add(o.observed_on, "observation", `Observation in ${o.subject}: ${o.objective}`);
    for (const j of mine(d.journal)) add(j.observed_on, "journal", `Journal (${j.area}): ${j.what_happened}`);
    for (const p of mine(d.pathways)) {
      if (p.status === "approved" || p.status === "superseded") add(p.reviewed_at || p.created_at, "pathway", `${p.subject} pathway version ${p.version} approved`);
      if (p.status === "rejected") add(p.reviewed_at || p.created_at, "pathway", `${p.subject} pathway version ${p.version} rejected`);
    }
    for (const l of mine(d.lessons)) if (l.status !== "planned") add(l.updated_at, "lesson", `${l.subject} lesson ${l.status === "delivered" ? "taught" : l.status === "partly_delivered" ? "partly taught" : "not taught"}${l.unit ? ": " + l.unit : ""}`);
    for (const r of mine(d.reports)) if (r.status === "approved") add(r.reviewed_at || r.created_at, "report", `${r.kind === "monthly" ? "Monthly" : "Weekly"} report approved for parents`);
    for (const x of mine(d.decisions)) add(x.created_at, "mastery", x.decision === "lower" ? `${x.skill}: level set to ${x.teacher_status} (evidence showed ${x.ai_status})` : x.decision === "more_practice" ? `${x.skill}: more practice asked` : `${x.skill}: ${x.ai_status} confirmed`);
    for (const q of mine(d.requests)) add(q.created_at, "request", `${q.kind === "re-check" ? "Re-check" : "Check-in"} in ${q.subject} asked for`);
    for (const p of mine(d.plans)) {
      add(p.created_at, "support", `Support plan started in ${p.subject}: ${p.gap}`);
      if (p.status === "closed") add(p.closed_at, "support", `Support plan closed: ${p.outcome}`);
    }
    for (const s of mine(d.steps)) add(s.created_at, "support", `Support step (${s.kind}): ${s.body}`);
    return ev.sort((a, b) => b.at.localeCompare(a.at)).slice(0, max);
  }

  const api = { DAYS, ORDER, weekdayOf, ageOn, sessionsOn, todayList, profile, addDays, supportFlags, timeline };
  root.ZivoraTeacherHomeCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
