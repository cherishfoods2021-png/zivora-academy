import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SUBJECTS, STAGES, validate, objectives, findObjective, frameworkForAi, strandSummary, stageForLevel } from "./mastery-framework.js";
import { SUBJECTS as CHECKIN_SUBJECTS } from "./assessment-core.js";
import { render } from "../scripts/framework-doc.mjs";

test("framework data is well formed", () => {
  assert.deepEqual(validate(), []);
  assert.equal(STAGES.length, 4);
});

test("nine subjects, matching check-in keys and names; Islamic studies optional", () => {
  assert.equal(Object.keys(SUBJECTS).length, 9);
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
  assert.deepEqual(["A", "B", "C", "D", "E", "F", "G", "H"].map(stageForLevel), [1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(stageForLevel("Z"), null);
});

test("AI context: level's stage and the one below, typed strands only", () => {
  const f = frameworkForAi("reading", "E");
  assert.ok(f.strands.every(s => s.objectives.every(o => o.stage === 2 || o.stage === 3)));
  assert.ok(!f.strands.some(s => s.strand === "Speaking and listening"));
  assert.ok(frameworkForAi("reading", "E", { all: true }).strands.some(s => s.strand === "Speaking and listening"));
  assert.ok(frameworkForAi("logic", "A").strands.every(s => s.objectives.every(o => o.stage === 1)));
  assert.equal(frameworkForAi("history", "A"), null);
});

test("strand roll-up", () => {
  assert.deepEqual(strandSummary("maths", "data", {}), { strand: "Data and statistics", secure_stages: [], working_stage: 1, evidence: "none" });
  const s = strandSummary("maths", "data", { "maths.data.1.1": "Mastered independently", "maths.data.2.1": "Practising" });
  assert.deepEqual(s.secure_stages, [1]);
  assert.equal(s.working_stage, 2);
  assert.equal(s.evidence, "full");
  // Nearly secure everywhere, but under half mastered: not secure.
  const calc = { "maths.calculation.1.1": "Nearly secure", "maths.calculation.1.2": "Nearly secure" };
  assert.equal(strandSummary("maths", "calculation", calc).working_stage, 1);
  calc["maths.calculation.1.2"] = "Mastered independently";
  const c = strandSummary("maths", "calculation", calc);
  assert.equal(c.working_stage, 2);
  assert.equal(c.evidence, "partial");
});

test("docs/MASTERY_FRAMEWORK.md matches the data", () => {
  const doc = readFileSync(new URL("../docs/MASTERY_FRAMEWORK.md", import.meta.url), "utf8");
  assert.equal(render(doc), doc, "run: node scripts/framework-doc.mjs");
});
