import test from "node:test";
import assert from "node:assert/strict";
import { PATHWAY_SCHEMA, LESSON_SCHEMA, REPORT_SCHEMA, cleanPathwayRequest, weekOf, monthOf, nextUnit, reportFacts, cleanDelivery, pathwayInstructions, reportInstructions, cleanToSchema } from "./plans-core.js";

function strictEverywhere(s) {
  if (s.type === "object") {
    assert.equal(s.additionalProperties, false);
    assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort());
    Object.values(s.properties).forEach(strictEverywhere);
  }
  if (s.type === "array") strictEverywhere(s.items);
}
test("AI schemas are strict at every level", () => { for (const s of [PATHWAY_SCHEMA, LESSON_SCHEMA, REPORT_SCHEMA]) strictEverywhere(s); });

test("pathway requests: known subject, sensible time and length", () => {
  assert.ok(cleanPathwayRequest({ subject: "Cooking" }).error);
  const r = cleanPathwayRequest({ subject: "Mathematics", weekly_minutes: 5, weeks: 99, goals: " fractions " });
  assert.equal(r.weekly_minutes, null);
  assert.equal(r.weeks, 16);
  assert.equal(r.goals, "fractions");
});

test("weeks run Monday to Sunday", () => {
  assert.deepEqual(weekOf("2026-12-20"), { start: "2026-12-14", end: "2026-12-20" });
  assert.deepEqual(weekOf("2026-12-21"), { start: "2026-12-21", end: "2026-12-27" });
});

test("the next unit is the first one not yet taught enough", () => {
  const p = { content: { units: [{ title: "A", weeks: 1 }, { title: "B", weeks: 2 }] } };
  assert.equal(nextUnit(p, []).title, "A");
  assert.equal(nextUnit(p, [{ unit: "A", status: "delivered" }, { unit: "A", status: "planned" }]).title, "A");
  assert.equal(nextUnit(p, [{ unit: "A", status: "delivered" }, { unit: "A", status: "delivered" }]).title, "B");
  assert.equal(nextUnit({ content: { units: [] } }, []), null);
});

test("lesson delivery must say whether it was taught", () => {
  assert.ok(cleanDelivery({ status: "maybe" }).error);
  assert.equal(cleanDelivery({ status: "partly_delivered", unfinished: " halves " }).unfinished, "halves");
});

test("report facts count only the week, and flag thin evidence", () => {
  const f = reportFacts({
    start: "2026-12-14", end: "2026-12-20",
    tutorSessions: [
      { subject: "Mathematics", started_at: "2026-12-15T10:00:00Z", finished_at: "2026-12-15T10:20:00Z", evidence: [{ result: "correct", support: "independent" }, { result: "correct", support: "hint" }] },
      { subject: "English", started_at: "2026-12-01T10:00:00Z", evidence: [{ result: "correct", support: "independent" }], wellbeing_flag: "old" }
    ],
    checkIns: [{ subject: "Mathematics", status: "awaiting_review", started_at: "2026-12-16T09:00:00Z", finished_at: "2026-12-16T09:10:00Z", wellbeing_flag: "tired" }],
    skills: [{ status: "Developing", last_checked: "2026-12-15", next_review: "2026-12-16" }, { status: "Demonstrated independently", last_checked: "2026-12-01", next_review: "2027-01-01" }]
  });
  assert.equal(f.tutor.sessions, 1);
  assert.equal(f.tutor.minutes, 20);
  assert.equal(f.tutor.right_on_own, 1);
  assert.equal(f.tutor.right_with_help, 1);
  assert.equal(f.check_ins.awaiting_review, 1);
  assert.deepEqual(f.wellbeing_flags, ["tired"]);
  assert.equal(f.skills.checked_this_period, 1);
  assert.equal(f.skills.due_for_recall, 1);
  assert.equal(f.evidence_is_thin, false);
});

test("instructions carry the blueprint rules", () => {
  assert.match(pathwayInstructions(), /Never invent evidence/);
  assert.match(pathwayInstructions(), /changes_from_previous/);
  assert.match(reportInstructions(), /no comparison with siblings/);
  assert.match(reportInstructions(), /unknowns_and_missing_evidence/);
});

test("a monthly report covers the whole calendar month, leap years included", () => {
  assert.deepEqual(monthOf("2026-12-23"), { start: "2026-12-01", end: "2026-12-31" });
  assert.deepEqual(monthOf("2028-02-10"), { start: "2028-02-01", end: "2028-02-29" });
  assert.deepEqual(monthOf("2027-02-10"), { start: "2027-02-01", end: "2027-02-28" });
});

test("monthly instructions ask for the month's development and never speak as the teacher", () => {
  const m = reportInstructions("monthly"), w = reportInstructions();
  assert.match(m, /monthly progress report/);
  assert.match(m, /retention/);
  assert.match(m, /never write as the teacher/);
  assert.match(w, /weekly progress report/);
  assert.doesNotMatch(w, /MONTHLY/);
});

test("a teacher's edit keeps the schema's shape: same keys, clipped text, no empty lines, numbers in range", () => {
  const edited = cleanToSchema(LESSON_SCHEMA, {
    objective: "  Add fractions with the same denominator  ", duration_minutes: "9999", breaks: 5,
    teaching_steps: ["Show halves", "", "  ", "Add quarters"], independent_tasks: { support: "Pizza slices", core: "x".repeat(5000), extra: "dropped" },
    resources: "not a list", hacker: "<script>"
  });
  assert.deepEqual(Object.keys(edited), Object.keys(LESSON_SCHEMA.properties));
  assert.equal(edited.objective, "Add fractions with the same denominator");
  assert.equal(edited.duration_minutes, 1000);
  assert.equal(edited.breaks, "5");
  assert.deepEqual(edited.teaching_steps, ["Show halves", "Add quarters"]);
  assert.equal(edited.independent_tasks.core.length, 4000);
  assert.ok(!("extra" in edited.independent_tasks));
  assert.deepEqual(edited.resources, []);
  assert.ok(!("hacker" in edited));
  assert.equal(edited.exit_check, "");
});

test("an edited pathway keeps its units as objects of the unit's own fields", () => {
  const p = cleanToSchema(PATHWAY_SCHEMA, { overview: "New overview", units: [{ title: "Fractions", weeks: 3, outcomes: ["Halves"], foo: 1 }, "junk"] });
  assert.equal(p.units.length, 2);
  assert.equal(p.units[0].title, "Fractions");
  assert.deepEqual(Object.keys(p.units[1]), Object.keys(PATHWAY_SCHEMA.properties.units.items.properties));
  assert.ok(!("foo" in p.units[0]));
});

test("an edited report keeps every report heading", () => {
  const r = cleanToSchema(REPORT_SCHEMA, { summary: "Edited summary", strengths: ["Kind to others"] });
  assert.deepEqual(Object.keys(r), Object.keys(REPORT_SCHEMA.properties));
  assert.equal(r.summary, "Edited summary");
});
