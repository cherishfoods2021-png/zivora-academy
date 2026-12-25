import test from "node:test";
import assert from "node:assert/strict";
import { objectives } from "./mastery-framework.js";
import { READY_SHARE, stageStats, suggestedStage, levelFor, levelsFor, childView, cleanMove, oLevel, schoolMatch, subjectsFor, latestRecord, statusesFor, EXAM_NOTE } from "./levels-core.js";

const goals = (key, n) => objectives(key).filter(o => o.stage === n);
const rowsAt = (key, n, count, status = "Secure mastery") => goals(key, n).slice(0, count)
  .map(o => ({ subject: o.subject, skill_key: o.id, status }));
const rec = (subject, stage, kind = "placed", at = "2026-12-20T10:00:00Z") => ({ subject, stage, kind, created_at: at, reason: "test" });

test("a stage's progress is the share of its goals at Secure mastery or better", () => {
  const all = goals("maths", 3).length;
  const rows = [...rowsAt("maths", 3, 2), { subject: "Mathematics", skill_key: goals("maths", 3)[2].id, status: "Retention confirmed" },
    { subject: "Mathematics", skill_key: goals("maths", 3)[3].id, status: "Demonstrated independently" }];
  const s = stageStats("maths", statusesFor("maths", rows), 3);
  assert.equal(s.total, all);
  assert.equal(s.secure, 3);
  assert.equal(s.percent, Math.round(300 / all));
  assert.equal(s.ready, false);
  assert.equal(s.holding[0].status, "Demonstrated independently", "closest to secure comes first");
});

test("moving up is offered at 80% secure, not before", () => {
  const all = goals("maths", 2).length;
  const need = Math.ceil(all * READY_SHARE);
  assert.equal(stageStats("maths", statusesFor("maths", rowsAt("maths", 2, need - 1)), 2).ready, false);
  assert.equal(stageStats("maths", statusesFor("maths", rowsAt("maths", 2, need)), 2).ready, true);
});

test("skills of another subject or untagged skills don't count", () => {
  const rows = [{ subject: "Science", skill_key: goals("maths", 1)[0].id, status: "Secure mastery" }, { subject: "Mathematics", skill_key: "halves", status: "Secure mastery" }];
  assert.equal(stageStats("maths", statusesFor("maths", rows), 1).secure, 0);
});

test("no stage until a teacher or admin sets one; the evidence only suggests", () => {
  const l = levelFor("maths", rowsAt("maths", 4, 2, "Developing"), []);
  assert.equal(l.stage, null);
  assert.equal(l.suggested, 4);
  assert.equal(l.o_level.status, "not_set");
  assert.equal(levelFor("maths", [], []).suggested, null);
});

test("the suggestion moves past stages that are ready", () => {
  const rows = [...rowsAt("maths", 2, goals("maths", 2).length), ...rowsAt("maths", 3, 1, "Introduced")];
  assert.equal(suggestedStage("maths", statusesFor("maths", rows)), 3);
});

test("the latest record decides the stage", () => {
  const records = [rec("Mathematics", 2, "placed", "2026-12-01T00:00:00Z"), rec("Mathematics", 3, "moved_up", "2026-12-20T00:00:00Z"), rec("English", 1)];
  assert.equal(latestRecord(records, "Mathematics").stage, 3);
  const l = levelFor("maths", [], records);
  assert.equal(l.stage, 3);
  assert.equal(l.stage_name, "Extending");
  assert.equal(l.match.pakistan_class, "Class 5-6");
  assert.equal(l.o_level.stages_to_go, 3);
});

test("placing needs a stage 1 to 5 and a reason", () => {
  const l = levelFor("maths", [], []);
  assert.match(cleanMove({ action: "place", stage: 3 }, l).error, /why/);
  assert.match(cleanMove({ action: "place", stage: 6, reason: "x" }, l).error, /1 to 5/);
  assert.deepEqual(cleanMove({ action: "place", stage: "3", reason: " Class 5 at school " }, l), { kind: "placed", stage: 3, reason: "Class 5 at school" });
  assert.match(cleanMove({ action: "move_up" }, l).error, /starting stage/);
});

test("moving up needs the evidence, then goes one stage", () => {
  const records = [rec("Mathematics", 2)];
  const short = levelFor("maths", rowsAt("maths", 2, 1), records);
  assert.match(cleanMove({ action: "move_up" }, short).error, /at least \d+ of the \d+ goals/);
  const ready = levelFor("maths", rowsAt("maths", 2, goals("maths", 2).length), records);
  assert.deepEqual(cleanMove({ action: "move_up" }, ready), { kind: "moved_up", stage: 3, reason: null });
  assert.match(cleanMove({ action: "jump" }, ready).error, /move up/);
});

test("moving up from Stage 5 means ready for the O Level course", () => {
  const records = [rec("Mathematics", 5)];
  const ready = levelFor("maths", rowsAt("maths", 5, goals("maths", 5).length), records);
  assert.equal(cleanMove({ action: "move_up" }, ready).stage, 6);
  const at6 = levelFor("maths", [], [rec("Mathematics", 6, "moved_up")]);
  assert.equal(at6.stage_name, "O Level course");
  assert.equal(at6.percent, null);
  assert.equal(at6.o_level.status, "ready");
  assert.match(cleanMove({ action: "move_up" }, at6).error, /already/);
});

test("subjects without an O Level say so", () => {
  assert.equal(oLevel("logic", 3).has_o_level, false);
  assert.equal(oLevel("maths", 5).stages_to_go, 1);
  assert.match(oLevel("maths", 5).text, /One stage to go/);
  assert.ok(oLevel("science", 2).courses.length >= 3);
  assert.equal(schoolMatch(1).pakistan_class, "Class 1-2");
  assert.match(EXAM_NOTE, /May\/June or October\/November/);
});

test("optional subjects only when chosen", () => {
  assert.ok(!subjectsFor({ optional_subjects: [] }).includes("islamic"));
  assert.ok(subjectsFor({ optional_subjects: ["Islamic studies"] }).includes("islamic"));
  assert.equal(levelsFor({}, [], []).length, subjectsFor({}).length);
});

test("the child sees only the stage and the bar", () => {
  const records = [rec("Mathematics", 2)];
  const c = childView(levelFor("maths", rowsAt("maths", 2, 2), records));
  assert.deepEqual(Object.keys(c).sort(), ["percent", "stage", "stage_name", "subject"]);
  assert.equal(c.stage, 2);
  assert.ok(c.percent > 0);
  assert.equal(childView(levelFor("maths", [], [])).stage, null);
});
