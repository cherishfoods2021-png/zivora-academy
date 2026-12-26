// Learner home (learner portal part one): pure helpers that turn what the
// server reads for one learner into a child-safe "Today" list. Rules only, no
// AI. Nothing here carries marks, results, mastery labels, notes written for
// adults, or anything about another child: only subjects, unit titles from the
// learner's teacher-approved pathway, today's timetable and how many tutor
// sessions are left today.
import { nextUnit } from "./plans-core.js";

const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const hhmm = t => String(t || "").slice(0, 5);

// The fixed Zoom or Google Meet link of an online class (migration 043). The
// database already checks it; the same check here means a child is only ever
// sent to one of those two sites.
export const JOIN_URL = /^https:\/\/(([a-z0-9-]+\.)*zoom\.us|meet\.google\.com)\/[A-Za-z0-9._~:/?#@!$&'()*+,;=%-]*$/;
export const joinLink = u => (typeof u === "string" && u.length <= 300 && JOIN_URL.test(u) ? u : null);

// A look for the page by age, never shown as a number: "young" (up to 7),
// "middle" (8 to 10), "older" (11 and up). Unknown age gets the middle look.
export function ageBand(age) {
  const a = Number(age);
  if (age == null || !Number.isFinite(a)) return "middle";
  if (a <= 7) return "young";
  if (a <= 10) return "middle";
  return "older";
}

// ISO weekday (1 = Monday) of a YYYY-MM-DD day.
export function weekdayOf(day) {
  const w = new Date(day + "T12:00:00Z").getUTCDay();
  return w === 0 ? 7 : w;
}

export function holidayOn(holidays = [], day) {
  return (holidays || []).find(h => h.starts_on <= day && h.ends_on >= day) || null;
}

// The current unit of each approved pathway, by subject. Only the unit's
// title goes to the child; outcomes and mastery criteria are written for
// adults and stay out.
export function unitsBySubject(pathways = [], lessons = []) {
  const out = {};
  for (const p of pathways || []) {
    if (p.status && p.status !== "approved") continue;
    const mine = (lessons || []).filter(l => l.subject === p.subject);
    const u = nextUnit(p, mine);
    if (u && clip(u.title, 120)) out[p.subject] = clip(u.title, 120);
  }
  return out;
}

// The Today list, in a fixed order by kind (never by how well the child is
// doing): carry on an open tutor chat, check-ins the teacher asked for, the
// teacher's small tasks, today's
// timetable, then the next thing in each subject that has an approved pathway.
export function todayList({ day, open = null, requests = [], tasks = [], slots = [], classes = [], holiday = null, units = {}, left = 0, subjects = [] }) {
  const items = [];
  const known = new Set((subjects || []).map(s => s.name));
  const keyOf = name => (subjects || []).find(s => s.name === name)?.key || null;
  if (open && open.subject) items.push({ kind: "continue", subject: open.subject, key: keyOf(open.subject) });
  const seen = new Set();
  for (const r of requests || []) {
    if (!r || r.status && r.status !== "open" || seen.has(r.subject)) continue;
    seen.add(r.subject);
    items.push({ kind: "checkin", subject: clip(r.subject, 60), recheck: r.kind === "re-check" });
  }
  // Small tasks from the teacher (part four) that aren't done or taken back,
  // soonest due first. Only the task's own words, written for the child.
  for (const t of (tasks || []).filter(t => t && t.kind === "task" && !t.done_at && !t.withdrawn)
    .sort((a, b) => String(a.due_on || "9999").localeCompare(String(b.due_on || "9999"))).slice(0, 5))
    items.push({ kind: "task", body: clip(t.body, 200), due: t.due_on || null, late: Boolean(t.due_on && t.due_on < day) });
  if (!holiday) {
    const wd = weekdayOf(day);
    // Online classes (043, 044): on the class's Join days, a Join line all
    // day, because the teacher's time can move. Only with a checked link.
    for (const c of (classes || []).slice().sort((a, b) => String(a.name).localeCompare(String(b.name)))) {
      const url = joinLink(c.join_url);
      if (url && Array.isArray(c.join_days) && c.join_days.map(Number).includes(wd)) items.push({ kind: "join", name: clip(c.name, 60), join: url });
    }
    for (const s of (slots || []).filter(s => s.weekday === wd).sort((a, b) => hhmm(a.starts_at).localeCompare(hhmm(b.starts_at))))
      items.push({ kind: "lesson", subject: clip(s.subject, 60), at: hhmm(s.starts_at), minutes: s.minutes });
  }
  for (const [subject, unit] of Object.entries(units || {})) {
    if (known.size && !known.has(subject)) continue;
    if (open && open.subject === subject) continue;
    items.push({ kind: "next", subject, unit, key: keyOf(subject) });
  }
  return { day, holiday: holiday ? clip(holiday.name, 60) : null, tutorLeft: Math.max(0, Number(left) || 0), items };
}

// Effort achievements (learner portal part two). Counted only from what the
// child did (chats finished, subjects explored, check-ins finished,
// reflections written, days of learning), never from marks, results, help
// levels or mastery, and never compared with anyone. Each badge is earned
// once and stays earned.
export const BADGES = [
  { key: "first-chat", icon: "💬", title: "First chat with Zivora", count: "chats", n: 1 },
  { key: "five-chats", icon: "🌱", title: "5 learning chats", count: "chats", n: 5 },
  { key: "twenty-chats", icon: "🌳", title: "20 learning chats", count: "chats", n: 20 },
  { key: "explorer", icon: "🧭", title: "Explored 3 subjects", count: "subjects", n: 3 },
  { key: "all-rounder", icon: "🌈", title: "Explored 7 subjects", count: "subjects", n: 7 },
  { key: "brave", icon: "🦁", title: "First check-in finished", count: "checkins", n: 1 },
  { key: "thinker", icon: "📔", title: "5 journal entries", count: "reflections", n: 5 },
  { key: "deep-thinker", icon: "🔭", title: "20 journal entries", count: "reflections", n: 20 },
  { key: "ten-days", icon: "📅", title: "Learned on 10 different days", count: "days", n: 10 }
].map(b => ({ ...b, need: c => (Number(c[b.count]) || 0) >= b.n }));

export function effortCounts({ sessions = [], checkins = [], reflections = [], dayOf = t => String(t).slice(0, 10) }) {
  const chats = (sessions || []).filter(s => s.status === "finished" && (Number(s.learner_messages) || 0) > 0);
  const done = (checkins || []).filter(a => a.finished_at);
  const days = new Set([
    ...chats.map(s => dayOf(s.started_at)),
    ...done.map(a => dayOf(a.started_at)),
    ...(reflections || []).map(r => r.reflected_on || dayOf(r.created_at))
  ].filter(Boolean));
  // Days of learning in each subject (a finished chat or check-in on that
  // day), for the zones on Zivora Island that grow as a child learns there.
  // Effort only, never results; it only ever goes up.
  const perSubject = {};
  for (const x of [...chats, ...done]) {
    const name = typeof x.subject === "string" ? x.subject.slice(0, 60) : "";
    const day = dayOf(x.started_at);
    if (!name || !day) continue;
    (perSubject[name] = perSubject[name] || new Set()).add(day);
  }
  const subjectDays = Object.fromEntries(Object.entries(perSubject).map(([k, v]) => [k, v.size]));
  return {
    chats: chats.length,
    subjects: new Set(chats.map(s => s.subject)).size,
    checkins: done.length,
    reflections: (reflections || []).length,
    days: days.size,
    subjectDays
  };
}

// Learning points (owner's ask, 26 Dec 2026): one running total a child can
// check on My home. Effort only: points for finishing a chat or a check-in,
// writing in the journal and each day of learning. Never for marks, right
// answers or speed, never taken away, and never compared with anyone.
export const POINTS = { chats: 10, checkins: 15, reflections: 5, days: 5 };
export function pointsOf(counts) {
  const c = counts || {};
  const parts = Object.fromEntries(Object.entries(POINTS).map(([k, per]) => [k, (Math.max(0, Math.floor(Number(c[k]) || 0))) * per]));
  return { total: Object.values(parts).reduce((a, b) => a + b, 0), parts };
}
// The same counts over only the last seven days (ending today), for "+N this week".
export function weekRows({ sessions = [], checkins = [], reflections = [], dayOf = t => String(t).slice(0, 10), today }) {
  const end = String(today).slice(0, 10);
  const start = new Date(new Date(end + "T12:00:00Z").getTime() - 6 * 86400000).toISOString().slice(0, 10);
  const inWeek = d => d && d >= start && d <= end;
  return {
    sessions: (sessions || []).filter(s => inWeek(dayOf(s.started_at))),
    checkins: (checkins || []).filter(a => inWeek(dayOf(a.started_at))),
    reflections: (reflections || []).filter(r => inWeek(r.reflected_on || dayOf(r.created_at))),
    dayOf
  };
}

export function achievements(counts, week = null) {
  const out = {
    counts,
    earned: BADGES.filter(b => b.need(counts)).map(({ key, icon, title }) => ({ key, icon, title })),
    // How far along the next badges are, in the same effort counts (for the progress bar).
    next: BADGES.filter(b => !b.need(counts)).slice(0, 2).map(({ key, icon, title, count, n }) => ({ key, icon, title, have: Math.min(Number(counts[count]) || 0, n), need: n }))
  };
  if (week) out.week = week;
  return out;
}

// "My learning week" on the learner home: for each of the last seven days
// (ending today, in the academy's time zone), how many things the child did:
// finished chats, finished check-ins and journal entries. Effort only, never
// marks, results or levels.
export function effortWeek({ sessions = [], checkins = [], reflections = [], dayOf = t => String(t).slice(0, 10), today }) {
  const end = new Date(String(today).slice(0, 10) + "T12:00:00Z");
  const days = Array.from({ length: 7 }, (_, i) => new Date(end.getTime() - (6 - i) * 86400000).toISOString().slice(0, 10));
  const count = Object.fromEntries(days.map(d => [d, 0]));
  const add = d => { if (d in count) count[d] += 1; };
  for (const s of sessions || []) if (s.status === "finished" && (Number(s.learner_messages) || 0) > 0) add(dayOf(s.started_at));
  for (const a of checkins || []) if (a.finished_at) add(dayOf(a.started_at));
  for (const r of reflections || []) add(r.reflected_on || dayOf(r.created_at));
  return days.map(d => ({ day: d, weekday: new Date(d + "T12:00:00Z").getUTCDay(), count: count[d] }));
}
