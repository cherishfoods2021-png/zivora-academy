// Pure helpers for the academy admin page (/admin.html).
// The admin login is kept outside every family: it is not a guardian, so it
// never opens a family dashboard. What it may read or change is still decided
// by the database (Row Level Security, zivora_is_admin()); this file only
// shapes the rows the page has already been allowed to read.
// No browser or network code here, so it can be tested on its own.
(function (root) {
  const NAME_MAX = 60;

  function isAdmin(profile) {
    return !!(profile && profile.role === "admin");
  }

  // Whole years, or null when the birth date is missing or not a date.
  function ageFrom(dateOfBirth, today) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth || "");
    if (!m) return null;
    const now = today || new Date();
    const month = now.getMonth() + 1 - Number(m[2]);
    const age = now.getFullYear() - Number(m[1]) - (month < 0 || (month === 0 && now.getDate() < Number(m[3])) ? 1 : 0);
    return age >= 0 ? age : null;
  }

  const byName = (a, b) => a.localeCompare(b);

  // Rows from family_groups, family_members, profiles, students and
  // teacher_assignments -> one summary per family, families by name, learners
  // oldest first. Only names, birth dates and who is linked to whom: no
  // learning records.
  function familySummaries({ families = [], members = [], profiles = [], students = [], teachers = [] }, today) {
    const nameOf = new Map(profiles.map(p => [p.id, p.display_name]));
    return families.slice().sort((a, b) => byName(a.name, b.name)).map(f => {
      const guardians = members
        .filter(m => m.family_id === f.id && m.member_role === "guardian")
        .map(m => nameOf.get(m.profile_id) || "Unnamed account").sort(byName);
      const learners = students.filter(s => s.family_id === f.id).sort((a, b) =>
        (a.date_of_birth || "9999").localeCompare(b.date_of_birth || "9999") || byName(a.display_name, b.display_name)
      ).map(s => ({
        id: s.id,
        name: s.display_name,
        dateOfBirth: s.date_of_birth || null,
        age: ageFrom(s.date_of_birth, today),
        hasLogin: !!s.profile_id,
        archived: s.enrolment_status === "withdrawn",
        teachers: teachers.filter(t => t.student_id === s.id)
          .map(t => ({ id: t.teacher_profile_id, name: nameOf.get(t.teacher_profile_id) || "Unnamed account" }))
          .sort((a, b) => byName(a.name, b.name))
      }));
      return { id: f.id, name: f.name, guardians, learners };
    });
  }

  // Every account that is not a child's login, with its role and families.
  function accountList({ families = [], members = [], profiles = [], teachers = [] }) {
    const famName = new Map(families.map(f => [f.id, f.name]));
    return profiles.filter(p => p.role !== "student").map(p => ({
      id: p.id,
      name: p.display_name,
      role: p.role,
      families: members.filter(m => m.profile_id === p.id && m.member_role === "guardian")
        .map(m => famName.get(m.family_id) || "Unknown family").sort(byName),
      teaches: teachers.filter(t => t.teacher_profile_id === p.id).length
    })).sort((a, b) => byName(a.name, b.name));
  }

  // Who can be linked as a learner's teacher: teacher and admin accounts, and
  // parents (a parent may teach their own children). Never a child's login.
  const ROLE_LABEL = { teacher: "teacher", admin: "admin", parent: "parent" };
  function teacherOptions(profiles = []) {
    return profiles.filter(p => ROLE_LABEL[p.role])
      .map(p => ({ id: p.id, label: p.display_name + " (" + ROLE_LABEL[p.role] + ")", role: p.role }))
      .sort((a, b) => (a.role === "teacher" ? 0 : 1) - (b.role === "teacher" ? 0 : 1) || byName(a.label, b.label));
  }

  // Families still to sign up: invitations not used yet, newest first.
  function pendingInvites(invites = []) {
    return invites.filter(i => !i.used_at).map(i => ({ email: i.email, family: i.family_name, invitedOn: (i.created_at || "").slice(0, 10) }));
  }

  // The change record (audit log, migration 012) in plain words. Only who,
  // when, what kind of record and which fields: never the values.
  const TABLE_LABEL = {
    students: "Learner details", assessment_records: "Assessment", mastery_records: "Mastery record",
    learner_reflections: "Reflection", learning_sessions: "Learning session", ai_assessments: "AI check-in",
    tutor_sessions: "Tutor session", skill_progress: "Skill progress", pathway_versions: "Learning path",
    lesson_plans: "Lesson plan", progress_reports: "Progress report", checkin_requests: "Check-in request", resource_shares: "Shared resource", teacher_meetings: "Parent meeting", teacher_leave: "Teacher leave", teacher_assignments: "Teacher link",
    learner_logins: "Learner login", family_members: "Family member", family_app_state: "Dashboard records"
  };
  const ACTION_LABEL = { insert: "added", update: "changed", delete: "removed" };
  function changeRows(entries = [], { profiles = [], students = [], families = [] } = {}) {
    const person = new Map(profiles.map(p => [p.id, p.display_name]));
    const learner = new Map(students.map(s => [s.id, s.display_name]));
    const family = new Map(families.map(f => [f.id, f.name]));
    return entries.map(e => ({
      id: e.id,
      at: e.at,
      who: e.actor ? (person.get(e.actor) || "Another account") : (e.actor_kind === "server" ? "Zivora server" : "Database"),
      what: (TABLE_LABEL[e.table_name] || e.table_name) + " " + (ACTION_LABEL[e.action] || e.action),
      learner: e.student_id ? (learner.get(e.student_id) || "A removed learner") : "",
      family: e.family_id ? (family.get(e.family_id) || "") : "",
      fields: e.action === "update" && Array.isArray(e.changed_columns) ? e.changed_columns.join(", ") : ""
    }));
  }

  // Who agreed to the privacy notice, and which guardians still need to agree
  // to the current wording.
  function consentRows({ consents = [], families = [], members = [], profiles = [] } = {}, version) {
    const person = new Map(profiles.map(p => [p.id, p.display_name]));
    const famName = new Map(families.map(f => [f.id, f.name]));
    const agreed = consents.slice().sort((a, b) => b.agreed_at.localeCompare(a.agreed_at)).map(c => ({
      family: famName.get(c.family_id) || "Unknown family", who: person.get(c.profile_id) || "Unnamed account",
      version: c.wording_version, at: c.agreed_at, current: c.wording_version === version
    }));
    const missing = members.filter(m => m.member_role === "guardian")
      .filter(m => !consents.some(c => c.family_id === m.family_id && c.profile_id === m.profile_id && c.wording_version === version))
      .map(m => ({ family: famName.get(m.family_id) || "Unknown family", who: person.get(m.profile_id) || "Unnamed account" }))
      .sort((a, b) => byName(a.family, b.family));
    return { agreed, missing };
  }

  // ---------- classes, timetable and calendar (migration 019) ----------
  const DAYS = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const SUBJECT_NAMES = ["Mathematics", "English", "Science", "Logical reasoning", "Coding", "Creativity", "Life skills", "Urdu", "Pakistan Studies", "Islamic studies"];
  const hhmm = t => String(t || "").slice(0, 5);
  function endTime(start, minutes) {
    const [h, m] = hhmm(start).split(":").map(Number);
    const total = h * 60 + m + Number(minutes || 0);
    return String(Math.floor(total / 60) % 24).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
  }
  // Rows from class_groups, class_group_members, timetable_slots, students and
  // profiles -> one entry per class, by name, with its learners and its week.
  function classSummaries({ groups = [], members = [], slots = [], students = [], profiles = [] }) {
    const learner = new Map(students.map(s => [s.id, s.display_name]));
    const person = new Map(profiles.map(p => [p.id, p.display_name]));
    return groups.slice().sort((a, b) => byName(a.name, b.name)).map(g => ({
      id: g.id, name: g.name, joinUrl: g.join_url || "", joinDays: (g.join_days || []).map(Number).filter(d => d >= 1 && d <= 7).sort((a, b) => a - b),
      learners: members.filter(m => m.group_id === g.id)
        .map(m => ({ id: m.student_id, name: learner.get(m.student_id) || "A learner" })).sort((a, b) => byName(a.name, b.name)),
      slots: slots.filter(t => t.group_id === g.id)
        .sort((a, b) => a.weekday - b.weekday || hhmm(a.starts_at).localeCompare(hhmm(b.starts_at)))
        .map(t => ({ id: t.id, day: DAYS[t.weekday], weekday: t.weekday, subject: t.subject, from: hhmm(t.starts_at), to: endTime(t.starts_at, t.minutes),
          teacher: t.teacher_profile_id ? (person.get(t.teacher_profile_id) || "A teacher") : "No teacher" }))
    }));
  }
  // A class's join link typed by the admin (migration 043): empty takes it
  // off; otherwise only an https Zoom or Google Meet link, as the database checks.
  const JOIN_URL = /^https:\/\/(([a-z0-9-]+\.)*zoom\.us|meet\.google\.com)\/[A-Za-z0-9._~:/?#@!$&'()*+,;=%-]*$/;
  function checkJoinUrl(input, days = []) {
    const url = String(input || "").trim();
    const d = [...new Set((days || []).map(Number).filter(n => n >= 1 && n <= 7))].sort((a, b) => a - b);
    if (!url) return { url: null, days: d };
    if (url.length > 300 || !JOIN_URL.test(url)) return { error: "Paste the class's Zoom or Google Meet link: it starts with https://zoom.us/, https://…zoom.us/ or https://meet.google.com/." };
    if (!d.length) return { error: "Tick the days the class can happen, so learners see the Join button on those days." };
    return { url, days: d };
  }
  // A slot typed by the admin -> the row to insert, or an error. Clashes with
  // the same class or the same teacher at an overlapping time are refused.
  function checkSlot(input, existing = []) {
    const subject = String(input.subject || "").trim();
    if (!subject) return { error: "Choose a subject." };
    if (subject.length > 60) return { error: "Keep the subject under 60 letters." };
    const weekday = Number(input.weekday);
    if (!(weekday >= 1 && weekday <= 7)) return { error: "Choose a day." };
    if (!/^\d{2}:\d{2}$/.test(String(input.starts_at || ""))) return { error: "Choose a start time." };
    const minutes = Number(input.minutes);
    if (!(minutes >= 5 && minutes <= 240)) return { error: "A session lasts 5 to 240 minutes." };
    const mins = t => { const [h, m] = hhmm(t).split(":").map(Number); return h * 60 + m; };
    const start = mins(input.starts_at), end = start + minutes;
    const overlap = existing.find(t => t.weekday === weekday && mins(t.starts_at) < end && start < mins(t.starts_at) + t.minutes &&
      (t.group_id === input.group_id || (input.teacher_profile_id && t.teacher_profile_id === input.teacher_profile_id)));
    if (overlap) return { error: overlap.group_id === input.group_id ? "This class already has a session then." : "That teacher already teaches then." };
    return { row: { group_id: input.group_id, subject, weekday, starts_at: input.starts_at, minutes, teacher_profile_id: input.teacher_profile_id || null } };
  }
  // A term or holiday typed by the admin.
  function checkDates(name, startsOn, endsOn) {
    const n = String(name || "").trim();
    if (!n) return { error: "Type a name." };
    if (n.length > 60) return { error: "Keep the name under 60 letters." };
    const d = /^\d{4}-\d{2}-\d{2}$/;
    if (!d.test(startsOn || "") || !d.test(endsOn || "")) return { error: "Choose both dates." };
    if (endsOn < startsOn) return { error: "The end date is before the start date." };
    return { row: { name: n, starts_on: startsOn, ends_on: endsOn } };
  }

  // A new learner typed by the admin -> the students row to insert, or an error.
  function checkNewLearner(name, dateOfBirth, today) {
    const n = String(name || "").trim();
    if (!n) return { error: "Type the learner's name." };
    if (n.length > NAME_MAX) return { error: "Keep the name under " + NAME_MAX + " letters." };
    const d = String(dateOfBirth || "").trim();
    if (d) {
      const age = ageFrom(d, today);
      if (age === null) return { error: "That birth date isn't a past date." };
      if (age > 25) return { error: "That birth date makes the learner over 25. Check the year." };
    }
    return { row: { display_name: n, date_of_birth: d || null } };
  }

  // An announcement as the database takes it (migration 020), or a plain error.
  const AUDIENCES = { families: "Families", teachers: "Teachers", everyone: "Everyone" };
  function checkAnnouncement({ title, body, audience, showUntil }, today) {
    const t = String(title || "").trim(), b = String(body || "").trim();
    if (!t) return { error: "Give the announcement a title." };
    if (t.length > 120) return { error: "Keep the title under 120 letters." };
    if (!b) return { error: "Write the message." };
    if (b.length > 2000) return { error: "Keep the message under 2000 letters." };
    if (!AUDIENCES[audience]) return { error: "Choose who it is for." };
    if (showUntil && !/^\d{4}-\d{2}-\d{2}$/.test(showUntil)) return { error: "Choose the date as year-month-day." };
    if (showUntil && today && showUntil < today) return { error: "The show-until date has already passed." };
    return { row: { title: t, body: b, audience, show_until: showUntil || null } };
  }

  // Fees (migration 022): a new fee as the database takes it, or a plain error.
  function checkFee({ familyId, title, amount, dueOn }) {
    const t = String(title || "").trim();
    const a = Number(String(amount || "").replace(/,/g, ""));
    if (!familyId) return { error: "Choose the family." };
    if (!t) return { error: "Say what the fee is for." };
    if (t.length > 120) return { error: "Keep what it is for under 120 letters." };
    if (!Number.isFinite(a) || a <= 0) return { error: "Type the amount in rupees, more than 0." };
    if (a >= 1e8) return { error: "That amount is too large." };
    if (Math.round(a * 100) !== a * 100) return { error: "Use at most two decimal places." };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueOn || "")) return { error: "Choose the due date." };
    return { row: { family_id: familyId, title: t, amount: a, due_on: dueOn } };
  }
  // Totals for the fees card: what is still due, what is overdue, what came in this month.
  function feeTotals(fees, today) {
    const month = String(today).slice(0, 7);
    const out = { due: 0, dueCount: 0, overdue: 0, overdueCount: 0, paidThisMonth: 0 };
    for (const f of fees || []) {
      const amt = Number(f.amount) || 0;
      if (f.status === "due") {
        out.due += amt; out.dueCount++;
        if (f.due_on < today) { out.overdue += amt; out.overdueCount++; }
      }
      if (f.status === "paid" && String(f.paid_on || "").slice(0, 7) === month) out.paidThisMonth += amt;
    }
    return out;
  }
  const rupees = n => "Rs " + Number(n || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 });

  const api = { checkFee, feeTotals, rupees, checkAnnouncement, AUDIENCES, isAdmin, ageFrom, familySummaries, accountList, teacherOptions, pendingInvites, changeRows, consentRows, classSummaries, checkSlot, checkDates, endTime, DAYS, SUBJECT_NAMES, checkNewLearner, NAME_MAX, checkJoinUrl };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ZivoraAdminCore = api;
})(typeof window !== "undefined" ? window : globalThis);
