import test from "node:test";
import assert from "node:assert/strict";
import { curriculumView } from "./curriculum-view.js";

test("the curriculum view lists the ten framework subjects with their objective counts", () => {
  const v = curriculumView({});
  assert.equal(v.subjects.length, 10);
  assert.equal(v.subjects.reduce((n, s) => n + s.objectives, 0), 356, "the Mastery Framework v1.3 has 356 objectives");
  assert.ok(v.subjects.every(s => s.inTutor), "every subject has a tutor");
  assert.deepEqual(v.subjects.filter(s => s.optional).map(s => s.name), ["Islamic studies"]);
});

test("it shows the tutor's real instructions for a made-up learner", () => {
  const v = curriculumView({});
  assert.match(v.tutor.exampleInstructions, /You are Zivora/);
  assert.match(v.tutor.exampleInstructions, /Learner: Sample, age 9/);
  assert.equal(v.checkins.levels.A, "5-6");
});

test("it names the models and switches, never a key", () => {
  const env = { OPENAI_MODEL: "model-a", OPENAI_API_KEY: "sk-secret", SUPABASE_SERVICE_ROLE_KEY: "service-secret", RAILWAY_GIT_COMMIT_SHA: "abc123", ZIVORA_AI_AUTO_APPROVE: "true" };
  const v = curriculumView(env);
  assert.equal(v.models.tutor, "model-a");
  assert.equal(v.models.autoApprove, true);
  assert.match(v.links.live, /\/commit\/abc123$/);
  const text = JSON.stringify(v);
  assert.ok(!text.includes("sk-secret") && !text.includes("service-secret"));
});
