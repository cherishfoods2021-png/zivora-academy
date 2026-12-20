import test from "node:test";
import assert from "node:assert/strict";
import { skillKey, statusFor, checkInAttempts, tutorAttempts, progressRows, skillsForAi } from "./mastery-core.js";

const a = (date, result, support = "independent") => ({ date, result, support });

test("skill names match however the subject prefix is written", () => {
  assert.equal(skillKey("Mathematics: Fractions of quantities.", "Mathematics"), "fractions of quantities");
  assert.equal(skillKey("mathematics - fractions of quantities", "Mathematics"), "fractions of quantities");
  assert.equal(skillKey("Fractions of quantities", "Mathematics"), "fractions of quantities");
  assert.equal(skillKey("English: inference", "Mathematics"), "inference");
});

test("no attempts: not assessed; only misses: introduced", () => {
  assert.equal(statusFor([]).status, "Not assessed");
  assert.equal(statusFor([a("2026-12-01", "incorrect"), a("2026-12-02", "not_attempted")]).status, "Introduced");
});

test("right only with help is practising, never mastery", () => {
  const list = Array.from({ length: 6 }, (_, i) => a(`2026-12-0${i + 1}`, "correct", "explanation"));
  const s = statusFor(list);
  assert.equal(s.status, "Practising");
  assert.equal(s.independent, 0);
  assert.equal(s.supported, 6);
});

test("one right answer is not mastery", () => {
  assert.equal(statusFor([a("2026-12-01", "correct")]).status, "Practising");
});

test("independent on one day is nearly secure, not mastered", () => {
  const s = statusFor([a("2026-12-01", "correct"), a("2026-12-01", "correct"), a("2026-12-01", "correct"), a("2026-12-01", "correct")]);
  assert.equal(s.status, "Nearly secure");
  assert.match(s.reason, /not yet rechecked/);
});

test("mastered needs 3 independent answers on days a week apart, with no recent miss", () => {
  const ok = [a("2026-12-01", "correct"), a("2026-12-01", "correct"), a("2026-12-09", "correct")];
  assert.equal(statusFor(ok).status, "Mastered independently");
  assert.equal(statusFor([...ok, a("2026-12-10", "incorrect")]).status, "Practising");
  assert.equal(statusFor([a("2026-12-01", "correct"), a("2026-12-01", "correct"), a("2026-12-05", "correct")]).status, "Nearly secure");
});

test("recall checks space out with success and come back after a miss", () => {
  assert.equal(statusFor([a("2026-12-01", "correct")]).nextReview, "2026-12-03");
  assert.equal(statusFor([a("2026-12-01", "correct"), a("2026-12-03", "correct")]).nextReview, "2026-12-10");
  assert.equal(statusFor([a("2026-12-01", "correct"), a("2026-12-03", "correct"), a("2026-12-10", "correct")]).nextReview, "2026-12-31");
  assert.equal(statusFor([a("2026-12-01", "correct"), a("2026-12-03", "incorrect")]).nextReview, "2026-12-04");
  assert.equal(statusFor([a("2026-12-01", "correct", "hint")]).nextReview, "2026-12-02");
});

test("only approved check-ins count, and the teacher's mark decides", () => {
  const rows = [
    { id: "x", subject: "Mathematics", status: "approved", finished_at: "2026-12-01T10:00:00Z", items: [
      { n: 1, objective: "Mathematics: halves", mark: "correct", support: "independent" },
      { n: 2, objective: "Mathematics: halves", mark: "supported", support: "explanation" },
      { n: 3, objective: "Mathematics: halves", mark: "not_yet" },
      { n: 4, objective: "", mark: "correct" }] },
    { id: "y", subject: "Mathematics", status: "awaiting_review", items: [{ n: 1, objective: "halves", mark: "correct" }] }
  ];
  const got = checkInAttempts(rows);
  assert.equal(got.length, 3);
  assert.deepEqual(got.map(g => g.result + "/" + g.support), ["correct/independent", "correct/explanation", "incorrect/independent"]);
});

test("tutor and check-in evidence add up under one skill", () => {
  const att = [
    ...checkInAttempts([{ id: "c", subject: "Mathematics", status: "approved", finished_at: "2026-12-01T09:00:00Z", items: [{ n: 1, objective: "Mathematics: Halves", mark: "correct" }] }]),
    ...tutorAttempts([{ id: "t", subject: "Mathematics", started_at: "2026-12-09T09:00:00Z", evidence: [
      { objective: "halves", result: "correct", support: "independent", at: "2026-12-09T09:01:00Z" },
      { objective: "Halves.", result: "correct", support: "independent", at: "2026-12-09T09:02:00Z" }] }])
  ];
  const rows = progressRows("s1", att);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].skill, "Halves");
  assert.equal(rows[0].status, "Mastered independently");
  assert.equal(rows[0].evidence.length, 3);
  assert.deepEqual(skillsForAi(rows, "2026-12-31"), { known_skills: [{ skill: "Halves", status: "Mastered independently" }], due_for_recall: ["Halves"] });
  assert.deepEqual(skillsForAi(rows, "2026-12-10").due_for_recall, []);
});
