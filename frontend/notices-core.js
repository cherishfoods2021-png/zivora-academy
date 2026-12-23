// "What's new" on the parent dashboard: pure helpers that turn what changed
// since the parent last looked into short lines, following the parent's own
// choices (migration 025). In the app only: nothing here sends anything.
// No browser or network code, so it can be tested on its own.
(function (root) {
  const KINDS = [
    ["teacher_messages", "Messages from the teacher"],
    ["new_results", "Check-in results the teacher approved"],
    ["reports", "New weekly and monthly reports"],
    ["achievements", "New skills shown on their own"],
    ["announcements", "Academy announcements"],
    ["fees", "Fees due soon or overdue"]
  ];
  const DEFAULTS = Object.fromEntries(KINDS.map(([k]) => [k, true]));

  function choices(row) {
    const out = { ...DEFAULTS };
    for (const [k] of KINDS) if (row && typeof row[k] === "boolean") out[k] = row[k];
    return out;
  }

  // Where to start counting: when they last marked it seen, else 14 days ago.
  function since(row, now = new Date()) {
    return (row && row.last_seen_at) || new Date(now.getTime() - 14 * 86400000).toISOString();
  }

  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const after = (t, s) => Boolean(t) && String(t) > String(s);

  // d: { messages, checkIns, reports, skills, announcements, fees }, each already
  // limited by the database to this family. names: student id -> name.
  function whatsNew(d, settings, sinceIso, today, uid, names = {}) {
    const on = choices(settings);
    const out = [];
    const who = id => names[id] || "your child";
    if (on.teacher_messages) {
      const m = (d.messages || []).filter(x => after(x.created_at, sinceIso) && x.author_id !== uid && x.author_role !== "parent");
      if (m.length) out.push({ kind: "teacher_messages", view: "parentportal", text: `${plural(m.length, "new message", "new messages")} from the teacher about ${[...new Set(m.map(x => who(x.student_id)))].join(" and ")}` });
    }
    if (on.new_results) {
      const r = (d.checkIns || []).filter(x => x.status === "approved" && after(x.reviewed_at, sinceIso));
      for (const x of r.slice(0, 3)) out.push({ kind: "new_results", view: "assessments", text: `${who(x.student_id)}'s ${x.subject} check-in result was approved by the teacher` });
    }
    if (on.reports) {
      // A report reaches parents when the teacher approves it (026), so that is when it is new.
      const shown = x => x.reviewed_at || x.created_at;
      const r = (d.reports || []).filter(x => after(shown(x), sinceIso) || after(x.teacher_comment_at, sinceIso));
      for (const x of r.slice(0, 3)) out.push({ kind: "reports", view: "reports", text: after(shown(x), sinceIso) ? `A new ${x.kind === "monthly" ? "monthly" : "weekly"} report for ${who(x.student_id)}` : `The teacher commented on ${who(x.student_id)}'s report` });
    }
    if (on.achievements) {
      const s = (d.skills || []).filter(x => ["Demonstrated independently", "Secure mastery", "Retention confirmed"].includes(x.status) && after(x.updated_at, sinceIso));
      for (const x of s.slice(0, 3)) out.push({ kind: "achievements", view: "overview", text: `${who(x.student_id)}: ${x.skill} (${x.subject}) is now ${x.status.toLowerCase()}` });
    }
    if (on.announcements) {
      const a = (d.announcements || []).filter(x => after(x.created_at, sinceIso));
      if (a.length) out.push({ kind: "announcements", view: "overview", text: plural(a.length, "new announcement from the academy", "new announcements from the academy") });
    }
    if (on.fees) {
      const soon = new Date(Date.parse(today + "T12:00:00Z") + 7 * 86400000).toISOString().slice(0, 10);
      const f = (d.fees || []).filter(x => x.status === "due" && x.due_on <= soon);
      for (const x of f.slice(0, 3)) out.push({ kind: "fees", view: "overview", text: x.due_on < today ? `${x.title} was due on ${x.due_on}` : `${x.title} is due on ${x.due_on}` });
    }
    return out;
  }

  const api = { KINDS, DEFAULTS, choices, since, whatsNew };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ZivoraNoticesCore = api;
})(typeof window !== "undefined" ? window : globalThis);
