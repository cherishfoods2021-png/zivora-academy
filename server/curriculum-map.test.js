import test from "node:test";
import assert from "node:assert/strict";
import {
  validate, record, prerequisitesOf, leadsTo, resourcesFor, adaptive, curriculumForTutor, curriculumForPlanner,
  curriculumForLesson, resourceForChild, findResource, overview, subjectMap, SPINE, ALIGNMENT, RESOURCES, ALLOWED_HOSTS, NEXT_STEPS
} from "./curriculum-map.js";
import { SUBJECTS, STAGES, STATUSES, objectives } from "./mastery-framework.js";

test("the map passes its own checks: known ids, no cycles, safe links, every subject aligned", () => {
  assert.deepEqual(validate(), []);
  assert.equal(SPINE.length, STAGES.length);
  assert.deepEqual(Object.keys(ALIGNMENT).sort(), Object.keys(SUBJECTS).sort());
  for (const s of STATUSES) assert.ok(NEXT_STEPS[s], s);
});

test("every outside link is https on an allowed host, and books have no link", () => {
  for (const r of RESOURCES) {
    if (r.kind === "book") { assert.equal(r.url, null); continue; }
    const u = new URL(r.url);
    assert.equal(u.protocol, "https:");
    assert.ok(ALLOWED_HOSTS.includes(u.hostname), r.id);
  }
});

test("prerequisites: the strand's stage before, plus extra links", () => {
  assert.deepEqual(prerequisitesOf("maths.number.1.1"), []);
  assert.deepEqual(prerequisitesOf("maths.fractions.3.1"), ["maths.fractions.2.1", "maths.fractions.2.2", "maths.calculation.2.2"]);
  assert.ok(leadsTo("maths.calculation.2.2").includes("maths.fractions.3.1"));
  assert.deepEqual(prerequisitesOf("nope.x.1.1"), []);
});

test("a record has everything the plan asks for, in Zivora's words", () => {
  const r = record("maths.fractions.3.1");
  assert.equal(r.stage, 3);
  assert.match(r.cambridge, /Cambridge Primary Stages 5-6/);
  assert.ok(r.prerequisites.length && r.mastery_evidence.length >= 4 && r.assessment.length && r.practical);
  assert.ok(r.resources.some(x => x.provider === "Oak National Academy"));
  assert.equal(record("nope"), null);
  // Strands a typed exchange can't evidence are observed by an adult.
  assert.ok(record("reading.speaking.1.1").assessment.includes("Teacher or parent observation"));
  // Urdu and Islamic studies follow the Punjab books.
  assert.match(record("urdu.grammar.2.1").cambridge, /Punjab Textbook Board/);
});

test("teacher pages are not offered to learners", () => {
  const all = resourcesFor("maths.number.4.1");
  assert.ok(all.some(r => r.for === "teacher"));
  assert.ok(resourcesFor("maths.number.4.1", { audience: "learner" }).every(r => r.for !== "teacher"));
});

test("adaptive pathway: no evidence starts at the stage from age, with prerequisites still to check", () => {
  const a = adaptive("maths", [], { stage: 3 });
  assert.equal(a.start_stage, 3);
  assert.ok(a.ready_next.length > 0 && a.ready_next.every(o => o.id.split(".")[2] >= "3"));
  assert.ok(a.ready_next.every(o => o.prerequisites_checked === false));
  assert.deepEqual(a.working_on, []);
  assert.deepEqual(a.gaps, []);
});

test("adaptive pathway: a weak prerequisite becomes a gap and holds back what needs it", () => {
  const rows = [{ skill_key: "maths.fractions.2.1", status: "Developing" }, { skill_key: "maths.number.2.1", status: "Secure mastery" }];
  const a = adaptive("maths", rows, { stage: 3 });
  assert.ok(a.gaps.some(g => g.id === "maths.fractions.2.1"));
  assert.ok(!a.ready_next.some(o => o.id === "maths.fractions.3.1"));
  assert.equal(a.working_on[0].id, "maths.fractions.2.1");
  assert.equal(a.working_on[0].next_step, NEXT_STEPS.Developing);
  // Rows for another subject, or ids that are not objectives, are ignored.
  const b = adaptive("maths", [{ skill_key: "science.living.2.1", status: "Developing" }, { skill_key: "free text", status: "Developing" }], { stage: 2 });
  assert.deepEqual(b.working_on, []);
});

test("adaptive pathway: independent evidence moves the learner on", () => {
  const rows = objectives("maths").filter(o => o.stage === 2).map(o => ({ skill_key: o.id, status: "Demonstrated independently" }));
  const a = adaptive("maths", rows, { stage: 2 });
  assert.ok(a.ready_next.some(o => o.id.startsWith("maths.fractions.3.") && o.prerequisites_checked));
});

test("the tutor gets learner resources only, without links; the planner gets all", () => {
  const t = curriculumForTutor("maths", [], { stage: 3 });
  assert.ok(t.resources.length > 0 && t.resources.length <= 8);
  for (const r of t.resources) { assert.equal(findResource(r.id).for === "teacher", false); assert.equal("url" in r, false); }
  assert.ok(JSON.stringify(t).length < 4000, "keeps the tutor's prompt small");
  const p = curriculumForPlanner("maths", [], { stage: 4 });
  assert.ok(p.resources.some(r => findResource(r.id).for === "teacher"));
  assert.ok(p.cambridge.lower_secondary);
  assert.equal(curriculumForTutor("nope", []), null);
});

test("a lesson gets the records of the objectives its unit serves", () => {
  const out = curriculumForLesson({ outcomes: ["[maths.fractions.3.1] Finds equivalent fractions.", "No id here", "[maths.nope.9.9] Unknown"] });
  assert.equal(out.length, 1);
  assert.equal(out[0].id, "maths.fractions.3.1");
  assert.ok(out[0].prerequisites.includes("maths.calculation.2.2"));
  assert.deepEqual(curriculumForLesson(null), []);
});

test("a resource shown to a child comes from the map, for the session's subject only", () => {
  const r = resourceForChild("oak-m6-ratio", "Mathematics");
  assert.equal(r.url, "https://www.thenational.academy/pupils/programmes/maths-primary-year-6/units/ratio-and-proportion/lessons");
  assert.equal(resourceForChild("oak-m6-ratio", "Science"), null);
  assert.equal(resourceForChild("oak-t-maths-ks3", "Mathematics"), null, "teacher pages are never shown to a child");
  assert.equal(resourceForChild("https://evil.example", "Mathematics"), null);
  assert.equal(resourceForChild("punjab-urdu", "Urdu").url, undefined);
});

test("overview and subject maps cover every subject and objective", () => {
  const ov = overview();
  assert.equal(ov.subjects.length, Object.keys(SUBJECTS).length);
  assert.equal(ov.subjects.reduce((n, s) => n + s.objectives, 0), objectives().length);
  for (const key of Object.keys(SUBJECTS)) {
    const m = subjectMap(key);
    const n = m.strands.reduce((a, st) => a + st.stages.reduce((b, sg) => b + sg.objectives.length, 0), 0);
    assert.equal(n, objectives(key).length, key);
  }
  assert.equal(subjectMap("nope"), null);
});
