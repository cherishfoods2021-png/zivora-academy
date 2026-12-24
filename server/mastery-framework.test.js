import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SUBJECTS, STAGES, validate, objectives, findObjective, frameworkForAi, strandSummary, stageForLevel, objectiveFor, subjectKeyByName, strandsFromProgress } from "./mastery-framework.js";
import { SUBJECTS as CHECKIN_SUBJECTS } from "./assessment-core.js";
import { render } from "../scripts/framework-doc.mjs";

test("framework data is well formed", () => {
  assert.deepEqual(validate(), []);
  assert.equal(STAGES.length, 5);
});

test("ten subjects, matching check-in keys and names; Islamic studies optional", () => {
  assert.equal(Object.keys(SUBJECTS).length, 10);
  assert.ok(!SUBJECTS.pakistan.optional);
  assert.equal(SUBJECTS.islamic.optional, true);
  assert.ok(!SUBJECTS.urdu.optional);
  for (const [k, s] of Object.entries(CHECKIN_SUBJECTS)) assert.equal(SUBJECTS[k]?.name, s.name, k);
});

test("objective ids are stable and findable", () => {
  const all = objectives();
  assert.ok(all.length > 150);
  const o = findObjective("maths.fractions.3.2");
  assert.equal(o.strand, "Fractions, decimals and percentages");
  assert.equal(o.stage, 3);
  assert.equal(findObjective("maths.nothing.1.1"), null);
});

test("levels map to stages", () => {
  assert.deepEqual(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"].map(stageForLevel), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(stageForLevel("Z"), null);
});

test("AI context: the level's stage with one either side, typed strands only", () => {
  const f = frameworkForAi("reading", "E");
  const stagesSeen = new Set(f.strands.flatMap(s => s.objectives.map(o => Number(o.id.split(".")[2]))));
  assert.deepEqual([...stagesSeen].sort(), [2, 3, 4]);
  assert.ok(!f.strands.some(s => s.strand === "Speaking and listening"));
  assert.ok(frameworkForAi("reading", "E", { all: true }).strands.some(s => s.strand === "Speaking and listening"));
  const a = frameworkForAi("logic", "A", { above: 0 });
  assert.ok(a.strands.every(s => s.objectives.every(o => o.id.split(".")[2] === "1")));
  assert.equal(frameworkForAi("history", "A"), null);
  assert.equal(frameworkForAi(null, "A"), null);
});

test("objective ids are accepted only for their own subject", () => {
  assert.equal(objectiveFor("Mathematics", "maths.number.1.1").id, "maths.number.1.1");
  assert.equal(objectiveFor("English", "maths.number.1.1"), null);
  assert.equal(objectiveFor("English", "reading.comprehension.2.1").strand, "Reading comprehension");
  assert.equal(objectiveFor("Mathematics", "maths.number.9.9"), null);
  assert.equal(objectiveFor("Mathematics", ""), null);
  assert.equal(objectiveFor("Mathematics", null), null);
  assert.equal(subjectKeyByName("Life skills"), "life");
});

test("strands from skill progress rows: only framework ids count", () => {
  const rows = [
    { subject: "Mathematics", skill_key: "maths.data.1.1", status: "Secure mastery" },
    { subject: "Mathematics", skill_key: "maths.data.2.1", status: "Developing" },
    { subject: "Mathematics", skill_key: "fractions of quantities", status: "Secure mastery" },
    { subject: "English", skill_key: "maths.data.3.1", status: "Secure mastery" }   // wrong subject: ignored
  ];
  const out = strandsFromProgress(rows);
  assert.equal(out.length, 1);
  assert.equal(out[0].subject, "Mathematics");
  const data = out[0].strands.find(x => x.key === "data");
  assert.equal(data.working_stage, 2);
  assert.equal(out[0].strands.find(x => x.key === "number").evidence, "none");
  assert.deepEqual(strandsFromProgress([{ subject: "Mathematics", skill_key: "division", status: "Developing" }]), []);
});

test("strand roll-up", () => {
  assert.deepEqual(strandSummary("maths", "data", {}), { strand: "Data and statistics", secure_stages: [], working_stage: 1, evidence: "none" });
  const s = strandSummary("maths", "data", { "maths.data.1.1": "Secure mastery", "maths.data.2.1": "Developing" });
  assert.deepEqual(s.secure_stages, [1]);
  assert.equal(s.working_stage, 2);
  assert.equal(s.evidence, "full");
  // Demonstrated independently everywhere, but under half at secure mastery: not secure.
  const calc = { "maths.calculation.1.1": "Demonstrated independently", "maths.calculation.1.2": "Demonstrated independently" };
  assert.equal(strandSummary("maths", "calculation", calc).working_stage, 1);
  calc["maths.calculation.1.2"] = "Secure mastery";
  const c = strandSummary("maths", "calculation", calc);
  assert.equal(c.working_stage, 2);
  assert.equal(c.evidence, "partial");
});

test("docs/MASTERY_FRAMEWORK.md matches the data", () => {
  const doc = readFileSync(new URL("../docs/MASTERY_FRAMEWORK.md", import.meta.url), "utf8");
  assert.equal(render(doc), doc, "run: node scripts/framework-doc.mjs");
});

test("v1.1: Stage 5 Secondary (levels I-J) is appended without changing earlier ids", () => {
  assert.equal(STAGES[4].name, "Secondary");
  assert.equal(STAGES[4].levels, "IJ");
  for (const s of Object.values(SUBJECTS)) for (const st of s.strands) assert.equal(st.stages.length, 5, st.key);
  assert.equal(findObjective("maths.algebra.5.1").stage, 5);
  assert.equal(findObjective("maths.fractions.3.2").stage, 3);
  const g = frameworkForAi("maths", "G");
  assert.ok(g.strands.some(s => s.objectives.some(o => o.id.endsWith(".5.1"))), "a learner at Stage 4 can be offered Stage 5 work");
  const e = frameworkForAi("maths", "E");
  assert.ok(!e.strands.some(s => s.objectives.some(o => /\.5\.\d+$/.test(o.id))), "Stage 5 stays out of reach of a Stage 3 learner");
  assert.deepEqual(frameworkForAi("science", "J").stages.at(-1), "Stage 5 Secondary = levels I-J");
});
