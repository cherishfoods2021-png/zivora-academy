// Stage levels and O Level readiness (owner's decision of 25 Dec 2026), with
// no network or database code.
//
// Each learner has one stage per subject on the Mastery Framework's five
// stages, plus Stage 6, "ready for the O Level course":
//   - The stage is set by the learner's teacher or an admin, never worked out
//     by the computer alone. The first time, they place the learner at a
//     starting stage with a reason (the evidence suggests one). After that the
//     learner moves up only when the evidence is there AND a teacher confirms.
//   - Progress in a stage is the share of that stage's goals (objectives, all
//     strands of the subject) at Secure mastery or Retention confirmed, after
//     the teacher's mastery decisions (027) are applied.
//   - Moving up is offered once at least 80% of the stage's goals are secure
//     (READY_SHARE). The teacher still decides.
//   - Moving up from Stage 5 (Cambridge Lower Secondary Stage 9) means the
//     learner is ready to start the O Level course in that subject. Stage 6
//     has no goals in Zivora yet.
// Children see only their stage and a progress bar: no goal list and no
// mastery labels. Siblings are never compared: every result is for one learner.

import { SUBJECTS, STAGES, STATUSES, objectives } from "./mastery-framework.js";
import { SPINE, LATER_STAGES, ALIGNMENT } from "./curriculum-map.js";

export const READY_SHARE = 0.8;
export const SECURE = ["Secure mastery", "Retention confirmed"];
export const OLEVEL_STAGE = 6;
export const KINDS = ["placed", "moved_up"];
export const STAGE_NAMES = { ...Object.fromEntries(STAGES.map(s => [s.n, s.name])), [OLEVEL_STAGE]: "O Level course" };

// Checked on the British Council Pakistan pages, 25 Dec 2026. The course
// length is the usual guide, not a rule.
export const EXAM_NOTE = "The O Level course usually takes about two years. A child learning at home sits the exams as a private candidate through the British Council, in the May/June or October/November series. A parent or guardian registers a child under 18, and there is no age limit.";

const rank = s => Math.max(0, STATUSES.indexOf(s));
const isSecure = s => SECURE.includes(s);
const needed = total => Math.ceil(total * READY_SHARE);

// statuses: { objectiveId: label } for one learner and subject.
export function statusesFor(subjectKey, rows = []) {
  const name = SUBJECTS[subjectKey]?.name;
  const out = {};
  for (const r of rows) if (r.subject === name && String(r.skill_key).startsWith(subjectKey + ".")) out[r.skill_key] = r.status;
  return out;
}

// How far a learner is through one stage of a subject.
export function stageStats(subjectKey, statuses, n) {
  if (!SUBJECTS[subjectKey] || !(n >= 1 && n <= STAGES.length)) return null;
  const goals = objectives(subjectKey).filter(o => o.stage === n);
  const withStatus = goals.map(o => ({ id: o.id, strand: o.strand, text: o.text, status: statuses[o.id] || "Not assessed" }));
  const secure = withStatus.filter(g => isSecure(g.status)).length;
  const total = withStatus.length;
  // Goals still to secure: the ones nearest to secure first, so the teacher
  // sees what is close; then those not started.
  const holding = withStatus.filter(g => !isSecure(g.status)).sort((a, b) => rank(b.status) - rank(a.status) || a.id.localeCompare(b.id));
  return {
    stage: n, total, secure, percent: total ? Math.round((secure / total) * 100) : 0,
    needed: needed(total), ready: total > 0 && secure >= needed(total),
    assessed: withStatus.filter(g => g.status !== "Not assessed").length, holding
  };
}

// The stage the evidence points to, as a suggestion for placing a learner:
// starting from the lowest stage with any evidence, the first stage that is
// not yet ready to move on. null when there is no evidence at all.
export function suggestedStage(subjectKey, statuses) {
  const stats = STAGES.map(s => stageStats(subjectKey, statuses, s.n));
  const first = stats.findIndex(s => s.assessed > 0);
  if (first < 0) return null;
  const open = stats.slice(first).find(s => !s.ready);
  return open ? open.stage : OLEVEL_STAGE;
}

// The latest teacher or admin record for a subject, or null.
export function latestRecord(records = [], subjectName) {
  return records.filter(r => r.subject === subjectName)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] || null;
}

// Rough school-year match for a stage.
export function schoolMatch(n) {
  if (n >= 1 && n <= SPINE.length) { const s = SPINE[n - 1]; return { cambridge: s.cambridge, pakistan_class: s.pakistan_class, ages: s.ages }; }
  if (n === OLEVEL_STAGE) { const s = LATER_STAGES[0]; return { cambridge: s.cambridge, pakistan_class: "Class 9-10", ages: s.ages }; }
  return null;
}

// Where a learner stands on the way to the O Level course in a subject.
export function oLevel(subjectKey, stage) {
  const list = ALIGNMENT[subjectKey]?.o_level || [];
  if (!list.length || /^No O Level/.test(list[0])) return { has_o_level: false, note: list[0] || "No O Level for this subject." };
  const base = { has_o_level: true, courses: list };
  if (!stage) return { ...base, status: "not_set", text: "Set a starting stage first." };
  if (stage >= OLEVEL_STAGE) return { ...base, status: "ready", stages_to_go: 0, text: "Ready to start the O Level course." };
  const togo = OLEVEL_STAGE - stage;
  return {
    ...base, status: "on_the_way", stages_to_go: togo,
    text: togo === 1
      ? "One stage to go: once Stage 5 (Lower Secondary Stage 9) is secure and the teacher confirms, the O Level course can start."
      : `${togo} stages to go before the O Level course (it starts once Stage 5, Lower Secondary Stage 9, is secure).`
  };
}

// The full level of one learner in one subject, for parents, teachers and admins.
export function levelFor(subjectKey, rows, records) {
  const subject = SUBJECTS[subjectKey];
  const statuses = statusesFor(subjectKey, rows);
  const rec = latestRecord(records, subject.name);
  const stage = rec ? rec.stage : null;
  const stats = stage && stage <= STAGES.length ? stageStats(subjectKey, statuses, stage) : null;
  const suggested = suggestedStage(subjectKey, statuses);
  return {
    key: subjectKey, subject: subject.name,
    stage, stage_name: stage ? STAGE_NAMES[stage] : null,
    set_by: rec ? { kind: rec.kind, at: rec.created_at, reason: rec.reason || "", by: rec.decided_by_name || null } : null,
    percent: stats ? stats.percent : null, secure: stats ? stats.secure : null, total: stats ? stats.total : null, needed: stats ? stats.needed : null,
    ready: Boolean(stats && stats.ready),
    holding: stats ? stats.holding.slice(0, 8).map(g => ({ id: g.id, strand: g.strand, text: g.text, status: g.status })) : [],
    more_holding: stats ? Math.max(0, stats.holding.length - 8) : 0,
    suggested, suggested_name: suggested ? STAGE_NAMES[suggested] : null,
    match: stage ? schoolMatch(stage) : null,
    o_level: oLevel(subjectKey, stage)
  };
}

// Subjects a learner studies, in the framework's order (optional subjects only if chosen).
export function subjectsFor(student) {
  const chosen = student?.optional_subjects || [];
  return Object.entries(SUBJECTS).filter(([, s]) => !s.optional || chosen.includes(s.name)).map(([k]) => k);
}

export function levelsFor(student, rows, records) {
  return subjectsFor(student).map(k => levelFor(k, rows, records));
}

// What the child sees: their stage and how far through it, nothing else.
export function childView(level) {
  return {
    subject: level.subject,
    stage: level.stage,
    stage_name: level.stage_name,
    percent: level.stage && level.stage <= STAGES.length ? level.percent : null
  };
}

// Checks what a teacher or admin asks to record against the learner's level.
export function cleanMove(body, level) {
  if (!level) return { error: "Choose a subject." };
  const action = body?.action;
  const reason = String(body?.reason ?? "").trim().slice(0, 500);
  if (action === "place") {
    const n = Number(body?.stage);
    if (!Number.isInteger(n) || n < 1 || n > STAGES.length) return { error: "Choose a stage from 1 to 5." };
    if (!reason) return { error: "Say why this is the right starting stage (for example earlier school work or what you've seen)." };
    if (level.stage === n) return { error: `${level.subject} is already at Stage ${n}.` };
    return { kind: "placed", stage: n, reason };
  }
  if (action === "move_up") {
    if (!level.stage) return { error: "Set a starting stage first." };
    if (level.stage >= OLEVEL_STAGE) return { error: "This subject is already at the O Level course." };
    if (!level.ready) return { error: `Moving up needs at least ${level.needed} of the ${level.total} goals in Stage ${level.stage} at Secure mastery or better; ${level.secure} are so far.` };
    return { kind: "moved_up", stage: level.stage + 1, reason: reason || null };
  }
  return { error: "Choose move up or set the starting stage." };
}
