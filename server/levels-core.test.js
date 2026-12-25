import test from "node:test";
import assert from "node:assert/strict";
import { objectives } from "./mastery-framework.js";
import { READY_SHARE, stageStats, suggestedStage, levelFor, levelsFor, childView, cleanMove, oLevel, schoolMatch, subjectsFor, latestRecord, statusesFor, EXAM_NOTE, levelForStage, suggestionEvidence, cleanSuggestions } from "./levels-core.js";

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
  assert.equal(l.o_level.stages_to_go, 2, "Stage 3: Stages 3 and 4 before the O Level course");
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

test("the O Level course starts after Stage 4: Stage 5 is year 1, Stage 6 year 2", () => {
  const at4 = levelFor("maths", rowsAt("maths", 4, goals("maths", 4).length), [rec("Mathematics", 4)]);
  assert.equal(at4.o_level.stages_to_go, 1);
  assert.match(at4.o_level.text, /One stage to go: once Stage 4 is secure/);
  assert.equal(cleanMove({ action: "move_up" }, at4).stage, 5);
  const at5 = levelFor("maths", rowsAt("maths", 5, goals("maths", 5).length), [rec("Mathematics", 5)]);
  assert.equal(at5.stage_name, "Secondary, O Level year 1");
  assert.equal(at5.o_level.status, "in_course");
  assert.equal(at5.match.cambridge, "Cambridge O Level, year 1 (with Lower Secondary Stage 9 work)");
  assert.equal(at5.match.pakistan_class, "Class 9");
  assert.equal(cleanMove({ action: "move_up" }, at5).stage, 6);
  const at6 = levelFor("maths", [], [rec("Mathematics", 6, "moved_up")]);
  assert.equal(at6.stage_name, "O Level year 2");
  assert.equal(at6.percent, null);
  assert.equal(at6.o_level.status, "in_course");
  assert.match(at6.o_level.text, /exam year/);
  assert.equal(at6.match.pakistan_class, "Class 10-11");
  assert.match(cleanMove({ action: "move_up" }, at6).error, /already/);
});

test("subjects without an O Level say so", () => {
  assert.equal(oLevel("logic", 3).has_o_level, false);
  assert.equal(oLevel("maths", 4).stages_to_go, 1);
  assert.match(oLevel("maths", 4).text, /One stage to go/);
  assert.equal(oLevel("maths", 1).stages_to_go, 4);
  assert.ok(oLevel("science", 2).courses.length >= 3);
  assert.equal(schoolMatch(1).pakistan_class, "Class 1-2");
  assert.match(EXAM_NOTE, /May\/June or October\/November/);
});

test("optional subjects only when chosen", () => {
  assert.ok(!subjectsFor({ optional_subjects: [] }).includes("islamic"));
  assert.ok(subjectsFor({ optional_subjects: ["Islamic studies"] }).includes("islamic"));
  assert.equal(levelsFor({}, [], []).length, subjectsFor({}).length);
});

test("the child sees the stage, the bar and the stage's goals as done or still growing, never labels", () => {
  const records = [rec("Mathematics", 2)];
  const rows = [...rowsAt("maths", 2, 2), { subject: "Mathematics", skill_key: goals("maths", 2)[2].id, status: "Demonstrated independently" }];
  const c = childView(levelFor("maths", rows, records), rows);
  assert.deepEqual(Object.keys(c).sort(), ["done", "goals", "percent", "stage", "stage_name", "subject", "to_move_up", "total"]);
  assert.equal(c.stage, 2);
  assert.equal(c.done, 2);
  assert.equal(c.goals.length, goals("maths", 2).length);
  assert.equal(c.goals.filter(g => g.done).length, 2);
  assert.equal(c.to_move_up, Math.ceil(c.total * READY_SHARE) - 2);
  assert.ok(!JSON.stringify(c).includes("Demonstrated"));
  assert.equal(childView(levelFor("maths", [], [])).stage, null);
  assert.deepEqual(childView(levelFor("maths", [], [])).goals, []);
});

test("Zivora's suggestion waits for approval and never sets the stage itself", () => {
  const sug = { id: "s1", subject: "Mathematics", stage: 3, kind: "suggested", reason: "Multiplies on her own; fractions not yet.", created_at: "2026-12-25T10:00:00Z", evidence: { confidence: "medium" } };
  const l = levelFor("maths", [], [sug]);
  assert.equal(l.stage, null);
  assert.equal(l.zivora_suggestion.stage, 3);
  assert.equal(l.zivora_suggestion.confidence, "medium");
  const ok = cleanMove({ action: "approve" }, l);
  assert.deepEqual([ok.kind, ok.stage, ok.suggestion_id], ["placed", 3, "s1"]);
  assert.match(ok.reason, /^Approved Zivora's suggestion/);
  assert.match(cleanMove({ action: "approve", suggestion_id: "other" }, l).error, /no suggestion/);
  const other = cleanMove({ action: "place", stage: 2, reason: "Fractions need Stage 2 first" }, l);
  assert.equal(other.suggestion_id, "s1", "placing elsewhere answers the suggestion too");
  // Once placed, the suggestion is no longer waiting.
  const placed = levelFor("maths", [], [sug, { ...rec("Mathematics", 2, "placed", "2026-12-25T11:00:00Z") }]);
  assert.equal(placed.stage, 2);
  assert.equal(placed.zivora_suggestion, null);
  assert.match(cleanMove({ action: "approve" }, levelFor("maths", [], [])).error, /no suggestion/);
});

test("a stage sets where check-ins and pathways start", () => {
  assert.equal(levelForStage(1), "A");
  assert.equal(levelForStage(3), "E");
  assert.equal(levelForStage(5), "I");
  assert.equal(levelForStage(6), null);
});

test("the suggestion's evidence: baselines under older subject names, approved check-ins, skills, and nothing for subjects without any", () => {
  const ev = suggestionEvidence({ optional_subjects: [] }, {
    baselines: [{ subject: "Coding", topic: "Loops", assessment_type: "Baseline diagnostic", assessed_on: "2026-12-20", confidence: "Independent", teacher_notes: "PROVISIONAL: from a summary", extra: { evidence_status: "provisional" } },
      { subject: "Practical life skills", topic: "Safety", teacher_notes: "ok", extra: {} }],
    checkins: [{ subject: "Mathematics", status: "approved", current_level: "C", started_at: "2026-12-22T10:00:00Z", result: { report: { current_level: "Secure at Level C" } } }],
    rows: rowsAt("science", 1, 1), age: 9
  });
  const names = ev.subjects.map(s => s.subject).sort();
  assert.deepEqual(names, ["Coding & technology", "Life skills", "Mathematics", "Science"]);
  const coding = ev.subjects.find(s => s.subject === "Coding & technology");
  assert.equal(coding.baseline_reports[0].provisional, true);
  assert.equal(coding.stages.length, 5);
  assert.equal(ev.subjects.find(s => s.subject === "Mathematics").zivora_checkins[0].stage_of_that_level, 2);
  assert.equal(ev.age_for_context_only, 9);
});

test("only valid suggestions for subjects with evidence are kept", () => {
  const ev = { subjects: [{ subject: "Mathematics" }, { subject: "English" }] };
  const out = cleanSuggestions({ suggestions: [
    { subject: "Mathematics", stage: 3, confidence: "high", reason: "Secure at Level E.", check_next: "Fractions", sources: ["Check-in 22 Dec"] },
    { subject: "Mathematics", stage: 2, confidence: "low", reason: "dup", check_next: "", sources: [] },
    { subject: "Science", stage: 2, confidence: "low", reason: "no evidence given", check_next: "", sources: [] },
    { subject: "English", stage: 7, confidence: "low", reason: "too high", check_next: "", sources: [] },
    { subject: "english", stage: 2, confidence: "odd", reason: "Reads short passages.", check_next: "", sources: [] }
  ] }, ev);
  assert.deepEqual(out.map(x => [x.subject, x.stage, x.confidence]), [["Mathematics", 3, "high"], ["English", 2, "low"]]);
});
