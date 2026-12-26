import test from "node:test";
import assert from "node:assert/strict";
import {
  cleanMessage, staleReason, tutorContext, tutorInstructions, evidenceFrom, evidenceCounts, forChild,
  TURN_SCHEMA, SUMMARY_SCHEMA, QUICK, TUTOR_LIMITS, turnInput
} from "./tutor-core.js";

test("messages are trimmed, capped and quick replies use fixed text", () => {
  assert.deepEqual(cleanMessage({ text: "  hi \n there " }), { text: "hi there", quick: null, via: "typed", lang: "en" });
  assert.deepEqual(cleanMessage({ text: "آٹھ", via: "voice", lang: "ur" }), { text: "آٹھ", quick: null, via: "voice", lang: "ur" });
  assert.equal(cleanMessage({ text: "x".repeat(5000) }).text.length, TUTOR_LIMITS.messageChars);
  assert.ok(cleanMessage({ text: "   " }).error);
  assert.deepEqual(cleanMessage({ quick: "break", text: "ignored", via: "voice" }), { text: QUICK.break, quick: "break", via: "typed", lang: "en" });
  assert.equal(cleanMessage({ quick: "nonsense", text: "hello" }).quick, null);
});

test("stale sessions: too long, or idle too long", () => {
  const now = new Date("2026-12-21T10:00:00Z");
  assert.equal(staleReason({ started_at: "2026-12-21T09:30:00Z", last_activity_at: "2026-12-21T09:55:00Z" }, now), null);
  assert.equal(staleReason({ started_at: "2026-12-21T08:30:00Z", last_activity_at: "2026-12-21T09:59:00Z" }, now), "time limit reached");
  assert.equal(staleReason({ started_at: "2026-12-21T09:20:00Z", last_activity_at: "2026-12-21T09:20:00Z" }, now), "left without finishing");
});

test("context comes from records: first name, age, notes, latest next step", () => {
  const ctx = tutorContext({
    student: { display_name: "Mayeda Khan", learning_notes: "Loves baking" }, age: 12, subject: "Mathematics",
    assessments: [{ assessed_on: "2026-12-20", assessment_type: "Baseline", teacher_notes: "Division shaky", extra: { resume_plan: "126 ÷ 6" } }],
    mastery: [{ skill: "Fractions", status: "Developing", observed_on: "2026-12-19" }],
    sessions: [{ started_at: "2026-12-20T10:00:00Z", goal: "Division", summary: { worked_on: "Short division" }, continuation_point: "Recheck 84 ÷ 4" }]
  });
  assert.equal(ctx.learner.first_name, "Mayeda");
  assert.equal(ctx.learner.age, 12);
  assert.equal(ctx.parent_and_teacher_notes, "Loves baking");
  assert.equal(ctx.continuation_point, "Recheck 84 ÷ 4");
  assert.equal(ctx.latest_assessments[0].carry_on_from, "126 ÷ 6");
  assert.equal(ctx.skills[0].status, "Developing");
  const text = tutorInstructions(ctx);
  assert.match(text, /one question at a time/i);
  assert.match(text, /NOT independent/);
  assert.match(text, /never compare/i);
  assert.match(text, /Recheck 84/);
});

test("age changes the teaching style, not the warmth", () => {
  const base = { student: { display_name: "A" }, subject: "English" };
  assert.match(tutorInstructions(tutorContext({ ...base, age: 7 })), /very simple words/);
  assert.match(tutorInstructions(tutorContext({ ...base, age: 9 })), /guided discovery/);
  assert.match(tutorInstructions(tutorContext({ ...base, age: 12 })), /abstract reasoning/);
  for (const age of [7, 9, 12]) assert.match(tutorInstructions(tutorContext({ ...base, age })), /warm, playful and patient/);
});

test("evidence is kept only when the AI recorded a real attempt", () => {
  const at = "2026-12-21T10:00:00Z";
  assert.equal(evidenceFrom({ evidence: { recorded: false, result: "none", support: "none" } }, at), null);
  assert.equal(evidenceFrom({ evidence: { recorded: true, result: "none", support: "hint" } }, at), null);
  const e = evidenceFrom({ evidence: { recorded: true, objective: "Fractions", task: "1/2 of 8", response: "4", result: "correct", support: "hint", note: "" } }, at);
  assert.equal(e.support, "hint");
  assert.equal(e.at, at);
  assert.deepEqual(evidenceCounts([
    { result: "correct", support: "independent" }, { result: "correct", support: "explanation" }, { result: "incorrect", support: "independent" }
  ]), { attempts: 3, independent: 1, supported: 1, notYet: 1 });
});

test("the child sees only the conversation and the friendly next line", () => {
  const out = forChild({ id: "1", subject: "Science", status: "finished", transcript: [{ role: "assistant", text: "Hi" }, { role: "user", text: "Hello" }],
    evidence: [{ result: "correct" }], summary: { for_child: "Next time: magnets!", misconceptions: "secret" } });
  assert.deepEqual(out, { id: "1", subject: "Science", done: true, messages: [{ i: 0, from: "zivora", text: "Hi" }, { i: 1, from: "me", text: "Hello" }], next: "Next time: magnets!" });
});

test("schemas are strict and list every property as required", () => {
  for (const s of [TURN_SCHEMA, SUMMARY_SCHEMA, TURN_SCHEMA.properties.evidence]) {
    assert.equal(s.additionalProperties, false);
    assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort());
  }
});

test("only the latest turns go to the AI", () => {
  const t = Array.from({ length: 40 }, (_, i) => ({ role: i % 2 ? "user" : "assistant", text: "m" + i }));
  const input = turnInput(t);
  assert.equal(input.length, 24);
  assert.equal(input.at(-1).content, "m39");
});

test("every check-in subject has the same name as a tutor subject, so evidence lines up", async () => {
  const { SUBJECTS } = await import("./assessment-core.js");
  const { TUTOR_SUBJECTS } = await import("./tutor-core.js");
  const { PLAN_SUBJECTS } = await import("./plans-core.js");
  const tutorNames = Object.values(TUTOR_SUBJECTS).map(s => s.name);
  for (const s of Object.values(SUBJECTS)) {
    assert.ok(tutorNames.includes(s.name), s.name);
    assert.ok(PLAN_SUBJECTS.includes(s.name), s.name);
  }
  assert.equal(Object.keys(SUBJECTS).length, 10);
  // The ten check-in subjects, plus Spoken English, a speaking lesson whose
  // evidence counts toward English (docs/SPOKEN_ENGLISH.md).
  assert.equal(Object.keys(TUTOR_SUBJECTS).length, 11);
  assert.equal(TUTOR_SUBJECTS.spoken.records, "English");
  // Every check-in subject is a Mastery Framework subject with the same key.
  const { SUBJECTS: FW } = await import("./mastery-framework.js");
  for (const [k, s] of Object.entries(SUBJECTS)) assert.equal(FW[k]?.name, s.name, k);
});

test("Islamic studies is offered only to learners whose family turned it on", async () => {
  const { offered } = await import("./assessment-core.js");
  assert.equal(offered("Islamic studies", { optional_subjects: [] }), false);
  assert.equal(offered("Islamic studies", {}), false);      // before migration 011: off
  assert.equal(offered("Islamic studies", { optional_subjects: ["Islamic studies"] }), true);
  assert.equal(offered("Urdu", {}), true);
  assert.equal(offered("Mathematics", null), true);
});

test("Urdu and Islamic studies carry their own guidance to the tutor and the assessor", async () => {
  const { assessorInstructions } = await import("./assessment-core.js");
  const ctx = n => tutorContext({ student: { display_name: "Test" }, age: 9, subject: n });
  assert.match(tutorInstructions(ctx("Islamic studies")), /never ask whether the child prays/);
  assert.match(tutorInstructions(ctx("Urdu")), /Roman Urdu/);
  assert.doesNotMatch(tutorInstructions(ctx("Mathematics")), /About this subject/);
  assert.match(assessorInstructions("islamic", 9), /never whether the child prays/);
  assert.match(assessorInstructions("urdu", 9), /Urdu script/);
});

test("tutor evidence keeps a framework id only for its own subject", () => {
  const turn = id => ({ evidence: { recorded: true, objective: "Bar charts", objective_id: id, task: "t", response: "r", result: "correct", support: "independent", note: "" } });
  assert.equal(evidenceFrom(turn("maths.data.2.1"), "x", "Mathematics").objective_id, "maths.data.2.1");
  assert.equal(evidenceFrom(turn("reading.comprehension.1.1"), "x", "Mathematics").objective_id, undefined);
  assert.equal(evidenceFrom(turn("maths.data.2.1"), "x").objective_id, undefined);
  assert.ok(TURN_SCHEMA.properties.evidence.required.includes("objective_id"));
});

test("tutor context carries the framework and the instructions explain it", () => {
  const framework = { subject: "Mathematics", strands: [{ strand: "Data and statistics", objectives: [{ id: "maths.data.2.1", text: "Reads bar charts." }] }] };
  const ctx = tutorContext({ student: { display_name: "Test Child" }, age: 9, subject: "Mathematics", framework });
  assert.deepEqual(ctx.framework, framework);
  assert.match(tutorInstructions(ctx), /evidence\.objective_id/);
});

test("an outside resource is shown only when the tutor was given it, with the map's own link", async () => {
  const { resourceFrom } = await import("./tutor-core.js");
  const offered = ["oak-m6-ratio"];
  const r = resourceFrom({ resource_id: "oak-m6-ratio" }, "Mathematics", offered);
  assert.equal(r.title, "Ratio and proportion (Year 6)");
  assert.match(r.url, /^https:\/\/www\.thenational\.academy\//);
  assert.equal(resourceFrom({ resource_id: "oak-m6-ratio" }, "Mathematics", []), null, "not offered in this session");
  assert.equal(resourceFrom({ resource_id: "" }, "Mathematics", offered), null);
  assert.equal(resourceFrom({ resource_id: "https://example.com" }, "Mathematics", offered), null);
  assert.ok(TURN_SCHEMA.required.includes("resource_id"));
  const child = forChild({ id: "s1", subject: "Mathematics", status: "open", transcript: [{ role: "assistant", text: "Try this", resource: r }], summary: null });
  assert.equal(child.messages[0].resource.id, "oak-m6-ratio");
});

test("the tutor's instructions explain how to use the curriculum and resources", () => {
  const text = tutorInstructions(tutorContext({ student: { display_name: "Sample" }, age: 9, subject: "Mathematics", curriculum: { ready_next: [], working_on: [], gaps: [], resources: [] } }));
  assert.match(text, /Outside resources/);
  assert.match(text, /never write a\s+web address/);
  assert.match(text, /Visiting a resource is\s+never evidence/);
  assert.match(text, /"curriculum"/);
});
