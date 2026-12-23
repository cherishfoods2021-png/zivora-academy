import test from "node:test";
import assert from "node:assert/strict";
import { skillKey, statusFor, checkInAttempts, tutorAttempts, observationAttempts, progressRows, skillsForAi, applyDecisions, cleanDecision } from "./mastery-core.js";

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

test("attempts tagged with a framework id are grouped under the id", () => {
  const rows = progressRows("s1", [
    { subject: "Mathematics", objective: "Mathematics: reading bar charts", objective_id: "maths.data.2.1", source: "tutor", id: "t1", date: "2026-12-01", result: "correct", support: "independent" },
    { subject: "Mathematics", objective: "Bar charts again", objective_id: "maths.data.2.1", source: "check-in", id: "c1", date: "2026-12-02", result: "correct", support: "hint" },
    { subject: "Mathematics", objective: "Fractions of quantities", objective_id: "reading.comprehension.1.1", source: "tutor", id: "t2", date: "2026-12-02", result: "correct", support: "independent" }
  ]);
  const tagged = rows.find(r => r.skill_key === "maths.data.2.1");
  assert.equal(tagged.skill, "Reads and answers questions from tables, bar charts and pictograms");
  assert.equal(tagged.independent_count, 1);
  assert.equal(tagged.supported_count, 1);
  // An id from another subject is ignored: grouped by name instead.
  assert.ok(rows.some(r => r.skill_key === "fractions of quantities"));
});

test("observations alone never make a skill mastered", () => {
  const obs = (date) => ({ date, result: "correct", support: "independent", source: "observation" });
  const only = statusFor([obs("2026-11-01"), obs("2026-11-05"), obs("2026-11-12")]);
  assert.equal(only.status, "Nearly secure");
  assert.match(only.reason, /not yet in an AI check/);
  const withAi = statusFor([obs("2026-11-01"), { date: "2026-11-05", result: "correct", support: "independent", source: "tutor" }, obs("2026-11-12")]);
  assert.equal(withAi.status, "Mastered independently");
});

test("skills for the AI carry the framework id when there is one", () => {
  const s = skillsForAi([
    { subject: "Mathematics", skill_key: "maths.data.2.1", skill: "Reads bar charts", status: "Practising", next_review: "2026-12-01" },
    { subject: "Mathematics", skill_key: "division", skill: "Division", status: "Practising", next_review: "2026-12-01" }
  ], "2026-12-02");
  assert.deepEqual(s.known_skills[0], { id: "maths.data.2.1", skill: "Reads bar charts", status: "Practising" });
  assert.deepEqual(s.known_skills[1], { skill: "Division", status: "Practising" });
  assert.deepEqual(s.due_for_recall, ["maths.data.2.1: Reads bar charts", "Division"]);
});

test("observation records become attempts under their framework objective", () => {
  const rows = [{ id: "o1", subject: "English", objective_id: "reading.word_reading.1.1", objective: "Reads aloud", observed_on: "2026-12-20", result: "correct", support: "hint" }];
  const a = observationAttempts(rows);
  assert.deepEqual(a, [{ subject: "English", objective: "Reads aloud", objective_id: "reading.word_reading.1.1", source: "observation", id: "o1", date: "2026-12-20", result: "correct", support: "hint" }]);
  const p = progressRows("s1", a);
  assert.equal(p[0].skill_key, "reading.word_reading.1.1");
  assert.equal(p[0].status, "Practising");
  assert.equal(p[0].evidence[0].source, "observation");
});

test("a teacher's lower level replaces the evidence's level until new evidence arrives, and keeps the evidence's own level", () => {
  const row = { subject: "Mathematics", skill_key: "halves", skill: "Halves", status: "Nearly secure", last_checked: "2027-01-05" };
  const lower = { subject: "Mathematics", skill_key: "halves", decision: "lower", teacher_status: "Practising", reason: "Needed the picture", created_at: "2027-01-06T09:00:00Z" };
  const [r] = applyDecisions([row], [lower]);
  assert.equal(r.status, "Practising");
  assert.equal(r.ai_status, "Nearly secure");
  assert.equal(r.teacher_decision.kind, "lower");
  const [later] = applyDecisions([{ ...row, last_checked: "2027-01-09" }], [lower]);
  assert.equal(later.status, "Nearly secure", "new evidence after the decision brings the evidence's level back");
  assert.equal(later.teacher_decision.stale, true);
});

test("the latest decision counts; confirm and more practice keep the level; a decision never raises one", () => {
  const row = { subject: "Mathematics", skill_key: "halves", status: "Practising", last_checked: "2027-01-01" };
  const ds = [
    { subject: "Mathematics", skill_key: "halves", decision: "lower", teacher_status: "Introduced", reason: "x", created_at: "2027-01-02T00:00:00Z" },
    { subject: "Mathematics", skill_key: "halves", decision: "more_practice", reason: "More halves", created_at: "2027-01-03T00:00:00Z" }
  ];
  const [r] = applyDecisions([row], ds);
  assert.equal(r.status, "Practising");
  assert.equal(r.teacher_decision.kind, "more_practice");
  const [up] = applyDecisions([row], [{ subject: "Mathematics", skill_key: "halves", decision: "lower", teacher_status: "Mastered independently", reason: "x", created_at: "2027-01-02T00:00:00Z" }]);
  assert.equal(up.status, "Practising");
  const [other] = applyDecisions([row], [{ subject: "English", skill_key: "halves", decision: "lower", teacher_status: "Introduced", reason: "x", created_at: "2027-01-02T00:00:00Z" }]);
  assert.equal(other.teacher_decision, undefined);
});

test("a teacher can only lower a level, with a reason, and can't decide on a skill with no evidence", () => {
  assert.ok(cleanDecision({ decision: "lower", teacher_status: "Mastered independently", reason: "x" }, "Nearly secure").error);
  assert.ok(cleanDecision({ decision: "lower", teacher_status: "Nearly secure", reason: "x" }, "Nearly secure").error);
  assert.ok(cleanDecision({ decision: "lower", teacher_status: "Practising" }, "Nearly secure").error);
  assert.ok(cleanDecision({ decision: "lower", teacher_status: "Not assessed", reason: "x" }, "Nearly secure").error);
  assert.deepEqual(cleanDecision({ decision: "lower", teacher_status: "Practising", reason: " Needed help " }, "Nearly secure"), { decision: "lower", teacher_status: "Practising", reason: "Needed help" });
  assert.deepEqual(cleanDecision({ decision: "confirm" }, "Nearly secure"), { decision: "confirm", teacher_status: "Nearly secure", reason: null });
  assert.ok(cleanDecision({ decision: "more_practice" }, "Practising").error);
  assert.ok(cleanDecision({ decision: "confirm" }, "Not assessed").error);
  assert.ok(cleanDecision({ decision: "raise" }, "Practising").error);
});
