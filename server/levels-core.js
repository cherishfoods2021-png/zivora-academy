// Stage levels and O Level readiness (owner's decision of 25 Dec 2026), with
// no network or database code.
//
// Each learner has one stage per subject on the Mastery Framework's five
// stages, plus Stage 6. The O Level course starts after Stage 4 (owner's
// choice "Start after Stage 4", 25 Dec 2026), as in Pakistani schools where
// O Level runs from Class 9: Stage 5 (Secondary, Class 9) is O Level year 1,
// and Stage 6 is O Level year 2, the exam year (its goals are not written in
// Zivora yet).
//   - The starting stage comes from Zivora's own assessment (owner's decision,
//     25 Dec 2026, as agreed when the project started): Zivora reads the
//     learner's assessments (baseline reports, approved check-ins and their
//     levels, skill evidence) and suggests a stage per subject with its reason.
//     The learner's teacher or an admin reviews it and approves it (or places
//     the learner elsewhere, with a reason). Pathways and check-ins then start
//     from the approved stage. After that the learner moves up only when the
//     evidence is there AND a teacher confirms.
//   - Progress in a stage is the share of that stage's goals (objectives, all
//     strands of the subject) at Secure mastery or Retention confirmed, after
//     the teacher's mastery decisions (027) are applied.
//   - Moving up is offered once at least 80% of the stage's goals are secure
//     (READY_SHARE). The teacher still decides.
//   - Moving up from Stage 4 (Cambridge Lower Secondary Stages 7-8) means the
//     learner is ready to start the O Level course in that subject, with
//     Stage 5 as O Level year 1. Moving up from Stage 5 starts O Level year 2.
// Children see their stage, a progress bar and their stage's goals, each as
// done (secure) or still growing, never the mastery labels (owner's decision,
// 25 Dec 2026). Siblings are never compared: every result is for one learner.

import { SUBJECTS, STAGES, STATUSES, objectives } from "./mastery-framework.js";
import { SPINE, ALIGNMENT } from "./curriculum-map.js";

export const READY_SHARE = 0.8;
export const SECURE = ["Secure mastery", "Retention confirmed"];
export const OLEVEL_START = 5;   // the first O Level year
export const TOP_STAGE = 6;      // O Level year 2, the exam year
export const KINDS = ["suggested", "placed", "moved_up"];
export const STAGE_NAMES = { ...Object.fromEntries(STAGES.map(s => [s.n, s.name])), [OLEVEL_START]: "Secondary, O Level year 1", [TOP_STAGE]: "O Level year 2" };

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
  return open ? open.stage : TOP_STAGE;
}

const newestFirst = (a, b) => String(b.created_at).localeCompare(String(a.created_at));

// The latest teacher or admin record for a subject (a suggestion is not one), or null.
export function latestRecord(records = [], subjectName) {
  return records.filter(r => r.subject === subjectName && r.kind !== "suggested").sort(newestFirst)[0] || null;
}

// Zivora's suggestion still waiting for a teacher or admin: the newest one,
// if it is newer than the last placement or move. null otherwise.
export function pendingSuggestion(records = [], subjectName) {
  const sug = records.filter(r => r.subject === subjectName && r.kind === "suggested").sort(newestFirst)[0];
  if (!sug) return null;
  const last = latestRecord(records, subjectName);
  return last && String(last.created_at) >= String(sug.created_at) ? null : sug;
}

// The check-in level (A-J) a stage starts at, for pathways and check-ins.
export function levelForStage(n) {
  return n >= 1 && n <= STAGES.length ? STAGES[n - 1].levels[0] : null;
}

// Rough school-year match for a stage.
export function schoolMatch(n) {
  if (n === OLEVEL_START) return { cambridge: "Cambridge O Level, year 1 (with Lower Secondary Stage 9 work)", pakistan_class: "Class 9", ages: "14-15" };
  if (n >= 1 && n <= SPINE.length) { const s = SPINE[n - 1]; return { cambridge: s.cambridge, pakistan_class: s.pakistan_class, ages: s.ages }; }
  if (n === TOP_STAGE) return { cambridge: "Cambridge O Level, year 2 (the exam year)", pakistan_class: "Class 10-11", ages: "15-16" };
  return null;
}

// Where a learner stands on the way to the O Level course in a subject.
export function oLevel(subjectKey, stage) {
  const list = ALIGNMENT[subjectKey]?.o_level || [];
  if (!list.length || /^No O Level/.test(list[0])) return { has_o_level: false, note: list[0] || "No O Level for this subject." };
  const base = { has_o_level: true, courses: list };
  if (!stage) return { ...base, status: "not_set", text: "Set a starting stage first." };
  if (stage >= TOP_STAGE) return { ...base, status: "in_course", stages_to_go: 0, text: "In O Level year 2, the exam year." };
  if (stage === OLEVEL_START) return { ...base, status: "in_course", stages_to_go: 0, text: "In the O Level course, year 1 (Stage 5). Year 2, the exam year, follows once Stage 5 is secure and the teacher confirms." };
  const togo = OLEVEL_START - stage;
  return {
    ...base, status: "on_the_way", stages_to_go: togo,
    text: togo === 1
      ? "One stage to go: once Stage 4 is secure and the teacher confirms, the O Level course starts with Stage 5 (year 1)."
      : `${togo} stages to go before the O Level course (it starts with Stage 5, once Stage 4 is secure).`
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
  const sug = pendingSuggestion(records, subject.name);
  return {
    key: subjectKey, subject: subject.name,
    stage, stage_name: stage ? STAGE_NAMES[stage] : null,
    set_by: rec ? { kind: rec.kind, at: rec.created_at, reason: rec.reason || "", by: rec.decided_by_name || null } : null,
    percent: stats ? stats.percent : null, secure: stats ? stats.secure : null, total: stats ? stats.total : null, needed: stats ? stats.needed : null,
    ready: Boolean(stats && stats.ready),
    holding: stats ? stats.holding.slice(0, 8).map(g => ({ id: g.id, strand: g.strand, text: g.text, status: g.status })) : [],
    more_holding: stats ? Math.max(0, stats.holding.length - 8) : 0,
    suggested, suggested_name: suggested ? STAGE_NAMES[suggested] : null,
    zivora_suggestion: sug ? { id: sug.id, stage: sug.stage, stage_name: STAGE_NAMES[sug.stage], reason: sug.reason || "", at: sug.created_at,
      confidence: sug.evidence?.confidence || null, check_next: sug.evidence?.check_next || "", sources: sug.evidence?.sources || [] } : null,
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

// What the child sees: their stage, how far through it, and the stage's goals
// as done or still growing. No mastery labels, no adults' notes, no reasons.
export function childView(level, rows = []) {
  const inStage = level.stage && level.stage <= STAGES.length;
  const statuses = inStage ? statusesFor(level.key, rows) : {};
  const goals = inStage ? objectives(level.key).filter(o => o.stage === level.stage)
    .map(o => ({ text: o.text, done: isSecure(statuses[o.id]) })) : [];
  return {
    subject: level.subject,
    stage: level.stage,
    stage_name: level.stage_name,
    percent: inStage ? level.percent : null,
    done: inStage ? level.secure : null,
    total: inStage ? level.total : null,
    to_move_up: inStage ? Math.max(0, level.needed - level.secure) : null,
    goals
  };
}

// Checks what a teacher or admin asks to record against the learner's level.
export function cleanMove(body, level) {
  if (!level) return { error: "Choose a subject." };
  const action = body?.action;
  const reason = String(body?.reason ?? "").trim().slice(0, 500);
  if (action === "approve") {
    const sug = level.zivora_suggestion;
    if (!sug || (body?.suggestion_id && body.suggestion_id !== sug.id)) return { error: "There is no suggestion from Zivora waiting for this subject. Ask Zivora to suggest stages first." };
    return { kind: "placed", stage: sug.stage, reason: ("Approved Zivora's suggestion. " + (reason || sug.reason)).slice(0, 500), suggestion_id: sug.id };
  }
  if (action === "place") {
    const n = Number(body?.stage);
    if (!Number.isInteger(n) || n < 1 || n > STAGES.length) return { error: "Choose a stage from 1 to 5." };
    if (!reason) return { error: "Say why this is the right starting stage (for example earlier school work or what you've seen)." };
    if (level.stage === n) return { error: `${level.subject} is already at Stage ${n}.` };
    return { kind: "placed", stage: n, reason, ...(level.zivora_suggestion ? { suggestion_id: level.zivora_suggestion.id } : {}) };
  }
  if (action === "move_up") {
    if (!level.stage) return { error: "Set a starting stage first." };
    if (level.stage >= TOP_STAGE) return { error: "This subject is already in O Level year 2, the last stage." };
    if (!level.ready) return { error: `Moving up needs at least ${level.needed} of the ${level.total} goals in Stage ${level.stage} at Secure mastery or better; ${level.secure} are so far.` };
    return { kind: "moved_up", stage: level.stage + 1, reason: reason || null };
  }
  return { error: "Choose approve, move up or set the starting stage." };
}

// ---------- Zivora's stage suggestion (one AI call per learner) ----------

// Subject names used in older records (the dashboard and the ChatGPT
// baselines) for framework subjects.
const ALIASES = { "coding": "coding", "coding & technology": "coding", "practical life skills": "life", "life skills": "life", "logical reasoning": "logic", "logic": "logic", "english reading": "reading", "english": "reading", "maths": "maths", "math": "maths", "mathematics": "maths", "islamiat": "islamic", "islamiyat": "islamic" };
export function subjectKeyFor(name) {
  const n = String(name || "").trim().toLowerCase();
  return Object.keys(SUBJECTS).find(k => SUBJECTS[k].name.toLowerCase() === n) || ALIASES[n] || null;
}
const clip = (v, n) => String(v ?? "").slice(0, n);

// What one stage of a subject covers, in a line per strand (the first goal).
export function stageOutline(subjectKey) {
  const subject = SUBJECTS[subjectKey];
  return STAGES.map(st => ({
    stage: st.n, name: st.name, usual_ages: st.ages, cambridge: schoolMatch(st.n)?.cambridge,
    goals: subject.strands.map(x => `${x.name}: ${x.stages[st.n - 1][0]}`)
  }));
}

// The evidence for each subject the learner studies that has any.
export function suggestionEvidence(student, { baselines = [], checkins = [], rows = [], age = null } = {}) {
  const out = [];
  for (const key of subjectsFor(student)) {
    const b = baselines.filter(r => subjectKeyFor(r.subject) === key);
    const c = checkins.filter(r => subjectKeyFor(r.subject) === key);
    const statuses = statusesFor(key, rows);
    const byStage = STAGES.map(st => {
      const s = stageStats(key, statuses, st.n);
      return { stage: st.n, goals: s.total, secure: s.secure, assessed: s.assessed };
    }).filter(x => x.assessed > 0);
    if (!b.length && !c.length && !byStage.length) continue;
    out.push({
      subject: SUBJECTS[key].name,
      baseline_reports: b.slice(0, 5).map(r => ({ date: r.assessed_on, type: clip(r.assessment_type, 80), topics: clip(r.topic, 300), support: clip(r.confidence, 60), notes: clip(r.teacher_notes, 1500), carry_on_from: clip(r.extra?.resume_plan, 400) || undefined, provisional: r.extra?.evidence_status === "provisional" || /PROVISIONAL|IN PROGRESS/i.test(r.teacher_notes || "") })),
      zivora_checkins: c.slice(0, 5).map(r => ({ date: clip(r.finished_at || r.started_at, 10), status: r.status, level_reached: r.current_level, stage_of_that_level: STAGES.find(s => s.levels.includes(r.current_level))?.n || null, report: r.result?.report ? { level: clip(r.result.report.current_level, 120), gaps: clip(r.result.report.knowledge_gaps, 300), recommended_start: clip(r.result.report.recommended_start, 120) } : undefined })),
      skill_evidence_by_stage: byStage,
      stages: stageOutline(key)
    });
  }
  return { age_for_context_only: age, subjects: out };
}

export const SUGGESTION_SCHEMA = {
  type: "object", additionalProperties: false, required: ["suggestions"],
  properties: {
    suggestions: { type: "array", items: {
      type: "object", additionalProperties: false, required: ["subject", "stage", "confidence", "reason", "check_next", "sources"],
      properties: {
        subject: { type: "string" },
        stage: { type: "integer", minimum: 1, maximum: 5 },
        confidence: { type: "string", enum: ["low", "medium", "high"] },
        reason: { type: "string" },
        check_next: { type: "string" },
        sources: { type: "array", items: { type: "string" } }
      }
    } }
  }
};

export function suggestionInstructions() {
  return [
    "You are Zivora's placement assessor at Zivora Academy, a small online school for children in Pakistan on a Cambridge-style path toward O Level.",
    "For each subject in the evidence, suggest the stage (1 to 5) the learner should start learning at: the stage whose goals they are working on now, not one they have already secured and not one well beyond them.",
    "Use only the evidence given: baseline reports, Zivora check-ins (level_reached and its stage are the strongest evidence when the check-in was approved) and skill evidence by stage. Each stage lists what it covers.",
    "Age is context only. Never place a learner by age alone; if the evidence is thin, say so, pick the stage the evidence best supports, and set confidence to low.",
    "Baseline reports marked provisional were written from summaries; treat them as a starting guide and say what to recheck in check_next.",
    "A right answer after help is supported learning, not independent.",
    "reason: two or three plain sentences for the teacher on why this stage, naming what the learner did on their own and what is not yet secure. check_next: one short line on what Zivora should check first at that stage. sources: the records you used, in a few words each.",
    "Describe learning, never the child: no labels, diagnoses or comparisons with other children.",
    "Give one suggestion per subject in the evidence and no others."
  ].join("\n");
}

export function suggestionInput(learnerName, evidence) {
  return JSON.stringify({ learner_first_name: learnerName, evidence });
}

// Keeps only suggestions for subjects that were in the evidence.
export function cleanSuggestions(raw, evidence) {
  const allowed = new Set((evidence?.subjects || []).map(s => s.subject));
  const seen = new Set();
  const out = [];
  for (const x of Array.isArray(raw?.suggestions) ? raw.suggestions : []) {
    const key = subjectKeyFor(x?.subject);
    const name = key ? SUBJECTS[key].name : null;
    const stage = Number(x?.stage);
    if (!name || !allowed.has(name) || seen.has(name) || !Number.isInteger(stage) || stage < 1 || stage > STAGES.length) continue;
    const reason = clip(x.reason, 500).trim();
    if (!reason) continue;
    seen.add(name);
    out.push({
      subject: name, stage, reason,
      confidence: ["low", "medium", "high"].includes(x.confidence) ? x.confidence : "low",
      check_next: clip(x.check_next, 300).trim(),
      sources: (Array.isArray(x.sources) ? x.sources : []).slice(0, 6).map(v => clip(v, 120))
    });
  }
  return out;
}
