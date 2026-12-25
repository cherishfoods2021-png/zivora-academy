import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "./server.js";
import { objectives } from "./mastery-framework.js";

const SID = "b0460000-0000-4000-8000-000000000001";
const stage2 = objectives("maths").filter(o => o.stage === 2);

// A fake Supabase. Each token is a person. `sees` says whose client may read the
// learner (as Row Level Security would); the server's own client reads everything.
function fake(state) {
  return (_url, _key, opts) => {
    const token = (opts?.global?.headers?.Authorization || "").replace("Bearer ", "");
    const server = !opts?.global;
    const sees = server || ["parent", "teacher", "admin", "kid"].includes(token);
    const table = name => {
      const q = { filters: {}, rows: null };
      const data = () => {
        if (!sees) return [];
        if (name === "students") {
          if (q.filters.profile_id) return token === "kid" && q.filters.profile_id === "kid" ? [{ ...state.student, profile_id: "kid" }] : [];
          return [state.student];
        }
        if (name === "skill_progress") return state.skills;
        if (name === "mastery_decisions") return [];
        if (name === "learner_stages") return state.stages;
        if (name === "profiles") return [{ display_name: token === "admin" ? "Admin A" : "Teacher T" }];
        return [];
      };
      const chain = {
        select: () => chain, eq: (k, v) => { q.filters[k] = v; return chain; }, order: () => chain, limit: () => chain, in: () => chain, is: () => chain, gte: () => chain, lte: () => chain, not: () => chain,
        maybeSingle: async () => ({ data: data()[0] || null }),
        single: async () => ({ data: q.rows ? { id: "new", ...q.rows } : data()[0] || null, error: null }),
        insert: row => { q.rows = row; state.inserts.push({ table: name, row }); return chain; },
        then: (ok, bad) => Promise.resolve({ data: data(), error: null }).then(ok, bad)
      };
      return chain;
    };
    return {
      auth: { getUser: async t => (["parent", "teacher", "admin", "kid", "stranger"].includes(t) ? { data: { user: { id: t } } } : { error: new Error("bad") }) },
      rpc: async name => ({ data: name === "zivora_is_admin" ? token === "admin" : name === "zivora_is_teacher_of" ? token === "teacher" : false }),
      from: table
    };
  };
}
function setup({ skills = [], stages = [] } = {}) {
  const state = { student: { id: SID, display_name: "Learner Z", optional_subjects: [], enrolment_status: "active" }, skills, stages, inserts: [] };
  const app = createApp({ SUPABASE_URL: "https://sb.test", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "service" }, { createClient: fake(state), aiProvider: null });
  return { app, state };
}
async function call(app, method, path, token, body) {
  const server = app.listen(0);
  try {
    const r = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, body: body ? JSON.stringify(body) : undefined,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }
    });
    return { status: r.status, body: await r.json().catch(() => ({})) };
  } finally { server.close(); }
}
const secure = n => stage2.slice(0, n).map(o => ({ subject: "Mathematics", skill_key: o.id, status: "Secure mastery" }));
const placed = [{ id: "s1", subject: "Mathematics", stage: 2, kind: "placed", reason: "School report", created_at: "2026-12-20T00:00:00Z" }];

test("a parent sees each subject's stage, progress and O Level route; only the teacher or admin may set one", async () => {
  const { app } = setup({ skills: secure(2), stages: placed });
  const r = await call(app, "GET", `/api/levels/${SID}`, "parent");
  assert.equal(r.status, 200);
  const maths = r.body.subjects.find(s => s.subject === "Mathematics");
  assert.equal(maths.stage, 2);
  assert.equal(maths.secure, 2);
  assert.equal(maths.match.pakistan_class, "Class 3-4");
  assert.equal(maths.o_level.stages_to_go, 4);
  assert.ok(maths.holding.length > 0);
  assert.equal(r.body.can_set, false);
  assert.ok(!r.body.subjects.some(s => s.subject === "Islamic studies"), "optional subjects only when chosen");
  assert.equal((await call(app, "GET", `/api/levels/${SID}`, "teacher")).body.can_set, true);
});

test("someone who can't read the learner gets nothing", async () => {
  const { app } = setup({ stages: placed });
  assert.equal((await call(app, "GET", `/api/levels/${SID}`, "stranger")).status, 404);
  assert.equal((await call(app, "GET", `/api/levels/${SID}`, null)).status, 401);
  assert.equal((await call(app, "GET", `/api/levels/not-an-id`, "parent")).status, 400);
});

test("the teacher sets a starting stage with a reason; a parent cannot", async () => {
  const { app, state } = setup();
  assert.equal((await call(app, "POST", `/api/levels/${SID}/stages`, "parent", { subject: "Mathematics", action: "place", stage: 3, reason: "x" })).status, 403);
  assert.equal((await call(app, "POST", `/api/levels/${SID}/stages`, "teacher", { subject: "Mathematics", action: "place", stage: 3 })).status, 400);
  assert.equal((await call(app, "POST", `/api/levels/${SID}/stages`, "teacher", { subject: "Islamic studies", action: "place", stage: 3, reason: "x" })).status, 400);
  const r = await call(app, "POST", `/api/levels/${SID}/stages`, "teacher", { subject: "Mathematics", action: "place", stage: 3, reason: "Class 5 at school" });
  assert.equal(r.status, 201);
  const row = state.inserts.find(i => i.table === "learner_stages").row;
  assert.equal(row.kind, "placed");
  assert.equal(row.stage, 3);
  assert.equal(row.decided_by, "teacher");
  assert.equal(row.decided_by_name, "Teacher T");
});

test("moving up is refused until the stage's goals are 80% secure, then the admin confirms it", async () => {
  const few = setup({ skills: secure(1), stages: placed });
  const no = await call(few.app, "POST", `/api/levels/${SID}/stages`, "admin", { subject: "Mathematics", action: "move_up" });
  assert.equal(no.status, 400);
  assert.match(no.body.error, /Secure mastery/);
  const all = setup({ skills: secure(stage2.length), stages: placed });
  const ok = await call(all.app, "POST", `/api/levels/${SID}/stages`, "admin", { subject: "Mathematics", action: "move_up" });
  assert.equal(ok.status, 201);
  const row = all.state.inserts.find(i => i.table === "learner_stages").row;
  assert.deepEqual([row.kind, row.stage, row.from_stage], ["moved_up", 3, 2]);
  assert.equal(row.evidence.secure, stage2.length);
});

test("the child gets only stage names and progress bars", async () => {
  const { app } = setup({ skills: secure(2), stages: placed });
  const r = await call(app, "GET", "/api/learner/levels", "kid");
  assert.equal(r.status, 200);
  const maths = r.body.subjects.find(s => s.subject === "Mathematics");
  assert.deepEqual(Object.keys(maths).sort(), ["percent", "stage", "stage_name", "subject"]);
  assert.equal(maths.stage_name, "Building");
  assert.ok(!JSON.stringify(r.body).includes("Secure mastery"));
  assert.equal((await call(app, "GET", `/api/levels/${SID}`, "kid")).status, 403, "the child can't open the adults' view");
});
