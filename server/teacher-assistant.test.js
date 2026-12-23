import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.js";

const SID = "50350000-0000-4000-8000-000000000001";
function fake(state) {
  return (_url, _key, opts) => {
    const token = (opts?.global?.headers?.Authorization || "").replace("Bearer ", "");
    const chain = (table) => {
      const c = {
        select: (_cols, o) => { if (o?.head) return { eq: () => ({ gte: async () => ({ count: state.count }) }) }; return c; },
        eq: () => c, order: () => c, limit: () => c, gte: () => c,
        maybeSingle: async () => ({ data: table === "students" ? { display_name: "Anamta Khan", date_of_birth: "2018-05-01", optional_subjects: [] } : null }),
        then: (ok) => ok({ data: table === "skill_progress" ? [{ subject: "Mathematics", skill_key: "halves", skill: "Halves", status: "Practising" }] : [] }),
        insert: row => { state.saved.push(row); return { select: () => ({ single: async () => ({ data: { id: "r1", created_at: "2026-12-23T10:00:00Z" } }) }) }; }
      };
      return c;
    };
    return {
      auth: { getUser: async t => (["teacher", "otherteacher", "parent"].includes(t) ? { data: { user: { id: t } } } : { error: new Error("bad") }) },
      rpc: async (name) => ({ data: name === "zivora_is_teacher_of" ? token === "teacher" : name === "zivora_is_any_teacher" ? token !== "parent" : false }),
      from: table => chain(table)
    };
  };
}
function setup(count = 0) {
  const state = { saved: [], count, asked: [] };
  const aiProvider = { name: "fake", model: "fake-model", async generateJson(a) { state.asked.push(a); return { answer: "Try paper strips.", suggestions: ["Re-check halves"], evidence_used: ["Halves: practising"], caution: "" }; } };
  const app = createApp({ SUPABASE_URL: "https://sb.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" }, { createClient: fake(state), aiProvider });
  return { app, state };
}
async function ask(app, token, body) {
  const server = app.listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api/teacher-assistant`, { method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }, body: JSON.stringify(body) });
    return { status: r.status, body: await r.json() };
  } finally { server.close(); }
}

test("the learner's teacher asks about them and the answer is kept", async () => {
  const { app, state } = setup();
  const r = await ask(app, "teacher", { student_id: SID, question: "Why are halves hard?" });
  assert.equal(r.status, 201);
  assert.equal(r.body.answer, "Try paper strips.");
  const input = JSON.parse(state.asked[0].input);
  assert.equal(input.learner_evidence.learner.first_name, "Anamta");
  assert.equal(input.learner_evidence.skills[0].skill, "Halves");
  assert.equal(state.saved[0].teacher_profile_id, "teacher");
  assert.equal(state.saved[0].student_id, SID);
});
test("another teacher, a parent or someone signed out cannot ask about the learner", async () => {
  const { app, state } = setup();
  assert.equal((await ask(app, "otherteacher", { student_id: SID, question: "Why?" })).status, 403);
  assert.equal((await ask(app, "parent", { student_id: SID, question: "Why?" })).status, 403);
  assert.equal((await ask(app, "parent", { question: "How do I teach halves?" })).status, 403);
  assert.equal((await ask(app, null, { question: "How do I teach halves?" })).status, 401);
  assert.equal(state.asked.length, 0);
});
test("a general question has no learner evidence", async () => {
  const { app, state } = setup();
  assert.equal((await ask(app, "otherteacher", { question: "How do I teach halves?" })).status, 201);
  assert.match(state.asked[0].input, /No learner chosen/);
});
test("a teacher who has asked the day's limit waits", async () => {
  const { app, state } = setup(40);
  assert.equal((await ask(app, "teacher", { question: "How do I teach halves?" })).status, 429);
  assert.equal(state.asked.length, 0);
});
