import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanTutorRequest, buildTutorInstructions } from "./tutor.js";

test("rejects empty and over-long questions", () => {
  assert.equal(cleanTutorRequest({}).status, 400);
  assert.equal(cleanTutorRequest({ message: "x".repeat(3001) }).status, 413);
});

test("trims history and context to safe sizes", () => {
  const r = cleanTutorRequest({
    message: "What is 7 x 8?",
    history: Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "system", text: "y".repeat(2000) })),
    context: { student: { name: "A".repeat(100), age: "7" }, assessmentEvidence: [1, 2, 3, 4, 5, 6, 7] }
  });
  assert.equal(r.history.length, 10);
  assert.ok(r.history.every(h => h.role === "user" || h.role === "assistant"));
  assert.equal(r.history[0].content.length, 1500);
  assert.equal(r.context.student.name.length, 40);
  assert.equal(r.context.student.age, 7);
  assert.deepEqual(r.context.assessmentEvidence, [3, 4, 5, 6, 7]);
  assert.match(buildTutorInstructions(r.context), /Learner age: 7/);
});
