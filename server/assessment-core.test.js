import test from "node:test";
import assert from "node:assert/strict";
import {
  startLevel, ageFrom, nextStep, outcomes, summarise, recordFor, cleanAnswer, localDay, LIMITS,
  assessorInstructions, turnInput, TURN_SCHEMA, addUsage, priorContext, firstInput
} from "./assessment-core.js";

const it = (level, mark, n = 0) => ({ n, level, question: "q" + n, answers: ["a"], mark });

test("starting level follows age, a little below the age band", () => {
  assert.equal(startLevel(7), "B");
  assert.equal(startLevel(9), "D");
  assert.equal(startLevel(12), "G");
  assert.equal(startLevel(4), "A");
  assert.equal(startLevel(18), "H");
  assert.equal(startLevel(null), "C");
});

test("age comes from the birth date", () => {
  assert.equal(ageFrom("2019-06-01", new Date("2026-12-20T00:00:00Z")), 7);
  assert.equal(ageFrom("2019-12-21", new Date("2026-12-20T00:00:00Z")), 6);
  assert.equal(ageFrom(null), null);
  assert.equal(ageFrom("nonsense"), null);
});

test("three correct in a row moves up a level", () => {
  assert.deepEqual(nextStep([it("B", "correct"), it("B", "correct")], "B"), { done: false, level: "B" });
  assert.deepEqual(nextStep([it("B", "correct"), it("B", "correct"), it("B", "correct")], "B"), { done: false, level: "C" });
  assert.deepEqual(nextStep([it("B", "correct"), it("B", "supported"), it("B", "correct")], "B"), { done: false, level: "B" });
});

test("two misses in a row at the start level goes down; after showing a lower level it stops", () => {
  assert.deepEqual(nextStep([it("B", "not_yet"), it("B", "not_yet")], "B"), { done: false, level: "A" });
  const climbed = [it("B", "correct"), it("B", "correct"), it("B", "correct"), it("C", "not_yet"), it("C", "not_yet")];
  assert.equal(nextStep(climbed, "C").done, true);
  assert.equal(nextStep([it("A", "not_yet"), it("A", "not_yet")], "A").reason, "lowest level reached");
});

test("going back up into a level that was too hard ends the check-in", () => {
  const items = [it("C", "not_yet"), it("C", "not_yet"), it("B", "correct"), it("B", "correct"), it("B", "correct")];
  assert.deepEqual(nextStep(items, "B"), { done: true, reason: "level found" });
});

test("a check-in ends at the question limit", () => {
  const items = Array.from({ length: LIMITS.maxQuestions }, (_, i) => it("B", i % 2 ? "correct" : "supported", i));
  assert.equal(nextStep(items, "B").done, true);
});

test("the AI is told the next level for each possible mark", () => {
  const items = [it("B", "correct"), it("B", "correct"), { n: 3, level: "B", question: "q", answers: ["x"], mark: null }];
  assert.deepEqual(outcomes(items, "B"), { correct: "C", supported: "B", not_yet: "B" });
  const input = JSON.parse(turnInput({ items, level: "B", transcript: [] })[0].content);
  assert.deepEqual(input.next_level_if_marked, { correct: "C", supported: "B", not_yet: "B" });
  assert.deepEqual(input.child_answers, ["x"]);
});

test("summary finds the secure and supported levels", () => {
  const items = [it("B", "correct"), it("B", "correct"), it("B", "correct"), it("C", "correct"), it("C", "supported"), it("C", "supported"), it("C", "not_yet"), it("C", "not_yet")];
  const s = summarise(items);
  assert.equal(s.secureLevel, "B");
  assert.equal(s.supportedLevel, "C");
  assert.equal(s.questions, 8);
  assert.deepEqual(s.counts, { correct: 4, supported: 2, not_yet: 2 });
  assert.equal(s.score, 63);
  assert.equal(s.confidence, "Needed some support");
  assert.equal(summarise([]).secureLevel, null);
});

test("an approved result becomes a dashboard-shaped assessment record", () => {
  const items = [it("B", "correct", 1), it("B", "correct", 2), it("B", "not_yet", 3), { n: 4, level: "B", question: "unanswered", answers: [], mark: null }];
  const rec = recordFor({ subject: "Mathematics", items, result: { report: { strengths: "Quick with number bonds" } } }, summarise(items), "Seemed tired");
  assert.equal(rec.subject, "Mathematics");
  assert.equal(rec.assessment_type, "AI baseline check-in");
  assert.equal(rec.score, 67);
  assert.match(rec.topic, /secure at Level B/);
  assert.match(rec.teacher_notes, /Strengths: Quick with number bonds/);
  assert.match(rec.teacher_notes, /Teacher note: Seemed tired/);
  assert.equal(rec.responses.items.length, 3);
});

test("answers are trimmed and capped", () => {
  assert.deepEqual(cleanAnswer("  15 \n "), { answer: "15" });
  assert.ok(cleanAnswer("   ").error);
  assert.equal(cleanAnswer("x".repeat(5000)).answer.length, LIMITS.answerChars);
});

test("days are counted in the family's time zone", () => {
  assert.equal(localDay("2026-12-20T20:00:00Z", "Asia/Karachi"), "2026-12-21");
  assert.equal(localDay("2026-12-20T18:00:00Z", "Asia/Karachi"), "2026-12-20");
});

test("instructions keep results from the child and name the subject", () => {
  const text = assessorInstructions("maths", 7);
  assert.match(text, /NEVER say or hint whether an answer was right or wrong/);
  assert.match(text, /Mathematics/);
  assert.deepEqual(TURN_SCHEMA.required.sort(), Object.keys(TURN_SCHEMA.properties).sort());
});

test("addUsage adds up OpenAI token counts and ignores bad values", () => {
  const total = {};
  addUsage(total, { input_tokens: 1000, input_tokens_details: { cached_tokens: 400 }, output_tokens: 300, output_tokens_details: { reasoning_tokens: 120 } });
  addUsage(total, { input_tokens: 1200, output_tokens: 250 });
  addUsage(total, undefined);
  addUsage(total, { input_tokens: -5, output_tokens: "x" });
  assert.deepEqual(total, { input: 2200, cached: 400, output: 550, reasoning: 120 });
});

test("priorContext passes earlier findings and a resume plan until a check-in has used it", () => {
  const recs = [
    { assessment_type: "Baseline diagnostic", assessed_on: "2026-12-20", teacher_notes: "Stopped at 126 ÷ 6", extra: { resume_plan: "Ask 126 ÷ 6, then a similar division" } },
    { assessment_type: "Practice", assessed_at: "2026-12-01T10:00:00Z", teacher_notes: "x".repeat(3000), extra: {} }
  ];
  const ctx = priorContext(recs);
  assert.equal(ctx.resume, "Ask 126 ÷ 6, then a similar division");
  assert.equal(ctx.history.length, 2);
  assert.equal(ctx.history[1].date, "2026-12-01");
  assert.equal(ctx.history[1].notes.length, 1500);
  assert.equal(priorContext(recs, { checkinSinceResume: true }).resume, null);
  assert.equal(priorContext([]), null);
  // An older record's plan is not used once a newer record exists.
  assert.equal(priorContext([recs[1], recs[0]]).resume, null);
  const first = firstInput("G", ctx)[0].content;
  assert.match(first, /resume_plan/);
  assert.match(first, /first step of resume_plan/);
  assert.doesNotMatch(firstInput("G")[0].content, /resume/);
});
