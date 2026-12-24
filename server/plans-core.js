// AI-drafted learning pathways (syllabi), lesson plans and progress reports,
// with no network or database code. Follows the AI agent blueprint: 3.3
// (pathway designer), 3.4 (lesson planner), 3.5 and 12 (reports), 11C
// (generate or revise a syllabus).

export const PLAN_SUBJECTS = ["Mathematics", "English", "Science", "Logical reasoning", "Coding & technology", "Creativity", "Life skills", "Urdu", "Pakistan Studies", "Islamic studies"];

// Resources the blueprint lists (section 7). Recommend only when they serve an objective.
export const RESOURCES = [
  { name: "Khan Academy", use: "Mathematics" },
  { name: "Code.org", use: "Coding and computational thinking" },
  { name: "ReadTheory", use: "Reading and comprehension" },
  { name: "Oak National Academy", use: "Science and structured lessons" },
  { name: "British Council LearnEnglish Kids", use: "English" },
  { name: "National Geographic Kids", use: "General knowledge and science reading" }
];

const clip = (v, n) => String(v ?? "").slice(0, n);
const str = { type: "string" };
const strs = { type: "array", items: str };
const obj = (props) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props });

// ---------- learning pathway ----------

export const PATHWAY_SCHEMA = obj({
  overview: str,
  long_term_outcomes: strs,
  term_goals: strs,
  units: { type: "array", items: obj({
    title: str, weeks: { type: "integer" }, outcomes: strs, prerequisites: strs, mastery_criteria: str,
    teaching_methods: str, activities: strs, resources: strs, assessment_evidence: str, support_and_extension: str
  }) },
  weekly_rhythm: str,
  balance_check: str,
  rationale: str,
  changes_from_previous: str,
  evidence_used: str,
  unknowns: str
});

export function cleanPathwayRequest(body) {
  const subject = PLAN_SUBJECTS.includes(body?.subject) ? body.subject : null;
  if (!subject) return { error: "Choose a subject." };
  const minutes = Number(body?.weekly_minutes);
  return {
    subject,
    goals: clip(body?.goals, 1500).trim(),
    interests: clip(body?.interests, 600).trim(),
    weekly_minutes: Number.isFinite(minutes) && minutes >= 15 && minutes <= 1200 ? Math.round(minutes) : null,
    weeks: Math.min(16, Math.max(2, Math.round(Number(body?.weeks) || 6))),
    change_reason: clip(body?.change_reason, 1500).trim()
  };
}

export function pathwayInstructions() {
  return `
You are Zivora Academy's learning pathway designer. You draft a personalised,
sequenced learning map for ONE learner in ONE subject, for a parent or teacher
to review and approve. Follow these rules (Zivora AI agent blueprint):
- Build it from the evidence given: latest assessments, skills with their status
  (Not assessed, Introduced, Developing, Supported understanding, Demonstrated
  independently, Secure mastery, Retention confirmed),
  tutor-session summaries and parent/teacher notes. Map what is secure, what is
  supported only, and the gaps and prerequisites.
- It is a learning map, not a list of topics or a copy of a platform's course:
  sequence units from prerequisites to harder applications, each with outcomes,
  observable mastery criteria (independent, explained, applied to a new example,
  remembered later), teaching methods, activities, practice, and the evidence
  that will show progress. Include support and extension.
- Start where the learner is, not where their age suggests. Do not spend units
  on skills at Secure mastery or Retention confirmed, except brief review. Skills
  that are Developing or Supported understanding need explicit teaching and
  independent practice.
- Set a realistic weekly rhythm for the time available, with review, practice,
  a small project or real-life application, and flexible catch-up time.
- Check the balance between academic work, technology and practical life skills;
  say so in balance_check.
- Recommend an external resource only when it serves a stated outcome, and say
  what the learner does there and what evidence to bring back. Resources Zivora
  uses: ${RESOURCES.map(r => `${r.name} (${r.use})`).join("; ")}.
- Never invent evidence. In evidence_used, name what the plan rests on (dates,
  types). In unknowns, say plainly what is missing or provisional (for example
  "no independent evidence yet for division"); recommend a short check where
  evidence is thin.
- If a previous approved pathway is given, revise it rather than starting over,
  keep what still fits, and explain each change in changes_from_previous.
  Otherwise write "First version." there.
- Plain, warm, professional language for parents and teachers. No comparisons
  with siblings or other children. No diagnostic labels.
- Zivora's Mastery Framework (evidence.framework, evidence.framework_strands):
  sequence units by strand from each strand's working stage (the first stage not
  yet secure; when framework_strands is null or a strand's evidence is "none",
  the stage is unknown, so plan a short check first and say so in unknowns).
  Every unit outcome starts with the framework objective id it serves in square
  brackets, for example "[maths.fractions.3.1] Finds equivalent fractions...".
  Use only ids given in framework. Follow the subject's evidence_rules in
  mastery_criteria and assessment_evidence. Strands marked as needing
  observation (reading aloud, speaking, making) need an adult-observed task.
- Zivora's Curriculum Map (evidence.curriculum): working_on, ready_next and
  gaps say what the evidence points to next; teach gaps before the objectives
  they hold back, and respect prerequisites (prerequisite_rule and
  extra_prerequisites). The map follows a Cambridge-style progression (see
  cambridge); never copy or quote a Cambridge syllabus. In unit resources,
  name resources from curriculum.resources by provider and title (no web
  addresses); prefer Zivora's own tutor practice, and use an outside resource
  only when it adds something for that outcome.
`.trim();
}

export function pathwayInput({ learner, request, evidence, previous }) {
  return [{ role: "user", content: JSON.stringify({
    learner, subject: request.subject,
    goals_from_parent_or_teacher: request.goals || null,
    interests: request.interests || null,
    time_available_minutes_per_week: request.weekly_minutes,
    length_in_weeks: request.weeks,
    reason_for_this_version: request.change_reason || null,
    evidence,
    previous_approved_pathway: previous || null
  }) }];
}

// ---------- lesson plan ----------

export const LESSON_SCHEMA = obj({
  objective: str,
  duration_minutes: { type: "integer" },
  breaks: str,
  starter_question: str,
  retrieval_practice: str,
  links_to_prior_learning: str,
  teaching_steps: strs,
  guided_practice: str,
  independent_tasks: obj({ support: str, core: str, extension: str }),
  exit_check: str,
  real_life_link: str,
  resources: strs,
  notes_for_adult: str
});

export function lessonInstructions() {
  return `
You are Zivora Academy's lesson planner. Turn the next outcome of the learner's
approved pathway into one lesson for a parent or teacher (with Zivora's AI tutor
helping). Rules (Zivora AI agent blueprint 3.4):
- One clear objective taken from the pathway unit; if the unit outcome starts
  with a Mastery Framework id in square brackets, start the objective with the
  same id. Starter question, then a
  short retrieval practice on earlier learning (use skills due for recall if
  given), then teaching steps in small parts, guided practice, independent
  tasks at three levels (support, core, extension) and an exit check that shows
  whether the learner can now do it on their own.
- Session length and breaks suit the learner's age and what the evidence says
  about their attention; younger children get shorter blocks.
- Build on what was actually taught before: if the last lesson was not
  finished, start from what remains. Never assume a planned lesson happened.
- Connect to everyday life where possible. Recommend a resource only if it
  serves the objective.
- Do not invent evidence. If something is unknown, say so in notes_for_adult.
- curriculum gives the Curriculum Map record of each objective the unit
  serves: its prerequisites (check them in the retrieval practice), mastery
  evidence (the exit check must collect some of it), a practical everyday use
  (for real_life_link) and resources. In resources, name only resources from
  curriculum by provider and title, never a web address; "for": "teacher"
  pages are for the adult preparing the lesson.
`.trim();
}

export function lessonInput({ learner, pathway, unit, skills, lastLessons, curriculum = [] }) {
  return [{ role: "user", content: JSON.stringify({ learner, subject: pathway.subject, unit, curriculum, pathway_overview: clip(pathway.content?.overview, 1200), weekly_rhythm: clip(pathway.content?.weekly_rhythm, 600), skills, recent_lessons: lastLessons }) }];
}

// The unit to plan next: the first unit whose lessons are not all delivered.
export function nextUnit(pathway, lessons = []) {
  const units = pathway?.content?.units || [];
  for (const u of units) {
    const done = lessons.filter(l => l.unit === u.title && l.status === "delivered").length;
    const weeks = Math.max(1, Number(u.weeks) || 1);
    if (done < weeks * 2) return u;   // about two taught lessons per week of a unit
  }
  return units[units.length - 1] || null;
}

export function cleanDelivery(body) {
  const status = ["delivered", "partly_delivered", "not_delivered"].includes(body?.status) ? body.status : null;
  if (!status) return { error: "Say whether the lesson was taught." };
  return { status, taught: clip(body?.taught, 2000).trim(), unfinished: clip(body?.unfinished, 2000).trim(), notes: clip(body?.notes, 2000).trim() };
}

// ---------- progress report ----------

export const REPORT_SCHEMA = obj({
  summary: str,
  facts_observed: strs,
  strengths: strs,
  difficulties: strs,
  interpretations: strs,
  next_steps: strs,
  how_parents_can_help: strs,
  examples_of_work: strs,
  flags_for_attention: strs,
  unknowns_and_missing_evidence: str,
  for_child: str
});

const DAY = 86_400_000;
const isoDay = t => new Date(t).toISOString().slice(0, 10);

// Monday-Sunday week that contains `day` ("YYYY-MM-DD").
export function weekOf(day) {
  const d = new Date(day + "T12:00:00Z");
  const dow = (d.getUTCDay() + 6) % 7;
  const start = new Date(d - dow * DAY);
  return { start: isoDay(start), end: isoDay(new Date(start.getTime() + 6 * DAY)) };
}

// Calendar month that contains `day` ("YYYY-MM-DD").
export function monthOf(day) {
  const [y, m] = day.split("-").map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${String(last).padStart(2, "0")}` };
}

// Counts the server works out itself, so the report rests on real numbers.
// dayOf turns a timestamp into the family's local "YYYY-MM-DD" (plain dates pass through).
export function reportFacts({ start, end, tutorSessions = [], checkIns = [], skills = [], reflections = [], lessons = [], dayOf = t => String(t).slice(0, 10) }) {
  const inRange = (t, s, e) => { if (!t) return false; const d = String(t).length === 10 ? String(t) : dayOf(t); return d >= s && d <= e; };
  const ts = tutorSessions.filter(s => inRange(s.started_at, start, end));
  const ci = checkIns.filter(c => inRange(c.finished_at || c.started_at, start, end));
  const ev = ts.flatMap(s => s.evidence || []);
  const changed = skills.filter(s => inRange(s.last_checked, start, end));
  const statusCount = {};
  for (const s of skills) statusCount[s.status] = (statusCount[s.status] || 0) + 1;
  return {
    period: { start, end },
    tutor: {
      sessions: ts.length,
      subjects: [...new Set(ts.map(s => s.subject))],
      attempts: ev.length,
      right_on_own: ev.filter(e => e.result === "correct" && e.support === "independent").length,
      right_with_help: ev.filter(e => e.result === "correct" && e.support !== "independent").length,
      minutes: Math.round(ts.reduce((m, s) => m + Math.max(0, (Date.parse(s.finished_at || s.last_activity_at || s.started_at) - Date.parse(s.started_at)) / 60000), 0))
    },
    check_ins: {
      finished: ci.filter(c => c.status !== "in_progress").length,
      approved: ci.filter(c => c.status === "approved").length,
      awaiting_review: ci.filter(c => c.status === "awaiting_review").length,
      subjects: [...new Set(ci.map(c => c.subject))]
    },
    skills: { total: skills.length, by_status: statusCount, checked_this_period: changed.length, due_for_recall: skills.filter(s => s.next_review && s.next_review <= end).length },
    lessons: { planned: lessons.filter(l => inRange(l.created_at, start, end)).length, delivered: lessons.filter(l => l.status === "delivered" && inRange(l.delivery?.at || l.updated_at, start, end)).length },
    reflections: reflections.filter(r => inRange(r.reflected_on || r.created_at, start, end)).length,
    wellbeing_flags: [...ts, ...ci].filter(x => x.wellbeing_flag).map(x => clip(x.wellbeing_flag, 300)),
    evidence_is_thin: ev.length + ci.length < 3
  };
}

export function reportInstructions(kind = "weekly") {
  const monthly = kind === "monthly";
  return `
You write a ${monthly ? "monthly" : "weekly"} progress report on ONE learner for their parent and teacher,
from Zivora's recorded evidence only. Rules (Zivora AI agent blueprint 3.5, 12):
- Use only the facts and records given. Never invent answers, marks, topics,
  attendance or progress. If evidence is missing or thin, say so prominently in
  unknowns_and_missing_evidence and in summary.
- Keep apart: facts_observed (what happened, with numbers and dates),
  interpretations (what it probably means, hedged), next_steps (specific
  teaching actions) and unknowns.
- Show strengths as well as difficulties. Use real examples of the learner's
  work from the records in examples_of_work (short quotes or tasks).
- Help with a hint or explanation is supported learning, not independent
  mastery. Explain any mastery label you mention in plain words.
- No grade-level claims, no diagnostic labels, no comparison with siblings or
  other children, no ranking.
- how_parents_can_help: 2-3 light, practical ideas that do not turn home into a
  constant exam.
- flags_for_attention: persistent difficulties, disengagement, wellbeing notes,
  check-ins waiting for review, or missing evidence. Empty if none.
- for_child: one or two warm sentences for the child, no marks or labels.
- strands (Zivora's Mastery Framework), when given: report progress per strand,
  with its working stage (Stage 1 Foundation, 2 Building, 3 Extending, 4
  Advanced) and how much evidence there is ("none" or "partial" stated plainly).
  Never give one grade for a subject, and never present a stage as a school
  grade or an age level.${monthly ? `
- This is a MONTHLY report: in summary and interpretations, cover overall
  development over the month, progress subject by subject, how skills moved
  toward mastery, retention (recall checks due or passed), and learning habits
  and engagement (how often and how long they learned). Strengths and areas
  needing attention both appear. Recommendations for the teacher go in
  next_steps.` : ""}
- Everything you write is the AI's reading of the records. The learner's
  teacher may add their own comment separately; never write as the teacher.
`.trim();
}

export function reportInput({ learner, facts, tutorSessions, checkIns, skills, reflections, lessons, strands = [] }) {
  return [{ role: "user", content: JSON.stringify({
    learner, facts,
    tutor_sessions: tutorSessions.slice(0, 12).map(s => ({ date: clip(s.started_at, 10), subject: s.subject, goal: clip(s.goal, 200), summary: s.summary ? Object.fromEntries(Object.entries(s.summary).filter(([k]) => k !== "for_child" && k !== "counts").map(([k, v]) => [k, clip(v, 400)])) : null, sample_attempts: (s.evidence || []).slice(0, 4).map(e => ({ task: clip(e.task, 150), response: clip(e.response, 150), result: e.result, support: e.support })) })),
    check_ins: checkIns.slice(0, 8).map(c => ({ date: clip(c.finished_at || c.started_at, 10), subject: c.subject, status: c.status, summary: c.result?.summary ? { questions: c.result.summary.questions, counts: c.result.summary.counts, secure_level: c.result.summary.secureLevel } : null, report: c.result?.report ? { strengths: clip(c.result.report.strengths, 300), knowledge_gaps: clip(c.result.report.knowledge_gaps, 300), evidence: clip(c.result.report.evidence, 300) } : null })),
    skills: skills.slice(0, 40).map(s => ({ subject: s.subject, skill: s.skill, status: s.status, on_own: s.independent_count, with_help: s.supported_count, not_yet: s.not_yet_count, last_checked: s.last_checked })),
    reflections: reflections.slice(0, 7).map(r => ({ date: r.reflected_on, learned: clip(r.learned, 200), tricky: clip(r.challenge, 200), feeling: r.feeling })),
    lessons: lessons.slice(0, 8).map(l => ({ subject: l.subject, unit: l.unit, status: l.status, objective: clip(l.plan?.objective, 200), taught: clip(l.delivery?.taught, 300), unfinished: clip(l.delivery?.unfinished, 300) })),
    ...(strands.length ? { strands: strands.map(x => ({ subject: x.subject, strands: x.strands.filter(st => st.evidence !== "none").map(st => ({ strand: st.strand, working_stage: st.working_stage, secure_stages: st.secure_stages, evidence: st.evidence })) })) } : {})
  }) }];
}

export const learnerFacts = (student, age) => ({ first_name: clip(student?.display_name, 40).split(" ")[0], age: age ?? "not known", notes: clip(student?.learning_notes, 1200) || null });

// ---------- teacher edits (026) ----------

// Fits what a teacher typed to one of the schemas above, so an edited plan,
// pathway or report keeps exactly the shape the pages expect: the same keys,
// text clipped, lists of text without empty lines, whole numbers in range.
// Keys the schema doesn't have are dropped.
export function cleanToSchema(schema, value) {
  if (!schema) return null;
  if (schema.type === "string") return clip(typeof value === "string" ? value : value == null ? "" : String(value), 4000).trim();
  if (schema.type === "integer") {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.min(1000, Math.max(0, n)) : 0;
  }
  if (schema.type === "array") {
    const items = (Array.isArray(value) ? value : []).slice(0, 40).map(v => cleanToSchema(schema.items, v));
    return schema.items?.type === "string" ? items.filter(Boolean) : items;
  }
  if (schema.type === "object") {
    const src = value && typeof value === "object" && !Array.isArray(value) ? value : {};
    return Object.fromEntries(Object.entries(schema.properties || {}).map(([k, s]) => [k, cleanToSchema(s, src[k])]));
  }
  return null;
}
