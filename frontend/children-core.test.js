import test from "node:test";
import assert from "node:assert/strict";
import "./children-core.js";

const cc = globalThis.ZivoraChildrenCore;
const skill = (subject, skill, status, extra = {}) => ({ subject, skill, status, independent_count: 0, supported_count: 0, not_yet_count: 0, ...extra });

test("every core subject has a line, and one with no evidence says so", () => {
  const rows = cc.subjectRows([], []);
  assert.deepEqual(rows.map(r => r.subject), cc.SUBJECTS);
  assert.ok(rows.every(r => r.label === "Not assessed yet" && r.skills === 0));
});

test("Islamic studies shows only when the child takes it", () => {
  assert.ok(!cc.subjectRows([], []).some(r => r.subject === "Islamic studies"));
  assert.ok(cc.subjectRows([], ["Islamic studies"]).some(r => r.subject === "Islamic studies"));
});

test("a subject counts its skills by level and says how much was done on their own", () => {
  const rows = cc.subjectRows([
    skill("Mathematics", "Halves", "Secure mastery", { independent_count: 4, supported_count: 1 }),
    skill("Mathematics", "Quarters", "Developing", { independent_count: 1, supported_count: 2 }),
    skill("Mathematics", "Thirds", "Developing"),
    skill("Mathematics", "Ratio", "Not assessed")
  ], []);
  const m = rows.find(r => r.subject === "Mathematics");
  assert.equal(m.skills, 3);
  assert.equal(m.label, "1 secure, 2 developing");
  assert.equal(m.help, "5 right on their own, 3 right with help");
  assert.ok(!/%/.test(m.label), "no percentage stands for mastery");
});

test("attention lists recall checks that are due first, then skills still being practised", () => {
  const list = cc.attention([
    skill("English", "Inference", "Developing", { not_yet_count: 2, last_checked: "2026-12-20" }),
    skill("Mathematics", "Halves", "Demonstrated independently", { next_review: "2026-12-22" }),
    skill("Science", "Habitats", "Demonstrated independently", { next_review: "2026-12-30" }),
    skill("Mathematics", "Ratio", "Not assessed", { next_review: "2026-12-01" })
  ], "2026-12-23");
  assert.deepEqual(list.map(x => x.skill), ["Halves", "Inference"]);
  assert.equal(list[0].why, "Due for a short recall check");
});

test("achievements are recent moves to Demonstrated independently or higher", () => {
  const list = cc.achievements([
    skill("Mathematics", "Halves", "Secure mastery", { updated_at: "2026-12-21T10:00:00Z" }),
    skill("English", "Phonics", "Demonstrated independently", { updated_at: "2026-11-01T10:00:00Z" }),
    skill("Science", "Plants", "Developing", { updated_at: "2026-12-22T10:00:00Z" })
  ], "2026-12-09");
  assert.deepEqual(list, [{ subject: "Mathematics", skill: "Halves", level: "Secure mastery" }]);
});

test("the week shows only the child's own classes, by day and time", () => {
  const slots = [
    { group_id: "g2", subject: "Science", weekday: 3, starts_at: "10:00:00", minutes: 45 },
    { group_id: "g1", subject: "Mathematics", weekday: 1, starts_at: "09:30:00", minutes: 60 },
    { group_id: "g9", subject: "Art", weekday: 1, starts_at: "08:00:00", minutes: 30 }
  ];
  const members = [{ group_id: "g1", student_id: "s1" }, { group_id: "g2", student_id: "s1" }, { group_id: "g9", student_id: "s2" }];
  const week = cc.weekSlots(slots, members, [{ id: "g1", name: "Juniors" }, { id: "g2", name: "Science club" }], "s1");
  assert.deepEqual(week, [
    { day: "Monday", time: "09:30-10:30", subject: "Mathematics", group: "Juniors" },
    { day: "Wednesday", time: "10:00-10:45", subject: "Science", group: "Science club" }
  ]);
});

test("the next holiday is the first one that hasn't ended", () => {
  const h = cc.nextHoliday([
    { name: "Winter break", starts_on: "2026-12-25", ends_on: "2027-01-02" },
    { name: "Past", starts_on: "2026-11-01", ends_on: "2026-11-02" }
  ], "2026-12-23");
  assert.equal(h.name, "Winter break");
  assert.equal(cc.nextHoliday([], "2026-12-23"), null);
});

test("home ideas come from the latest report first, labelled as the AI's", () => {
  const ideas = cc.homeIdeas({ kind: "monthly", period_start: "2026-12-01", period_end: "2026-12-31", home: ["Bake and halve a recipe", "  ", "Read a bedtime story aloud", "Count change at the shop", "Fourth"] }, [], "Anamta");
  assert.equal(ideas.length, 3);
  assert.equal(ideas[0].text, "Bake and halve a recipe");
  assert.match(ideas[0].source, /monthly report .* written by the AI/);
});

test("with no report, each skill worth a look gets one light idea where the child tries first", () => {
  const ideas = cc.homeIdeas(null, [{ subject: "Mathematics", skill: "Halves", why: "x" }], "Hoorab");
  assert.equal(ideas.length, 1);
  assert.match(ideas[0].text, /^Mathematics, Halves: ask Hoorab/);
  assert.match(ideas[0].text, /try before you help/);
  assert.deepEqual(cc.homeIdeas(null, [], "Hoorab"), []);
});

test("the tips never ask for marks or comparisons", () => {
  assert.ok(cc.TIPS.every(t => !/rank|score|percent/i.test(t)));
});

test("the teacher's lowered level shows to parents until new evidence arrives, and never raises a level", () => {
  const rows = [skill("Mathematics", "Halves", "Demonstrated independently", { skill_key: "halves", last_checked: "2027-01-05" })];
  const lower = { subject: "Mathematics", skill_key: "halves", decision: "lower", teacher_status: "Developing", created_at: "2027-01-06T09:00:00Z" };
  assert.equal(cc.applyDecisions(rows, [lower])[0].status, "Developing");
  assert.equal(cc.applyDecisions([{ ...rows[0], last_checked: "2027-01-08" }], [lower])[0].status, "Demonstrated independently");
  assert.equal(cc.applyDecisions(rows, [{ ...lower, teacher_status: "Secure mastery" }])[0].status, "Demonstrated independently");
  assert.equal(cc.applyDecisions(rows, [])[0].status, "Demonstrated independently");
});
