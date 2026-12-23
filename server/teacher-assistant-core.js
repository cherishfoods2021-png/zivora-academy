// The AI teaching assistant (teacher portal): pure helpers with no network or
// database code. A teacher asks a question, optionally about one learner they
// teach; the assistant answers from that learner's recorded evidence only
// (skills with the teacher's decisions, approved check-in results, tutor
// session summaries, observations, support plans, journal notes, the approved
// pathway and recent lessons). Never the child's own words from a chat,
// reflections or wellbeing notes, and never another learner's records.
export const ASSISTANT_SCHEMA = {
  type: "object", additionalProperties: false,
  properties: {
    answer: { type: "string" },
    suggestions: { type: "array", items: { type: "string" } },
    evidence_used: { type: "array", items: { type: "string" } },
    caution: { type: "string" }
  },
  required: ["answer", "suggestions", "evidence_used", "caution"]
};

export const QUICK = [
  ["struggle", "Why is this learner finding a skill hard?"],
  ["explain", "Give me a different way to explain a concept."],
  ["remedial", "Prepare a short remedial lesson."],
  ["check", "Suggest a fresh question to check mastery, with its answer."],
  ["summary", "Summarise this learner's recent learning difficulties."]
];

const clip = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

// What the teacher typed: a question of 3 to 2000 characters.
export function cleanQuestion(body) {
  const question = String(body?.question ?? "").trim().slice(0, 2000);
  if (question.length < 3) return { error: "Type your question." };
  const studentId = body?.student_id ? String(body.student_id) : null;
  return { question, studentId };
}

// The learner's evidence, cut to what the assistant needs.
export function evidenceFor({ learner = null, skills = [], checkIns = [], tutor = [], observations = [], plans = [], journal = [], pathway = null, lessons = [] } = {}) {
  if (!learner) return null;
  return {
    learner: { first_name: clip(learner.name, 40), age: learner.age ?? null, optional_subjects: learner.optional_subjects || [] },
    skills: skills.slice(0, 60).map(s => ({ subject: s.subject, skill: clip(s.skill, 120), level: s.status, right_on_own: s.independent_count || 0, right_with_help: s.supported_count || 0, not_yet: s.not_yet_count || 0,
      ...(s.teacher_decision ? { teacher_decision: s.teacher_decision } : {}), last_checked: s.last_checked || null })),
    check_ins: checkIns.slice(0, 10).map(c => ({ subject: c.subject, finished: String(c.finished_at || c.started_at || "").slice(0, 10),
      level: clip(c.result?.report?.current_level, 160) || null, strengths: clip(c.result?.report?.strengths, 300),
      gaps: clip([c.result?.report?.knowledge_gaps, c.result?.report?.weaknesses].filter(Boolean).join("; "), 400), next: clip(c.result?.report?.continuation_point, 200) })),
    tutor_sessions: tutor.slice(0, 10).map(t => ({ subject: t.subject, day: String(t.started_at || "").slice(0, 10), worked_on: clip(t.summary?.worked_on, 300),
      right_on_own: clip(t.summary?.independent, 200), right_with_help: clip(t.summary?.with_help, 200), misconceptions: clip(t.summary?.misconceptions, 200), next_step: clip(t.summary?.next_step, 200) })),
    observations: observations.slice(0, 15).map(o => ({ day: o.observed_on, subject: o.subject, skill: clip(o.objective, 120), result: o.result, support: o.support, note: clip(o.note, 200) })),
    support_plans: plans.slice(0, 10).map(p => ({ subject: p.subject, skill: clip(p.skill, 120), evidence: clip(p.gap, 300), plan: clip(p.plan, 300), status: p.status, outcome: clip(p.outcome, 200) })),
    journal: journal.slice(0, 10).map(j => ({ day: j.observed_on, area: j.area, what_happened: clip(j.what_happened, 300) })),
    pathway: pathway ? { subject: pathway.subject, units: (pathway.content?.units || []).slice(0, 12).map(u => clip(u.title || u.unit || u.name, 120)) } : null,
    recent_lessons: lessons.slice(0, 5).map(l => ({ subject: l.subject, unit: clip(l.unit, 160), status: l.status }))
  };
}

export function assistantInstructions() {
  return [
    "You are Zivora's teaching assistant, helping a teacher at Zivora Academy, a small online school for children in Pakistan working toward Cambridge O Level.",
    "Answer the teacher's question in clear, practical English, as one teacher to another. Keep it under 300 words unless they ask for a lesson or questions.",
    "When a learner's evidence is given, use only that evidence for anything you say about the learner. Never invent results, attempts or facts. If the evidence is thin or does not answer the question, say so plainly and suggest what to check next (an observation, a re-check, a few practice questions).",
    "List in evidence_used the specific records you relied on, in a few words each (for example 'Fractions: 2 right with help, 3 not yet'). Leave it empty when you used none.",
    "Describe learning, never the child: no diagnoses, no labels such as lazy, weak, slow, ADHD or dyslexic, and no guesses about health, family or feelings. Never compare the learner with other children.",
    "A right answer after a hint or explanation is supported learning, not independent mastery. Mastery levels come only from evidence: you may suggest checks, but never say a level should be raised.",
    "For a fresh mastery-check question, give one new question with its answer and what a right answer on their own would show. For a lesson, give objective, a short explanation, a worked example, practice and a quick exit check.",
    "Put 1 to 4 short next steps for the teacher in suggestions. Put any limit the teacher should know (thin evidence, old records, a skill not yet assessed) in caution, or leave it empty."
  ].join("\n");
}

export function assistantInput({ question, evidence }) {
  return JSON.stringify({ teacher_question: question, learner_evidence: evidence || "No learner chosen: answer as general teaching advice and do not discuss any particular child." });
}

// The answer as saved and shown: plain strings, cut to size.
export function cleanAnswer(a) {
  return {
    answer: String(a?.answer ?? "").slice(0, 6000),
    suggestions: (Array.isArray(a?.suggestions) ? a.suggestions : []).slice(0, 4).map(s => String(s).slice(0, 300)),
    evidence_used: (Array.isArray(a?.evidence_used) ? a.evidence_used : []).slice(0, 12).map(s => String(s).slice(0, 200)),
    caution: String(a?.caution ?? "").slice(0, 600)
  };
}
