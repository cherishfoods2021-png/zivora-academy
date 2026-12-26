// Mastery from evidence (AI agent blueprint 4.3), with no network or database
// code. Every attempt the learner made at a skill (in a teacher-approved
// check-in, or with the tutor) is collected, and the status follows these rules:
// Seven levels (Mastery Framework v1.2, the owner's choice of 23 Dec 2026):
//   Not assessed                no attempts yet
//   Introduced                  attempts, but nothing right yet
//   Developing                  some right, but mixed or missed recently
//   Supported understanding     right with help at least twice, latest attempt
//                               right, no recent miss, not yet twice on their own
//   Demonstrated independently  right on their own at least twice, no recent miss
//   Secure mastery              right on their own 3+ times, on 2+ days at least a
//                               week apart, right on their own most recently
//   Retention confirmed         Secure mastery, still right on their own on 3+ days
//                               spread over 3 weeks or more
// A right answer after a hint or explanation is supported learning, never
// independent. Spaced recall: each independent success on a new day pushes the
// next check further away (2, 7, 21, then 60 days); a miss brings it to tomorrow.
// Mastery Framework (docs/MASTERY_FRAMEWORK.md): an attempt tagged with a
// framework objective id is grouped under that id (skill_key = the id), so the
// evidence rolls up to strands. Untagged attempts are grouped by name as before.
// Observations (source "observation", by a parent or teacher) count like any
// attempt, but Secure mastery (and above) also needs at least one independent
// success from an AI check (check-in or tutor).

import { objectiveFor, recordSubjectOf } from "./mastery-framework.js";

export const STATUSES = ["Not assessed", "Introduced", "Developing", "Supported understanding", "Demonstrated independently", "Secure mastery", "Retention confirmed"];
export const STATUS_MEANING = {
  "Not assessed": "There is not yet enough evidence.",
  "Introduced": "Has met the idea; not yet answering correctly.",
  "Developing": "Gets some right, but the results are mixed or missed recently.",
  "Supported understanding": "Gets it right with help; not yet on their own.",
  "Demonstrated independently": "Right on their own at least twice; not yet shown to last over time.",
  "Secure mastery": "Right on their own across several tasks and days, a week or more apart.",
  "Retention confirmed": "Still right on their own three weeks or more after first getting it right."
};
// The five labels used before 23 Dec 2026, and the level each became.
export const OLD_LEVELS = { "Practising": "Developing", "Nearly secure": "Demonstrated independently", "Mastered independently": "Secure mastery" };
export const REVIEW_STEPS = [2, 7, 21, 60];
const DAY = 86_400_000;

const clip = (v, n) => String(v ?? "").slice(0, n);

// "Mathematics: Fractions of quantities." -> "fractions of quantities"
export function skillKey(objective, subject = "") {
  let s = String(objective || "").toLowerCase().replace(/\s+/g, " ").trim();
  const subj = String(subject || "").toLowerCase();
  if (subj && s.startsWith(subj)) s = s.slice(subj.length).replace(/^\s*[:\-–—]\s*/, "");
  s = s.replace(/^[a-z &]+:\s*/, m => (m.length <= 30 ? "" : m));   // any other "Subject:" prefix
  return s.replace(/[.!?;,]+$/, "").trim().slice(0, 200);
}
const skillName = (objective, subject) => {
  const key = skillKey(objective, subject);
  return key ? key.charAt(0).toUpperCase() + key.slice(1) : "";
};

export const isIndependent = a => a.result === "correct" && a.support === "independent";
// Right with help, or partly right: progress, but not independent.
export const isSupported = a => (a.result === "correct" && a.support !== "independent") || a.result === "partially_correct";

// Attempts from approved check-ins: the (teacher-checked) mark decides.
export function checkInAttempts(rows) {
  const out = [];
  for (const r of rows || []) {
    if (r.status !== "approved") continue;
    const date = clip(r.finished_at || r.started_at, 10);
    for (const i of r.items || []) {
      if (!["correct", "supported", "not_yet"].includes(i.mark) || (!i.objective && !i.objective_id)) continue;
      out.push({
        subject: r.subject, objective: i.objective, ...(i.objective_id ? { objective_id: i.objective_id } : {}), source: "check-in", id: r.id, n: i.n, date,
        result: i.mark === "not_yet" ? "incorrect" : "correct",
        support: i.mark === "correct" ? "independent" : i.mark === "supported" ? (i.support && i.support !== "independent" ? i.support : "hint") : (i.support || "independent")
      });
    }
  }
  return out;
}

// Attempts from tutor sessions.
export function tutorAttempts(rows) {
  const out = [];
  for (const r of rows || []) {
    for (const e of r.evidence || []) {
      if (!e.objective && !e.objective_id) continue;
      out.push({ subject: recordSubjectOf(r.subject), objective: e.objective, ...(e.objective_id ? { objective_id: e.objective_id } : {}), source: "tutor", id: r.id, date: clip(e.at || r.started_at, 10), result: e.result, support: e.support });
    }
  }
  return out;
}

// Attempts from observations recorded by a parent or teacher (migration 015).
export function observationAttempts(rows) {
  return (rows || []).filter(r => r.objective_id).map(r => ({
    subject: r.subject, objective: r.objective, objective_id: r.objective_id, source: "observation", id: r.id,
    date: clip(r.observed_on, 10), result: r.result, support: r.support
  }));
}

const addDays = (date, n) => new Date(Date.parse(date + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);

// Status, counts and next review for one skill's attempts (any order).
export function statusFor(attempts) {
  const list = [...attempts].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (!list.length) return { status: "Not assessed", independent: 0, supported: 0, notYet: 0, firstSeen: null, lastChecked: null, nextReview: null, reason: "No attempts yet." };
  const ind = list.filter(isIndependent);
  const sup = list.filter(a => !isIndependent(a) && isSupported(a));
  const notYet = list.length - ind.length - sup.length;
  const indDays = [...new Set(ind.map(a => a.date))].sort();
  const spread = indDays.length >= 2 ? (Date.parse(indDays.at(-1)) - Date.parse(indDays[0])) / DAY : 0;
  const recent = list.slice(-3);
  const recentMiss = recent.some(a => !isIndependent(a) && !isSupported(a));
  const last = list.at(-1);

  let status, reason;
  const aiIndependent = ind.some(a => a.source !== "observation");
  const secure = ind.length >= 3 && indDays.length >= 2 && spread >= 7 && !recentMiss && isIndependent(last) && aiIndependent;
  const rightWithHelp = list.filter(a => a.result === "correct" && a.support !== "independent").length;
  if (secure && indDays.length >= 3 && spread >= 21) {
    status = "Retention confirmed";
    reason = `${ind.length} right on their own over ${indDays.length} days, ${Math.round(spread)} days apart, and still right on their own most recently.`;
  } else if (secure) {
    status = "Secure mastery";
    reason = `${ind.length} right on their own over ${indDays.length} days, ${Math.round(spread)} days apart, and right on their own most recently; retention not yet confirmed over 3 weeks.`;
  } else if (ind.length >= 2 && !recentMiss) {
    status = "Demonstrated independently";
    reason = `${ind.length} right on their own` + (!aiIndependent && ind.length >= 3 && spread >= 7 ? "; seen by an adult only, not yet in an AI check." : spread >= 7 ? "; latest attempts still mixed." : "; not yet rechecked a week or more later.");
  } else if (rightWithHelp >= 2 && !recentMiss && last.result === "correct") {
    status = "Supported understanding";
    reason = `${rightWithHelp} right with help, ${ind.length} right on their own; not yet twice on their own.`;
  } else if (ind.length + sup.length > 0) {
    status = "Developing";
    reason = `${ind.length} right on their own, ${sup.length} right with help, ${notYet} not yet` + (recentMiss ? "; missed recently." : ".");
  } else {
    status = "Introduced";
    reason = `${notYet} attempt(s), none right yet.`;
  }

  // Spaced recall: the step grows with each day of independent success since the last miss.
  let streakDays = 0;
  for (let i = list.length - 1, seen = new Set(); i >= 0; i--) {
    const a = list[i];
    if (!isIndependent(a) && !isSupported(a)) break;
    if (isIndependent(a) && !seen.has(a.date)) { seen.add(a.date); streakDays++; }
  }
  const step = isIndependent(last) || isSupported(last)
    ? (streakDays ? REVIEW_STEPS[Math.min(streakDays, REVIEW_STEPS.length) - 1] : 1)
    : 1;
  return {
    status, reason, independent: ind.length, supported: sup.length, notYet,
    firstSeen: list[0].date, lastChecked: last.date, nextReview: addDays(last.date, step)
  };
}

// Groups attempts by subject and skill; returns the rows to save.
export function progressRows(studentId, attempts) {
  const groups = new Map();
  for (const a of attempts) {
    const fw = a.objective_id ? objectiveFor(a.subject, a.objective_id) : null;
    const key = fw ? fw.id : skillKey(a.objective, a.subject);
    if (!key) continue;
    const g = `${a.subject}\u0000${key}`;
    if (!groups.has(g)) groups.set(g, { subject: a.subject, key, name: fw ? clip(fw.text.replace(/[.]$/, ""), 200) : skillName(a.objective, a.subject), list: [] });
    groups.get(g).list.push(a);
  }
  return [...groups.values()].map(g => {
    const s = statusFor(g.list);
    return {
      student_id: studentId, subject: clip(g.subject, 60), skill_key: g.key, skill: clip(g.name, 200), status: s.status,
      independent_count: s.independent, supported_count: s.supported, not_yet_count: s.notYet,
      first_seen: s.firstSeen, last_checked: s.lastChecked, next_review: s.nextReview, reason: clip(s.reason, 500),
      evidence: g.list.slice(-60).map(a => ({ source: a.source, id: a.id, ...(a.n ? { n: a.n } : {}), date: a.date, result: a.result, support: a.support }))
    };
  });
}

// For the AI: skill names already in use (so it reuses them) and those due for a recall check.
// The teacher's current decision on a skill (027), in words for the AI.
function teacherNote(r) {
  const d = r.teacher_decision;
  if (!d || d.stale) return {};
  if (d.kind === "lower") return { teacher: `The teacher set this to ${d.teacher_status}: ${d.reason}` };
  if (d.kind === "more_practice") return { teacher: `The teacher asked for more practice: ${d.reason}` };
  return { teacher: "The teacher confirmed this level." };
}

export function skillsForAi(rows, today) {
  const list = (rows || []).slice(0, 40);
  return {
    known_skills: list.map(r => ({ ...(objectiveFor(r.subject, r.skill_key) ? { id: r.skill_key } : {}), skill: r.skill, status: r.status, ...teacherNote(r) })),
    due_for_recall: list.filter(r => r.next_review && r.next_review <= today).slice(0, 5).map(r => objectiveFor(r.subject, r.skill_key) ? `${r.skill_key}: ${r.skill}` : r.skill)
  };
}

// ---------- teacher decisions (027) ----------

// Puts the teacher's latest decision on each skill row (rows of one learner).
// "lower" sets the level the teacher chose, until new evidence arrives after
// the decision day; "confirm" and "more_practice" keep the evidence's level.
// The evidence's own level stays in ai_status. Never raises a level.
export function applyDecisions(rows, decisions) {
  const latest = new Map();
  for (const d of decisions || []) {
    const k = d.subject + "\u0000" + d.skill_key;
    const cur = latest.get(k);
    if (!cur || String(d.created_at) > String(cur.created_at)) latest.set(k, d);
  }
  return (rows || []).map(r => {
    const d = latest.get(r.subject + "\u0000" + r.skill_key);
    if (!d) return r;
    const day = String(d.created_at).slice(0, 10);
    const stale = Boolean(r.last_checked && r.last_checked > day);
    const decision = { kind: d.decision, teacher_status: d.teacher_status || null, reason: d.reason || "", at: d.created_at, stale };
    const lower = d.decision === "lower" && !stale && STATUSES.indexOf(d.teacher_status) > 0 && STATUSES.indexOf(d.teacher_status) < STATUSES.indexOf(r.status);
    return { ...r, ai_status: r.status, status: lower ? d.teacher_status : r.status, teacher_decision: decision };
  });
}

// Checks a decision a teacher asks for against the skill's evidence level.
export function cleanDecision(body, aiStatus) {
  const decision = body?.decision;
  const reason = String(body?.reason ?? "").trim().slice(0, 1000);
  if (!["confirm", "lower", "more_practice"].includes(decision)) return { error: "Choose confirm, lower or more practice." };
  if (!STATUSES.includes(aiStatus) || aiStatus === "Not assessed") return { error: "There is no evidence level to decide on yet." };
  if (decision === "lower") {
    const to = body?.teacher_status;
    const i = STATUSES.indexOf(to);
    if (i < 1 || i >= STATUSES.indexOf(aiStatus)) return { error: "Choose a level below the one the evidence shows. A level can't be raised by hand: record an observation or ask for a re-check instead." };
    if (!reason) return { error: "Say why the level should be lower." };
    return { decision, teacher_status: to, reason };
  }
  if (decision === "more_practice" && !reason) return { error: "Say what needs more practice." };
  return { decision, teacher_status: decision === "confirm" ? aiStatus : null, reason: reason || null };
}
