// "My children" on the parent dashboard: pure helpers that turn one child's
// records into what the page shows. One child at a time: nothing here compares
// or ranks children, siblings included. No browser or network code, so it can
// be tested on its own.
(function (root) {
  // The Mastery Framework's subjects (docs/MASTERY_FRAMEWORK.md), in its order.
  // Islamic studies is optional per learner, so it shows only when the child takes it.
  const SUBJECTS = ["Mathematics", "English", "Science", "Logical reasoning", "Coding & technology", "Creativity", "Life skills", "Urdu", "Pakistan Studies"];
  const OPTIONAL = ["Islamic studies"];
  // The framework's own labels (server/mastery-core.js), highest first.
  const LEVELS = ["Retention confirmed", "Secure mastery", "Demonstrated independently", "Supported understanding", "Developing", "Introduced"];
  const SHORT = { "Retention confirmed": "remembered over time", "Secure mastery": "secure", "Demonstrated independently": "right on their own", "Supported understanding": "right with help", "Developing": "developing", "Introduced": "just started" };
  const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  // The teacher's decisions on a child's skills (027), as the server applies
  // them (server/mastery-core.js applyDecisions): a lowered level counts until
  // new evidence arrives after the decision day. A decision never raises one.
  const ORDER = ["Not assessed", "Introduced", "Developing", "Supported understanding", "Demonstrated independently", "Secure mastery", "Retention confirmed"];
  function applyDecisions(skills, decisions) {
    const latest = new Map();
    for (const d of decisions || []) {
      const k = d.subject + "\u0000" + d.skill_key, cur = latest.get(k);
      if (!cur || String(d.created_at) > String(cur.created_at)) latest.set(k, d);
    }
    return (skills || []).map(r => {
      const d = latest.get(r.subject + "\u0000" + r.skill_key);
      if (!d) return r;
      const stale = Boolean(r.last_checked && r.last_checked > String(d.created_at).slice(0, 10));
      const lower = d.decision === "lower" && !stale && ORDER.indexOf(d.teacher_status) > 0 && ORDER.indexOf(d.teacher_status) < ORDER.indexOf(r.status);
      return { ...r, ai_status: r.status, status: lower ? d.teacher_status : r.status };
    });
  }

  // One line per subject: how many skills sit at each level, and how much was
  // done on their own versus with help. A subject with no evidence says so.
  function subjectRows(skills, optionalSubjects) {
    const list = Array.isArray(skills) ? skills : [];
    const shown = SUBJECTS.concat(OPTIONAL.filter(s => (optionalSubjects || []).includes(s) || list.some(k => k.subject === s)));
    const extra = [...new Set(list.map(k => k.subject))].filter(s => s && !shown.includes(s));
    return shown.concat(extra).map(subject => {
      const mine = list.filter(k => k.subject === subject && k.status && k.status !== "Not assessed");
      const counts = {};
      for (const l of LEVELS) counts[l] = mine.filter(k => k.status === l).length;
      const own = mine.reduce((n, k) => n + (Number(k.independent_count) || 0), 0);
      const helped = mine.reduce((n, k) => n + (Number(k.supported_count) || 0), 0);
      const parts = LEVELS.filter(l => counts[l]).map(l => counts[l] + " " + SHORT[l]);
      return {
        subject, skills: mine.length, counts, own, helped,
        label: mine.length ? parts.join(", ") : "Not assessed yet",
        help: mine.length ? `${own} right on their own, ${helped} right with help` : ""
      };
    });
  }

  // Skills worth a look: due for a recall check, or still being practised
  // with recent misses. Review prompts, not judgements. At most `max`.
  function attention(skills, today, max = 5) {
    const list = (Array.isArray(skills) ? skills : []).filter(k => k.status && k.status !== "Not assessed");
    const due = list.filter(k => k.next_review && k.next_review <= today)
      .sort((a, b) => a.next_review.localeCompare(b.next_review))
      .map(k => ({ subject: k.subject, skill: k.skill, why: "Due for a short recall check" }));
    const practising = list.filter(k => ["Introduced", "Developing", "Supported understanding"].includes(k.status) && Number(k.not_yet_count) > 0
      && !(k.next_review && k.next_review <= today))
      .sort((a, b) => String(b.last_checked || "").localeCompare(String(a.last_checked || "")))
      .map(k => ({ subject: k.subject, skill: k.skill, why: k.status === "Introduced" ? "Just started: needs more practice" : k.status === "Supported understanding" ? "Right with help: practise doing it alone" : "Still developing: some help needed" }));
    return due.concat(practising).slice(0, max);
  }

  // Skills that moved to Demonstrated independently or higher recently.
  function achievements(skills, sinceDay, max = 5) {
    return (Array.isArray(skills) ? skills : [])
      .filter(k => ["Demonstrated independently", "Secure mastery", "Retention confirmed"].includes(k.status) && String(k.updated_at || "").slice(0, 10) >= sinceDay)
      .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
      .slice(0, max)
      .map(k => ({ subject: k.subject, skill: k.skill, level: k.status }));
  }

  // Ideas for learning at home: the latest report's own suggestions (written by
  // the AI from the records), else one light idea per skill worth a look.
  // Never a test at home: short, everyday, the child tries first.
  function homeIdeas(report, look, childName, max = 3) {
    const fromReport = (report && Array.isArray(report.home) ? report.home : []).filter(x => typeof x === "string" && x.trim());
    if (fromReport.length) {
      const what = report.kind === "monthly" ? "monthly" : "weekly";
      return fromReport.slice(0, max).map(text => ({ text: text.trim(), source: `From the ${what} report (${report.period_start} to ${report.period_end}), written by the AI from the records` }));
    }
    return (look || []).slice(0, max).map(a => ({
      text: `${a.subject}, ${a.skill}: ask ${childName} to show you this with an everyday example and to explain how they did it. Let them try before you help, and keep it to ten minutes.`,
      source: "From the skills worth a look"
    }));
  }
  const TIPS = [
    "Short and often beats long and rare: ten to twenty minutes, then stop while it's still fun.",
    "Ask how they worked it out before saying whether it's right.",
    "Praise effort and good thinking, not marks, and never compare brothers and sisters."
  ];

  const hhmm = t => String(t || "").slice(0, 5);
  function until(start, minutes) {
    const [h, m] = hhmm(start).split(":").map(Number);
    const t = h * 60 + m + Number(minutes || 0);
    return String(Math.floor(t / 60) % 24).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
  }

  // The child's weekly sessions: slots of every class they are in, by day and time.
  function weekSlots(slots, members, groups, studentId) {
    const mine = new Set((members || []).filter(m => m.student_id === studentId).map(m => m.group_id));
    const names = {};
    for (const g of groups || []) names[g.id] = g.name;
    return (slots || []).filter(s => mine.has(s.group_id))
      .sort((a, b) => a.weekday - b.weekday || hhmm(a.starts_at).localeCompare(hhmm(b.starts_at)))
      .map(s => ({ day: DAYS[s.weekday] || "", time: hhmm(s.starts_at) + "-" + until(s.starts_at, s.minutes), subject: s.subject, group: names[s.group_id] || "" }));
  }

  // The next holiday that hasn't ended yet.
  function nextHoliday(holidays, today) {
    return (holidays || []).filter(h => h.ends_on >= today).sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0] || null;
  }

  const api = { SUBJECTS, OPTIONAL, LEVELS, TIPS, subjectRows, attention, achievements, homeIdeas, weekSlots, nextHoliday, until, applyDecisions };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ZivoraChildrenCore = api;
})(typeof window !== "undefined" ? window : globalThis);
