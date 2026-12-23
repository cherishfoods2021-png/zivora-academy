import test from "node:test";
import assert from "node:assert/strict";
import { cleanQuestion, evidenceFor, assistantInstructions, assistantInput, cleanAnswer } from "./teacher-assistant-core.js";

test("a question needs some words", () => {
  assert.ok(cleanQuestion({ question: " " }).error);
  assert.deepEqual(cleanQuestion({ question: "  Why halves?  ", student_id: "abc" }), { question: "Why halves?", studentId: "abc" });
  assert.equal(cleanQuestion({ question: "x".repeat(3000) }).question.length, 2000);
});
test("the evidence holds learning records only, cut to size", () => {
  const ev = evidenceFor({
    learner: { name: "Anamta", age: 8, optional_subjects: ["Urdu"] },
    skills: [{ subject: "Mathematics", skill: "Halves", status: "Developing", independent_count: 1, supported_count: 2, not_yet_count: 3, teacher_decision: "more_practice" }],
    checkIns: [{ subject: "Mathematics", finished_at: "2026-12-20T10:00:00Z", result: { report: { current_level: "Level B", strengths: "Number facts", knowledge_gaps: "Place value" } } }],
    tutor: [{ subject: "Mathematics", started_at: "2026-12-21T09:00:00Z", summary: { worked_on: "Halves", misconceptions: "Halves of odd numbers", for_child: "Well done!" }, transcript: [{ text: "child words" }] }],
    journal: [{ observed_on: "2026-12-22", area: "communication", what_happened: "Explained halves" }]
  });
  assert.equal(ev.learner.first_name, "Anamta");
  assert.equal(ev.skills[0].teacher_decision, "more_practice");
  assert.equal(ev.check_ins[0].gaps, "Place value");
  assert.equal(ev.tutor_sessions[0].misconceptions, "Halves of odd numbers");
  assert.ok(!JSON.stringify(ev).includes("child words"), "no chat words");
  assert.ok(!JSON.stringify(ev).includes("Well done"), "nothing written for the child");
  assert.equal(evidenceFor({}), null);
});
test("the instructions keep the AI to evidence and away from labels", () => {
  const t = assistantInstructions();
  assert.match(t, /only that evidence/);
  assert.match(t, /no diagnoses/);
  assert.match(t, /Never compare the learner/);
  assert.match(assistantInput({ question: "Q", evidence: null }), /No learner chosen/);
});
test("answers are cleaned", () => {
  const a = cleanAnswer({ answer: "A", suggestions: ["1", "2", "3", "4", "5"], evidence_used: "not a list", caution: 5 });
  assert.deepEqual(a, { answer: "A", suggestions: ["1", "2", "3", "4"], evidence_used: [], caution: "5" });
});
