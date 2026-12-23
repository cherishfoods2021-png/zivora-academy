// Academy-wide reports for the admin page (admin portal part two).
// Totals only, by subject and by teacher. No learner is listed, compared or
// ranked against another (CLAUDE.md: do not compare or rank siblings), and no
// child's words, marks or notes are included.
import { TUTOR_SUBJECTS } from "./tutor-core.js";
import { SUBJECTS as CHECKIN_SUBJECTS } from "./assessment-core.js";

export const STATUSES = ["Not assessed", "Introduced", "Developing", "Supported understanding", "Demonstrated independently", "Secure mastery", "Retention confirmed"];

// Tutor sessions store subject keys ("maths"), check-ins store keys or names;
// reports always use the subject's name.
export function subjectName(s) {
  if (TUTOR_SUBJECTS[s]) return TUTOR_SUBJECTS[s].name;
  if (CHECKIN_SUBJECTS[s]) return CHECKIN_SUBJECTS[s].name;
  return s || "Other";
}

// "YYYY-MM-DD" range -> ISO bounds (whole days, inclusive). Defaults to the
// last 30 days ending today. Returns an error for a bad or reversed range.
export function reportRange(from, to, now = new Date(), timeZone = "UTC") {
  const day = /^\d{4}-\d{2}-\d{2}$/;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const end = to || today;
  const start = from || new Date(Date.parse(end + "T00:00:00Z") - 29 * 864e5).toISOString().slice(0, 10);
  if (!day.test(start) || !day.test(end) || Number.isNaN(Date.parse(start)) || Number.isNaN(Date.parse(end))) return { error: "Choose dates as year-month-day." };
  if (end < start) return { error: "The end date is before the start date." };
  if (Date.parse(end) - Date.parse(start) > 366 * 864e5) return { error: "Choose a range of a year or less." };
  return { from: start, to: end, fromIso: start + "T00:00:00Z", toIso: end + "T23:59:59.999Z" };
}

export function buildReports({ checkins = [], sessions = [], observations = [], lessons = [], skills = [], profiles = [], links = [] }, range) {
  const within = t => t && t >= range.fromIso && t <= range.toIso;
  const withinDay = d => d && d >= range.from && d <= range.to;
  const subjects = new Map();
  const S = name => {
    if (!subjects.has(name)) subjects.set(name, { subject: name, checkinsStarted: 0, checkinsApproved: 0, levels: {}, tutorSessions: 0, learnerMessages: 0, observations: 0, lessonsPlanned: 0, lessonsDelivered: 0 });
    return subjects.get(name);
  };
  const active = new Set();
  for (const c of checkins) {
    if (within(c.started_at)) { S(subjectName(c.subject)).checkinsStarted++; active.add(c.student_id); }
    if (c.status === "approved" && within(c.reviewed_at)) {
      const s = S(subjectName(c.subject));
      s.checkinsApproved++;
      if (c.current_level) s.levels[c.current_level] = (s.levels[c.current_level] || 0) + 1;
    }
  }
  for (const t of sessions) if (within(t.started_at)) {
    const s = S(subjectName(t.subject)); s.tutorSessions++; s.learnerMessages += Number(t.learner_messages) || 0; active.add(t.student_id);
  }
  for (const o of observations) if (withinDay(o.observed_on)) S(subjectName(o.subject)).observations++;
  for (const l of lessons) if (within(l.created_at)) {
    const s = S(subjectName(l.subject)); s.lessonsPlanned++;
    if (l.status === "delivered" || l.status === "partly_delivered") s.lessonsDelivered++;
  }

  const mastery = new Map();
  for (const k of skills) {
    const name = subjectName(k.subject);
    if (!mastery.has(name)) mastery.set(name, Object.fromEntries(STATUSES.map(x => [x, 0])));
    if (k.status in mastery.get(name)) mastery.get(name)[k.status]++;
  }

  const person = new Map(profiles.map(p => [p.id, p]));
  const teachers = new Map();
  const T = id => {
    if (!teachers.has(id)) teachers.set(id, { name: person.get(id)?.display_name || "A removed account", role: person.get(id)?.role || "", learners: 0, checkinsApproved: 0, observations: 0, lessonsRequested: 0 });
    return teachers.get(id);
  };
  for (const l of links) T(l.teacher_profile_id).learners++;
  for (const c of checkins) if (c.status === "approved" && c.reviewed_by && within(c.reviewed_at)) T(c.reviewed_by).checkinsApproved++;
  for (const o of observations) if (o.recorded_by && o.recorder_role !== "parent" && withinDay(o.observed_on)) T(o.recorded_by).observations++;
  for (const l of lessons) if (l.requested_by && within(l.created_at) && person.get(l.requested_by)?.role !== "student") T(l.requested_by).lessonsRequested++;

  const byName = (a, b) => a.localeCompare(b);
  return {
    from: range.from, to: range.to,
    activeLearners: active.size,
    totals: [...subjects.values()].reduce((t, s) => ({
      checkinsStarted: t.checkinsStarted + s.checkinsStarted, checkinsApproved: t.checkinsApproved + s.checkinsApproved,
      tutorSessions: t.tutorSessions + s.tutorSessions, observations: t.observations + s.observations,
      lessonsPlanned: t.lessonsPlanned + s.lessonsPlanned, lessonsDelivered: t.lessonsDelivered + s.lessonsDelivered
    }), { checkinsStarted: 0, checkinsApproved: 0, tutorSessions: 0, observations: 0, lessonsPlanned: 0, lessonsDelivered: 0 }),
    bySubject: [...subjects.values()].sort((a, b) => byName(a.subject, b.subject)),
    mastery: [...mastery.entries()].map(([subject, counts]) => ({ subject, counts })).sort((a, b) => byName(a.subject, b.subject)),
    teachers: [...teachers.values()].filter(t => t.role !== "student").sort((a, b) => byName(a.name, b.name))
  };
}
