import test from "node:test";
import assert from "node:assert/strict";
import {
  startLevel, ageFrom, nextStep, outcomes, summarise, recordFor, cleanAnswer, localDay, LIMITS,
  assessorInstructions, turnInput, TURN_SCHEMA, addUsage, priorContext, firstInput, FIRST_SCHEMA, REPORT_SCHEMA, probeText
} from "./assessment-core.js";

const it = (level, mark, n = 0) => ({ n, level, question: "q" + n, answers: ["a"], mark });

test("starting level follows age, a little below the age band", () => {
  assert.equal(startLevel(7), "B");
  assert.equal(startLevel(9), "D");
  assert.equal(startLevel(12), "G");
  assert.equal(startLevel(4), "A");
  assert.equal(startLevel(13), "H");
  assert.equal(startLevel(14), "I");
  assert.equal(startLevel(18), "J");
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
  assert.match(text, /Never mention marks, scores, levels or results/);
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

test("strict schemas list every property as required (OpenAI structured output)", () => {
  for (const schema of [TURN_SCHEMA, FIRST_SCHEMA, REPORT_SCHEMA]) {
    assert.deepEqual([...schema.required].sort(), Object.keys(schema.properties).sort());
  }
  assert.ok(REPORT_SCHEMA.required.includes("continuation_point"));
});

test("an approved check-in's continuation point becomes the next resume plan", () => {
  const items = [{ n: 1, level: "C", objective: "Maths: halves", question: "Half of 10?", answers: ["5"], mark: "correct", result: "correct", support: "independent", note: "quick" }];
  const summary = summarise(items);
  const withPlan = recordFor({ subject: "Mathematics", subjectKey: "maths", items, result: { report: { continuation_point: "Start with quarters of 12." } } }, summary, "");
  assert.deepEqual(withPlan.extra, { resume_plan: "Start with quarters of 12." });
  assert.equal(withPlan.responses.items[0].support, "independent");
  assert.equal(withPlan.responses.items[0].objective, "Maths: halves");
  const without = recordFor({ subject: "Mathematics", subjectKey: "maths", items, result: {} }, summary, "");
  assert.deepEqual(without.extra, {});
  // The new record (no older plan) is what priorContext reads next time.
  assert.equal(priorContext([{ ...withPlan, assessed_on: "2026-12-21" }]).resume, "Start with quarters of 12.");
});

test("explain-then-recheck is described and limited", () => {
  const text = assessorInstructions("maths", 9);
  assert.match(text, /Explain then recheck/);
  assert.match(text, /A recheck is never\s+"correct"/);
  const items = [
    { n: 1, level: "C", question: "q1", answers: ["x"], mark: "not_yet", explanation: "e1" },
    { n: 2, level: "C", question: "q2", answers: ["y"], mark: "supported", recheck_of: 1, explanation: undefined },
    { n: 3, level: "C", question: "q3", answers: [], mark: null, recheck_of: 2 }
  ];
  const sent = JSON.parse(turnInput({ items, level: "C", transcript: [] })[0].content);
  assert.equal(sent.explanations_left, LIMITS.maxExplanations - 1);
  assert.equal(sent.current_question.is_recheck_after_explanation, true);
  assert.ok(TURN_SCHEMA.properties.action.enum.includes("explain"));
});

test("check-ins ask the AI for framework objective ids", () => {
  assert.ok(FIRST_SCHEMA.required.includes("objective_id"));
  assert.ok(TURN_SCHEMA.required.includes("next_objective_id"));
  assert.match(assessorInstructions("maths", 9), /next_objective_id/);
  const framework = { subject: "Mathematics", strands: [] };
  const first = JSON.parse(firstInput("C", { framework })[0].content.split("\n")[0]);
  assert.deepEqual(first.framework, framework);
  const items = [{ n: 1, level: "C", question: "q", answers: ["a"], mark: null }];
  const turn = JSON.parse(turnInput({ items, level: "C", transcript: [], context: { framework } })[0].content);
  assert.deepEqual(turn.framework, framework);
});

test("a probe always ends with a question for the child", () => {
  assert.equal(probeText("Nice! How did you work that out?", ""), "Nice! How did you work that out?");
  // Seen with the real model: thanks in the reply, the question elsewhere.
  assert.equal(probeText("Thanks!", "How did you work that out?"), "Thanks! How did you work that out?");
  assert.equal(probeText("Thanks for giving it a go!", ""), "Thanks for giving it a go! How did you work that out?");
  assert.equal(probeText("", ""), "How did you work that out?");
});
